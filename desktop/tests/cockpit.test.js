const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createBridge } = require('../src/cockpit');
const { resolveDemoUrl, nativeDemoArgs } = require('../src/demo-url');
const { parseLink } = require('../src/deeplink');
const runner = require('../src/runner');
const root = path.resolve(__dirname, '../..');

test('실제 기록과 답변에서 만든 스킬을 데스크톱 실행기가 읽는다', async () => {
  const { importRecord, desktopSkill } = await import(pathToFileURL(path.join(root, 'cockpit/src/skilldraft.js')).href);
  const record = JSON.parse(fs.readFileSync(path.join(root, 'desktop/teach/samples/recorded/record.json')));
  const answers = JSON.parse(fs.readFileSync(path.join(root, 'desktop/teach/samples/recorded/answers.json')));
  const draft = importRecord(record, answers), text = desktopSkill(draft, 'phew-test');
  const parsed = runner.parseSkillText(text, 'phew-test');
  assert.equal(parsed.source, 'demonstration');
  assert.ok(parsed.open.some((t) => t.app === 'Google Chrome' && t.url.includes('/office-demo/')));
  assert.ok(parsed.open.some((t) => t.path && t.path.endsWith('.app')));
  runner.checkSkill(parsed);
  assert.ok(text.includes(answers.q1));
  for (const grade of runner.GRADES) runner.checkSkill(runner.parseSkillText(desktopSkill({ ...draft, grade }, 'phew-test'), 'phew-test'));
});

test('콕핏 로그인 쿠키로 스킬을 가져오고 설치하며 키는 렌더러에 넘기지 않는다', async () => {
  const { desktopSkill } = await import(pathToFileURL(path.join(root, 'cockpit/src/skilldraft.js')).href);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'phew-skills-'));
  let markdown = desktopSkill({ title: '조회', steps: ['조회한다'], stop: '없으면 멈춘다' }, 'phew-test');
  const seen = [], bridge = createBridge({ apiUrl: 'https://demo.example', skillsDir: folder, cookies: { get: async () => [{ name: 'sid', value: 'test-session' }] }, fetchImpl: async (url, init) => {
    seen.push({ url, init }); return { ok: true, status: 200, json: async () => url.endsWith('/auth/me') ? { user: 'taeoh' } : { skills: [{ id: 'phew-test', title: '조회', version: 1, markdown }] } };
  } });
  try {
    const list = await bridge.list(); assert.equal(list.user, 'taeoh'); assert.equal('markdown' in list.skills[0], false);
    await bridge.install('phew-test'); assert.equal(fs.readFileSync(path.join(folder, 'phew-test/SKILL.md'), 'utf8'), markdown);
    assert.equal((await bridge.install('phew-test')).unchanged, true);
    markdown = markdown.replace('조회한다', '다시 조회한다');
    assert.equal((await bridge.install('phew-test')).updated, true);
    fs.appendFileSync(path.join(folder, 'phew-test/SKILL.md'), '\n직접 수정한 내용');
    markdown = markdown.replace('다시 조회한다', '담당자를 조회한다');
    await assert.rejects(bridge.install('phew-test'), /따로 수정/);
    assert.ok(fs.readFileSync(path.join(folder, 'phew-test/SKILL.md'), 'utf8').includes('직접 수정한 내용'));
    assert.ok(seen.every((s) => s.init.headers.Cookie === 'sid=test-session' && s.init.redirect === 'error'));
    await assert.rejects(bridge.install('../escape'));
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});

test('로그인이 없으면 설치하지 않고 실행 결과는 인증된 API로 보낸다', async () => {
  const bridge = createBridge({ apiUrl: 'http://127.0.0.1:8781', cookies: { get: async () => [] }, fetchImpl: async () => ({ status: 401, ok: false }) });
  await assert.rejects(bridge.list(), /로그인/);
  await assert.rejects(bridge.report({ skill: 'test' }), /로그인/);
  assert.throws(() => createBridge({ apiUrl: 'http://outside.example', cookies: {} }), /HTTPS/);
});

test('시연의 웹 화면과 실행기가 같은 서버를 연다', () => {
  assert.equal(resolveDemoUrl('http://127.0.0.1:8781/office-demo/portal.html?view=requests', 'https://demo.example'), 'https://demo.example/office-demo/portal.html?view=requests');
  assert.equal(resolveDemoUrl('https://other.example/path', 'https://demo.example'), 'https://other.example/path');
  assert.deepEqual(nativeDemoArgs('/demo/스칼라 근태.app', 'https://demo.example'), ['--args', '-server', 'https://demo.example']);
  assert.deepEqual(nativeDemoArgs('/demo/스칼라 근태.app'.normalize('NFD'), 'http://127.0.0.1:8781'), ['--args', '-server', 'http://127.0.0.1:8781']);
  assert.deepEqual(nativeDemoArgs('Google Chrome', 'https://demo.example'), []);
});

test('스킬 앱 링크는 화면만 열고 임의 실행과 서버 변경을 받지 않는다', () => {
  assert.equal(parseLink('phewgo://skills'), 'skills');
  assert.equal(parseLink('phewgo://teach'), 'teach');
  for (const link of ['https://skills', 'phewgo://run', 'phewgo://skills?server=https://other.example', 'phewgo://skills/../../run', 'phewgo://user:secret@skills', 'phewgo://skills#run']) assert.equal(parseLink(link), null);
});

test('기존 앱을 Sol 보통 추론으로 한 번 옮기고 화면 설정은 유지한다', () => {
  const config = require('../src/config');
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'phew-config-'));
  const file = path.join(folder, 'settings.json');
  try {
    fs.writeFileSync(file, JSON.stringify({ model: 'old-model', effort: 'medium', teachEffort: 'high', theme: 'dark', glass: 40, localMode: true }));
    config.load(file);
    assert.equal(config.get().model, 'gpt-6.2-sol');
    assert.equal(config.get().effort, 'medium');
    assert.equal(config.get().teachEffort, 'medium');
    assert.equal(config.engine(), 'web');
    assert.equal(config.get().theme, 'dark');
    assert.equal(config.get().glass, 40);
    config.set({ effort: 'high' });
    config.load(file);
    assert.equal(config.get().effort, 'high');
  } finally { config.load(path.join(folder, 'reset.json')); fs.rmSync(folder, { recursive: true, force: true }); }
});
