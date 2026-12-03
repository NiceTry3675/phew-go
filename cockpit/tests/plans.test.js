// 장기 변동(퇴사)의 대안 검사. tests/plans.html?pack=team 으로 열거나 `python tests/run.py 10.` 로 돌린다.
// 시나리오: 문헌 스크리닝을 맡은 문태오 님이 11월 30일(월)까지 일하고 퇴사한다. 카드는 일곱 장, 스킬은 열네 개. PM 박성훈 님이 처리와 받을 사람을 정한다. 오늘은 11월 27일(금)이다.
// 기대하는 값은 팀의 시연 시나리오(docs/scenario-employee-offboarding.md)에 적힌 것과 같다.
import { absences, accounts } from '../src/data.js';
import { state, act, live, plan, compared, flipped, canMake, amPm, ctx } from '../src/store.js';
import { triage, skillFacts, skillPace, hasPlans, comparePlans, flips, whatIf, tradeText, planLabel, AIMS } from '../src/staffing.js';
import { questions } from '../src/engine.js';
import { weekly, weeklyText } from '../src/views/report.js';
import { routeStep, setRouteSub } from '../src/views/routing.js';
import { handoverView } from '../src/views/handover.js';
import { setFold } from '../src/views/home.js';
import { myView } from '../src/views/mine.js';
import { homeView, statusView } from '../src/views/home.js';
import { allCards } from '../src/views/cards.js';
import * as copilot from '../src/copilot.js';

const results = [];
const test = async (id, name, fn) => {
  try { const info = await fn(); results.push({ id, name, ok: true, info: info ?? '' }); }
  catch (e) { results.push({ id, name, ok: false, info: String(e?.message || e) }); }
};
const eq = (a, b, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} 기대 ${JSON.stringify(b)}, 실제 ${JSON.stringify(a)}`); };
const ok = (v, m) => { if (!v) throw new Error(m); };

const A = absences.find((a) => a.id === 'ab-taeoh'), TODAY = '2026-11-27';
const fresh = () => { act.reset(); act.persona(A.pm); act.absence(A.id); };
const alt = (id) => compared(A.id).alts.find((a) => a.id === id);
const modes = (a) => Object.entries(a.modes).map(([k, v]) => `${k}:${v}`).join(' ');
const on = (id) => { if (!live(A.id).conditions.find((c) => c.id === id).on) act.condition(id); };

await test('10.1', '퇴사는 인력 대안을 견주는 변동이고, 넘길 카드는 일곱 장이다', () => {
  ok(A && hasPlans(A), '문태오 님의 퇴사에 인력 대안이 없다'); fresh();
  eq(live(A.id).cards.map((c) => c.id), ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'], '카드');
  eq(live(A.id).cards.map((c) => c.no), [1, 2, 3, 4, 5, 6, 7], '카드 번호');
  return `${A.kind}, ${live(A.id).cards.length}장`;
});

await test('10.2', '스킬은 열네 개이고, 답한 것만 옮긴 것으로 센다 (열한 개, 79%, 남은 예외 처리 셋)', () => {
  fresh(); const s = skillPace(A, live(A.id).cards, TODAY);
  eq([s.total, s.done, s.open.length, s.exceptions, s.pct], [14, 11, 3, 3, 79], '스킬');
  eq([s.spent, s.days, s.date, s.late], [15, 5, '2026-12-04', 4], '지금 속도로 끝나는 날'); // 평일 15일 동안 11개, 남은 3개는 평일 5일
  const raw = skillFacts(A.templates); eq([raw.total, raw.done, raw.exceptions], [14, 9, 3], '답하기 전');
  eq(A.templates.flatMap((c) => questions(c)).length, 5, '카드를 새로 만들면 남는 질문');
  return `${s.total}개 가운데 ${s.done}개, ${s.date}`;
});

await test('10.3', '업무 판단: 1번과 4번은 자동화, 2번 3번 7번은 인계, 5번과 6번은 종료를 제안한다', () => {
  fresh(); const c = Object.fromEntries(live(A.id).cards.map((x) => [x.id, x])), t = (id, o) => triage(c[id], o);
  eq(['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'].map((id) => t(id).mode), ['auto', 'hand', 'hand', 'auto', 'end', 'end', 'hand'], '제안');
  ok(t('a4').swing && !t('a1').swing, '조건에 따라 갈리는 카드는 4번 하나다');
  eq([t('a4', { quality: true }).mode, t('a4', { knows: true }).mode], ['hand', 'hand'], '4번은 품질을 먼저 보거나 받는 사람이 도메인을 알면 인계다');
  eq([t('a1', { quality: true }).mode, t('a5', { quality: true }).mode, t('a2', { knows: true }).mode], ['auto', 'end', 'hand'], '다른 카드는 조건에 흔들리지 않는다');
  eq([t('a2').facts.judge, t('a3').facts.judge, t('a4').facts.judge, t('a1').facts.judge], [3, 3, 1, 0], '판단할 곳');
  ok(t('a5').why.join(' ').includes('0번') && t('a2').why.join(' ').includes('3곳'), '근거는 센 값으로 적는다');
  return Object.values(c).map((x) => `${x.no}:${t(x.id).mode}`).join(' ');
});

await test('10.4', '처음에는 외부 투입을 추천한다: 자리 잡는 날은 평일 10일, 5일, 14일이고 내부 이동은 다른 프로젝트 일정을 민다', () => {
  fresh(); const c = compared(A.id);
  eq(c.alts.map((a) => a.id), ['hire', 'move', 'spread'], '대안'); eq(c.aim, 'steady', '먼저 볼 것');
  eq(c.alts.map((a) => a.settle), [10, 5, 14], '자리 잡는 날'); eq(c.alts.map((a) => a.date), ['2026-12-11', '2026-12-04', '2026-12-17'], '날짜');
  eq(c.alts.map((a) => a.broken.length), [0, 0, 0], '지키지 못한 조건'); eq(c.best, 'hire', '추천');
  eq(modes(alt('hire')), 'a1:auto a2:hand a3:hand a4:auto a5:end a6:end a7:hand', '플랜 A의 처리');
  eq(modes(alt('move')), 'a1:auto a2:hand a3:hand a4:hand a5:end a6:end a7:hand', '플랜 B의 처리');
  eq([alt('hire').cross.events.length, alt('move').cross.events.length, alt('spread').cross.events.length], [0, 2, 0], '다른 프로젝트에서 밀리는 일정');
  eq([alt('hire').hires, alt('move').hires, alt('spread').hires], [1, 0, 0], '추가 인력');
  const d = alt('hire').days.haram; eq([d.join, d.course, d.study, d.learn], [3, 3, 4, 32], '플랜 A의 날 수: 투입, 교육, 익히기');
  eq(Object.keys(alt('spread').days).sort(), ['jimin', 'sejin'], '분산은 두 사람이 나눠 받는다');
  eq(plan(A.id).routes, alt('hire').routes, '화면의 배정은 추천을 따른다');
  return `${c.alts.map((a) => `${a.tag} ${a.settle}일`).join(', ')}, 추천 ${c.best}, 까닭 ${c.why}`;
});

await test('10.5', '고객이 품질을 먼저 봐 달라고 하면 4번이 인계로 바뀌고 추천이 내부 이동으로 바뀐다', () => {
  fresh(); on('evq'); const c = compared(A.id);
  eq([c.aim, c.forced, c.best], ['quality', true, 'move'], '추천');
  eq(c.alts.map((a) => a.modes.a4), ['hand', 'hand', 'hand'], '4번의 처리');
  eq([alt('hire').alone.length, alt('move').alone.length, alt('hire').settle, alt('move').settle], [3, 0, 11, 5], '도메인이 처음인 사람이 혼자 맡는 고객 영향 카드, 자리 잡는 날');
  act.condition('evq'); eq(compared(A.id).best, 'hire', '조건을 끄면 처음 추천으로 돌아온다');
  return `추천 ${c.best}, 플랜 A는 ${alt('hire').settle}일`;
});

await test('10.6', '다른 프로젝트 일정을 바꿀 수 없다는 제약이 더해지면 내부 이동이 탈락하고, 새 대안을 만들어 추천한다 (평일 8일)', () => {
  fresh(); on('evq'); on('evl'); const c = compared(A.id), m = alt('mix');
  ok(alt('move').broken.some((b) => b.k === 'lock'), '내부 이동이 조건 위반으로 표시되지 않았다');
  ok(m && m.made && m.reviewer?.who === 'soomin', '새 대안이 없다');
  eq([c.best, m.settle, m.date, m.cross.events.length, m.alone.length, m.broken.length], ['mix', 8, '2026-12-09', 0, 0, 0], '새 대안');
  eq(modes(m), 'a1:auto a2:hand a3:hand a4:hand a5:end a6:end a7:hand', '새 대안의 처리');
  eq([...new Set(['a2', 'a3', 'a4', 'a7'].map((id) => m.routes[id]))], ['haram'], '받는 사람');
  act.condition('evl'); ok(!compared(A.id).alts.some((a) => a.id === 'mix'), '제약을 끄면 새 대안은 사라진다');
  return `${m.tag} ${m.name}, ${m.settle}일`;
});

await test('10.7', 'PM이 6번을 종료 대신 보관으로 바꾸면 처리만 바뀌고, 자리 잡는 날과 받는 사람은 그대로다', () => {
  fresh(); on('evq'); on('evl'); const before = alt('mix');
  act.triage('a6', 'keep'); const after = alt('mix');
  eq([after.modes.a6, after.routes.a6, after.counts.keep, after.counts.end], ['keep', 'keep', 1, 1], '6번');
  eq([after.settle, after.who.join(), compared(A.id).best], [before.settle, before.who.join(), 'mix'], '나머지');
  act.triage('a6', ''); eq(alt('mix').modes.a6, 'end', '빈 값이면 제안으로 돌아간다');
  return `자동화 ${after.counts.auto}, 인계 ${after.counts.hand}, 종료 ${after.counts.end}, 보관 ${after.counts.keep}`;
});

await test('10.8', '확정하면 카드마다 처리가 적히고, 무엇을 견줘 무엇을 골랐는지 기록이 남는다', () => {
  fresh(); on('evq'); on('evl'); act.triage('a6', 'keep'); act.confirmPlan();
  const l = live(A.id), st = (id) => `${l.handoff[id].to}:${l.handoff[id].state}`;
  eq(['a1', 'a2', 'a5', 'a6'].map(st), ['agent:auto', 'haram:requested', 'end:ended', 'keep:kept'], '상태');
  ok(l.confirmed.long && l.confirmed.name.includes('플랜 A′') && l.confirmed.settle === 8 && l.confirmed.reviewer === 'soomin', `확정한 대안이 다르다: ${l.confirmed.name}`);
  const d = l.decisions[0]; ok(d.count === 4 && d.conditions.length === 2 && d.changed.length === 1 && d.changed[0].includes('보관'), `기록이 모자라다: ${JSON.stringify(d)}`);
  const html = routeStep(); ok(html.includes('정한 기록') && html.includes('보관') && !html.includes('undefined'), '확정한 뒤의 화면');
  return `${l.confirmed.name}, ${d.changed[0]}`;
});

await test('10.9', '주간 보고서에 인력 현황이 프로젝트마다 한 묶음씩 들어간다', () => {
  fresh(); on('evq'); on('evl'); act.triage('a6', 'keep'); act.confirmPlan();
  const r = weekly(), text = weeklyText(r), ph = r.staff.find((x) => x.p.id === 'pharma'), pu = r.staff.find((x) => x.p.id === 'pulse');
  ok(ph && ph.lines.some((x) => x.t.includes('퇴사')) && ph.lines.some((x) => x.t.includes('플랜 A′')) && ph.lines.some((x) => x.t.includes('79%') && x.t.includes('예외 처리 스킬이 3개')), `제약 줄: ${JSON.stringify(ph?.lines.map((x) => x.t))}`);
  ok(pu && pu.lines.some((x) => x.t.includes('주 1회 리뷰') && x.t.includes('그대로')), `파트너 API 줄: ${JSON.stringify(pu?.lines.map((x) => x.t))}`);
  ok(text.includes('[인력 현황]') && !text.includes('undefined'), '복사할 글');
  return ph.lines.map((x) => x.t).join(' / ');
});

await test('10.10', '넘겨받는 사람의 화면: 업무 카드 만들기가 없고, 고객에게 영향이 있는 카드부터 놓인다', () => {
  fresh(); on('evq'); on('evl'); act.confirmPlan(); act.persona('haram');
  ok(!amPm() && !canMake(), '유하람 님은 PM도, 자리를 비우는 사람도 아니다');
  const got = allCards().filter((c) => c.full && c.cover?.to === 'haram').map((c) => c.id).sort(); eq(got, ['a2', 'a3', 'a4', 'a7'], '넘겨받는 카드');
  const html = myView(); ok(html.includes('넘겨받는 카드') && !html.includes('data-act="make"') && !html.includes('undefined'), '첫 화면');
  ok(html.indexOf('고객사 PV팀 주간 검토') < html.indexOf('신규 저널 포맷'), '고객에게 바로 나가는 카드가 먼저다');
  act.persona(A.pm);
  return got.join(' ');
});

await test('10.11', 'PM의 콕핏과 현황, 대안 비교 화면이 오류 없이 그려지고, 챗박스가 대안을 같은 값으로 답한다', async () => {
  fresh(); const pages = [homeView(), statusView(), (act.go('prep', 'route'), routeStep())];
  for (const h of pages) ok(h.length > 200 && !h.includes('undefined') && !h.includes('NaN'), '화면에 빈 값이 있다');
  ok(!pages[0].includes('class="alerts"') && pages[1].includes('스킬 14개 가운데 11개'), '상단 알림은 끄고 현황에서 대안을 확인한다');
  ok(pages[2].includes('카드마다 어떻게 할지') && pages[2].includes('평일 <b>10일</b>') && pages[2].includes('추가 인력 최대 1명'), '대안 비교');
  const r = await (copilot.reply || copilot.answer || copilot.ask)('문태오 님 업무를 어떻게 넘길지 대안을 견줘 주세요', { me: A.pm });
  const said = JSON.stringify(r); ok(said.includes('플랜 A') && said.includes('10일'), `챗박스의 답: ${said.slice(0, 200)}`);
  return `${pages.map((h) => h.length).join(', ')}자`;
});

await test('10.12', '계정 셋으로 들어갈 수 있고, 먼저 볼 것은 셋이다', () => {
  eq(accounts.map((a) => a.id), ['sunghun', 'taeoh', 'haram'], '계정'); eq(AIMS.map((a) => a.id), ['steady', 'quality', 'light'], '먼저 볼 것');
  for (const a of accounts) { act.persona(a.id); ok(state.persona === a.id && state.absenceId, `${a.id} 로 들어가지 못했다`); }
  act.persona(A.pm);
  return accounts.map((a) => a.user).join(', ');
});

// ---------------------------------------------------------------- 대안 비교를 공격해서 찾은 약점 (팀의 점검 기록 N1 ~ N12)
await test('10.13', '추천이 바뀌는 때를 센다: 투입이 평일 7일 이상이면 플랜 C, 옮기는 기간이 4일 이하면 플랜 B', () => {
  fresh(); const f = flipped(A.id), by = (k) => f.all.find((x) => x.k === k);
  eq([by('join').at, by('join').to, by('pull').at, by('pull').to, by('course').at, by('course').to], [7, 'spread', 4, 'move', 7, 'spread'], '뒤집히는 값');
  ok(f.list.length <= 3 && f.list.some((x) => x.text === '유하람 님의 투입이 평일 7일 이상 걸리면 플랜 C가 앞서요 (지금 3일)') && f.list.some((x) => x.text === '배수민 님을 옮기는 기간이 평일 4일 이하면 플랜 B가 앞서요 (지금 10일)'), `화면에 적는 문장: ${f.list.map((x) => x.text).join(' / ')}`);
  const c = ctx(A.id), o = { aim: 'steady' };
  eq([whatIf(c, A, o, { k: 'join', v: 6 }).best, whatIf(c, A, o, { k: 'join', v: 7 }).best, whatIf(c, A, o, { k: 'pull', v: 5 }).best, whatIf(c, A, o, { k: 'pull', v: 4 }).best], ['hire', 'spread', 'hire', 'move'], '가정을 넣어 다시 견주면 같은 곳에서 바뀐다');
  eq(flips(c, A, o).best, 'hire', '지금의 추천');
  on('evq'); on('evl'); ok(flipped(A.id).list.every((x) => x.to !== 'move'), '탈락한 대안으로는 뒤집히지 않는다');
  return f.list.map((x) => x.text).join(' / ');
});

await test('10.14', '리뷰를 붙인 대안은 조건과 상관없이 규칙으로 만든다: 리뷰할 사람을 고르고, 교육 일수는 그대로 두고, 빌리는 시간을 센다', () => {
  fresh(); const c = compared(A.id), m = c.made.find((x) => x.id === 'mix'), d = m && Object.values(m.days)[0];
  ok(m && m.made && m.from === 'hire' && !m.shown, '잠금을 끈 상태에서도 만든 대안이 있어야 하고, 표에는 아직 넣지 않는다');
  eq([m.reviewer.who, m.reviewer.project, m.reviewer.hours, m.reviewer.spare], ['soomin', 'pulse', 2, 8], '리뷰할 사람은 그 카드를 가장 잘 아는 사람이다');
  ok(d.course > 0 && d.together && m.settle === d.join + Math.max(d.course, d.study), `교육 일수 ${d.course}, 자리 잡는 날 ${m.settle}`);
  eq([m.alone.length, m.reviewed.length, m.borrow.hours], [0, 2, 2], '혼자 맡는 카드와 리뷰를 받으며 맡는 카드를 따로 센다');
  eq([c.best, c.alts.length], ['hire', 3], '빠른 안정화에서는 다른 프로젝트의 시간을 빌리지 않는 대안이 앞선다');
  ok(m.versus.gains.some((x) => x.includes('빨리')) && m.versus.losses.some((x) => x.includes('배수민') && x.includes('2시간')), `얻는 것과 내주는 것: ${JSON.stringify(m.versus)}`);
  act.planAdd('mix'); const c2 = compared(A.id); eq([c2.alts.map((a) => a.id), c2.best], [['hire', 'move', 'spread', 'mix'], 'hire'], 'PM이 표에 넣으면 함께 견준다. 추천은 보이는지와 상관없이 같다');
  act.planDrop('mix'); eq(compared(A.id).alts.length, 3, '표에서 뺀다');
  on('evq'); eq([compared(A.id).best, compared(A.id).made[0].shown], ['move', false], '품질을 먼저 보면 도메인을 아는 사람이 받는 대안이 앞선다');
  return `${planLabel(m)}, ${m.reviewer.note}`;
});

await test('10.15', '맞바꾸는 것을 적는다: 플랜 B는 닷새 빨리 자리 잡지만 다른 프로젝트 일정 2건이 밀린다. 선호와 어긋나면 알린다', () => {
  fresh(); const c = compared(A.id), b = c.trade.find((t) => t.id === 'move'), text = tradeText(b, '플랜 B');
  ok(b.gains.some((x) => x === '평일 5일 빨리 자리 잡아요') && b.losses.some((x) => x === '파트너 API 일정 2건이 밀려요'), `플랜 B: ${JSON.stringify(b)}`);
  ok(text.startsWith('플랜 B는 ') && text.includes('대신') && !text.includes('undefined'), text);
  eq(c.trade.map((t) => t.id).sort(), ['move', 'spread'], '추천이 아닌 대안마다 한 줄');
  eq(c.offPrefer, { alone: 2, auto: 1 }, '적어 둔 선호(품질)와 어긋나는 것');
  on('evq'); eq(compared(A.id).offPrefer, null, '품질을 먼저 보면 어긋나지 않는다');
  return text;
});

await test('10.16', '드물지만 중요한 일에 종료를 권하지 않는다. 횟수가 수가 아니면 없는 것으로 본다', () => {
  const quarterly = triage({ runs: 0, used90: 0, customer: 2, period: 'quarter', faq: [] }), rare = triage({ runs: 0, used90: 0, customer: 0, period: 'quarter', faq: [] }), cust = triage({ runs: 0, used90: 0, customer: 1, faq: [] });
  eq([quarterly.mode, quarterly.check, rare.mode, rare.check, cust.mode, cust.check], ['hand', true, 'hand', true, 'hand', true], '분기에 한 번 고객에게 나가는 정산');
  eq(triage({ runs: 1, used90: 0, customer: 0, period: 'month', faq: [] }).mode, 'end', '달마다 하는 내부 일은 90일 기록으로 판단한다');
  for (const bad of [-5, '많이', NaN, null, undefined]) { const t = triage({ runs: bad, customer: 2, faq: [] }), said = t.why.join(' '); ok(t.mode === 'hand' && !/-5|많이|NaN|undefined|null/.test(said), `횟수 ${bad}: ${said}`); }
  eq([triage({ runs: 3, faq: [], skill: {} }).mode, triage({ runs: 4, faq: [], skill: {} }).mode, triage({ runs: 4, faq: [] }).mode, !!triage({ runs: 4, faq: [] }).teach], ['hand', 'auto', 'hand', true], '되풀이해도 가르친 스킬이 없으면 자동화를 제안하지 않는다');
  return quarterly.why.join(', ');
});

await test('10.17', '가르친 스킬이 없는 카드는 자동화로 둘 수 없고, 단추가 꺼져 있다', () => {
  fresh(); eq([act.triage('a2', 'auto'), live(A.id).triage.a2 === undefined, compared(A.id).alts.every((a) => !a.broken.length)], [false, true, true], '스킬이 없는 2번');
  eq([act.triage('a1', 'hand'), act.triage('a1', 'auto')], [true, true], '스킬이 있는 1번은 바꿀 수 있다');
  act.go('prep', 'route'); const html = routeStep();
  ok(/data-card="a2" data-mode="auto"[^>]* disabled/.test(html) && !/data-card="a1" data-mode="auto"[^>]* disabled/.test(html) && html.includes('스킬을 먼저 가르쳐야'), '단추');
  // 저장된 값에 스킬 없는 자동화가 들어와 모든 대안이 조건을 어기게 돼도 확정되지 않는다
  live(A.id).triage.a2 = 'auto'; act.refresh(); const c = compared(A.id);
  ok(c.alts.every((a) => a.broken.some((b) => b.k === 'skill')) && act.confirmPlan() === false && !live(A.id).confirmed, '조건을 어긴 대안은 확정되지 않는다');
  setRouteSub('plans'); ok(routeStep().includes('aria-disabled="true"'), '확정 단추가 꺼져 있다'); setRouteSub('cards'); delete live(A.id).triage.a2; act.refresh();
  return '2번의 자동화는 꺼져 있고, 어긴 대안은 확정되지 않는다';
});

await test('10.18', '넘길 카드가 없으면 사람을 더 쓰라고 하지 않는다', () => {
  fresh(); for (const id of ['a1', 'a4']) act.triage(id, 'end'); for (const id of ['a2', 'a3', 'a7']) act.triage(id, 'keep');
  const c = compared(A.id); ok(c.none && c.why === 'none' && c.alts.every((a) => !a.cross.events.length && a.settle === 0), `받을 사람이 필요 없다: ${c.why}`);
  eq([flipped(A.id).list.length, c.trade.length], [0, 0], '견줄 것이 없다');
  act.go('prep', 'route'); const html = routeStep(); ok(html.includes('받을 사람이 필요 없어요') && !html.includes('plan-table') && !html.includes('undefined'), '화면');
  act.confirmPlan(); ok(live(A.id).confirmed.name.includes('받을 사람 없이') && routeStep().includes('정한 기록'), `확정: ${live(A.id).confirmed.name}`);
  return live(A.id).confirmed.name;
});

await test('10.19', '받을 시간이 없는 사람에게 날을 지어내지 않는다. 가용 시간이 0이어도 숫자가 아닌 값이 나오지 않는다', () => {
  fresh(); const c = ctx(A.id), o = { aim: 'steady' };
  const full = comparePlans({ ...c, cand: { ...c.cand, haram: { ...c.cand.haram, base: 40 } } }, A, o), h = full.alts.find((a) => a.id === 'hire');
  ok(h.settle === null && h.date === '' && h.broken.some((b) => b.k === 'time'), `꽉 찬 사람: ${JSON.stringify([h.settle, h.date, h.broken])}`);
  ok(full.best !== 'hire' && full.made[0].broken.some((b) => b.k === 'time'), '추천에서 빠진다');
  const zero = comparePlans({ ...c, cand: { ...c.cand, haram: { ...c.cand.haram, cap: 0 } } }, A, o), z = zero.alts.find((a) => a.id === 'hire');
  ok(z.broken.length && Number.isFinite(z.loads.haram.pct) && !JSON.stringify(zero).includes('NaN'), '가용 시간 0');
  eq(flips({ ...c, cand: { ...c.cand, haram: { ...c.cand.haram, base: 40 } } }, A, o).best, full.best, '뒤집히는 조건도 그대로 센다');
  return h.broken.map((b) => b.text).join(', ');
});

await test('10.20', '먼저 볼 것을 바꿔 고객이 요청한 조건이 꺼지게 되면 먼저 묻고, 껐다는 것을 기록에 남긴다', () => {
  fresh(); on('evq'); const r = act.priority('steady');
  ok(r.blocked.length === 1 && live(A.id).conditions.find((c) => c.id === 'evq').on && compared(A.id).aim === 'quality', '묻기 전에는 바뀌지 않는다');
  act.priority('steady', true); const l = live(A.id), d = l.decisions[0];
  ok(!l.conditions.find((c) => c.id === 'evq').on && compared(A.id).aim === 'steady' && d.off && d.conditions[0].includes('PV팀') && d.why.includes('빠른 안정화') && d.by, `기록: ${JSON.stringify(d)}`);
  act.go('prep', 'route'); ok(routeStep().includes('요청받은 조건을 끔'), '정한 기록에 보인다');
  eq(act.priority('light').blocked.length, 0, '꺼질 조건이 없으면 바로 바뀐다');
  return `${d.title}: ${d.why}`;
});

await test('10.21', '스킬을 옮기는 속도는 날짜가 아닌 값이나 앞선 날에서 음수를 내지 않고, 정한 기록에 까닭과 값이 남는다', () => {
  fresh(); const cards = live(A.id).cards;
  for (const [req, today] of [['곧', TODAY], ['2026-12-20', TODAY], [A.requested, '곧'], ['', TODAY]]) { const s = skillPace({ ...A, requested: req }, cards, today); ok(s.days === null && s.spent === 0 && s.late === 0 && s.total === 14, `요청한 날 ${req}, 오늘 ${today}: ${JSON.stringify([s.days, s.spent, s.late])}`); }
  eq(skillPace({ ...A, lastDay: '미정' }, cards, TODAY).late, 0, '마지막 근무일이 날짜가 아니면 늦는 날을 세지 않는다');
  on('evq'); on('evl'); act.confirmPlan(); const d = live(A.id).decisions[0];
  ok(d.why && d.why.includes('8일') && d.values.settle === 8 && d.values.reviewed === 3 && d.values.alone === 0 && d.by && d.alt.includes('플랜 A′'), `결정 기록: ${JSON.stringify(d)}`);
  ok(routeStep().includes('추천한 까닭'), '화면에 까닭이 보인다');
  return d.why;
});

await test('10.22', '물어보기가 대안에 관한 물음에 화면과 같은 계산으로 답한다: 왜 추천인지, 둘 가운데 무엇이 나은지, 무엇이 바뀌면 뒤집히는지, 가정', async () => {
  fresh(); const say = async (q) => { const r = await copilot.reply(q, { me: A.pm }); return `${r.kind}|${r.text}|${(r.rows || []).map((x) => x.text).join('|')}`; };
  const why = await say('플랜 A가 왜 추천이에요?'); ok(why.includes('추천은 플랜 A') && why.includes('평일 10일') && why.includes('플랜 B는 평일 5일 빨리'), why);
  const two = await say('플랜 A랑 플랜 B 중에 뭐가 나아요?'); ok(two.includes('플랜 A 외부 인력 투입이 앞서요') && two.includes('파트너 API 일정 2건이 밀려요'), two);
  const flip = await say('추천이 바뀌려면 뭐가 달라져야 해요?'); ok(flip.includes('투입이 평일 7일 이상 걸리면 플랜 C') && flip.includes('옮기는 기간이 평일 4일 이하면 플랜 B'), flip);
  const hyp = await say('유하람 님 투입이 7일 걸리면 어떻게 돼요?'); ok(hyp.includes('플랜 C 기존 팀원 분산으로 바뀌어요'), hyp);
  const same = await say('유하람 님 투입이 5일 걸리면?'); ok(same.includes('그대로 플랜 A'), same);
  const pull = await say('배수민 님을 옮기면 파트너 API는 며칠 밀려요?'); ok(pull.includes('일정 2건이 평일 10일 밀려요') && pull.includes('파트너 통합 시험'), pull);
  const end = await say('문태오 님 카드 중에 종료해도 되는 건 뭐예요?'); ok(end.includes('종료를 제안한 카드는 2장') && end.includes('5번') && end.includes('6번'), end);
  ok((await say('외부 인력을 두 명 쓰면?')).includes('최대 1명'), '추가 인력의 한도');
  ok((await say('누가 무엇을 왜 정했어요?')).includes('아직 정한 기록이 없어요'), '정한 것이 없을 때');
  on('evq'); act.priority('steady', true); const log = await say('누가 무엇을 왜 정했어요?'); ok(log.includes('정한 기록은 1건') && log.includes('요청받은 조건을 끔'), log);
  for (const q of ['임계값을 왜 0.73으로 올렸어요?', '겹치는 일정이 있어요?', '지금 누가 뭐 해요?']) ok(!(await say(q)).includes('플랜'), `대안과 상관없는 물음에 끼어들지 않는다: ${q}`);
  return hyp.split('|')[1];
});

await test('10.23', '한 창에 들어오게: PM에게는 정하는 화면만 보이고 두 걸음으로 나뉘며, 콕핏은 변동이 걸린 사람만 가지로 남기고, 주된 단추는 화면에 하나다', () => {
  fresh(); act.go('prep', 'collect'); const pm = handoverView(), n = (h, re) => (h.match(re) || []).length;
  ok(!pm.includes('class="steps"') && pm.includes('chg-pick') && pm.includes('업무 카드 배치') && pm.includes('rt-sub'), 'PM에게는 자료, 카드, 질문 단계가 보이지 않고 정하는 화면이 바로 나온다');
  setRouteSub('cards'); const one = handoverView(); setRouteSub('plans'); const two = handoverView(); setRouteSub('cards');
  ok(/<div class="rt-pane">[\s\S]*tri-table/.test(one) && /<div class="rt-pane" hidden>[\s\S]*plan-table/.test(one) && one.includes('받을 사람 견주기'), '첫째 걸음은 카드 처리');
  ok(/<div class="rt-pane" hidden>[\s\S]*tri-table/.test(two) && two.includes('이 대안으로 확정하기') && !two.includes('받을 사람 견주기'), '둘째 걸음은 받을 사람');
  eq([n(one, /data-variant="primary"/g), n(two, /data-variant="primary"/g)], [1, 1], '걸음마다 주된 단추는 하나');
  ok(!pm.includes('넘어가는 카드') && !pm.includes('그 사이 기한'), '표 위에 같은 사실을 글로 다시 늘어놓지 않는다');
  act.persona('taeoh'); act.go('prep', 'collect'); ok(handoverView().includes('class="steps"'), '맡은 사람에게는 단계가 그대로 보인다'); act.persona(A.pm);
  setFold(true); const folded = homeView(); setFold(false); const open = homeView(); setFold(true);
  ok(folded.includes('data-fold') && folded.includes('st-rest') && folded.includes('그 밖의') && n(folded, /class="st-row st-branch"/g) < n(open, /class="st-row st-branch"/g) && !open.includes('st-rest'), '요약에서는 변동이 걸린 사람만 가지로 남는다');
  ok(folded.includes('data-person="taeoh"') && folded.includes('st-mix') && folded.includes('st-nowband'), '떠나는 사람의 가지, 상태 비율, 오늘 칸의 띠');
  eq(n(statusView(), /data-variant="primary"/g), 1, '준비 현황의 주된 단추는 하나');
  return `요약 ${n(folded, /class="st-row st-branch"/g)}줄, 모두 ${n(open, /class="st-row st-branch"/g)}줄`;
});

const pass = results.filter((r) => r.ok).length;
document.title = `${pass === results.length ? 'PASS' : 'FAIL'} ${pass}/${results.length}`;
document.getElementById('out').textContent = JSON.stringify(results, null, 1);
