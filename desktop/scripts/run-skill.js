// 앱 창 없이 스킬 하나를 돌려 보는 개발용 스크립트. 실제로 화면을 조작한다.
//   node desktop/scripts/run-skill.js <스킬 id> ["입력 문장"]
const path = require("node:path");
try {
  process.loadEnvFile(path.join(__dirname, "../.env"));
} catch {
  /* .env 가 없으면 기본값으로 돈다 */
}
const runner = require("../src/runner");
const { runRecord, worthSending, sendRun, sentLine } = require("../src/report-run");

const [id, input = ""] = process.argv.slice(2);
if (!id) {
  console.error(`스킬 id 가 필요합니다. 등록된 스킬: ${runner.listSkills().map((s) => s.id).join(", ")}`);
  process.exit(2);
}

const run = runner.runSkill(id, {
  engine: process.env.PHEWGO_ENGINE || undefined, // 없으면 실행기의 기본 엔진
  input,
  onEvent: (e) => {
    if (e.type === "prepare") console.log(`· ${e.text}`);
    else if (e.type === "step" && e.phase === "end") console.log(`${e.ok ? "✓" : "✗"} ${e.n}. ${e.text}${e.detail ? ` — ${e.detail}` : ""}`);
    else if (e.type === "message") console.log(`\n${e.text}\n`);
  },
});
process.on("SIGINT", () => run.cancel());

run.done
  .then(async (s) => {
    console.log(`\n=== ${s.ok ? "끝" : s.timedOut ? "시간 초과" : "중단"} · ${Math.round(s.elapsedMs / 1000)}초 · 조작 ${s.steps}번 · 토큰 ${JSON.stringify(s.usage)}`);
    if (s.timedOut) console.log(s.report); // 화면 상태를 확인하라는 안내
    console.log(`로그: ${s.logDir}`);
    // PHEWGO_API_URL 을 줬으면 결과를 그 백엔드에 보낸다 (PM 의 화면에 뜬다). 주지 않았으면 이 스크립트는 바깥을 부르지 않는다.
    if (process.env.PHEWGO_API_URL && worthSending(s)) {
      const skill = runner.listSkills().find((x) => x.id === s.skill);
      console.log(sentLine(await sendRun(process.env.PHEWGO_API_URL.replace(new RegExp("/$"), ""), runRecord(skill, s, input))).text);
    }
    // PHEWGO_KEEP_TAB=1 이면 결과를 볼 수 있게 브라우저 탭을 닫지 않고 끝낸다.
    if (!process.env.PHEWGO_KEEP_TAB) await runner.shutdown();
    process.exit(s.ok ? 0 : 1);
  })
  .catch(async (e) => {
    console.error(`실패: ${e.message}`);
    await runner.shutdown().catch(() => {});
    process.exit(1);
  });
