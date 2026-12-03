// 에이전트 커서. 네이티브 앱을 조작하는 동안, 지금 어디를 누르고 있는지 화면 위에 커서로 보인다.
//
// 네이티브 앱의 좌표는 HCU 의 macOS 제공자가 준다: 조작을 보내기 직전에 대상의 화면 좌표를 ~/.hcu/pointer-feed.jsonl 에
// 한 줄씩 적는다 (.tools/Hybrid-Computer-Use 의 PointerFeed.swift. 이 파일이 있을 때만 적는다). 여기서는 그 파일을 따라 읽어
// 클릭이 통과하는 투명한 창에 커서를 옮겨 그린다. 웹 페이지의 좌표는 페이지가 직접 알린다 (아래 "웹 페이지").
//
// 표시만 한다. 모델이 보는 것은 바뀌지 않는다:
//   - 좌표는 도구 결과와 다른 길(파일)로 온다.
//   - HCU 가 화면을 찍을 때 이 창은 뺀다. 창 제목(TITLE)으로 가려내므로 제목을 바꾸면 안 된다.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const DIR = path.join(os.homedir(), ".hcu");
const FEED = path.join(DIR, "pointer-feed.jsonl");
const LEAD = path.join(DIR, "pointer-lead-ms");
const TITLE = "HCU Pointer Overlay";

// 커서 옆에 잠깐 붙는 말. 제공자가 적는 동작 이름 → 보이는 말.
const LABELS = { click: "클릭", type: "입력", set_value: "입력", keypress: "키 입력", scroll: "스크롤", select: "선택", increment: "값 올림", decrement: "값 내림" };

// 켜고 끄기와 앞섬 시간은 환경변수로 정한다.
//   PHEWGO_POINTER=0            → 커서를 그리지 않는다
//   PHEWGO_POINTER_LEAD_MS=180  → 커서가 먼저 닿도록 제공자가 조작을 그만큼 늦춘다 (기본 0: 늦추지 않는다)
const enabled = () => process.env.PHEWGO_POINTER !== "0";
const leadMs = () => Math.max(0, Math.min(1000, Number(process.env.PHEWGO_POINTER_LEAD_MS) || 0));

/** 파일에 새로 붙는 줄을 따라 읽는다. 돌려주는 함수를 부르면 멈춘다. */
function tail(file, onRow, everyMs = 30) {
  let offset = 0;
  let rest = "";
  const read = () => {
    let size;
    try {
      size = fs.statSync(file).size;
    } catch {
      return;
    }
    if (size < offset) {
      offset = 0; // 파일을 비우고 다시 쓰기 시작했다
      rest = "";
    }
    if (size === offset) return;
    const chunk = Buffer.alloc(size - offset);
    const fd = fs.openSync(file, "r");
    try {
      fs.readSync(fd, chunk, 0, chunk.length, offset);
    } finally {
      fs.closeSync(fd);
    }
    offset = size;
    const lines = (rest + chunk.toString("utf8")).split("\n");
    rest = lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        onRow(JSON.parse(line));
      } catch {
        /* 반쯤 쓰인 줄이나 모르는 줄은 넘긴다 */
      }
    }
  };
  const timer = setInterval(read, everyMs);
  return () => {
    clearInterval(timer);
    read();
  };
}

/**
 * 제공자가 적은 한 줄을 그릴 것으로 바꾼다. 좌표가 없는 동작(대상 없이 치는 키)은 마지막 자리에서 말만 바꾼다.
 * @returns {{point: {x: number, y: number}, label: string, press: boolean} | null} 그릴 것이 없으면 null
 */
function toDraw(row, last) {
  const label = LABELS[row?.action] ?? "";
  if (Number.isFinite(row?.x) && Number.isFinite(row?.y)) {
    return { point: { x: row.x, y: row.y }, label, press: row.action === "click" };
  }
  return last ? { point: last, label, press: false } : null;
}

// ---- 웹 페이지 ----------------------------------------------------------------
// 웹 페이지는 HCU 가 아니라 브라우저 확장으로 조작하므로 좌표가 다른 길로 온다. 페이지에 아래 글을 넣어 두면
// (browser-session.js 의 installPointer) 누르기, 입력, 선택이 일어날 때마다 그 자리를 이 프로세스의 작은 서버로 알린다.
// 듣기만 하고 화면에 보이는 것을 더하지 않으므로, 에이전트가 읽는 페이지 내용과 페이지 스크린샷은 그대로다.
const PAGE_SCRIPT = `(() => {
  if (window.top !== window || window.__phewgoPointerOn) return;
  window.__phewgoPointerOn = true;
  let lastKey = '';
  let lastAt = 0;
  const send = (action, x, y, key) => {
    const now = Date.now();
    if (key && key === lastKey && now - lastAt < 400) return; // 한 글자씩 치는 입력은 한 번만 알린다
    lastKey = key || '';
    lastAt = now;
    try {
      window.__phewgoPointer({ action, x, y, sx: window.screenX, sy: window.screenY, oh: window.outerHeight, ih: window.innerHeight, dpr: window.devicePixelRatio });
    } catch (e) {}
  };
  const center = (el) => {
    const r = el instanceof Element ? el.getBoundingClientRect() : null;
    return r && (r.width || r.height) ? [r.left + r.width / 2, r.top + r.height / 2] : null;
  };
  const texty = (el) => el instanceof HTMLTextAreaElement || el.isContentEditable || (el instanceof HTMLInputElement && !/^(checkbox|radio|button|submit|reset|file|range|color|image)$/.test(el.type));
  addEventListener('mousedown', (e) => send('click', e.clientX, e.clientY), true);
  addEventListener('input', (e) => {
    const c = e.target instanceof Element && texty(e.target) && center(e.target);
    if (c) send('type', c[0], c[1], 'type');
  }, true);
  addEventListener('change', (e) => {
    const c = e.target instanceof HTMLSelectElement && center(e.target);
    if (c) send('select', c[0], c[1]);
  }, true);
})()`;

/**
 * 페이지가 알린 자리(보이는 영역 안의 좌표)를 화면 좌표로 바꾼다.
 * 창의 위쪽 테두리(탭, 주소창, 알림 줄)는 창 높이에서 보이는 영역의 높이를 빼서 구한다. 페이지를 확대해 보고 있으면
 * 페이지의 길이 단위가 화면과 달라지므로, 페이지의 배율(dpr)을 그 화면의 배율로 나눠 확대 비율을 구한다.
 * 개발자 도구를 아래나 옆에 붙여 두면 어긋난다.
 */
function webToScreen(b, scaleFactor = 1) {
  const n = (v) => typeof v === "number" && Number.isFinite(v);
  if (!b || ![b.x, b.y, b.sx, b.sy, b.oh, b.ih].every(n)) return null;
  const ratio = n(b.dpr) && scaleFactor > 0 ? b.dpr / scaleFactor : 1;
  const zoom = ratio >= 0.25 && ratio <= 5 ? ratio : 1;
  return { action: String(b.action ?? ""), x: b.sx + b.x * zoom, y: b.sy + (b.oh - b.ih * zoom) + b.y * zoom };
}

let web = null; // { url, server }

/** 웹 페이지가 자리를 알릴 곳을 연다 (이 컴퓨터 안에서만 닿는다). 앱이 뜰 때 한 번 부른다. */
function listen() {
  if (web || !enabled()) return;
  const http = require("node:http");
  const token = require("node:crypto").randomBytes(12).toString("hex"); // 다른 페이지가 주소를 알아맞혀 커서를 움직이지 못하게 한다
  const server = http.createServer((req, res) => {
    if (req.method !== "POST" || req.url !== `/${token}`) {
      res.writeHead(404).end();
      return;
    }
    let body = "";
    req.on("data", (d) => {
      body += d;
      if (body.length > 4096) req.destroy();
    });
    req.on("end", () => {
      res.writeHead(204).end();
      if (!stopTail) return; // 실행 중이 아니면 그리지 않는다
      try {
        const b = JSON.parse(body);
        const { screen } = require("electron");
        const row = webToScreen(b, screen.getDisplayNearestPoint({ x: Math.round(b.sx), y: Math.round(b.sy) }).scaleFactor);
        if (row) onRow(row);
      } catch {
        /* 모르는 모양은 넘긴다 */
      }
    });
  });
  server.on("error", () => (web = null));
  server.listen(0, "127.0.0.1", () => (web = { server, url: `http://127.0.0.1:${server.address().port}/${token}` }));
  web = { server, url: null };
}

/** 실행기에 넘길 값. 받을 준비가 안 됐으면 null 이고, 그때는 웹 페이지에서 커서가 나오지 않는다. */
const forWeb = () => (web?.url ? { url: web.url, script: PAGE_SCRIPT } : null);

let stopTail = null;
let overlay = null; // { win, ready, queued }
let last = null;

function ensureOverlay(point) {
  const { BrowserWindow, screen } = require("electron");
  const bounds = screen.getDisplayNearestPoint(point).bounds;
  if (overlay && !overlay.win.isDestroyed()) {
    const now = overlay.win.getBounds();
    if (now.x !== bounds.x || now.y !== bounds.y || now.width !== bounds.width || now.height !== bounds.height) overlay.win.setBounds(bounds);
    return overlay;
  }
  const win = new BrowserWindow({
    ...bounds,
    title: TITLE,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    hasShadow: false,
    focusable: false,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    fullscreenable: false,
    enableLargerThanScreen: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  win.setIgnoreMouseEvents(true); // 클릭이 아래 창으로 통과한다
  win.setAlwaysOnTop(true, "screen-saver");
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  const made = { win, ready: false, queued: null };
  win.webContents.once("did-finish-load", () => {
    made.ready = true;
    win.showInactive();
    if (made.queued) call(made, "pointerEvent", made.queued);
    made.queued = null;
  });
  win.loadFile(path.join(__dirname, "pointer-overlay.html"));
  overlay = made;
  return made;
}

function call(target, fn, arg) {
  if (target.win.isDestroyed()) return;
  target.win.webContents.executeJavaScript(`window.${fn}(${JSON.stringify(arg ?? null)})`).catch(() => {});
}

function onRow(row) {
  const draw = toDraw(row, last);
  if (!draw) return;
  last = draw.point;
  const target = ensureOverlay(draw.point);
  const origin = target.win.getBounds();
  const payload = { x: Math.round(draw.point.x - origin.x), y: Math.round(draw.point.y - origin.y), label: draw.label, press: draw.press };
  // 확인용: PHEWGO_POINTER_LOG=<파일> 을 주면 그린 것을 한 줄씩 남긴다 (화면 좌표).
  if (process.env.PHEWGO_POINTER_LOG) fs.appendFileSync(process.env.PHEWGO_POINTER_LOG, `${JSON.stringify({ ...draw.point, action: row.action })}\n`);
  if (target.ready) call(target, "pointerEvent", payload);
  else target.queued = payload;
}

/** 실행을 시작할 때 부른다. 제공자가 좌표를 적기 시작하고, 첫 좌표가 오면 커서가 나타난다. */
function start() {
  if (!enabled() || stopTail) return;
  try {
    fs.mkdirSync(DIR, { recursive: true });
    fs.writeFileSync(FEED, "");
    if (leadMs() > 0) fs.writeFileSync(LEAD, String(leadMs()));
    else fs.rmSync(LEAD, { force: true });
  } catch {
    return; // 파일을 못 만들면 커서 없이 실행한다
  }
  last = null;
  stopTail = tail(FEED, onRow);
}

/** 실행이 끝나면 부른다. 좌표 파일을 지워 제공자가 더 적지 않게 하고 커서를 거둔다. */
function stop() {
  if (!stopTail) return;
  stopTail();
  stopTail = null;
  fs.rmSync(FEED, { force: true });
  fs.rmSync(LEAD, { force: true });
  const closing = overlay;
  overlay = null;
  if (!closing || closing.win.isDestroyed()) return;
  call(closing, "pointerHide");
  setTimeout(() => !closing.win.isDestroyed() && closing.win.destroy(), 600); // 사라지는 동안은 둔다
}

/** 앱이 뜰 때 부른다. 지난번에 비정상으로 끝나 남은 파일이 있으면 지운다 (남아 있으면 제공자가 계속 적고, 조작도 계속 늦춘다). */
function clear() {
  if (stopTail) return;
  fs.rmSync(FEED, { force: true });
  fs.rmSync(LEAD, { force: true });
}

module.exports = { start, stop, clear, listen, forWeb, tail, toDraw, webToScreen, FEED, TITLE, PAGE_SCRIPT };
