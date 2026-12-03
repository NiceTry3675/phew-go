// 저장소에 있는 진짜 스킬과 프롬프트가 이 컴퓨터의 체크아웃(줄 끝이 CRLF 일 수 있다)에서도 제대로 읽히는지 본다.
const { DESKTOP } = require("./helpers");
const assert = require("node:assert").strict; // equal, deepEqual 이 엄격하게 비교한다
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const runner = require("../src/runner");

const REAL_SKILLS = path.join(DESKTOP, "skills");
const PROMPTS = path.join(DESKTOP, "prompts");
const skillFiles = fs
  .readdirSync(REAL_SKILLS)
  .map((name) => path.join(REAL_SKILLS, name, "SKILL.md"))
  .filter((file) => fs.existsSync(file));

test("저장소의 스킬은 모두 머리말이 읽히고 검사를 통과한다", () => {
  // 공개용 복사본에는 대회 때 쓴 스킬 파일이 없다
  for (const file of skillFiles) {
    const skill = runner.parseSkill(file);
    assert.equal(skill.id, path.basename(path.dirname(file)));
    assert.ok(runner.GRADES.includes(skill.grade), `${skill.id}: 등급 "${skill.grade}"`);
    assert.notEqual(skill.name, skill.id, `${skill.id}: title 을 읽지 못했다`);
    assert.ok(skill.description.length > 20, skill.id);
    assert.ok(skill.open.length >= 1, `${skill.id}: open 을 읽지 못했다`);
    assert.ok(skill.body.startsWith("# Skill:"), `${skill.id}: 머리말이 본문에 섞였다`);
    assert.ok(!skill.body.includes("\r"), skill.id);
    assert.doesNotThrow(() => runner.checkSkill(skill), skill.id);
    for (const target of skill.open.filter((t) => t.path)) assert.ok(target.path.startsWith(DESKTOP + path.sep), target.path);
  }
});

test("저장소의 스킬 본문에는 구획 태그가 없어 무력화해도 글이 바뀌지 않는다", () => {
  for (const file of skillFiles) {
    const { body, id } = runner.parseSkill(file);
    assert.equal(runner.neutralize(body), body, id);
  }
});

test("머리말(base.md)의 등급 정의와 코드의 등급 목록이 같다", () => {
  const base = runner.readText(path.join(PROMPTS, "base.md"));
  assert.ok(!base.includes("\r"));
  assert.ok(base.includes("{{grade}}"));
  const defined = [...base.matchAll(/^- \*\*(.+?)\*\* \(/gm)].map((m) => m[1]);
  assert.deepEqual(defined, runner.GRADES);
});

test("프롬프트 파일은 줄 끝과 상관없이 \\r 없이 읽힌다", () => {
  const files = fs.readdirSync(PROMPTS).filter((f) => f.endsWith(".md"));
  assert.ok(files.length >= 7);
  for (const f of files) assert.ok(!runner.readText(path.join(PROMPTS, f)).includes("\r"), f);
});

test(".gitattributes 가 스킬과 프롬프트를 LF 로 내려받게 한다", () => {
  const rules = runner.readText(path.join(DESKTOP, ".gitattributes")).split("\n").filter((l) => l && !l.startsWith("#"));
  assert.ok(rules.includes("skills/**/*.md text eol=lf"));
  assert.ok(rules.includes("prompts/**/*.md text eol=lf"));
});
