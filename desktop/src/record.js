// 기록기(desktop/recorder)가 적은 날것을 시연 기록(teach.js 의 입력)의 moments 와 apps 로 묶는다.
// 기록기는 누른 자리의 요소와 그 조상들을 그대로 적는다. 무엇을 "눌렀다"고 볼지는 여기서 정한다.
const { execFile } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const DESKTOP_DIR = path.resolve(__dirname, "..");
const RECORDER_APP = path.join(DESKTOP_DIR, "recorder/build/Phew, Go! 기록기.app");
// 시연을 시작하고 끝내느라 건드리는 앱. 여기서 한 일은 시연이 아니다.
const HOST_APPS = new Set(["Phew, Go!", "Electron", "Claude", "Terminal", "터미널", "iTerm2"]);
// 앱을 바꾸는 데 쓰는 것. 여기서 누른 것은 적지 않는다.
const SWITCHER_APPS = new Set(["Dock", "Spotlight", "제어 센터", "Control Center", "알림 센터", "Notification Center", "SystemUIServer"]);
// 누르면 무슨 일이 일어나는 요소. 다른 앱에서 넘어오며 이런 것을 눌렀으면 창만 앞으로 가져온 것이 아니다.
const PRESSABLE = new Set(["AXButton", "AXLink", "AXRadioButton", "AXCheckBox", "AXMenuItem", "AXMenuButton", "AXMenuBarItem", "AXTab", "AXPopUpButton", "AXComboBox"]);
// 한 순간에 붙이는 화면 글의 줄 수. 처음 본 화면은 조금 더 준다.
const SEEN_LINES = 30;
const SEEN_LINES_FIRST = 45;

const ROLE_WORDS = {
  AXButton: "button",
  AXLink: "link",
  AXRadioButton: "radio",
  AXCheckBox: "checkbox",
  AXMenuItem: "menu item",
  AXMenuButton: "menu button",
  AXMenuBarItem: "menu",
  AXTab: "tab",
  AXRow: "row",
  AXCell: "cell",
  AXPopUpButton: "dropdown",
  AXComboBox: "dropdown",
};
const TEXT_ROLES = new Set(["AXTextField", "AXTextArea", "AXComboBox", "AXSearchField"]);
// 누른 뒤 값이 바뀌는 것. 값이 바뀌면 누르기 대신 "고르기" 한 줄로 적는다.
const CHANGE_ROLES = new Set(["AXPopUpButton", "AXComboBox", "AXMenuButton"]);
// 고르기에 걸리는 시간. 이 안에 같은 요소의 값이 바뀌면 그 누르기는 고르기의 일부다.
const SELECT_WINDOW_SEC = 30;

const quote = (s) => JSON.stringify(String(s ?? ""));

// 브라우저는 창 제목 끝에 자기 이름을 붙인다. 떼고 페이지 제목만 남긴다.
function windowTitle(row) {
  const title = String(row.window ?? "").trim();
  return title.replace(/ [-–—] (Google Chrome|Chrome|Microsoft Edge|Safari|Whale)( [-–—] .*)?$/, "") || null;
}

// 누른 자리에서 위로 올라가며 처음 만나는 "누르는 것"을 고른다. 없으면 이름이 있는 가장 가까운 요소다.
function clickTarget(chain = []) {
  const actionable = chain.find((el) => el.role in ROLE_WORDS || TEXT_ROLES.has(el.role));
  // 표 안에서 누른 것은 칸보다 줄이 뜻을 가진다.
  if (actionable?.role === "AXCell") return chain.find((el) => el.role === "AXRow" && el.name) ?? actionable;
  if (actionable) return actionable;
  // 누를 수 있는 것이 없으면 이름이 있는 가장 가까운 요소다. 페이지나 창 자체에 닿으면 빈 곳을 누른 것이다.
  const named = chain.find((el) => el.name);
  return named && !["AXWebArea", "AXScrollArea", "AXWindow"].includes(named.role) ? named : null;
}

// 화면의 한 항목 [종류, 이름, 값] 을 한 줄로 적는다.
function screenLine([kind, name, value]) {
  if (kind === "text") return name;
  if (kind === "heading") return `# ${name}`;
  if (kind === "row") return `| ${name}`;
  if (kind === "radio" || kind === "checkbox") return `[${kind}] ${name}${value === "1" ? " (선택됨)" : ""}`;
  return `[${kind}] ${name}${value !== undefined ? ` = ${value}` : ""}`;
}

function readRaw(file) {
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

/**
 * 날것 → { apps, moments }. moments 의 said 는 비워 둔다 (말 설명은 선택이고, 있으면 전사에서 온다).
 * seen 은 그 동작 뒤에 앞 창에 새로 보인 글이다. 같은 앱의 바로 앞 화면에 이미 있던 줄은 뺀다.
 * 반환값의 notes 에는 권한이 없었다는 것처럼 사람이 알아야 할 것을 적는다.
 */
function toRecord(rows) {
  const notes = [];
  const start = rows.find((r) => r.kind === "start");
  if (start && start.trusted === false) notes.push("기록기에 손쉬운 사용 권한이 없어 아무것도 적지 못했습니다.");
  if (start?.tap === "monitor") notes.push("입력을 붙잡지 못해 누른 뒤의 화면을 읽었을 수 있습니다.");

  // 앱을 바꾸느라 누른 것(Dock 따위)과 시작하고 끝내느라 건드린 앱은 시연이 아니다.
  // 다만 "방금 다른 앱에 있었다"는 것은 알아야 해서, 지우기 전에 줄마다 바로 앞 입력의 앱을 적어 둔다.
  let previousApp = null;
  for (const r of rows) {
    if (!["click", "text", "change", "key"].includes(r.kind)) continue;
    r.cameFrom = previousApp;
    previousApp = r.app ?? null;
  }
  rows = rows.filter((r) => !HOST_APPS.has(r.app) && !SWITCHER_APPS.has(r.app));
  const used = new Set(rows.filter((r) => ["click", "text", "change", "key"].includes(r.kind)).map((r) => r.app));

  const moments = [];
  const apps = new Map(); // 앱 이름 → { app, url?, path? }
  const lastScreen = new Map(); // 앱 이름 → 바로 앞 화면의 줄들
  const add = (row, action) => {
    moments.push({ at: row.t, app: row.app ?? null, window: windowTitle(row), action, said: null });
    if (!row.app) return;
    const known = apps.get(row.app) ?? { app: row.app };
    // 처음 본 주소가 시작 주소다. 설치하지 않은 앱은 번들 경로를 남긴다.
    if (!known.url && row.url) known.url = row.url;
    // desktop/ 아래의 앱은 그 기준의 상대 경로로 적는다 (기록을 다른 컴퓨터에서도 쓰게).
    if (!known.path && row.app_path && !row.app_path.startsWith("/Applications/") && !row.app_path.startsWith("/System/")) {
      // 번들 경로는 desktop/ 안에 있는 앱만 적는다 (실행기가 그 밖의 경로는 열지 않는다, runner.checkOpen).
      // 다른 곳에 깔린 앱은 이름만 남기고, 실행할 때 이름으로 연다.
      if (row.app_path.startsWith(`${DESKTOP_DIR}${path.sep}`)) known.path = path.relative(DESKTOP_DIR, row.app_path).split(path.sep).join("/");
    }
    apps.set(row.app, known);
  };
  // 그 뒤 몇 초 안의 화면에서, 값이 value 인 선택 상자의 이름을 찾는다.
  const dropdownShowing = (i, value) => {
    for (const r of rows.slice(i + 1)) {
      if (r.t - rows[i].t > 6) break;
      const hit = r.kind === "screen" && (r.items ?? []).find(([kind, , v]) => kind === "dropdown" && v === value);
      if (hit) return hit[1];
    }
    return null;
  };

  rows.forEach((row, i) => {
    if (row.kind === "click") {
      if (row.miss) return notes.push(`${row.t}초의 누르기는 요소를 읽지 못했습니다.`);
      const target = clickTarget(row.chain);
      if (!target) return;
      // 입력란을 누른 것은 적지 않는다. 그 입력란에 적은 글이 따로 온다.
      if (TEXT_ROLES.has(target.role) && target.role !== "AXComboBox") return;
      // 다른 앱에서 넘어오며 아무 데나 누른 것은 창을 앞으로 가져온 것이다. 누를 수 있는 것을 눌렀을 때만 적는다.
      if (row.cameFrom !== row.app && !PRESSABLE.has(target.role)) return;
      const changes = rows.slice(i + 1).filter((r) => r.kind === "change" && r.t - row.t < SELECT_WINDOW_SEC);
      // 선택 상자를 눌렀고 곧 그 값이 바뀌면 "고르기"만 남긴다.
      if (CHANGE_ROLES.has(target.role) && changes.some((c) => c.target?.name === target.name)) return;
      if (target.role === "AXMenuItem") {
        // 펼친 목록의 항목. 값이 바뀐 것이 따로 적혔으면 그쪽에 맡긴다.
        if (changes.some((c) => c.value === target.name)) return;
        // 선택 상자를 정확히 누르지 않고 펼쳤으면 값이 바뀐 것이 안 적힌다. 뒤의 화면에서 그 값을 가진 선택 상자를 찾는다.
        const dropdown = dropdownShowing(i, target.name);
        return add(row, dropdown ? `select ${quote(dropdown)} = ${quote(target.name)}` : `click menu item ${quote(target.name)}`);
      }
      const word = ROLE_WORDS[target.role];
      add(row, `click ${word ? `${word} ` : ""}${quote(target.name ?? target.value ?? "")}`.trim());
    } else if (row.kind === "text") {
      add(row, `type ${quote(row.target?.name)} = ${quote(row.value)}`);
    } else if (row.kind === "change") {
      const role = row.target?.role;
      if (role === "AXCheckBox") add(row, `${row.value === "1" ? "check" : "uncheck"} ${quote(row.target?.name)}`);
      else if (role === "AXRadioButton") return; // 누르기로 이미 적었다
      else add(row, `select ${quote(row.target?.name)} = ${quote(row.value)}`);
    } else if (row.kind === "screen") {
      if (!used.has(row.app)) return;
      const lines = [...new Set((row.items ?? []).map(screenLine).filter(Boolean))];
      const before = lastScreen.get(row.app);
      lastScreen.set(row.app, new Set(lines));
      const fresh = before ? lines.filter((l) => !before.has(l)) : lines;
      const last = moments[moments.length - 1];
      const title = windowTitle(row);
      // 바로 앞 동작이 같은 앱에서 한 것이면 그 결과로 붙인다. 창 제목이 바뀌었으면 그것도 적는다.
      if (last && last.app === row.app && last.action && !last.seen) {
        if (title && title !== last.window) last.window_after = title;
        if (!fresh.length) return;
      } else if (!fresh.length) {
        return;
      }
      const limit = before ? SEEN_LINES : SEEN_LINES_FIRST;
      const seen = fresh.slice(0, limit);
      if (fresh.length > limit) seen.push(`(그 밖에 ${fresh.length - limit}줄)`);
      if (last && last.app === row.app && last.action && !last.seen) {
        last.seen = seen;
        // 선택 단추의 글자를 누르면 단추가 아니라 그 묶음이 눌린 것으로 읽힌다. 새로 선택된 단추가 하나면 그것을 누른 것이다.
        const picked = fresh.filter((l) => /^\[radio\] .* \(선택됨\)$/.test(l));
        if (picked.length === 1 && /^click "/.test(last.action)) last.action = `click radio ${quote(picked[0].replace(/^\[radio\] | \(선택됨\)$/g, ""))}`;
      }
      else moments.push({ at: row.t, app: row.app, window: title, action: null, said: null, seen }); // 앱만 바꿔서 본 화면
    } else if (row.kind === "key") {
      // 칸을 옮기는 Tab 과, 펼친 목록에서 고르느라 누른 키는 뺀다.
      if (row.key === "Tab") return;
      const selecting = rows.slice(i + 1).find((r) => r.kind === "change" && r.t - row.t < 2);
      if (selecting) return;
      // 입력란에서 Return 을 눌렀으면 그 칸과 그때의 값을 함께 적는다. 값이 미리 들어 있었으면 적은 글로는 안 잡힌다.
      const field = row.target?.name ? ` in ${quote(row.target.name)}${row.target.value ? ` (value ${quote(row.target.value)})` : ""}` : "";
      add(row, `press ${row.key}${field}`);
    }
  });

  return { apps: [...apps.values()], moments, notes };
}

/**
 * 기록기를 띄워 시연을 기록한다. 사람이 메뉴 막대의 "기록 끝내기"를 누르거나 stop() 을 부르면 끝난다.
 * done 은 기록기가 적은 날것을 돌려준다.
 */
function startRecording(outFile, { pollMs = 400 } = {}) {
  if (!fs.existsSync(RECORDER_APP)) throw new Error(`기록기가 없습니다. 먼저 desktop/recorder/build.sh 로 빌드하세요 (${RECORDER_APP})`);
  fs.rmSync(outFile, { force: true });
  const done = new Promise((resolve, reject) => {
    // open 으로 띄워야 손쉬운 사용 권한이 기록기 자신에게 매인다.
    execFile("open", ["-n", RECORDER_APP, "--args", "--out", outFile], (err) => {
      if (err) return reject(new Error(`기록기를 띄우지 못했습니다: ${err.message.trim()}`));
      const timer = setInterval(() => {
        if (!fs.existsSync(outFile)) return;
        const text = fs.readFileSync(outFile, "utf8");
        if (!/"kind":"stop"/.test(text)) return;
        clearInterval(timer);
        const rows = text.split("\n").filter(Boolean).map((l) => JSON.parse(l));
        if (rows.find((r) => r.kind === "start")?.trusted === false) {
          return reject(
            new Error('기록기에 손쉬운 사용 권한이 없습니다. 시스템 설정 > 개인정보 보호 및 보안 > 손쉬운 사용에서 "Phew, Go! 기록기"를 켜세요. 다시 빌드했다면 껐다 켜야 합니다.')
          );
        }
        resolve(rows);
      }, pollMs);
    });
  });
  return { done, stop: () => fs.writeFileSync(`${outFile}.stop`, "") };
}

module.exports = { readRaw, toRecord, startRecording };

if (require.main === module) {
  // node desktop/src/record.js <기록기가 적은 파일>
  const { apps, moments, notes } = toRecord(readRaw(process.argv[2]));
  for (const a of apps) console.log(`앱: ${a.app}${a.url ? ` | ${a.url}` : ""}${a.path ? ` | ${a.path}` : ""}`);
  for (const m of moments) console.log(`${String(m.at).padStart(7)}  [${m.app} | ${m.window}]  ${m.action}`);
  for (const n of notes) console.log(`주의: ${n}`);
}
