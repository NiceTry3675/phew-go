// 대역: 대본에 적힌 순서대로 화면을 대신 눌러, 사람이 해 보이는 시연을 스크립트로 한다.
//
// 가르치기는 사람이 한 번 해 보이는 것을 기록기가 받아 적는 데서 시작한다. 예행연습이나 반복 확인 때마다 사람이
// 직접 누르지 않아도 되게, 같은 동작을 여기서 넣는다. 기록기는 OS 를 지나가는 누르기를 붙잡으므로 사람 손과 구분하지 않는다.
// 기록, 초안, 되묻기, 저장은 평소와 같은 길로 간다. 바뀌는 것은 누가 누르느냐뿐이다.
//
// 있는 것만 엮는다. HCU 와 기록기는 고치지 않는다 (다시 빌드하면 macOS 권한을 다시 받아야 한다).
//   - 자리 찾기: 기록기의 --probe (이름으로 요소를 찾아 화면에서의 자리를 알려 준다)
//   - 누르기:   HCU 의 GUI 통로 (진짜 마우스 클릭). 실제 포인터가 움직인다
//   - 값 넣기:  누른 뒤 HCU 의 AX 통로로 값을 넣는다. 기록기는 초점이 있는 입력란의 값이 바뀐 것을 읽어 적는다
//
// 대본의 단계 (JSON):
//   { "activate": "Google Chrome", "url": "http://..." }      앱을 앞으로 가져온다. url 이 있으면 그 주소를 연다
//   { "activate": "demo-apps/.../스칼라 근태.app" }            .app 으로 끝나면 desktop/ 기준 경로로 보고 그 묶음을 연다
//   { "app": "스칼라 근태", "click": "조회" }                   이름이 "조회"인 것을 누른다. "role" 로 종류를 좁힐 수 있다 (예: "AXButton")
//   { "app": "스칼라 근태", "type": "성명", "value": "박민준" }  이름이 "성명"인 입력란을 누르고 값을 넣는다
//   { "wait": 1.5 }                                           초
// 선택 상자에서 고르기와 끌기는 아직 없다.
//
// 돌리는 동안에는 컴퓨터를 만지지 않는다. 클릭이 그때 앞에 있는 창으로 들어간다.
const { execFile, spawn } = require("node:child_process");
const fs = require("node:fs");
const { resolveDemoUrl, nativeDemoArgs } = require("./demo-url");
const os = require("node:os");
const path = require("node:path");
const readline = require("node:readline");

const DESKTOP_DIR = path.join(__dirname, "..");
const HCU_DIR = process.env.PHEWGO_HCU_DIR ?? path.join(DESKTOP_DIR, "../.tools/Hybrid-Computer-Use");
const HCU_BIN = path.join(HCU_DIR, "artifacts/macos/computer-use");
const RECORDER_APP = path.join(DESKTOP_DIR, "recorder/build/Phew, Go! 기록기.app");

// 기다리는 시간(초). 줄이면 시연이 빨라지지만, 너무 줄이면 기록에서 화면의 글이 빠진다.
const PAUSE_SEC = 1.2; // 누른 뒤. 기록기가 누르기 0.9초 뒤에 화면의 글을 읽고, 그 전에 또 누르면 그 읽기를 버린다
const TYPED_PAUSE_SEC = 0.3; // 값을 넣은 뒤. 넣은 값은 다음 누르기 때 적히므로 화면을 읽을 시간은 필요 없다
const ACTIVATE_PAUSE_SEC = 1.2; // 앱을 앞으로 가져온 뒤. 아직 덜 그려졌으면 자리 찾기가 다시 해 본다
const TEXT_ROLES = ["AXTextField", "AXSearchField", "AXTextArea", "AXComboBox"];
// 누를 때 고르는 순서. 같은 이름의 글자(AXStaticText)보다 누르는 것을 먼저 고른다.
const CLICK_ROLES = ["AXButton", "AXLink", "AXMenuItem", "AXRadioButton", "AXCheckBox", "AXPopUpButton", "AXRow", "AXCell", "AXTextField", "AXSearchField"];

const sleep = (sec) => new Promise((r) => setTimeout(r, sec * 1000));
const run = (cmd, args) => new Promise((resolve, reject) => execFile(cmd, args, (err, out) => (err ? reject(new Error(`${cmd}: ${err.message.trim()}`)) : resolve(out))));

/** 대본의 모양을 확인한다. 틀린 줄이 있으면 무엇이 틀렸는지 적어 던진다. */
function checkSteps(steps) {
  if (!Array.isArray(steps) || !steps.length) throw new Error("대본에 단계가 없습니다.");
  steps.forEach((s, i) => {
    const where = `대본 ${i + 1}번째 단계`;
    const kinds = ["activate", "click", "type", "wait"].filter((k) => s?.[k] !== undefined);
    if (kinds.length !== 1) throw new Error(`${where}: activate, click, type, wait 가운데 하나만 적어야 합니다.`);
    const [kind] = kinds;
    if (kind === "wait") {
      if (!(typeof s.wait === "number" && s.wait >= 0 && s.wait <= 30)) throw new Error(`${where}: wait 는 0~30 초입니다.`);
      return;
    }
    if (typeof s[kind] !== "string" || !s[kind].trim()) throw new Error(`${where}: ${kind} 에 이름을 적어야 합니다.`);
    if (kind !== "activate" && (typeof s.app !== "string" || !s.app.trim())) throw new Error(`${where}: app(앱 이름)이 없습니다.`);
    if (kind === "type" && typeof s.value !== "string") throw new Error(`${where}: type 에는 value 가 있어야 합니다.`);
  });
  return steps;
}

/**
 * index 번째 단계에서 자리를 한 번에 찾아 둘 이름들. 그 단계부터, 같은 앱에서 이어지는 값 넣기와 그 뒤의 첫 누르기까지다.
 * 누르면 화면이 바뀔 수 있으므로 그 뒤의 것은 미리 찾지 않는다. 값 넣기는 요소의 자리를 바꾸지 않는다고 본다.
 */
function namesAhead(steps, index) {
  const first = steps[index];
  const names = [];
  for (let i = index; i < steps.length; i += 1) {
    const step = steps[i];
    const name = step.click ?? step.type;
    if (!name || step.app !== first.app) break;
    if (!names.includes(name)) names.push(name);
    if (step.click) break;
  }
  return names;
}

/**
 * 기록기가 찾은 것 가운데 누를 요소를 고른다. 같은 이름이 둘이면 (이름표와 입력란처럼) 종류로 가린다.
 * @param {object[]} rows 기록기 --probe 가 적은 줄
 * @param {string} name 찾는 이름
 * @param {string[]} roles 먼저 고를 종류. 앞에 있을수록 먼저다
 * @returns {{x: number, y: number, role: string}} 화면에서의 자리(포인트)
 */
function pickTarget(rows, name, roles) {
  const found = rows.filter((r) => r.kind === "probe" && r.name === name && r.found && Array.isArray(r.center));
  if (!found.length) {
    const error = rows.find((r) => r.kind === "probe" && r.error)?.error;
    throw new Error(error ?? `화면에서 "${name}" 을 찾지 못했습니다.`);
  }
  const rank = (r) => {
    const at = roles.indexOf(r.self?.role);
    return at < 0 ? roles.length : at;
  };
  const best = [...found].sort((a, b) => rank(a) - rank(b))[0];
  // 그 자리를 짚었을 때 같은 것이 읽혀야 한다. 다른 창이나 요소에 가려져 있으면 엉뚱한 것을 누르게 된다.
  if (Array.isArray(best.hit) && best.hit.length && !best.hit.some((h) => h.name === name)) {
    throw new Error(`"${name}" 이 다른 것에 가려져 있습니다 (그 자리에서 읽힌 것: ${best.hit[0]?.name ?? "이름 없음"}).`);
  }
  return { x: best.center[0], y: best.center[1], role: best.self?.role ?? "" };
}

/** HCU 가 읽어 준 창의 글에서, 이름이 name 인 입력란의 참조(rN)와 지금 값을 찾는다. 없으면 null. */
function findField(tree, name) {
  const quoted = JSON.stringify(name);
  const lines = String(tree).split("\n");
  for (let i = 0; i < lines.length; i += 1) {
    const m = lines[i].match(/^(\s*)- (textbox|searchbox|combobox|textarea) (".*?")(?= \[| \[ref|:|$).*\[ref=(r\d+)\]/);
    if (!m || m[3] !== quoted) continue;
    // 값은 그 줄 바로 아래에 한 칸 들여 적혀 있다 ("- /value: 박민준"). 비어 있으면 줄이 없다.
    let value = "";
    for (let j = i + 1; j < lines.length && lines[j].startsWith(`${m[1]} `); j += 1) {
      const v = lines[j].match(/^\s*- \/value: (.*)$/);
      if (v) {
        value = v[1].replace(/^"(.*)"$/, "$1");
        break;
      }
    }
    return { ref: m[4], value };
  }
  return null;
}
const findFieldRef = (tree, name) => findField(tree, name)?.ref ?? null;

/** 화면 크기(포인트). 화면이 하나일 때만 쓴다: 여러 개면 HCU 의 화면 그림과 자리가 어떻게 맞는지 확인하지 않았다. */
async function screenSize() {
  const script = 'ObjC.import("AppKit"); const out=[]; const s=$.NSScreen.screens; for (let i=0;i<s.count;i++){const f=s.objectAtIndex(i).frame; out.push([f.size.width,f.size.height]);} JSON.stringify(out)';
  const screens = JSON.parse(await run("osascript", ["-l", "JavaScript", "-e", script]));
  if (screens.length !== 1) throw new Error(`화면이 ${screens.length}개입니다. 대역은 화면이 하나일 때만 돌립니다 (바깥 모니터를 빼고 다시 해 보세요).`);
  return { width: screens[0][0], height: screens[0][1] };
}

/**
 * 화면의 한 자리에서 맨 위에 있는 창이 어느 앱의 것인지.
 * @param {Array<[string, number, number, number, number, number, number]>} windows 앞에서부터의 창들: [앱, 층, 불투명도, x, y, 폭, 높이]
 * @returns {string | null}
 */
function ownerAt(windows, { x, y }) {
  for (const [owner, layer, alpha, wx, wy, w, h] of windows) {
    // 메뉴 막대와 Dock 같은 시스템의 층은 화면 전체를 덮고 있어도 누르기를 막지 않는다. 보통 창(0)과 늘 위에 두는 창(3), 대화 상자(8)까지만 본다.
    if (layer < 0 || layer > 8 || !(alpha > 0)) continue;
    if (x >= wx && x < wx + w && y >= wy && y < wy + h) return owner;
  }
  return null;
}

// 누르기 직전에 확인한다. 클릭은 화면의 그 자리로 가므로, 맨 앞의 앱이 대상이 아니거나 그 자리를 다른 앱의 창이 덮고 있으면
// 엉뚱한 것이 눌린다. 자리 찾기는 대상 앱 안에서만 보기 때문에 이것을 알지 못한다.
// (늘 위에 두는 창이 버튼을 덮는 일이 실제로 있었다: 열어 둔 에이전트 패널이 업무포털의 "조회" 위에 있었다.)
async function assertClear(app, name, point) {
  const script = `ObjC.import("AppKit"); ObjC.import("CoreGraphics");
    const list = ObjC.castRefToObject($.CGWindowListCopyWindowInfo($.kCGWindowListOptionOnScreenOnly | $.kCGWindowListExcludeDesktopElements, 0));
    const windows = [];
    for (let i = 0; i < list.count; i++) {
      const w = list.objectAtIndex(i); const b = w.objectForKey("kCGWindowBounds"); const n = (k) => ObjC.unwrap(b.objectForKey(k));
      windows.push([ObjC.unwrap(w.objectForKey("kCGWindowOwnerName")), ObjC.unwrap(w.objectForKey("kCGWindowLayer")), ObjC.unwrap(w.objectForKey("kCGWindowAlpha")), n("X"), n("Y"), n("Width"), n("Height")]);
    }
    JSON.stringify({ front: ObjC.unwrap($.NSWorkspace.sharedWorkspace.frontmostApplication.localizedName), windows })`;
  const { front, windows } = JSON.parse(await run("osascript", ["-l", "JavaScript", "-e", script]));
  if (front !== app) throw new Error(`"${app}" 을 누르려는데 앞에 있는 앱이 "${front}" 입니다. 누르지 않고 멈춥니다 (도는 동안에는 컴퓨터를 만지지 않습니다).`);
  const owner = ownerAt(windows, point);
  if (owner !== app) throw new Error(`"${name}" 자리를 ${owner ? `"${owner}" 의 창이` : "다른 것이"} 덮고 있습니다. 누르지 않고 멈춥니다 (그 창을 옮기거나 닫고 다시 해 보세요).`);
}

/** 기록기를 자리 찾기로 한 번 띄운다. 앞에 있는 창을 바꾸지 않게 뒤에서 띄운다 (-g). */
async function probe(app, names) {
  if (!fs.existsSync(RECORDER_APP)) throw new Error(`기록기가 없습니다. 먼저 desktop/recorder/build.sh 로 빌드하세요 (${RECORDER_APP})`);
  const out = path.join(os.tmpdir(), `phewgo-probe-${process.pid}-${Date.now()}.jsonl`);
  await run("open", ["-g", "-n", RECORDER_APP, "--args", "--out", out, "--probe", app, "--names", names.join("|")]);
  try {
    for (let i = 0; i < 80; i += 1) {
      await sleep(0.1);
      if (!fs.existsSync(out)) continue;
      const text = fs.readFileSync(out, "utf8");
      if (!/"kind":"stop"/.test(text)) continue;
      const rows = text.split("\n").filter(Boolean).map((l) => JSON.parse(l));
      if (rows.find((r) => r.kind === "start")?.trusted === false) {
        throw new Error('기록기에 손쉬운 사용 권한이 없습니다. 시스템 설정 > 개인정보 보호 및 보안 > 손쉬운 사용에서 "Phew, Go! 기록기"를 켜세요.');
      }
      return rows;
    }
    throw new Error("기록기가 자리를 알려 주지 않았습니다 (8초).");
  } finally {
    fs.rmSync(out, { force: true });
  }
}

/** HCU 를 MCP 서버로 띄워 붙는다. 참조(rN)와 화면 그림이 호출 사이에 이어지려면 한 프로세스여야 한다. */
async function connectHcu() {
  if (!fs.existsSync(HCU_BIN)) throw new Error(`HCU 실행 파일이 없습니다: ${HCU_BIN}`);
  const child = spawn(HCU_BIN, ["mcp"], { stdio: ["pipe", "pipe", "pipe"] });
  const waiting = new Map();
  let seq = 0;
  let stderr = "";
  child.stderr.on("data", (d) => (stderr = (stderr + d).slice(-1000)));
  readline.createInterface({ input: child.stdout }).on("line", (line) => {
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }
    const w = waiting.get(msg.id);
    if (!w) return;
    waiting.delete(msg.id);
    clearTimeout(w.timer);
    if (msg.error) w.reject(new Error(msg.error.message ?? "HCU 오류"));
    else w.resolve(msg.result);
  });
  child.on("close", () => {
    for (const w of waiting.values()) w.reject(new Error(`HCU 가 끝났습니다: ${stderr.trim().split("\n").pop() ?? ""}`));
    waiting.clear();
  });
  const request = (method, params) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      const timer = setTimeout(() => {
        waiting.delete(id);
        reject(new Error(`HCU 가 응답하지 않습니다 (${method})`));
      }, 60000);
      waiting.set(id, { resolve, reject, timer });
      child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    });
  await request("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "phewgo-demonstrate", version: "0" } });
  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);
  // 도구를 부르고 글만 돌려준다. 첫 글은 결과를 적은 JSON 이다. 실패하면 그 안의 message 로 던진다.
  const call = async (name, args) => {
    const result = await request("tools/call", { name, arguments: args });
    const texts = (result?.content ?? []).filter((c) => c.type === "text").map((c) => c.text);
    let head = {};
    try {
      head = JSON.parse(texts[0] ?? "{}");
    } catch {
      /* 글이 JSON 이 아니면 그대로 둔다 */
    }
    if (result?.isError || head.ok === false) throw new Error(`HCU ${name}: ${head.message ?? texts[0] ?? "실패"}`);
    return { head, texts };
  };
  return { call, close: () => child.kill("SIGTERM") };
}

/**
 * 해 보이기 전에 대본이 값을 넣을 입력란을 비워 둔다. 기록을 시작하기 전에 부른다.
 * 왜: 기록기는 입력란의 값이 바뀐 것을 보고 "적은 글"로 적는다. 지난번에 넣은 값이 그대로 남아 있으면
 * 같은 값을 다시 넣어도 바뀐 것이 없어서 그 동작이 기록에서 빠진다. 누르지 않고 값만 비운다.
 * 앱이 떠 있지 않거나 그 입력란이 지금 화면에 없으면 넘어간다 (웹 페이지는 대본이 주소를 새로 열 때 비워진다).
 */
async function prepare(steps) {
  checkSteps(steps);
  const fields = steps.filter((s) => s.type);
  if (!fields.length) return [];
  const cleared = [];
  const hcu = await connectHcu();
  try {
    for (const app of [...new Set(fields.map((s) => s.app))]) {
      let tree;
      try {
        tree = (await hcu.call("AX", { mode: "observe", app })).texts.join("\n");
      } catch {
        continue;
      }
      for (const step of fields.filter((s) => s.app === app)) {
        const field = findField(tree, step.type);
        if (!field || !field.value) continue;
        try {
          await hcu.call("AX", { mode: "act", actions: [{ type: "set_value", ref: field.ref, value: "" }] });
          cleared.push(`${app}: ${step.type}`);
        } catch {
          /* 비우지 못하면 그대로 둔다. 그 동작이 기록에서 빠질 수 있다 */
        }
      }
    }
  } finally {
    hcu.close();
  }
  return cleared;
}

/**
 * 대본을 처음부터 끝까지 해 보인다.
 * @param {object[]} steps 대본의 단계
 * @param {{onStep?: (text: string) => void, shouldStop?: () => boolean}} [options] shouldStop 이 참을 돌려주면 다음 단계를 누르지 않고 끝낸다
 * @returns {Promise<{stopped: boolean}>} 끝까지 갔으면 stopped 가 false
 */
async function demonstrate(steps, { onStep = () => {}, shouldStop = () => false } = {}) {
  checkSteps(steps);
  const size = await screenSize();
  const hcu = await connectHcu();
  try {
    // 화면 그림을 한 번 받아 둔다. 누를 자리는 이 그림의 픽셀로 준다 (그림은 화면보다 작게 온다).
    const takeShot = () => hcu.call("GUI", { actions: [{ type: "screenshot" }] });
    const shot = await takeShot();
    const scale = { x: shot.head.screen.width / size.width, y: shot.head.screen.height / size.height };
    // HCU 는 마지막으로 찍은 화면 그림과 지금의 창 배치가 다르면 누르기를 거절한다 (STALE GUI FRAME. 입력은 들어가지 않는다).
    // 앱을 앞으로 가져온 뒤에는 미리 다시 찍고, 그 밖에는 거절당했을 때만 다시 찍어 한 번 더 누른다.
    let frameStale = false;
    const press = async (target) => {
      const args = { actions: [{ type: "click", x: Math.round(target.x * scale.x), y: Math.round(target.y * scale.y) }] };
      if (frameStale) await takeShot();
      frameStale = false;
      try {
        await hcu.call("GUI", args);
      } catch (e) {
        if (!/STALE GUI FRAME/.test(e.message)) throw e;
        await takeShot();
        await hcu.call("GUI", args);
      }
    };
    // 자리 찾기는 한 번에 1초 넘게 걸린다 (기록기를 띄운다). 화면이 바뀌지 않는 구간의 이름은 한 번에 찾아 두고 쓴다.
    // 찾아 둔 자리는 다음 누르기까지만 믿는다. 누르면 화면이 바뀔 수 있다.
    const found = new Map(); // "앱\n이름" → 기록기가 적은 줄
    const locate = async (index) => {
      const step = steps[index];
      const name = step.click ?? step.type;
      const roles = step.click ? (step.role ? [step.role, ...CLICK_ROLES] : CLICK_ROLES) : TEXT_ROLES;
      const key = `${step.app}\n${name}`;
      if (found.has(key)) {
        try {
          return pickTarget(found.get(key), name, roles);
        } catch {
          found.delete(key); // 그때는 없었다. 새로 찾는다
        }
      }
      const names = namesAhead(steps, index);
      // 앱을 막 앞으로 가져왔거나 페이지가 아직 그려지는 중이면 처음에는 안 보일 수 있다. 조금 뒤에 다시 찾는다.
      for (let attempt = 1; ; attempt += 1) {
        const rows = await probe(step.app, names);
        try {
          const target = pickTarget(rows, name, roles);
          for (const n of names) found.set(`${step.app}\n${n}`, rows);
          return target;
        } catch (e) {
          if (attempt >= 3) throw e;
          await sleep(0.4);
        }
      }
    };
    const click = async (index) => {
      const target = await locate(index);
      await assertClear(steps[index].app, steps[index].click ?? steps[index].type, target);
      await press(target);
    };

    for (const [index, step] of steps.entries()) {
      if (shouldStop()) return { stopped: true };
      if (step.wait !== undefined) {
        await sleep(step.wait);
        continue;
      }
      if (step.activate) {
        onStep(`${path.basename(step.activate, ".app")} 앞으로${step.url ? ` (${step.url})` : ""}`);
        const isBundle = step.activate.endsWith(".app");
        const target = isBundle ? [path.resolve(DESKTOP_DIR, step.activate)] : ["-a", step.activate];
        await run("open", step.url ? [...target, resolveDemoUrl(step.url)] : [...target, ...nativeDemoArgs(step.activate)]);
        found.clear();
        frameStale = true;
        await sleep(step.pause ?? ACTIVATE_PAUSE_SEC);

        continue;
      }
      if (step.click) {
        onStep(`${step.app}: "${step.click}" 누르기`);
        await click(index);
        found.clear();
        await sleep(step.pause ?? PAUSE_SEC);
      } else {
        onStep(`${step.app}: "${step.type}" 에 ${JSON.stringify(step.value)} 넣기`);
        await click(index);
        await sleep(0.4);
        const seen = await hcu.call("AX", { mode: "observe", app: step.app });
        const ref = findFieldRef(seen.texts.join("\n"), step.type);
        if (!ref) throw new Error(`"${step.type}" 입력란을 HCU 가 읽은 창에서 찾지 못했습니다.`);
        await hcu.call("AX", { mode: "act", actions: [{ type: "set_value", ref, value: step.value }] });
        await sleep(step.pause ?? TYPED_PAUSE_SEC);
      }
    }
    return { stopped: false };
  } finally {
    hcu.close();
  }
}

const SCRIPTS_DIR = path.join(DESKTOP_DIR, "teach/demo");

/** 저장소에 둔 대본들. 모양이 틀린 파일은 뺀다. id 는 파일 이름이다. */
function listScripts(dir = SCRIPTS_DIR) {
  let files = [];
  try {
    files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  } catch {
    return [];
  }
  return files.flatMap((file) => {
    try {
      const script = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
      checkSteps(script.steps);
      if (typeof script.goal !== "string" || !script.goal.trim()) return [];
      return [{ ...script, id: path.basename(file, ".json") }];
    } catch {
      return [];
    }
  });
}

module.exports = { demonstrate, prepare, listScripts, checkSteps, namesAhead, ownerAt, pickTarget, findField, findFieldRef };
