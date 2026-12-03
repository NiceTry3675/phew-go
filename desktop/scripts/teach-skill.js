// 시연에서 스킬을 만드는 개발용 스크립트.
//   node desktop/scripts/teach-skill.js record <작업 폴더> --goal "무슨 일인지" [--varies "매번 달라지는 것"] [--request "시연에 쓸 요청"]
//       기록기를 띄운다. 해 보인 뒤 메뉴 막대의 "● 기록 중" > "기록 끝내기"를 누르면 record.json 이 생긴다
//   node desktop/scripts/teach-skill.js draft  <작업 폴더 | 시연 기록.json> [작업 폴더]   → 초안과 질문 (draft.json, SKILL.draft.md)
//   node desktop/scripts/teach-skill.js revise <작업 폴더> [답.json] [--note "고칠 점"]   → 답을 반영한 스킬 (final.json, SKILL.final.md)
//   node desktop/scripts/teach-skill.js save   <작업 폴더> [--name 스킬-이름] [--overwrite] → desktop/skills/<이름>/SKILL.md
// 답.json 은 { "q1": "답", "q2": "답" } 모양이다. record 만 화면 입력을 지켜본다. 나머지는 화면을 건드리지 않는다.
// --overwrite 는 --name 을 함께 적을 때만 된다. 모델이 지은 이름으로 있던 스킬을 덮어쓰지 않게 한다.
const fs = require("node:fs");
const path = require("node:path");
try {
  process.loadEnvFile(path.join(__dirname, "../.env"));
} catch {
  /* .env 가 없으면 기본값으로 돈다 */
}
const teach = require("../src/teach");
const recorder = require("../src/record");

// 값을 받는 옵션과 받지 않는 옵션을 나눠 읽는다.
const VALUE_OPTIONS = new Set(["--goal", "--varies", "--request", "--note", "--name"]);
const [cmd, ...rest] = process.argv.slice(2);
const opts = {};
const args = [];
for (let i = 0; i < rest.length; i += 1) {
  if (VALUE_OPTIONS.has(rest[i])) opts[rest[i].slice(2)] = rest[++i] ?? "";
  else if (rest[i].startsWith("--")) opts[rest[i].slice(2)] = true;
  else args.push(rest[i]);
}
const json = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const put = (f, v) => fs.writeFileSync(f, typeof v === "string" ? v : `${JSON.stringify(v, null, 2)}\n`);

function show({ draft, run }) {
  console.log(`\n[${draft.title}] 등급 제안: ${draft.grade} · 입력: ${draft.input || "없음"}`);
  console.log("\n이렇게 이해했어요:");
  for (const line of draft.summary_ko) console.log(`  - ${line}`);
  if (draft.questions.length) {
    console.log("\n물어볼 것:");
    for (const q of draft.questions) console.log(`  ${q.id} (${q.topic}${q.added ? ", 기본 질문" : ""}) ${q.question}\n      ↳ ${q.why}`);
  }
  console.log(`\n=== ${Math.round(run.elapsedMs / 1000)}초 · 토큰 ${JSON.stringify(run.usage)}\n로그: ${run.logDir}`);
}

async function main() {
  if (cmd === "record" && args.length === 1) {
    const [dir] = args;
    if (!opts.goal && !opts.request) throw new Error("--goal(무슨 일인지)이나 --request(시연에 쓸 요청)를 주세요.");
    fs.mkdirSync(dir, { recursive: true });
    const raw = path.join(dir, "raw.jsonl");
    console.log('기록을 시작합니다. 평소처럼 해 보인 뒤 메뉴 막대의 "● 기록 중" > "기록 끝내기"를 누르세요.');
    const rows = await recorder.startRecording(raw).done;
    const { apps, moments, notes } = recorder.toRecord(rows);
    const record = {
      ...(opts.goal ? { goal: opts.goal } : {}),
      ...(opts.varies ? { varies: opts.varies } : {}),
      ...(opts.request ? { example_request: opts.request } : {}),
      apps,
      moments,
    };
    put(path.join(dir, "record.json"), record);
    for (const m of moments) console.log(`${String(m.at).padStart(7)}  [${m.app} | ${m.window}]  ${m.action ?? "(화면만 봄)"}${m.seen ? `  · 새로 보인 글 ${m.seen.length}줄` : ""}`);
    for (const n of notes) console.log(`주의: ${n}`);
    console.log(`\n기록: ${path.join(dir, "record.json")} (동작 ${moments.filter((m) => m.action).length}개, 앱 ${apps.map((a) => a.app).join(", ")})`);
  } else if (cmd === "draft" && args.length >= 1) {
    // 폴더만 주면 그 안의 record.json 을 쓴다. 파일을 주면 둘째 인자의 폴더로 복사해 쓴다.
    const isDir = fs.statSync(args[0]).isDirectory();
    const dir = isDir ? args[0] : args[1];
    if (!dir) throw new Error("작업 폴더를 주세요.");
    const record = json(isDir ? path.join(dir, "record.json") : args[0]);
    fs.mkdirSync(dir, { recursive: true });
    put(path.join(dir, "record.json"), record);
    const result = await teach.draftSkill(record);
    put(path.join(dir, "draft.json"), result.draft);
    put(path.join(dir, "SKILL.draft.md"), teach.skillMarkdown(result.draft));
    show(result);
  } else if (cmd === "revise" && args.length >= 1) {
    const [dir, answersFile] = args;
    const answers = answersFile ? json(answersFile) : {};
    const result = await teach.reviseSkill(json(path.join(dir, "record.json")), json(path.join(dir, "draft.json")), answers, opts.note ?? "");
    put(path.join(dir, "final.json"), result.draft);
    put(path.join(dir, "SKILL.final.md"), teach.skillMarkdown(result.draft));
    show(result);
  } else if (cmd === "save" && args.length === 1) {
    const [dir] = args;
    const final = path.join(dir, "final.json");
    const saved = teach.saveSkill(json(fs.existsSync(final) ? final : path.join(dir, "draft.json")), { name: opts.name, overwrite: Boolean(opts.overwrite) });
    console.log(`저장: ${saved.file}`);
  } else {
    console.error("사용법은 이 파일 머리의 주석을 보세요.");
    process.exit(2);
  }
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(`실패: ${e.message}`);
    process.exit(1);
  });
