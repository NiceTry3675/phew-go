const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFile } = require("node:child_process");
const { app, BrowserWindow, Menu, Notification, Tray, ipcMain, nativeImage, nativeTheme, screen, session: electronSession, shell } = require("electron");

// desktop/.env 가 있으면 읽는다 (없어도 된다). runner 가 환경변수를 읽기 전에 불러야 한다.
try {
  process.loadEnvFile(path.join(__dirname, "../.env"));
} catch {
  /* .env 없음 */
}

try {
  const launch = JSON.parse(fs.readFileSync(path.join(process.resourcesPath, 'phew-launch.json'), 'utf8'));
  if (typeof launch.apiUrl === 'string') process.env.PHEWGO_API_URL = launch.apiUrl;
  if (typeof launch.hcuDir === 'string') process.env.PHEWGO_HCU_DIR = launch.hcuDir;
} catch { /* 개발 실행에는 번들 설정이 없다 */ }
process.env.PHEWGO_API_URL ||= "https://hack2026-team12.pre-skala.com";
const config = require("./config");
const runner = require("./runner");
const teach = require("./teach");
const recorder = require("./record");
const pointer = require("./pointer-overlay");
const stand = require("./demonstrate");
const { runRecord, worthSending, sendRun, sentLine } = require("./report-run");

// 백엔드 주소. 평소에는 배포된 서비스를 보고, 로컬 백엔드로 바꿀 때만 환경변수를 준다.
//   PHEWGO_API_URL=http://localhost:8080 npm start
const API_URL = (process.env.PHEWGO_API_URL ?? "https://hack2026-team12.pre-skala.com").replace(/\/$/, "");

// 자동 점검용: 창을 띄우지 않고 확인만 한 뒤 종료한다.
//   PHEWGO_SMOKE=1                       → 백엔드 연결만 확인
//   PHEWGO_SMOKE=1 PHEWGO_SMOKE_SKILL=id → 화면의 실행 버튼을 눌러 그 스킬을 끝까지 돌린다 (실제로 화면을 조작한다)
//   ... PHEWGO_SMOKE_INPUT="요청 문장"   → 버튼을 누르기 전에 그 스킬의 입력란에 문장을 넣는다
const SMOKE = process.env.PHEWGO_SMOKE === "1";
const SMOKE_SKILL = process.env.PHEWGO_SMOKE_SKILL;
const SMOKE_INPUT = process.env.PHEWGO_SMOKE_INPUT ?? "";

// 백엔드 호출은 메인 프로세스에서 한다 (렌더러에서 직접 부르면 CORS 설정이 필요해진다).
async function api(pathname, init) {
  const res = await fetch(`${API_URL}/api${pathname}`, init);
  if (!res.ok) throw new Error(`${pathname} 요청 실패 (${res.status})`);
  return res.json();
}

const { parseLink } = require('./deeplink');
let pendingLink = null;
function acceptLink(url) {
  const page = parseLink(url); if (!page) return;
  pendingLink = page;
  if (app.isReady() && win && !win.isDestroyed()) {
    win.show(); win.focus();
    if (!win.webContents.isLoading()) { win.webContents.send('desktop:navigate', pendingLink); pendingLink = null; }
  }
}
app.on('open-url', (event, url) => { event.preventDefault(); acceptLink(url); });
const primaryInstance = app.requestSingleInstanceLock();
if (!primaryInstance) app.quit();
app.on('second-instance', (_event, argv) => { const url = argv.find((arg) => parseLink(arg)); if (url) acceptLink(url); else { win?.show(); win?.focus(); } });
for (const arg of process.argv) if (parseLink(arg)) pendingLink = parseLink(arg);

let cockpitWindow = null;
const bridge = require('./cockpit').createBridge({ apiUrl: API_URL, cookies: { get: (filter) => electronSession.defaultSession.cookies.get(filter) } });
function openCockpit() {
  if (cockpitWindow && !cockpitWindow.isDestroyed()) { cockpitWindow.show(); cockpitWindow.focus(); return; }
  cockpitWindow = new BrowserWindow({ width: 1360, height: 820, title: 'Phew, Go! 콕핏', webPreferences: { preload: path.join(__dirname, 'cockpit-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  cockpitWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  cockpitWindow.webContents.on('will-navigate', (event, url) => { if (new URL(url).origin !== new URL(API_URL).origin) event.preventDefault(); });
  cockpitWindow.on('closed', () => { cockpitWindow = null; });
  cockpitWindow.loadURL(API_URL);
}
const DEMO_PAGES = { portal: 'portal.html', mail: 'gmail.html', chat: 'slack.html', files: 'files.html', organization: 'index.html' };
ipcMain.handle('cockpit:open', openCockpit);
ipcMain.handle('desktop:panel', () => { win?.show(); win?.focus(); win?.webContents.send('desktop:navigate', 'skills'); return { opened: true }; });
ipcMain.handle('cockpit:skills', () => bridge.list());
ipcMain.handle('cockpit:install', (_event, id) => { if (current) throw new Error('실행이 끝난 뒤 스킬을 가져와 주세요.'); return bridge.install(id); });
ipcMain.handle('demo:open', async (_event, id) => {
  if (id === 'attendance') {
    const bundle = path.join(__dirname, '../demo-apps/attendance/build/스칼라 근태.app');
    if (process.platform !== 'darwin') throw new Error('근태 앱은 Mac에서 실행합니다.');
    if (!fs.existsSync(bundle)) throw new Error('scripts/start-mac-demo.sh로 근태 앱을 먼저 준비해 주세요.');
    await new Promise((resolve, reject) => execFile('open', [bundle, ...require('./demo-url').nativeDemoArgs(bundle, API_URL)], (error) => error ? reject(error) : resolve()));
    return { opened: true };
  }
  if (!DEMO_PAGES[id]) throw new Error('열 수 없는 업무 화면입니다.');
  await shell.openExternal(`${API_URL}/office-demo/${DEMO_PAGES[id]}?phew=1`);
  return { opened: true };
});

let win = null;
let current = null; // 실행 중인 스킬. 화면을 조작하므로 한 번에 하나만 돌린다.
let onRunFinished = () => {};
let pendingSend = Promise.resolve(); // 마지막 실행의 결과를 백엔드에 보내는 일. 자동 점검은 이것이 끝난 뒤에 앱을 닫는다

ipcMain.handle("api:info", () => api("/info"));
ipcMain.handle("config:get", () => ({ apiUrl: API_URL, nativeAutomation: process.platform === 'darwin' }));
ipcMain.handle("skills:list", () => ({ skills: runner.listSkills(), engines: runner.listEngines() }));

// ---- 설정 --------------------------------------------------------------------
// 고를 수 있는 모델은 Codex CLI 에게 묻는다. 한 번 물은 것을 앱이 켜져 있는 동안 쓴다.
let models = null;
function listModels() {
  models ??= new Promise((resolve) => {
    execFile(runner.findCodex(), ["debug", "models"], { maxBuffer: 16 * 1024 * 1024 }, (err, out) => {
      try {
        const listed = JSON.parse(out).models.filter((m) => m.visibility === "list").map((m) => ({ id: m.slug, label: m.display_name ?? m.slug }));
        resolve(listed);
      } catch {
        resolve([]); // 목록을 못 받으면 지금 쓰는 모델만 보인다
      }
    });
  });
  return models;
}

function applySettings() {
  const s = config.get();
  nativeTheme.themeSource = s.theme;
  win?.setAlwaysOnTop(s.alwaysOnTop);
}

ipcMain.handle("settings:get", async () => ({ settings: config.get(), engine: config.engine(), engines: runner.listEngines(), models: await listModels(), efforts: config.EFFORTS }));
ipcMain.handle("settings:set", (_event, patch) => {
  config.set(patch);
  applySettings();
  return { settings: config.get(), engine: config.engine() };
});

// 패널의 높이를 내용에 맞춘다. 화면보다 길어지면 화면 높이에서 멈추고 안에서 스크롤한다.
// 폭이 바뀔 때(작게 접을 때)는 오른쪽 가장자리를 그대로 둔다.
ipcMain.handle("window:fit", (_event, { width, height }) => {
  if (!win || win.isDestroyed()) return;
  const bounds = win.getBounds();
  const area = screen.getDisplayMatching(bounds).workArea;
  const w = Math.round(width ?? bounds.width);
  const h = Math.max(40, Math.min(Math.ceil(height), area.height - (bounds.y - area.y) - 8));
  if (w === bounds.width && h === bounds.height) return;
  win.setBounds({ x: bounds.x + bounds.width - w, y: bounds.y, width: w, height: h }, true);
});

// 실행 기록: 끝난 실행을 한 줄씩 남긴다. 홈의 "오늘" 숫자와 실행 기록 화면이 이것을 읽는다.
const runsFile = () => path.join(app.getPath("userData"), "runs.jsonl");
function readRuns(limit = 100) {
  try {
    return fs.readFileSync(runsFile(), "utf8").split("\n").filter(Boolean).slice(-limit).map((l) => JSON.parse(l)).reverse();
  } catch {
    return [];
  }
}
function keepRun(row) {
  fs.mkdirSync(path.dirname(runsFile()), { recursive: true });
  fs.appendFileSync(runsFile(), `${JSON.stringify(row)}\n`);
}
ipcMain.handle("runs:list", () => readRuns());
ipcMain.handle("skills:delete", (_event, id) => {
  if (current) throw new Error("스킬을 실행하는 중에는 지울 수 없습니다.");
  runner.deleteSkill(id);
  return {};
});

// 패널을 숨겼거나 다른 앱을 보고 있을 때는 끝난 것을 알림으로 알린다. 알림을 누르면 패널이 보인다.
function notify(title, body) {
  if (SMOKE || !Notification.isSupported() || (win?.isVisible() && win.isFocused())) return;
  const note = new Notification({ title, body, silent: true });
  note.on("click", () => win?.show());
  note.show();
}
// 메뉴 막대 아이콘 옆에 지금 하는 일을 적는다.
const trayNote = (text) => tray?.setTitle(text ? ` ${text}` : "");
ipcMain.handle("window:hide", () => win?.hide());

ipcMain.handle("skills:run", (_event, request) => {
  if (process.platform !== 'darwin') throw new Error('화면 자동 실행은 Mac 전용입니다. Windows에서는 스킬과 콕핏을 확인할 수 있습니다.');
  if (current) throw new Error("이미 실행 중인 스킬이 있습니다.");
  if (teaching?.recording) throw new Error("시연을 기록하는 중에는 실행할 수 없습니다.");
  // 화면에서 온 값은 모양부터 확인하고, 아래에 적은 세 값만 실행기에 넘긴다.
  const { id, engine, input } = request ?? {};
  if (typeof id !== "string" || (engine != null && typeof engine !== "string") || (input != null && typeof input !== "string")) {
    throw new Error("실행 요청의 모양이 올바르지 않습니다.");
  }
  const text = input ?? "";
  const send = (e) => win?.webContents.send("skills:event", e);
  // 엔진은 설정에서 정한다. 화면이 따로 넘기면(개발용) 그것을 쓴다.
  const run = runner.runSkill(id, { engine: engine || config.engine(), input: text, onEvent: send, pointer: pointer.forWeb() });
  pointer.start(); // 네이티브 앱을 조작하는 자리에 커서를 그린다 (pointer-overlay.js)
  const skill = runner.listSkills().find((s) => s.id === id);
  const title = skill?.name ?? id;
  trayNote("실행 중");
  const done = (summary) => {
    trayNote("");
    const verdict = summary.timedOut ? "시간 초과" : !summary.ok ? "중단" : /PM 판단 필요|PM에게 넘/.test(summary.report ?? "") ? "PM에게 넘김" : "처리 완료";
    notify(`${verdict} · ${title}`, `${Math.round((summary.elapsedMs ?? 0) / 1000)}초 · 조작 ${summary.steps ?? 0}번`);
    keepRun({ at: new Date().toISOString(), skill: id, title, input: text, ok: Boolean(summary.ok), timedOut: Boolean(summary.timedOut), steps: summary.steps ?? 0, elapsedMs: summary.elapsedMs ?? 0, report: summary.report ?? "" });
    send({ type: "done", ...summary });
    // 결과를 백엔드에 보낸다. PM 의 화면(콕핏의 "자동 처리")이 이 기록을 읽는다.
    // 보내는 것은 실행이 끝난 뒤의 일이라 다음 실행을 막지 않는다. 보냈는지는 실행 화면에 한 줄로 알린다.
    if (worthSending(summary)) {
      const record = runRecord(skill, summary, text);
      pendingSend = bridge.report(record).catch(() => sendRun(API_URL, record)).then((r) => send({ type: "sent", ...sentLine(r) }));
    }
  };
  current = run;
  run.done
    .then(done)
    .catch((err) => done({ ok: false, report: err.message, steps: 0, elapsedMs: 0 }))
    .finally(() => {
      current = null;
      pointer.stop();
      onRunFinished();
    });
  return { started: true };
});

ipcMain.handle("skills:cancel", () => {
  current?.cancel();
  return { cancelled: Boolean(current) };
});

// ---- 가르치기 ------------------------------------------------------------------
// 한 번에 하나만 가르친다. 순서: 시연 기록(teach:start → teach:stop) → 초안(teach:draft) → 답 반영(teach:revise) → 저장(teach:save).
// 기록과 초안은 작업 폴더에 파일로도 남긴다 (무엇에서 무엇이 나왔는지 나중에 볼 수 있게).
//   PHEWGO_TEACH_RECORD=<시연 기록.json> 을 주면 기록기를 띄우지 않고 그 파일의 동작을 쓴다 (개발용, 기록기 권한이 없을 때).
const TEACH_RECORD = process.env.PHEWGO_TEACH_RECORD;
let teaching = null; // { dir, record, draft, final, recording }

const sendTeach = (e) => win?.webContents.send("teach:event", e);
const keep = (name, value) => fs.writeFileSync(path.join(teaching.dir, name), `${JSON.stringify(value, null, 2)}\n`);
// 화면에 보여 줄 만큼만 넘긴다.
const draftView = ({ draft, run }) => ({
  name: draft.name,
  title: draft.title,
  grade: draft.grade,
  input: draft.input,
  open: draft.open,
  summary: draft.summary_ko,
  questions: draft.questions,
  steps: draft.steps.length,
  seconds: Math.round(run.elapsedMs / 1000),
});

// 대본으로 시연하기: 사람 대신 대역(demonstrate.js)이 대본대로 화면을 누르고, 기록기는 평소처럼 그것을 적는다.
// 예행연습과 반복 확인에 쓴다. 실제 마우스가 움직이므로 도는 동안 컴퓨터를 만지지 않는다.
ipcMain.handle("teach:scripts", () => stand.listScripts().map((s) => ({ id: s.id, goal: s.goal, varies: s.varies ?? "", request: s.request ?? "", steps: s.steps.length })));

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function demonstrateScript(session, script, rawFile) {
  try {
    // 기록기가 붙잡기 시작한 뒤에 누른다. 권한이 없어 기록기가 바로 끝났으면 누르지 않는다.
    for (let i = 0; i < 50 && session.recording && !(fs.existsSync(rawFile) && /"kind":"start"/.test(fs.readFileSync(rawFile, "utf8"))); i += 1) await pause(100);
    if (!session.recording || !/"trusted":true/.test(fs.readFileSync(rawFile, "utf8"))) return;
    await pause(1200); // 시작할 때 앞에 있는 화면을 읽을 시간
    const { stopped } = await stand.demonstrate(script.steps, { onStep: (text) => sendTeach({ type: "demo", text }), shouldStop: () => session.stopRequested });
    if (!stopped) await pause(1500); // 마지막 동작 뒤의 화면을 읽을 시간
  } catch (e) {
    session.demoError = `대본대로 해 보이다 멈췄습니다: ${e.message}`;
  } finally {
    session.recording?.stop();
  }
}

let teachStarting = false; // 시작을 준비하는 동안 또 누른 것을 막는다
ipcMain.handle("teach:start", async (_event, { goal, varies, request, script }) => {
  if (process.platform !== 'darwin') throw new Error('시연 기록은 Mac 전용입니다. Mac의 스킬 앱에서 가르치기를 시작해 주세요.');
  if (current) throw new Error("스킬을 실행하는 중에는 가르칠 수 없습니다.");
  if (teaching?.recording || teachStarting) throw new Error("이미 기록 중입니다.");
  const scripted = typeof script === "string" && script ? stand.listScripts().find((s) => s.id === script) : null;
  if (script && !scripted) throw new Error("대본을 찾지 못했습니다.");
  const head = {
    goal: String(goal ?? "").trim(),
    ...(String(varies ?? "").trim() ? { varies: String(varies).trim() } : {}),
    ...(String(request ?? "").trim() ? { example_request: String(request).trim() } : {}),
  };
  if (!head.goal) throw new Error("무슨 일인지 한 줄 적어 주세요.");
  const session = { dir: fs.mkdtempSync(path.join(os.tmpdir(), "phewgo-teach-session-")), record: null, draft: null, final: null, recording: null };
  teaching = session;
  const recorded = ({ apps, moments, notes = [] }) => {
    trayNote("");
    session.record = { ...head, apps, moments };
    keep("record.json", session.record);
    sendTeach({
      type: "recorded",
      notes,
      apps: apps.map((a) => a.app),
      moments: moments.filter((m) => m.action).map((m) => ({ app: m.app, action: m.action })),
    });
  };
  if (TEACH_RECORD) {
    const saved = JSON.parse(fs.readFileSync(TEACH_RECORD, "utf8"));
    setTimeout(() => recorded({ apps: saved.apps, moments: saved.moments, notes: ["기록기를 띄우지 않고 저장된 기록을 불러왔습니다."] }), 300);
    return { started: true };
  }
  if (scripted) {
    // 지난번에 넣은 값이 입력란에 남아 있으면 비운다. 남아 있으면 같은 값을 넣는 동작이 기록되지 않는다.
    teachStarting = true;
    await stand.prepare(scripted.steps).catch(() => {});
    teachStarting = false;
  }
  const rawFile = path.join(session.dir, "raw.jsonl");
  const recording = recorder.startRecording(rawFile);
  session.recording = recording;
  trayNote("기록 중");
  recording.done
    .then((rows) => (session.demoError ? sendTeach({ type: "error", message: session.demoError }) : recorded(recorder.toRecord(rows))))
    .then(() => trayNote(""))
    .catch((err) => {
      trayNote("");
      sendTeach({ type: "error", message: err.message });
    })
    .finally(() => (session.recording = null));
  if (scripted) demonstrateScript(session, scripted, rawFile);
  return { started: true };
});

ipcMain.handle("teach:stop", () => {
  if (teaching) teaching.stopRequested = true; // 대본으로 해 보이는 중이면 다음 단계를 누르지 않는다
  teaching?.recording?.stop();
  return {};
});

ipcMain.handle("teach:draft", async () => {
  if (!teaching?.record) throw new Error("시연 기록이 없습니다.");
  const result = await teach.draftSkill(teaching.record);
  teaching.draft = result.draft;
  teaching.final = null;
  keep("draft.json", result.draft);
  notify("스킬 초안이 준비됐어요", `${result.draft.title} · 질문 ${result.draft.questions.length}개`);
  return draftView(result);
});

ipcMain.handle("teach:revise", async (_event, { answers, note }) => {
  if (!teaching?.draft) throw new Error("초안이 없습니다.");
  // 한 번 반영한 뒤 더 고칠 때는 반영한 것 위에서 고친다.
  const result = await teach.reviseSkill(teaching.record, teaching.final ?? teaching.draft, answers ?? {}, note ?? "");
  teaching.final = result.draft;
  keep("final.json", result.draft);
  return draftView(result);
});

ipcMain.handle("teach:save", (_event, { name, overwrite }) => {
  if (!teaching?.draft) throw new Error("저장할 초안이 없습니다.");
  return teach.saveSkill(teaching.final ?? teaching.draft, { name, overwrite: Boolean(overwrite) });
});

async function smoke() {
  try {
    const info = await api("/info");
    console.log(`smoke ok (api: ${API_URL}, team: ${info.team})`);
    if (SMOKE_SKILL) {
      const finished = new Promise((resolve) => (onRunFinished = resolve));
      // 사람이 하듯 누른다: 홈의 스킬 줄 → 그 스킬 → 입력란을 채우고 실행.
      const clicked = await win.webContents.executeJavaScript(
        `(async () => {
          const until = async (find) => { for (let i = 0; i < 40; i += 1) { const node = find(); if (node) return node; await new Promise((r) => setTimeout(r, 50)); } return null; };
          (await until(() => document.getElementById('nav-skills')))?.click();
          const row = await until(() => document.querySelector('[data-skill=${JSON.stringify(SMOKE_SKILL)}]'));
          if (!row) return 'no-button';
          row.click();
          const run = await until(() => document.getElementById('skill-run'));
          const input = ${JSON.stringify(SMOKE_INPUT)};
          if (input) {
            const field = document.getElementById('skill-input');
            if (!field) return 'no-field';
            field.value = input;
          }
          run.click();
          return 'ok';
        })()`,
      );
      if (clicked === "no-button") throw new Error(`화면에 스킬이 없습니다: ${SMOKE_SKILL}`);
      if (clicked === "no-field") throw new Error(`입력란이 없는 스킬입니다: ${SMOKE_SKILL}`);
      await finished;
      await pendingSend;
      await new Promise((r) => setTimeout(r, 300)); // 마지막 이벤트가 화면에 그려질 시간
      console.log(await win.webContents.executeJavaScript("document.getElementById('view').innerText"));
    }
  } catch (e) {
    console.error(`smoke failed (api: ${API_URL}): ${e.message}`);
    process.exitCode = 1;
  }
  app.quit();
}

// 패널: 메뉴 막대 아래 오른쪽에 붙는 작은 창이다. 에이전트가 다른 앱을 조작하는 동안에도 진행을 볼 수 있게 늘 위에 둔다.
// 메뉴 막대의 아이콘을 누르면 숨기거나 다시 보인다.
const PANEL = { width: 380, height: 520 }; // 높이는 뜬 뒤에 내용에 맞춘다 (window:fit)
let tray = null;

function createWindow() {
  const area = screen.getPrimaryDisplay().workArea;
  win = new BrowserWindow({
    ...PANEL,
    x: area.x + area.width - PANEL.width - 12,
    y: area.y + 8,
    resizable: false,
    frame: false,
    alwaysOnTop: config.get().alwaysOnTop,
    fullscreenable: false,
    show: !SMOKE,
    // 뒤가 비치게 한다. 창 자체를 투명하게 하고, 바탕색은 CSS 가 설정의 투명도만큼 덜 칠한다.
    // macOS 의 흐림 효과(vibrancy)는 쓰지 않는다. 뒤를 뭉개고 회색을 덧칠해서, 투명도를 올려도 뒤의 창이 보이지 않고 색만 회색으로 바뀌었다.
    transparent: true,
    backgroundColor: "#00000000",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.webContents.on('did-finish-load', () => { if (pendingLink) { win.show(); win.focus(); win.webContents.send('desktop:navigate', pendingLink); pendingLink = null; } });
  win.loadFile(path.join(__dirname, "index.html"));
  if (SMOKE) win.webContents.once("did-finish-load", () => setTimeout(smoke, 500));
}

function createTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, "../assets/trayTemplate.png"));
  if (icon.isEmpty()) return; // 아이콘 파일이 없으면 메뉴 막대 아이콘 없이 돈다
  icon.setTemplateImage(true);
  tray = new Tray(icon);
  tray.setToolTip("Phew, Go! 에이전트");
  tray.on("click", () => (win?.isVisible() ? win.hide() : win?.show()));
  tray.on("right-click", () => tray.popUpContextMenu(Menu.buildFromTemplate([{ label: "패널 보기", click: () => win?.show() }, { label: "콕핏 열기", click: openCockpit }, { type: "separator" }, { label: "끝내기", role: "quit" }])));
}

app.whenReady().then(() => {
  if (!primaryInstance) return;
  config.load(path.join(app.getPath("userData"), "settings.json"));
  nativeTheme.themeSource = config.get().theme;
  pointer.clear();
  pointer.listen(); // 웹 페이지의 조작 자리를 받을 준비
  // An unpackaged Windows Electron executable also needs the app's source path.
  // Otherwise the browser opens a bare Electron process instead of this app.
  if (process.platform === 'win32' && !app.isPackaged)
    app.setAsDefaultProtocolClient('phewgo', process.execPath, [path.resolve(__dirname, '..'), '--']);
  else app.setAsDefaultProtocolClient('phewgo');
  createWindow();
  if (!SMOKE) createTray();
});
app.on("activate", () => win?.show()); // Dock 아이콘을 누르면 숨긴 패널을 다시 보인다
app.on("window-all-closed", () => app.quit());
// 끝내기 전에 돌던 실행을 멈추고, 이어 쓰던 브라우저 탭을 닫는다. 닫는 동안 종료를 한 번 미룬다.
let closing = false;
app.on("before-quit", (event) => {
  current?.cancel();
  teaching?.recording?.stop();
  pointer.stop();
  if (closing) return;
  closing = true;
  event.preventDefault();
  runner
    .shutdown()
    .catch(() => {})
    .finally(() => app.quit());
});
