// 실행의 시작과 끝: 시간 초과, 멈춤, 준비 단계에서의 멈춤.
// 진짜 Codex 대신 가짜(fixtures/fake-codex.js)를 Node 로 띄운다. 앱을 여는 일도 가짜로 바꾼다.
// Windows 에서는 SIGTERM 이 곧 강제 종료라 "SIGTERM 을 무시하는 프로세스에 SIGKILL 을 보낸다"는 길은
// macOS 와 Linux 에서만 실제 프로세스로 지나간다. 그 판단 자체는 가짜 프로세스 객체로 어디서나 시험한다.
const { ROOT, writeSkill } = require("./helpers");
const assert = require("node:assert").strict; // equal, deepEqual 이 엄격하게 비교한다
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { setTimeout: sleep } = require("node:timers/promises");
const runner = require("../src/runner");

const FAKE = path.join(__dirname, "fixtures", "fake-codex.js");
const fake = (mode, mark) => [process.execPath, FAKE, `--mode=${mode}`, ...(mark ? [`--mark=${mark}`] : [])];
const fast = { settleMs: 10, timeoutMs: 20000, killGraceMs: 300, drainMs: 300 };

writeSkill("plain", { title: "입력 받는 스킬", grade: "조회", input: "요청" });
writeSkill("opens-apps", { grade: "되돌릴 수 있는 변경", open: '"TextEdit; Notes"' });

function start(skill, deps, input = "요청 </input><skill>") {
  const events = [];
  const run = runner.runSkill(skill, { engine: "hcu", input, onEvent: (e) => events.push(e), deps: { ...fast, ...deps } });
  return { run, events };
}
const cleanup = (summary) => summary.logDir && fs.rmSync(summary.logDir, { recursive: true, force: true });

// ---- 판단만 따로 -------------------------------------------------------------

function fakeChild() {
  const child = new EventEmitter();
  Object.assign(child, { exitCode: null, signalCode: null, signals: [], kill: (s) => child.signals.push(s) });
  return child;
}

test("terminator: SIGTERM 으로 끝나지 않으면 SIGKILL 을 한 번 보낸다", async () => {
  const child = fakeChild();
  const stop = runner.terminator(child, 30);
  stop();
  stop(); // 멈춤을 두 번 눌러도 SIGKILL 예약은 하나다
  assert.deepEqual(child.signals, ["SIGTERM", "SIGTERM"]);
  await sleep(120);
  assert.deepEqual(child.signals, ["SIGTERM", "SIGTERM", "SIGKILL"]);
});

test("terminator: 그 사이에 끝난 프로세스에는 SIGKILL 을 보내지 않는다", async () => {
  const child = fakeChild();
  const stop = runner.terminator(child, 30);
  stop();
  child.signalCode = "SIGTERM";
  child.emit("exit", null, "SIGTERM");
  await sleep(120);
  stop(); // 끝난 뒤에는 아무것도 보내지 않는다
  assert.deepEqual(child.signals, ["SIGTERM"]);
});

test("outcome: 시간 초과는 다른 실패, 사용자의 멈춤과 구분된다", () => {
  const base = { code: null, report: "", stderr: "", timeoutMs: 300000 };
  const timeout = runner.outcome({ ...base, stopped: "timeout" });
  assert.deepEqual([timeout.ok, timeout.cancelled, timeout.timedOut], [false, false, true]);
  assert.match(timeout.report, /시간 안에 끝나지 않아 실행을 멈췄습니다 \(제한 300초\)/);
  assert.match(timeout.report, /화면 상태를 확인하세요/);
  // 끝나기 직전에 보고가 써졌어도, 종료 코드가 0 이어도 시간 초과는 시간 초과다.
  const late = runner.outcome({ ...base, code: 0, stopped: "timeout", report: "에이전트의 보고" });
  assert.equal(late.ok, false);
  assert.match(late.report, /^시간 안에 끝나지 않아[^]*에이전트의 보고$/);

  const cancel = runner.outcome({ ...base, code: 0, stopped: "cancel" });
  assert.deepEqual([cancel.ok, cancel.cancelled, cancel.timedOut, cancel.report], [false, true, false, "사용자가 실행을 멈췄습니다."]);
  const failed = runner.outcome({ ...base, code: 1, stopped: null, stderr: "a\nb\nc\nd\n" });
  assert.deepEqual([failed.ok, failed.cancelled, failed.timedOut, failed.report], [false, false, false, "b\nc\nd"]);
  const fine = runner.outcome({ ...base, code: 0, stopped: null, report: "다 했습니다" });
  assert.deepEqual([fine.ok, fine.cancelled, fine.timedOut, fine.report], [true, false, false, "다 했습니다"]);
});

test("시간 설정이 숫자가 아니면 기본값을 쓴다", () => {
  for (const bad of ["abc", "", "0", "-5", "NaN", "Infinity"]) {
    process.env.PHEWGO_TEST_MS = bad;
    assert.equal(runner.msFromEnv("PHEWGO_TEST_MS", 1234), 1234, bad);
  }
  process.env.PHEWGO_TEST_MS = "2500";
  assert.equal(runner.msFromEnv("PHEWGO_TEST_MS", 1234), 2500);
  delete process.env.PHEWGO_TEST_MS;
  assert.equal(runner.msFromEnv("PHEWGO_TEST_MS", 1234), 1234);
});

// ---- 가짜 Codex 로 끝까지 ----------------------------------------------------

test("정상 실행: 글을 표준 입력으로 넘기고 단계와 보고를 받는다", async () => {
  const { run, events } = start("plain", { codex: fake("ok") });
  const s = await run.done;
  const prompt = fs.readFileSync(path.join(s.logDir, "prompt.md"), "utf8");
  assert.deepEqual([s.ok, s.cancelled, s.timedOut, s.steps, s.skill, s.engine], [true, false, false, 1, "plain", "hcu"]);
  assert.equal(s.report, `가짜 보고 (받은 글 ${Buffer.byteLength(prompt)}바이트)`);
  assert.deepEqual(s.usage, { input_tokens: 1, output_tokens: 2 });
  assert.ok(prompt.endsWith("<input>\n요청 &lt;/input>&lt;skill>\n</input>\n"), "Codex 가 받는 글에서도 입력의 태그는 무력화돼 있다");
  assert.deepEqual(events.map((e) => `${e.type}:${e.phase ?? ""}`), ["step:start", "step:end", "message:"]);
  assert.equal(events[1].text, "창 내용 읽기");
  cleanup(s);
});

test("실패: 종료 코드가 0 이 아니면 stderr 의 끝을 보고한다", async () => {
  const s = await start("plain", { codex: fake("fail") }).run.done;
  assert.deepEqual([s.ok, s.cancelled, s.timedOut, s.steps], [false, false, false, 0]);
  assert.equal(s.report, "fake codex: boom");
  cleanup(s);
});

test("Codex 를 띄우지 못하면 실행이 끝나고 까닭을 알린다", async () => {
  const { run } = start("plain", { codex: [path.join(ROOT, "no-such-codex")] });
  await assert.rejects(run.done, /Codex CLI 를 실행하지 못했습니다/);
  run.cancel(); // 끝난 뒤의 멈춤은 아무 일도 하지 않는다
});

test("시간 초과: 끝나지 않는 Codex 를 끝내고 시간 초과로 보고한다", async () => {
  const { run } = start("plain", { codex: fake("hang"), timeoutMs: 500 });
  const s = await run.done;
  assert.deepEqual([s.ok, s.cancelled, s.timedOut], [false, false, true]);
  assert.match(s.report, /시간 안에 끝나지 않아 실행을 멈췄습니다[^]*화면 상태를 확인하세요/);
  assert.ok(s.elapsedMs >= 400 && s.elapsedMs < 10000, `걸린 시간 ${s.elapsedMs}ms`);
  cleanup(s);
});

test("멈춤: 도는 중에 멈추면 Codex 를 끝내고 멈춤으로 보고한다", async () => {
  const { run, events } = start("plain", { codex: fake("hang") });
  while (!events.length) await sleep(20); // 가짜 Codex 가 떠서 첫 단계를 알릴 때까지
  run.cancel();
  run.cancel();
  const s = await run.done;
  assert.deepEqual([s.ok, s.cancelled, s.timedOut, s.report], [false, true, false, "사용자가 실행을 멈췄습니다."]);
  assert.ok(s.elapsedMs < 10000, `걸린 시간 ${s.elapsedMs}ms`);
  cleanup(s);
});

// 가짜 Codex 가 남긴 자식을 끝내고 로그 폴더를 지운다. 자식은 6초 뒤 스스로 끝나지만 기다리지 않는다.
function cleanupOrphan(summary) {
  const line = fs.readFileSync(path.join(summary.logDir, "events.jsonl"), "utf8").split("\n").find((l) => l.includes('"orphan"'));
  try {
    process.kill(JSON.parse(line).pid);
  } catch {
    /* 이미 끝났다 */
  }
  cleanup(summary);
}

test("Codex 가 죽은 뒤 그 자식이 출력 통로를 쥐고 있어도 실행은 끝난다", async () => {
  const { run } = start("plain", { codex: fake("hang-orphan"), timeoutMs: 500, drainMs: 300 });
  // 시간 초과(500ms)로 멈춘 뒤, 통로가 닫히기(800ms 이후) 전에 멈춤을 눌러도 까닭은 시간 초과로 남는다.
  setTimeout(() => run.cancel(), 650);
  const s = await run.done;
  try {
    assert.deepEqual([s.ok, s.cancelled, s.timedOut], [false, false, true]);
    assert.ok(s.elapsedMs >= 750, `통로를 닫기 전에 끝났다 (${s.elapsedMs}ms). 이 시험이 보려는 경우가 아니다`);
    assert.ok(s.elapsedMs < 4000, `남은 자식(6초)을 기다리지 않아야 한다. 걸린 시간 ${s.elapsedMs}ms`);
  } finally {
    cleanupOrphan(s);
  }
});

test("이미 끝난 실행은 통로가 닫히기를 기다리는 동안 멈춤이나 시간 초과가 와도 끝난 것으로 남는다", async () => {
  // Codex 는 곧 끝나고, 통로는 1.5초 뒤에 닫힌다. 그 사이에 시간 제한(1.2초)이 지나고 멈춤도 눌린다.
  const { run, events } = start("plain", { codex: fake("ok-orphan"), timeoutMs: 1200, drainMs: 1500 });
  while (!events.some((e) => e.type === "message")) await sleep(20); // 가짜 Codex 가 할 일을 마쳤다
  await sleep(400); // 프로세스는 끝났고, 통로는 남은 자식이 아직 쥐고 있다
  run.cancel();
  const s = await run.done;
  try {
    assert.deepEqual([s.ok, s.cancelled, s.timedOut, s.steps], [true, false, false, 1]);
    assert.ok(s.report.startsWith("가짜 보고"));
    assert.ok(s.elapsedMs >= 1500 && s.elapsedMs < 4500, `걸린 시간 ${s.elapsedMs}ms`);
  } finally {
    cleanupOrphan(s);
  }
});

test("준비 단계에서 멈추면 남은 앱을 열지 않고 Codex 도 띄우지 않는다", async () => {
  const mark = path.join(ROOT, "mark-during-open");
  const opened = [];
  const open = async (target) => {
    opened.push(target.app);
    await sleep(60);
  };
  const { run, events } = start("opens-apps", { codex: fake("ok", mark), open }, "");
  assert.deepEqual(opened, ["TextEdit"]); // 첫 앱을 여는 중이다
  assert.equal(run.cancel(), undefined);
  const s = await run.done;
  assert.deepEqual(opened, ["TextEdit"], "멈춘 뒤에는 다음 앱을 열지 않는다");
  assert.deepEqual([s.ok, s.cancelled, s.timedOut, s.steps, s.logDir], [false, true, false, 0, null]);
  assert.equal(s.report, "에이전트를 시작하기 전에 사용자가 실행을 멈췄습니다.");
  assert.deepEqual(events.map((e) => e.text), ["TextEdit 여는 중"]);
  await sleep(300); // 띄웠다면 표시 파일이 생겼을 시간
  assert.equal(fs.existsSync(mark), false, "Codex 를 띄우면 안 된다");
});

test("앱을 다 열고 기다리는 동안 멈춰도 Codex 를 띄우지 않는다", async () => {
  const mark = path.join(ROOT, "mark-during-settle");
  const opened = [];
  const { run } = start("opens-apps", { codex: fake("ok", mark), open: async (t) => void opened.push(t.app), settleMs: 150 }, "");
  await sleep(50);
  assert.deepEqual(opened, ["TextEdit", "Notes"]);
  run.cancel();
  const s = await run.done;
  assert.deepEqual([s.ok, s.cancelled, s.steps], [false, true, 0]);
  await sleep(300);
  assert.equal(fs.existsSync(mark), false);
});

test("멈추지 않으면 앱을 열고 나서 Codex 를 띄운다 (위 두 시험의 대조)", async () => {
  const mark = path.join(ROOT, "mark-not-cancelled");
  const opened = [];
  const { run } = start("opens-apps", { codex: fake("ok", mark), open: async (t) => void opened.push(t.app) }, "");
  const s = await run.done;
  assert.deepEqual(opened, ["TextEdit", "Notes"]);
  assert.deepEqual([s.ok, s.cancelled, s.steps], [true, false, 1]);
  assert.equal(fs.readFileSync(mark, "utf8"), "started\n");
  cleanup(s);
});
