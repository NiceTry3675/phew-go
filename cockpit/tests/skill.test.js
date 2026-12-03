import { importRecord, desktopSkill } from '../src/skilldraft.js';
import { act, state, live, visibleAbsences } from '../src/store.js';
import { skillView } from '../src/views/skillmake.js';
import { graphHTML } from '../src/views/graphview.js';
import { allCards, cardsView } from '../src/views/cards.js';
import { loginView } from '../src/views/auth.js';
import { handoverView } from '../src/views/handover.js';
import { replySmart } from '../src/copilot.js';
import { ai } from '../src/adapter.js';
import { messages } from '../src/data.js';
const rows = [];
const check = async (id, name, fn) => { try { await fn(); rows.push({ id, name, ok: true, info: '' }); } catch (e) { rows.push({ id, name, ok: false, info: e.message }); } };
const ok = (v, m) => { if (!v) throw new Error(m); };
const sample = { goal: '고객 요청 확인', apps: [{ app: 'Google Chrome', url: 'http://127.0.0.1:8781/office-demo/portal.html' }, { app: '근태', path: 'demo-apps/attendance/build/스칼라 근태.app' }], moments: [{ action: '조회 누르기', app: 'Google Chrome', window: '업무 포털' }, { action: null }] };
await check('13.1', '앱 기록과 답변을 읽어 실행기 형식으로 내보낸다', () => {
  const draft = importRecord(sample, { q1: '찾지 못하면 멈춘다' }), doc = desktopSkill(draft, 'test-skill');
  ok(draft.steps.length === 1 && draft.decision.includes('찾지 못하면'), '동작과 답변');
  ok(draft.open.includes('; demo-apps/attendance/build/스칼라 근태.app') && !draft.open.includes('근태 |'), '네이티브 앱 경로');
  for (const title of ['Allowed scope', 'Environment', 'Steps', 'Decision', 'Stop', 'Report']) ok(doc.includes(`## ${title}`), title);
});
await check('13.2', '빈 기록과 잘못된 앱 대상은 받지 않는다', () => {
  for (const data of [{ moments: [] }, { ...sample, apps: [{ app: 'Chrome; 다른 앱' }] }]) {
    let caught = false; try { importRecord(data); } catch { caught = true; } ok(caught, '잘못된 기록 수락');
  }
});
await check('13.3', '스킬 저장은 선택한 카드에만 붙고 다른 계정은 고칠 수 없다', () => {
  act.persona('taeoh'); act.reset(); const c = live().cards[0]; ok(c, '시연 카드');
  ok(act.attachSkill({ id: 'test-skill', name: '테스트', steps: ['조회'] }, c.id), '스킬 붙이기'); ok(c.skill.id === 'test-skill' && c.skill.name === '테스트', '카드 스킬');
  act.persona('haram'); ok(!act.attachSkill({ id: 'other' }, c.id, 'ab-taeoh'), '다른 사람의 카드');
});
await check('13.4', '사원 그래프에는 소속 프로젝트만 있고 PM은 담당 프로젝트가 보인다', () => {
  act.persona('taeoh'); const me = graphHTML(allCards(), '2026-11-29'); ok(me.includes('data-n="p:pharma"') && !me.includes('data-n="p:portal"'), '사원 범위');
  act.persona('sunghun'); const pm = graphHTML(allCards(), '2026-11-29'); ok(pm.includes('data-n="p:pharma"') && pm.includes('data-n="p:portal"'), 'PM 범위');
});
await check('13.5', '박민준 변동이 먼저이고 짧은 변동의 조건은 켜져 있다', () => {
  act.persona('sunghun'); act.reset(); ok(visibleAbsences()[0].owner === 'minjun' && state.absenceId === 'ab-minjun', state.absenceId);
  ok(live().conditions.length && live().conditions.every((c) => c.on), '조건 켜짐');
});
await check('13.6', '로그인 목록과 사원 이동 경로를 정리한다', () => {
  ok(!loginView().includes('data-id="haram"'), '숨긴 로그인 계정');
  act.persona('taeoh'); act.go('leave'); ok(state.view === 'mine', '자동 처리 경로'); act.go('prep', 'route'); ok(state.tab === 'cards', '받을 사람 경로');
});
await check('13.7', '스킬 편집 화면은 한 주 단추와 앱 기록 입력을 갖는다', () => {
  act.persona('taeoh'); const html = skillView(); ok(html.includes('skill-files') && html.includes('skill-save') && html.includes('SKILL.md'), '실제 기능');
  ok((html.match(/data-variant="primary"/g) || []).length === 1, '주 단추');
});
await check('13.8', '자료가 입력란보다 먼저 나오고 시연 깃 파일은 내용을 가진다', () => {
  act.persona('taeoh'); act.go('prep', 'collect'); const html = handoverView(); ok(html.indexOf('srcgrps') < html.indexOf('class="composer"'), '자료 순서');
  ok(html.includes('실제 저장소 파일'), '실제 파일 목록');
  for (const id of ['phGitThreshold', 'phGitBatch', 'phGitParser', 'phIssueStat']) ok(messages[id].files.every((f) => f.path && f.lines && f.text), id);
});
await check('13.9', '규칙 답은 즉시 나오고 모델이 없으면 기존 답을 유지한다', () => {
  ai.mode = 'stand-in'; const result = replySmart('지금 누가 뭐 해요?'); ok(!result.then && result.by === 'rule', '규칙 즉시 응답');
});
await check('13.10', '모델 실패 시 기존 답으로 돌아온다', async () => {
  const original = window.fetch; ai.mode = 'remote'; window.fetch = async () => { throw new Error('offline'); };
  try { const result = await replySmart('저널별 파싱 운영에 대해 설명해 주세요'); ok(result.text && result.by === 'rule', '대체 응답'); }
  finally { window.fetch = original; ai.mode = 'stand-in'; }
});
document.getElementById('out').textContent = JSON.stringify(rows);
document.title = rows.every((r) => r.ok) ? 'PASS' : 'FAIL';
