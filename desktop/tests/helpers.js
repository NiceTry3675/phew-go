// 시험 공통 준비. runner 는 불릴 때 환경변수를 읽으므로, 시험 파일은 이 파일을 가장 먼저 부른다.
// 스킬 폴더와 HCU 폴더를 임시 폴더로 돌린다. 진짜 skills/ 를 건드리지 않고, macOS 도구가 없는 컴퓨터에서도 돈다.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const DESKTOP = path.resolve(__dirname, "..");
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "phewgo-test-"));
const SKILLS = path.join(ROOT, "skills");
const HCU = path.join(ROOT, "hcu");
fs.mkdirSync(SKILLS);
fs.mkdirSync(path.join(HCU, "artifacts/macos"), { recursive: true });
fs.writeFileSync(path.join(HCU, "artifacts/macos/computer-use"), ""); // 실행기는 이 파일이 있는지만 본다
process.env.PHEWGO_SKILLS_DIR = SKILLS;
process.env.PHEWGO_HCU_DIR = HCU;
delete process.env.PHEWGO_RUN_TIMEOUT_MS;
process.on("exit", () => fs.rmSync(ROOT, { recursive: true, force: true }));

// 스킬 파일의 글 (줄 끝은 \n). meta 는 metadata 아래에 적을 값이고, 적힌 그대로 들어간다.
function skillText(meta = {}, body = "# Skill: test\n\nDo the thing once.") {
  const lines = Object.entries(meta).map(([k, v]) => `  ${k}: ${v}`);
  return ["---", "name: test", "description: A skill used by the tests.", "metadata:", ...lines, "---", body, ""].join("\n");
}

// skills/<id>/SKILL.md 로 쓴다. 글을 직접 주면 그대로 쓴다 (줄 끝을 바꿔 쓰는 시험).
function writeSkill(id, metaOrText = {}, body) {
  const text = typeof metaOrText === "string" ? metaOrText : skillText(metaOrText, body);
  fs.mkdirSync(path.join(SKILLS, id), { recursive: true });
  fs.writeFileSync(path.join(SKILLS, id, "SKILL.md"), text);
  return id;
}

// 글에 있는 구획 태그를 모두 찾는다. 대소문자와 사이 공백을 가리지 않는다.
const sectionTags = (text) => text.match(/<\s*\/?\s*(?:tool_guidance|skill|input|record|draft|answers|note)\b[^>]*>/gi) ?? [];

module.exports = { DESKTOP, ROOT, SKILLS, skillText, writeSkill, sectionTags };
