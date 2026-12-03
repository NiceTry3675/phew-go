// 가르치기를 손대지 않고 돌린다. 사람이 해 보이는 부분을 대역(src/demonstrate.js)이 대본대로 대신 누른다.
// 실제로 화면을 조작한다: 진짜 마우스 포인터가 움직이고 클릭이 들어간다. 도는 동안 컴퓨터를 만지지 않는다.
//
//   node desktop/scripts/demo-teach.js perform [대본.json]
//       화면에서 해 보이기만 한다. 앱의 가르치기 화면에서 "시연 시작"을 누른 뒤에 돌리면, 앱이 그것을 기록한다.
//       다 끝나면 앱에서 "기록 끝내기"를 누른다.
//   node desktop/scripts/demo-teach.js all [대본.json] [--run] [--dir <작업 폴더>]
//       기록기를 띄우고 → 해 보이고 → 기록을 끝내고 → 초안 → 대본의 "고칠 점" 반영 → 대본의 이름으로 저장한다.
//       --run 을 주면 저장한 스킬을 대본의 예행연습 요청으로 한 번 실행한다.
//       같은 이름의 스킬이 있으면 덮어쓴다 (대본을 여러 번 돌릴 수 있게).
//
// 대본을 주지 않으면 desktop/teach/demo/quick-check.json 을 쓴다. 대본의 모양은 그 파일과 src/demonstrate.js 머리에 있다.
// 먼저 띄워 둘 것: 가상 업무 화면 서버(8781 포트). 기록기와 HCU 에 macOS 권한이 있어야 한다.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
try {
  process.loadEnvFile(path.join(__dirname, "../.env"));
} catch {
  /* .env 가 없으면 기본값으로 돈다 */
}
const { demonstrate, prepare, checkSteps } = require("../src/demonstrate");
const recorder = require("../src/record");
const teach = require("../src/teach");
const runner = require("../src/runner");

const DEFAULT_SCRIPT = path.join(__dirname, "../teach/demo/quick-check.json");
const [cmd, ...rest] = process.argv.slice(2);
const flags = new Set(rest.filter((a) => a === "--run"));
const dirAt = rest.indexOf("--dir");
const workDir = dirAt >= 0 ? rest[dirAt + 1] : null;
const scriptFile = rest.find((a, i) => !a.startsWith("--") && i !== dirAt + 1) ?? DEFAULT_SCRIPT;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const put = (f, v) => fs.writeFileSync(f, typeof v === "string" ? v : `${JSON.stringify(v, null, 2)}\n`);
const stamp = (from) => `${((Date.now() - from) / 1000).toFixed(0)}초`;

// 기록기가 붙잡기 시작할 때까지 기다린다. 그 전에 누른 것은 적히지 않는다.
async function recorderReady(rawFile) {
  for (let i = 0; i < 50; i += 1) {
    if (fs.existsSync(rawFile) && /"kind":"start"/.test(fs.readFileSync(rawFile, "utf8"))) return;
    await sleep(100);
  }
  throw new Error("기록기가 시작하지 않았습니다 (5초).");
}

async function main() {
  if (!["perform", "all"].includes(cmd)) {
    console.error("사용법은 이 파일 머리의 주석을 보세요.");
    process.exit(2);
  }
  const script = JSON.parse(fs.readFileSync(scriptFile, "utf8"));
  checkSteps(script.steps);
  const say = (text) => console.log(`  · ${text}`);

  if (cmd === "perform") {
    console.log(`해 보이는 중 (${path.basename(scriptFile)}). 컴퓨터를 만지지 마세요.`);
    await prepare(script.steps);
    await demonstrate(script.steps, { onStep: say });
    console.log('끝났습니다. 앱에서 "기록 끝내기"를 누르세요.');
    return;
  }

  if (!script.name) throw new Error('대본에 저장할 스킬 이름("name")이 없습니다.');
  const dir = workDir ?? fs.mkdtempSync(path.join(os.tmpdir(), "phewgo-demo-teach-"));
  fs.mkdirSync(dir, { recursive: true });
  const started = Date.now();

  console.log(`1. 기록하며 해 보이는 중 (${path.basename(scriptFile)}). 컴퓨터를 만지지 마세요.`);
  const raw = path.join(dir, "raw.jsonl");
  await prepare(script.steps); // 지난번에 넣은 값이 남아 있으면 비운다. 남아 있으면 같은 값을 넣는 동작이 기록되지 않는다
  const recording = recorder.startRecording(raw);
  let rows;
  try {
    await recorderReady(raw);
    await sleep(1200); // 시작할 때 앞에 있는 화면을 읽을 시간
    await demonstrate(script.steps, { onStep: say });
    await sleep(1500);
  } finally {
    recording.stop(); // 해 보이다 실패해도 기록기는 끈다. 켜 둔 채 두면 메뉴 막대에 "기록 중"이 남는다
    rows = await recording.done;
  }
  const { apps, moments, notes } = recorder.toRecord(rows);
  const record = {
    ...(script.goal ? { goal: script.goal } : {}),
    ...(script.varies ? { varies: script.varies } : {}),
    ...(script.request ? { example_request: script.request } : {}),
    apps,
    moments,
  };
  put(path.join(dir, "record.json"), record);
  for (const m of moments) console.log(`     [${m.app}] ${m.action ?? "(화면만 봄)"}${m.seen ? ` · 새로 보인 글 ${m.seen.length}줄` : ""}`);
  for (const n of notes) console.log(`     주의: ${n}`);
  const actions = moments.filter((m) => m.action).length;
  console.log(`   동작 ${actions}개, 앱 ${apps.map((a) => a.app).join(", ")} (${stamp(started)})`);
  if (!actions) throw new Error("기록된 동작이 없습니다.");

  console.log("2. 초안 만드는 중");
  const t2 = Date.now();
  const first = await teach.draftSkill(record);
  put(path.join(dir, "draft.json"), first.draft);
  console.log(`   [${first.draft.title}] 등급 제안: ${first.draft.grade} · 질문 ${first.draft.questions.length}개 (${stamp(t2)})`);
  for (const line of first.draft.summary_ko) console.log(`     - ${line}`);
  for (const q of first.draft.questions) console.log(`     ? ${q.question}`);

  let final = first.draft;
  if (script.note) {
    console.log("3. 고칠 점 반영 중 (질문은 건너뜀)");
    const t3 = Date.now();
    final = (await teach.reviseSkill(record, first.draft, {}, script.note)).draft;
    put(path.join(dir, "final.json"), final);
    console.log(`   반영함 (${stamp(t3)})`);
  }

  const saved = teach.saveSkill(final, { name: script.name, overwrite: true });
  console.log(`4. 저장: ${saved.file}`);
  console.log(`   작업 폴더: ${dir} · 여기까지 ${stamp(started)}`);

  if (flags.has("--run")) {
    console.log(`5. 예행연습: ${script.try ?? "(입력 없음)"}`);
    const run = runner.runSkill(saved.id, {
      engine: process.env.PHEWGO_ENGINE || undefined,
      input: script.try ?? "",
      onEvent: (e) => {
        if (e.type === "step" && e.phase === "end") console.log(`   ${e.ok ? "✓" : "✗"} ${e.n}. ${e.text}`);
        else if (e.type === "message") console.log(`\n${e.text}\n`);
      },
    });
    const s = await run.done;
    console.log(`   ${s.ok ? "끝" : s.timedOut ? "시간 초과" : "중단"} · ${Math.round(s.elapsedMs / 1000)}초 · 조작 ${s.steps}번`);
    await runner.shutdown();
    if (!s.ok) process.exitCode = 1;
  }
}

main()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch(async (e) => {
    console.error(`실패: ${e.message}`);
    await runner.shutdown().catch(() => {});
    process.exit(1);
  });
