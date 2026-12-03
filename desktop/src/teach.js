// 가르치기: 한 번 해 보인 기록(시연 기록)에서 스킬 초안과 되물을 질문을 만들고,
// 답을 반영해 skills/<name>/SKILL.md 로 내보낸다.
// 입력과 출력의 모양은 docs/etc-functions/F05-skill-draft.md 를 따른다. 모델은 실행기와 같이 Codex CLI 로 부른다.
//
// 시연 기록:
//   { goal, varies?, example_request?, apps: [{ app, url?, path? }], moments: [{ at, app, window, action, seen?, said? }] }
//   - goal, varies: 시연 전에 가르치는 사람이 적는 한두 줄 (무슨 일인지, 매번 무엇이 달라지는지)
//   - action: 기록기가 입력에서 뽑은 것 (누른 것, 고른 것, 적은 글). 화면만 본 순간에는 null 이다
//   - seen: 그 동작 뒤에 창에 새로 보인 글. said: 그때 한 말 (선택. 말 없이 해 보여도 된다)
//   - apps 의 path 는 설치되지 않은 앱 번들의 경로다 (desktop/ 기준 또는 절대 경로)
// 기록기의 날것을 이 모양으로 묶는 일은 record.js 가 한다.
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const runner = require("./runner");
const { findCodex, SKILLS_DIR } = runner;
const config = require("./config");

const PROMPTS = path.join(__dirname, "../prompts");
const SCHEMA = path.join(__dirname, "teach-schema.json");
const TIMEOUT_MS = runner.msFromEnv("PHEWGO_TEACH_TIMEOUT_MS", 5 * 60 * 1000);

// 시연에 나오지 않은 경우 중 이 셋은 항상 확인한다. 모델이 묻지 않으면 기본 질문을 더한다.
const BASE_QUESTIONS = {
  not_found: { question: "찾는 대상이 화면에 없으면 어떻게 할까요?", why: "시연에서는 바로 찾았어요." },
  odd_value: { question: "읽은 값이 비어 있거나 화면끼리 서로 다르면 어떻게 할까요?", why: "시연에서는 값이 모두 맞았어요." },
  conflict: { question: "다른 일정이나 다른 사람의 일과 부딪히면 어떻게 할까요?", why: "시연에서는 부딪히는 일이 없었어요." },
};

const SUMMARY_FILE = "SUMMARY.ko.md";
const read = (name) => runner.readText(path.join(PROMPTS, name)).trim();

// Codex 를 도구 없이 한 번 부르고, 정해 둔 틀(JSON Schema)에 맞는 답을 받는다.
function ask(prompt) {
  const runDir = fs.mkdtempSync(path.join(os.tmpdir(), "phewgo-teach-"));
  const lastFile = path.join(runDir, "last.txt");
  fs.writeFileSync(path.join(runDir, "prompt.md"), prompt);
  // 초안은 로컬 모델로 쓰지 않는다. Local AI Mode 는 스킬을 실행할 때만 적용된다.
  const { model, fast, teachEffort } = config.get();
  const args = [
    "exec", "--json", "-s", "read-only", "--skip-git-repo-check", "-C", runDir,
    "-m", model, ...(fast ? ["-c", 'service_tier="ultrafast"'] : []),
    "-c", `model_reasoning_effort=${JSON.stringify(teachEffort)}`,
    "--output-schema", SCHEMA,
    "-o", lastFile,
    "-",
  ];
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const child = spawn(findCodex(), args, { stdio: ["pipe", "pipe", "pipe"] });
    // 시간이 지나면 멈춘다. SIGTERM 으로 끝나지 않으면 SIGKILL 까지 보낸다 (runner.terminator).
    const stop = runner.terminator(child);
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      stop();
    }, TIMEOUT_MS);
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err = (err + d).slice(-2000)));
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(new Error(`Codex CLI 를 실행하지 못했습니다: ${e.message}`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      fs.writeFileSync(path.join(runDir, "events.jsonl"), out);
      if (timedOut) return reject(new Error(`시간 안에 초안을 받지 못해 멈췄습니다 (제한 ${Math.round(TIMEOUT_MS / 1000)}초) · 로그 ${runDir}`));
      const usage = out
        .split("\n")
        .map((l) => {
          try {
            return JSON.parse(l);
          } catch {
            return null;
          }
        })
        .find((e) => e?.type === "turn.completed")?.usage ?? null;
      let data;
      try {
        data = JSON.parse(fs.readFileSync(lastFile, "utf8"));
      } catch {
        return reject(new Error(`초안을 받지 못했습니다 (종료 코드 ${code}): ${err.trim().split("\n").slice(-3).join(" ")} · 로그 ${runDir}`));
      }
      resolve({ data, usage, elapsedMs: Date.now() - startedAt, logDir: runDir });
    });
    child.stdin.on("error", () => {}); // Codex 가 글을 다 읽기 전에 끝나도 여기서 죽지 않는다
    child.stdin.end(prompt);
  });
}

function checkRecord(record) {
  if (!record || !Array.isArray(record.moments) || !record.moments.some((m) => m.action)) {
    throw new Error("시연 기록에 동작이 하나도 없습니다.");
  }
  if (!String(record.goal ?? "").trim() && !String(record.example_request ?? "").trim()) {
    throw new Error("시연 기록에는 goal(무슨 일인지)이나 example_request(시연에 쓴 요청) 중 하나가 있어야 합니다.");
  }
  if (!Array.isArray(record.apps) || !record.apps.length) throw new Error("시연 기록의 apps 에 쓴 앱이 하나 이상 있어야 합니다.");
  // apps 는 스킬의 open 줄이 되어 실행 전에 호스트가 그대로 연다. 모델을 부르기 전에 실행기와 같은 기준으로 검사한다.
  // ; 와 | 는 open 줄에서 항목과 주소를 나누는 글자라, 값 안에 있으면 열 대상이 하나 더 생기거나 주소가 잘린다.
  const values = record.apps.flatMap((a) => [a?.app, a?.path ?? "", a?.url ?? ""]);
  if (values.some((v) => typeof v !== "string" || /[;|"\r\n]/.test(v)) || record.apps.some((a) => !a.app.trim())) {
    throw new Error('시연 기록의 apps 항목은 app(이름), path, url 을 글로 적어야 하고, 그 안에 ; | " 와 줄바꿈을 쓸 수 없습니다.');
  }
  runner.checkOpen(runner.parseOpen(openLine(record.apps)));
}

// 모델이 정하지 않는 값은 여기서 채운다: 권한 등급(단계의 effect 에서 계산)과 실행 전에 열 앱(기록의 apps).
// 등급은 제안값이다. 최종 등급은 PM 이 정한다.
function proposeGrade(steps) {
  const effects = new Set(steps.map((s) => s.effect));
  if (effects.has("record")) return "되돌릴 수 있는 변경";
  if (effects.has("send")) return "사실 확인 답장";
  return "조회";
}

// 설치하지 않은 앱은 번들 경로로 적는다. desktop/ 아래에 있으면 그 기준의 상대 경로로 줄인다 (스킬 파일을 다른 컴퓨터에서도 쓰게).
function openLine(apps) {
  const desktop = path.resolve(__dirname, "..");
  const bundle = (p) => (path.isAbsolute(p) && p.startsWith(`${desktop}${path.sep}`) ? path.relative(desktop, p) : p);
  return apps.map((a) => (a.path ? bundle(a.path) : a.url ? `${a.app} | ${a.url}` : a.app)).join("; ");
}

function finish(draft, record) {
  return { ...draft, grade: proposeGrade(draft.steps), open: openLine(record.apps) };
}

// 모델에게 넘길 글. 기록, 초안, 답은 자료라서 구획 태그로 감싸고, 그 안의 구획 태그는 무력화한다 (runner.section).
// 기록에 적힌 글이나 답에 </record> 같은 태그가 있어도 구획을 닫거나 새로 열지 못한다.
function draftPrompt(record) {
  return [read("teach.md"), runner.section("record", JSON.stringify(record, null, 2)), read("teach-draft.md")].join("\n\n");
}

// note: 가르치는 사람이 요약을 읽고 자유롭게 적은 고칠 점. 없으면 구획을 넣지 않는다.
function revisePrompt(record, body, qa, note = "") {
  return [
    read("teach.md"),
    runner.section("record", JSON.stringify(record, null, 2)),
    runner.section("draft", JSON.stringify(body, null, 2)),
    runner.section("answers", JSON.stringify(qa, null, 2)),
    ...(note ? [runner.section("note", note)] : []),
    read("teach-revise.md"),
  ].join("\n\n");
}

async function draftSkill(record) {
  checkRecord(record);
  const { data, ...run } = await ask(draftPrompt(record));
  // 항상 확인할 세 가지 중 모델이 묻지 않은 것을 더한다.
  const questions = [...data.questions];
  for (const [topic, q] of Object.entries(BASE_QUESTIONS)) {
    if (!questions.some((x) => x.topic === topic)) questions.push({ id: `q${questions.length + 1}`, topic, ...q, added: true });
  }
  return { draft: finish({ ...data, questions }, record), run };
}

// 질문마다 답을 붙인다. 질문 id 는 모델이 지은 것이라, 답 객체에 직접 적힌 글만 답으로 본다
// (id 가 constructor 여도 객체에 원래 있는 것을 답으로 읽지 않는다).
function pairAnswers(questions, answers) {
  if (!answers || typeof answers !== "object") throw new Error('답은 { "q1": "답" } 모양이어야 합니다.');
  const answerOf = (id) => (Object.hasOwn(answers, id) && typeof answers[id] === "string" ? answers[id].trim() : "");
  return questions.map((q) => ({ id: q.id, topic: q.topic, question: q.question, answer: answerOf(q.id) || null }));
}

// answers: { q1: "답", q2: "답" }. 답이 없는 질문은 건너뛴 것으로 넘긴다.
// note: 요약을 읽고 가르치는 사람이 자유롭게 적은 고칠 점 (없어도 된다).
async function reviseSkill(record, draft, answers = {}, note = "") {
  checkRecord(record);
  const { grade, open, questions, ...body } = draft;
  const qa = pairAnswers(questions, answers);
  const fix = typeof note === "string" ? note.trim() : "";
  const { data, ...run } = await ask(revisePrompt(record, body, qa, fix));
  return { draft: { ...finish(data, record), answered: qa, note: fix || undefined }, run };
}

const oneLine = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const slug = (s) =>
  oneLine(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);

// 스킬 파일의 글. 형식은 실행기(runner.js)의 parseSkill 이 읽는 것과 같다.
function skillMarkdown(draft, name = slug(draft.name)) {
  const bullets = (items) => items.map((x) => `- ${oneLine(x)}`);
  const numbered = (items) => items.map((x, i) => `${i + 1}. ${oneLine(x)}`);
  const section = (heading, lines) => (lines.length ? ["", `## ${heading}`, ...lines] : []);
  const head = [
    "---",
    `name: ${name}`,
    `description: ${oneLine(draft.description)}`,
    "metadata:",
    `  title: ${oneLine(draft.title)}`,
    `  grade: ${draft.grade}`,
    ...(oneLine(draft.input) ? [`  input: ${oneLine(draft.input)}`] : []),
    `  open: ${JSON.stringify(draft.open)}`,
    "  source: demonstration",
    "---",
  ];
  const body = [
    `# Skill: ${oneLine(draft.heading)}`,
    "",
    oneLine(draft.purpose),
    ...section("Allowed scope", bullets(draft.allowed)),
    ...section("Environment", bullets(draft.environment)),
    ...section("Steps", numbered(draft.steps.map((s) => s.text))),
    ...section("Decision", bullets(draft.decision)),
    ...draft.sections.flatMap((s) => section(oneLine(s.heading), bullets(s.items))),
    ...section("Stop", bullets(draft.stop_when)),
    ...section("Report", numbered(draft.report)),
  ];
  return `${[...head, ...body].join("\n")}\n`;
}

// skills/<name>/SKILL.md 로 저장한다. 같은 이름이 있으면 덮어쓰지 않는다 (overwrite 로만 덮어쓴다).
// 이름은 slug 를 거쳐 영문 소문자, 숫자, 하이픈만 남으므로 스킬 폴더 밖을 가리킬 수 없다.
function saveSkill(draft, { name, overwrite = false } = {}) {
  const id = slug(name ?? draft.name);
  if (!id) throw new Error("스킬 이름이 비어 있습니다.");
  // 덮어쓸 스킬은 사람이 이름으로 고른다. 모델이 지은 이름으로 있던 스킬을 덮어쓰지 않는다.
  if (overwrite && !name) throw new Error("덮어쓰려면 스킬 이름을 직접 지정하세요.");
  // 예전 형식(skills/<id>.md)으로 있는 스킬도 같은 이름으로 본다.
  if (runner.skillFile(id) && !overwrite) throw new Error(`같은 이름의 스킬이 이미 있습니다: ${id}`);
  // 초안 파일은 손으로 고칠 수 있고 모델이 쓴 글이 들어 있다. 저장하기 전에 등급을 확인하고,
  // 쓸 글을 실행기가 읽는 그대로 다시 읽어 실행 전에 열 대상을 검사한다.
  runner.checkGrade(draft.grade);
  const text = skillMarkdown(draft, id);
  runner.checkOpen(runner.parseSkillText(text, id).open);
  const dir = path.join(SKILLS_DIR, id);
  const file = path.join(dir, "SKILL.md");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, text, { flag: overwrite ? "w" : "wx" });
  // 가르친 사람이 확인한 한국어 요약도 옆에 둔다. 앱이 "이 스킬이 하는 일"로 보여 준다. 에이전트에게는 넘기지 않는다.
  const summary = Array.isArray(draft.summary_ko) ? draft.summary_ko : [];
  fs.writeFileSync(path.join(dir, SUMMARY_FILE), `${summary.map((line) => `- ${oneLine(line)}`).join("\n")}\n`);
  return { id, file };
}

module.exports = { draftSkill, reviseSkill, checkRecord, draftPrompt, revisePrompt, pairAnswers, skillMarkdown, saveSkill, proposeGrade };
