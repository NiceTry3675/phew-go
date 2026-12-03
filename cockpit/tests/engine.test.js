// 엔진, 지식 모듈, 저장소 검사. 브라우저에서 /tests/ 를 열거나 `python tests/run.py` 로 돌린다.
// 시나리오: 사원 박도윤 님(11월 30일부터 12월 4일까지 휴가)의 카드 열 장과 오세린 님의 카드 세 장. PM 한지우 님이 보고 승인한다. 오늘은 11월 27일(금)이다.
import { absences, DEFAULT_RULES, samples, DEMO_PASS } from '../src/data.js';
import { buildCtx, assign, loads, planFacts, questions, applyAnswer, readiness, delay, importance, candidatesFor, sixW, LOAD_LIMIT } from '../src/engine.js';
import { bottlenecks, grounded, ask, buildGraph, tokens, runEval, calibrate, MIN_COVER } from '../src/knowledge.js';
import { parseCondition, extractInput, cardFromModel, ai } from '../src/adapter.js';
import { makeCards, defaultAnswer, openQuestions, act, state, live, isOwner, isPm, visibleAbsences, waitingForPm } from '../src/store.js';
import { evalset, heldout } from '../src/evalset.js';
import { allCards, cardFacts, spareFacts } from '../src/views/cards.js';
import { weekly, weeklyText, handoverDoc } from '../src/views/report.js';
import { skillDoc, skillData } from '../src/skillpack.js';
import { parseDay } from '../src/engine.js';
import * as engineMore from '../src/engine.js';
import { amPm, adopt, cardShape } from '../src/store.js';
import { stateOf, doing, openAsks } from '../src/views/cards.js';
import { sixState } from '../src/views/card.js';
import { single, clip, INPUT_MAX } from '../src/adapter.js';
import { grouped, near, carried, arrange, world, toText, toJSON } from '../src/graph.js';
import * as chat from '../src/views/chat.js';
import * as handover from '../src/views/handover.js';
import { undo } from '../src/store.js';
import { focus } from '../src/focus.js';
import { compare, altFacts, OBJECTIVES, PRIORITIES } from '../src/engine.js';
import { compared, plan } from '../src/store.js';

const results = [];
const test = async (id, name, fn) => {
  try { const info = await fn(); results.push({ id, name, ok: true, info: info ?? '' }); }
  catch (e) { results.push({ id, name, ok: false, info: String(e.message || e) }); }
};
const eq = (a, b, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} 기대 ${JSON.stringify(b)}, 실제 ${JSON.stringify(a)}`); };
const ok = (v, m) => { if (!v) throw new Error(m); };

const J = absences[0], S = absences[1], TODAY = '2026-11-27';
const allOn = (ab) => Object.fromEntries(ab.sources.map((s) => [s.id, true]));
const ctxOf = (ab, cards, conditions = [], wishes = []) => buildCtx(ab, { cards, conditions, today: TODAY, wishes });
const cards0 = (excluded = {}, on = allOn(J)) => makeCards(J, on, [], excluded);
const answerAll = (cards) => cards.map((c) => { let x = c, q, guard = 0; while ((q = questions(x)[0]) && guard++ < 20) x = applyAnswer(x, q, defaultAnswer(q)); return x; });
const show = (a) => Object.entries(a.routes).map(([k, v]) => `${k}:${v}`).join(' ');
const maxLoad = (a) => Math.max(...Object.values(a.loads).map((l) => l.pct));
const input = (k, id = `t${k}`) => ({ id, kind: 'paste', name: samples[k].name, text: samples[k].text });
const pick = (routes, ids) => ids.map((id) => routes[id]);
const SKILLS = ['k5', 'k8', 'k9', 'k10'];

await test('1.1', '관련도 우선: 가용 시간을 지키고, 반복 업무는 에이전트에게, 나머지는 그 프로젝트를 가장 잘 아는 사람에게', () => {
  const a = assign(ctxOf(J, cards0()), 'fit');
  ok(Object.values(a.loads).every((l) => l.pct <= LOAD_LIMIT), '가용 시간을 넘김'); eq(pick(a.routes, SKILLS), ['agent', 'agent', 'agent', 'agent'], '반복 업무');
  eq(pick(a.routes, ['k1', 'k2']), ['harin', 'harin'], '결제 개편'); eq(pick(a.routes, ['k3', 'k4']), ['minjae', 'minjae'], '모바일 앱'); eq(pick(a.routes, ['k6', 'k7']), ['sua', 'sua'], '파트너 대시보드');
  ok(a.searched > 100, '전수 탐색을 해야 함'); ok(!a.relaxed && !a.infeasible, '조건을 풀면 안 됨');
  return `${show(a)} | 견준 배정 ${a.searched}, 관련도 합 ${a.total}, 가장 바쁜 사람 ${maxLoad(a)}%`;
});
await test('1.2', '고르게 나누기는 가장 바쁜 사람의 부하를 더 낮추고, 관련도 합은 관련도 우선이 더 크다', () => {
  const c = ctxOf(J, cards0()), fit = assign(c, 'fit'), even = assign(c, 'even');
  ok(maxLoad(even) < maxLoad(fit), '고르게 나누기가 덜 몰려야 함'); ok(fit.total > even.total, '관련도 우선의 합이 더 커야 함');
  return `관련도 우선 ${fit.total} / ${maxLoad(fit)}%, 고르게 나누기 ${even.total} / ${maxLoad(even)}% | ${show(even)}`;
});
await test('1.3', '조건이 바뀌면 추천이 바뀐다 (외부 교육은 다른 사람에게, 기한 당김은 출발 전에, 회의 취소는 여유로)', () => {
  const base = assign(ctxOf(J, cards0()), 'fit');
  const e1 = assign(ctxOf(J, cards0(), [J.events[0].change]), 'fit');
  ok(e1.loads.harin.pct <= LOAD_LIMIT && e1.loads.harin.add < base.loads.harin.add, '윤하린 님의 가용 시간이 줄면 카드도 줄어야 함'); ok(!e1.infeasible, '나눌 수 있어야 함');
  const e2 = assign(ctxOf(J, cards0(), [J.events[1].change]), 'fit'); eq(e2.routes.k3, 'pre', '기한이 출발 날로 당겨지면 떠나기 전에 끝냄');
  const e3 = assign(ctxOf(J, cards0(), [J.events[2].change]), 'fit'); eq(e3.loads.sua.cap, base.loads.sua.cap + 4, '회의가 취소되면 가용 시간이 늘어야 함');
  return `외부 교육 ${show(e1)} | 기한 당김 k3:${e2.routes.k3} | 회의 취소 이수아 ${e3.loads.sua.hours}/${e3.loads.sua.cap}시간`;
});
await test('1.4', '카드를 직접 옮기면 시간이 다시 계산되고, 넘치면 알린다', () => {
  const c = ctxOf(J, cards0()), a = assign(c, 'fit'), moved = { ...a.routes, k6: 'minjae' }, L = loads(moved, c);
  eq(L.minjae.hours, a.loads.minjae.hours + 5, '5시간이 더해져야 함'); ok(planFacts(moved, c).over, '넘침을 알려야 함'); ok(!planFacts(a.routes, c).over, '추천안은 넘치면 안 됨');
  return `최민재 ${a.loads.minjae.hours}시간 다음 ${L.minjae.hours}/${L.minjae.cap}시간`;
});
await test('1.5', '카드별 받을 사람 후보: 관련도 순, 이유, 출발 전에 끝낼 수 있는 카드, 같은 기간 휴가자 제외', () => {
  const c = ctxOf(J, cards0()), a = assign(c, 'fit'), k = candidatesFor(c.cards.find((x) => x.id === 'k1'), c, a.routes);
  eq(k.list[0].id, 'harin', '첫 후보'); ok(k.list[0].why.includes('결제 QA 계획을 같이 쓰고 점검을 진행함'), '이유'); ok(!k.list.some((x) => x.id === 'pre'), '미리 끝낼 수 없는 카드에는 출발 전 후보가 없어야 함');
  ok(candidatesFor(c.cards.find((x) => x.id === 'k3'), c, a.routes).list.some((x) => x.id === 'pre'), '미리 끝낼 수 있는 카드에는 출발 전 후보가 있어야 함');
  const cs = ctxOf(S, makeCards(S, allOn(S), [], {})), ks = candidatesFor(cs.cards[0], cs, assign(cs, 'fit').routes);
  ok(ks.unavailable.some((u) => u.id === 'doyun'), '같은 기간 휴가자는 후보에서 빠짐');
  return k.list.map((x) => `${x.id} ${x.rel ?? ''}`).join(', ');
});
await test('2.1', '질문이 빈칸, 모순, 내 PC에만 있는 파일, 예상 질문에서 나오고, 어느 칸을 채우는지 꼬리표가 붙는다', () => {
  const qs = cards0().flatMap(questions);
  eq(qs.map((q) => q.id), ['k1:move:files', 'k2:missing:approver', 'k4:faq:hold', 'k6:faq:active', 'k8:conflict:sendday'], '질문');
  eq(qs.map((q) => q.w), ['어디서', '누가', '어떻게', '어떻게', '언제'], '육하원칙 꼬리표');
  return qs.map((q) => `${q.id} (${q.w})`).join(' ');
});
await test('2.2', '모두 답하면 필수 항목 빈칸이 없고, 육하원칙 여섯 칸이 모두 찬다', () => {
  const before = cards0(), done = answerAll(before); eq(done.flatMap(questions).length, 0, '남은 질문');
  ok(done.every((c) => readiness(c).pct === 100), '준비도 100%'); ok(done.every((c) => sixW(c).every((w) => w.ok)), '여섯 칸');
  const open = before.flatMap((c) => sixW(c).filter((w) => !w.ok).map((w) => `${c.id} ${w.label}`));
  eq(open, ['k1 어디서', 'k2 누가', 'k4 어떻게', 'k6 어떻게', 'k8 언제'], '처음에 빈 칸');
  return `빈 칸 ${open.length} 다음 0`;
});
await test('2.3', '허락을 끈 자료와 뺀 자료 한 건에만 있던 내용은 카드에 없다', () => {
  const on = allOn(J); on.chat = false; const noChat = cards0({}, on);
  ok(!noChat.some((c) => c.id === 'k10'), '슬랙에만 있던 카드는 만들어지지 않아야 함');
  const noBoard = cards0({ payBoard: true }).find((c) => c.id === 'k1'); eq(noBoard.approver.v, '', '보드를 빼면 승인하는 사람을 알 수 없음'); ok(questions(noBoard).some((q) => q.id === 'k1:missing:approver'), '빈칸은 질문이 됨');
  const noMail = cards0({ settleMail: true }).find((c) => c.id === 'k8'); ok(!questions(noMail).some((q) => q.type === 'conflict'), '날짜를 바꿔 달라는 메일을 빼면 모순을 알 수 없음');
  const noLocal = cards0({ localQa: true }).find((c) => c.id === 'k1'); eq(noLocal.files.length, 1, '내 PC의 파일을 빼면 카드에 없음'); ok(!questions(noLocal).some((q) => q.type === 'move'), '옮길지 묻지 않음');
  return `슬랙 끔: 카드 ${cards0().length}장 다음 ${noChat.length}장`;
});
await test('2.4', '넣은 글에서 프로젝트, 기한, 사람, 파일을 찾아 카드를 만든다', () => {
  const x = extractInput(input(0)), c = x.card;
  eq([x.project, x.due], ['partner', '2026-12-04'], '프로젝트와 기한'); eq(x.named, ['파트너 B 시험 결과.pdf', '오류 응답 목록.xlsx'], '파일');
  ok(x.persons.includes('sua') && x.persons.includes('haeun'), '사람'); eq(c.due.src, ['t0'], '근거는 넣은 자료');
  const qs = questions(c); ok(qs.some((q) => q.type === 'where'), '파일 위치를 물어야 함'); ok(qs.some((q) => q.field === 'approver'), '승인자를 물어야 함'); ok(qs.some((q) => q.field === 'why'), '이유를 물어야 함');
  const done = answerAll([c])[0]; eq(questions(done).length, 0, '답하면 빈칸이 없어야 함'); ok(done.files.every((f) => f.where), '파일 위치가 채워져야 함'); ok(sixW(done).every((w) => w.ok), '여섯 칸');
  return `${c.title} | ${x.marks.join(', ')}`;
});
await test('2.5', '파일은 이름만으로도 카드가 되고, 넣은 자료는 연결된 자료의 카드 뒤에 붙는다', () => {
  const f = extractInput({ id: 'f1', kind: 'file', name: '파트너 B 수수료 조정표.xlsx', text: '' }).card;
  eq([f.project, f.title, f.files[0].name, f.kind], ['partner', '파트너 B 수수료 조정표 챙기기', '파트너 B 수수료 조정표.xlsx', 'inbox'], '파일 카드');
  const cs = makeCards(J, allOn(J), [input(0), input(1)], {}); eq(cs.length, 12, '카드 수'); eq(cs.slice(-2).map((c) => c.project), ['partner', 'pay'], '프로젝트');
  const a = assign(ctxOf(J, cs), 'fit'); ok(a.routes.in_t0 && a.routes.in_t1 && !a.infeasible, '넣은 카드도 받을 사람이 정해져야 함');
  return cs.slice(-2).map((c) => `${c.title}: ${a.routes[c.id]}`).join(' | ');
});
await test('2.6', '모델이 읽은 결과는 인용한 구절이 원문에 그대로 있을 때만 근거 있는 값으로 친다', () => {
  const src = { id: 'm1', kind: 'paste', name: '메모', text: '결제 오픈 공지 초안을 12월 7일(월)까지 써서 박도윤 님에게 보여 주세요.' };
  const m = { title: '결제 오픈 공지 초안 쓰기', project: 'pay', why: '오픈 전에 고객에게 알려야 해요', due: '2026-12-07', next: '초안을 써서 박도윤 님에게 보여 줘요', done: '', people: ['doyun', 'nobody'], files: [], questions: ['공지는 어디에 올리나요?'] };
  const good = cardFromModel(src, { ...m, quotes: { due: '12월 7일(월)까지', next: '박도윤 님에게 보여 주세요', why: '고객에게 알려야' } });
  eq([good.due.by, good.next.by, good.why], ['ai', 'ai', ''], '원문에 있는 인용만 근거로, 원문에 없는 이유는 버림'); ok(good.required.includes('why'), '버린 이유는 질문으로 남음');
  eq(good.contacts.map((x) => x.id), ['doyun'], '모르는 사람은 버림'); ok(good.model && good.faq.length === 1, '모델이 떠올린 질문');
  const bad = cardFromModel(src, { ...m, quotes: { due: '12월 9일까지', next: '', why: '' } }); eq([bad.due.by, bad.next.by], ['guess', 'guess'], '원문에 없는 인용은 확인 전으로');
  return `${good.title} | ${good.marks.join(', ')}`;
});
await test('3.1', '문장으로 적은 조건을 해석하고, 모르면 모른다고 한다', async () => {
  eq(ai.mode, 'stand-in', '검사는 모델 없이 돈다');
  const c = ctxOf(J, cards0()), p = (t) => parseCondition(t, c, TODAY);
  const k = await p('윤하린 님 12/2도 외부 교육이에요'); eq([k.change.type, k.change.person, k.change.cap], ['capacity', 'harin', -8]);
  const h = await p('이수아 님이 12월 3일에 4시간 더 낼 수 있어요'); eq([h.change.person, h.change.cap], ['sua', 4]);
  const d = await p('남은 체크리스트 기한이 12/1로 당겨졌어요'); eq([d.change.type, d.change.card, d.change.to], ['due', 'k3', '2026-12-01']);
  const q = await p('결제 QA 최종 점검이 12월 4일로 미뤄졌어요'); eq([q.change.card, q.change.to], ['k1', '2026-12-04']);
  ok((await p('모바일 일정이 12/5로 바뀌었어요')).unknown, '어느 카드인지 알 수 없으면 짐작하지 않음'); ok((await p('아무 말')).unknown, '이해하지 못한 조건');
  return `${k.text} | ${d.text}`;
});
await test('4.1', '관련도와 겹침을 업무 그래프에서 계산한다', () => {
  const c = ctxOf(J, cards0()), k1 = c.cards.find((x) => x.id === 'k1'), k4 = c.cards.find((x) => x.id === 'k4'), k6 = c.cards.find((x) => x.id === 'k6');
  ok(k1._rel.harin.v > k1._rel.minjae.v && k1._rel.harin.v > k1._rel.sua.v, '결제 QA는 윤하린 님이 가장 가까워야 함'); ok(k4._rel.minjae.v > k4._rel.harin.v, '출시 점검은 최민재 님이 더 가까워야 함');
  ok(k6._rel.sua.v > k6._rel.harin.v, '결제 집계는 이수아 님이 더 가까워야 함'); ok(k1._rel.harin.top, '가장 큰 이유가 있어야 함');
  const b = bottlenecks(c.cards); ok(b.some((x) => x.person === 'harin' && x.kind === 'shared') && b.some((x) => x.person === 'serin' && x.kind === 'shared'), '두 프로젝트에 걸친 사람 둘'); ok(b.some((x) => x.person === 'jiwoo' && x.kind === 'approval'), '승인이 몰린 사람');
  const g = buildGraph(c.cards); ok(g.nodes > 20 && g.edges > 30, '그래프 크기');
  return `k1 윤하린 ${k1._rel.harin.v} / 최민재 ${k1._rel.minjae.v}, k4 최민재 ${k4._rel.minjae.v} / 윤하린 ${k4._rel.harin.v}, 노드 ${g.nodes} 관계 ${g.edges}`;
});
await test('4.2', '원문 대조: 값이 근거 원문에 있어야 한다', () => {
  eq(grounded('2026-12-03', ['qaPlan']).state, 'ok'); eq(grounded('2026-12-09', ['qaPlan']).state, 'miss'); eq(grounded('한지우 님', ['payBoard']).state, 'ok'); eq(grounded('아무 값', []).state, 'none');
});
await test('4.3', '동료 질문: 근거가 있으면 답하고, 없으면 넘기고, 정한 키워드면 부른다', () => {
  const rules = DEFAULT_RULES, before = cards0(), after = answerAll(before), routes = assign(ctxOf(J, before), 'fit').routes;
  const r = (t, cards) => ask(t, { cards, rules, routes, from: 'minjae', primary: J.primary });
  const pc = r('QA 결과 정리 양식 어디 있어요?', before); eq(pc.route, 'delegate', '옮기기 전(PC에만 있음)'); ok(/PC/.test(pc.reason), '이유');
  const a = r('QA 결과 정리 양식 어디 있어요?', after); eq(a.route, 'answer', '옮긴 뒤'); ok(a.cites[0].value.includes('컨플루언스/결제 개편'), '인용');
  eq(r('4.2 출시를 미룰 기준이 뭐예요?', before).route, 'delegate', '기준 없음');
  const rule = r('4.2 출시를 미룰 기준이 뭐예요?', after); eq(rule.route, 'answer', '기준 생김'); ok(rule.cites[0].value.includes('결제 실패율'), '기준 인용');
  eq(r('이번 달 회식 장소가 어디예요?', after).route, 'delegate', '근거 없는 질문'); eq(r('결제 장애가 다시 났습니다', after).route, 'call', '키워드');
  const due = r('12월 리포트는 언제 나가요?', after); eq(due.route, 'answer', '기한 질문'); ok(due.cites[0].value.includes('12월 8일'), '기한 인용');
  // 근거가 있는 문의 네 건은 답하고, 문서에 없다고 적힌 연동 규격은 카드를 받은 이수아 님에게 넘긴다
  eq(['결제 QA 최종 점검, 12월 3일 14:00 맞나요?', '4.2 출시 체크리스트 최신본 어디 있어요?', '결제 완료 화면 문구, 최종안으로 확정됐나요?', '집계에서 환불된 주문은 어떻게 세나요?'].map((t) => r(t, after).route), ['answer', 'answer', 'answer', 'answer'], '근거가 있는 문의');
  const hand = r('파트너 B 연동 규격이 오픈 뒤에 바뀌나요?', after); eq([hand.route, hand.to], ['delegate', 'sua'], '오픈 뒤 연동 규격');
  const skill = r('변경 요청의 공수는 어떻게 가늠해요?', after); eq(skill.route, 'answer', '가르칠 때 되물어 배운 답'); ok(skill.cites[0].value.includes('화면 추가는 3일'), '공수 기준 인용');
  return `${a.answer} | ${hand.reason}`;
});
await test('4.4', '규칙의 범위: 사람별, 카드별, 전체. 회사 밖 사람에게는 초안만', () => {
  const cards = answerAll(cards0()), q = '결제 QA 계획 문서 어디 있어요?', routes = { k1: 'harin' };
  const r = (rules, from = 'minjae') => ask(q, { cards, rules: { ...DEFAULT_RULES, ...rules }, routes, from, primary: 'jiwoo' });
  eq(r({}).route, 'answer', '규칙 없음');
  eq(r({ byCard: { k1: 'call' } }).route, 'call', '카드: 나를 부름'); eq(r({ byCard: { k1: 'hold' } }).route, 'hold', '카드: 복귀 후에');
  const d = r({ byCard: { k1: 'delegate' } }); eq([d.route, d.to], ['delegate', 'harin'], '카드: 받은 사람에게');
  eq(r({ byPerson: { minjae: 'hold' } }).route, 'hold', '사람: 복귀 후에'); eq(r({ byPerson: { minjae: 'call' } }).route, 'call', '사람: 나를 부름');
  const p = r({ byPerson: { minjae: 'delegate' } }); ok(p.route === 'delegate' && p.draft, '사람: 받은 사람에게, 초안 포함');
  const ext = r({}, 'partnerb'); ok(ext.route === 'delegate' && ext.draft && /회사 밖/.test(ext.reason), '회사 밖 사람');
  eq(r({ byPerson: { minjae: 'call' }, byCard: { k1: 'hold' } }).route, 'call', '사람 규칙이 카드 규칙보다 먼저');
  const off = r({ auto: DEFAULT_RULES.auto.map((a) => (a.id === 'answer' ? { ...a, on: false } : a)) }); eq(off.route, 'delegate', '전체: 에이전트가 답하지 않음');
  const nofile = r({ auto: DEFAULT_RULES.auto.map((a) => (a.id === 'open' ? { ...a, on: false } : a)) }); eq(nofile.route, 'delegate', '전체: 파일 위치를 알려 주지 않음');
  return `${d.reason} | ${ext.reason}`;
});
await test('4.5', '평가: 개발용 묶음에서 잘못된 자동 답변이 0건이고, 기준은 보정한 값과 같다. 따로 둔 묶음은 결과를 그대로 적는다', () => {
  const cards = answerAll(cards0()), R = DEFAULT_RULES, f = (x) => `정확도 ${x.accuracy} 답함 ${x.coverage} 오답 ${x.wrongAuto}`;
  const ours = runEval(evalset, cards, R); eq([ours.wrongAuto, ours.accuracy], [0, 100], '개발용');
  const cal = calibrate(evalset, cards, R); eq(cal.threshold, MIN_COVER, '보정한 기준'); ok(cal.band[0] <= MIN_COVER && MIN_COVER <= cal.band[1], '기준이 안전한 구간 안에 있어야 함');
  const bm = calibrate(evalset, cards, R, { mode: 'bm25', gate: false }), rrf = calibrate(evalset, cards, R, { mode: 'hybrid', gate: false });
  ok(ours.accuracy > bm.accuracy && ours.accuracy > rrf.accuracy, '답하기 전 확인이 없는 방식보다 정확해야 함');
  const raw = runEval(evalset, cards0(), R); ok(raw.coverage < ours.coverage, '질문에 답하기 전에는 답할 수 있는 것이 적어야 함'); eq(raw.wrongAuto, 0, '답하기 전에도 잘못 답하면 안 됨');
  ok(!heldout.some((h) => evalset.some((e) => e.q === h.q)), '따로 둔 질문이 개발용과 겹치면 안 됨');
  const held = runEval(heldout, cards, R), hb = runEval(heldout, cards, R, { mode: 'bm25', gate: false, minScore: bm.threshold }); ok(held.n === heldout.length && held.accuracy > 50, '따로 둔 묶음을 재야 함');
  return `개발용 ${evalset.length}건 ${f(ours)} (찾기 1위 ${ours.recall1}%) | 따로 둔 ${heldout.length}건 ${f(held)} (찾기 1위 ${held.recall1}%, 3위 안 ${held.recall3}%) | 낱말 겹침만 ${f(bm)} (기준 ${bm.threshold}), 따로 둔 묶음 ${f(hb)} | 순위 합치기만 ${f(rrf)} | 답하기 전 ${f(raw)} | 고른 기준 ${cal.threshold}, 안전한 구간 ${cal.band.join(' ~ ')}`;
});
await test('4.6', '진행 단계와 멈춤 표시, 중요도', () => {
  const sl = { collected: true, cards: makeCards(S, allOn(S), [], {}), lastActive: S.seed.lastActive, handoff: {} };
  const ds = delay(S, sl, TODAY); ok(ds && ds.stalled && ds.idle === 3, '오세린 님은 사흘째 멈춰 있어야 함');
  ok(!delay(J, { collected: false, cards: [], lastActive: TODAY, handoff: {} }, '2026-11-20'), '출발이 먼 사람은 표시하지 않음');
  ok(delay(J, { collected: false, cards: [], lastActive: TODAY, handoff: {} }, TODAY)?.late, '출발 하루 전인데 시작하지 않았으면 늦음');
  ok(!assign(ctxOf(S, sl.cards), 'fit').infeasible, '오세린 님의 카드도 나눌 수 있어야 함');
  const c = ctxOf(J, cards0()), lv = (id) => importance(c.cards.find((x) => x.id === id), c).level;
  eq([lv('k1'), lv('k4'), lv('k6'), lv('k2')], ['high', 'high', 'mid', 'low'], '중요도'); ok(importance(c.cards.find((x) => x.id === 'k4'), c).factors.some((t) => t.includes('스토어 제출')), '핵심 일정이 이유로 적혀야 함');
  return ds.text;
});
await test('4.7', '낱말 자르기: 판 번호는 한 낱말이고, 카드에 없는 판을 물으면 답하지 않는다', () => {
  ok(tokens('모바일 앱 4.2 출시').includes('4p2') && tokens('5.0').join() === '5p0', '판 번호'); ok(!tokens('무슨 요일에 해요').includes('무슨'), '묻는 말은 버림');
  const cards = answerAll(cards0()), r = (t) => ask(t, { cards, rules: DEFAULT_RULES }).route;
  eq([r('4.2 스토어 제출은 언제 해요?'), r('모바일 5.0 일정은 언제 시작해요?'), r('파트너 대시보드 접속 주소가 어디예요?')], ['answer', 'delegate', 'delegate'], '없는 것은 넘김');
});
await test('5.1', '질문 순서: 답했을 때 에이전트가 대신 답할 수 있는 질문이 많이 늘어나는 것부터', () => {
  act.reset(); act.persona('doyun'); act.collect();
  const qs = openQuestions(); eq(qs.length, 5, '질문 수'); ok(qs[0].unlock > 0, '첫 질문은 답할 수 있는 질문을 늘려야 함');
  ok(qs.every((q, i) => !i || qs[i - 1].unlock >= q.unlock), '많이 늘어나는 순서');
  return qs.map((q) => `${q.id}+${q.unlock}`).join(' ');
});
await test('5.2', '자료를 넣으면 카드가 생기고, 빼면 사라진다. 로그인은 계정이 맞아야 한다', () => {
  const before = live().cards.length, it = act.addInput('paste', samples[0].name, samples[0].text);
  eq(live().cards.length, before + 1, '카드가 하나 늘어야 함'); ok(live().cards.at(-1).id === `in_${it.id}`, '넣은 자료의 카드');
  act.dropInput(it.id); eq(live().cards.length, before, '빼면 카드도 빠짐');
  act.logout(); ok(!act.login('jiwoo', 'wrong'), '틀린 비밀번호'); ok(!state.user, '들어가면 안 됨');
  ok(act.login('jiwoo', DEMO_PASS) && state.user === 'jiwoo' && !state.welcomed, '맞는 계정이면 환영 화면으로');
  act.reset();
});
await test('5.3', '자료를 한 건 빼고 만들면 그 칸이 비고, 카드는 한 장씩 확인하거나 한꺼번에 확인한다', () => {
  act.reset(); act.persona('doyun');
  ok(!live().seen.chat, '처음에는 확인 전'); act.seeSource('chat'); ok(live().seen.chat, '펼쳐 보면 확인한 것으로 침');
  act.excludeItem('payBoard'); act.collect();
  eq(live().cards.find((c) => c.id === 'k1').approver.v, '', '뺀 자료로 채우던 칸은 비어야 함'); ok(openQuestions().some((q) => q.id === 'k1:missing:approver'), '빈칸은 질문이 됨');
  act.review('k1'); ok(live().reviewed.k1, '한 장 확인'); act.review('k1'); ok(!live().reviewed.k1, '다시 누르면 풀림');
  act.reviewAll(); ok(live().cards.every((c) => live().reviewed[c.id]), '모두 확인');
  const n = live().cards.length; act.reset(); return `카드 ${n}장`;
});
await test('5.4', 'PM은 팀원의 인수인계를 모두 보고, 받은 사람이 수락한 카드를 승인한다. 사원은 자기 것만 본다', () => {
  act.reset(); act.persona('doyun'); ok(isOwner() && !isPm(), '사원은 자기 인수인계의 주인'); eq(visibleAbsences().map((a) => a.id), ['ab-doyun'], '사원은 자기 휴가만 봄');
  act.collect(); act.reviewAll();
  let qs, guard = 0; while ((qs = openQuestions()).length && guard++ < 60) act.answer(qs[0], defaultAnswer(qs[0]), qs[0].options[0]?.label);
  act.confirmPlan(); const to = live().handoff.k1.to; eq(live().handoff.k1.state, 'requested', '요청을 보냄'); act.respond('k1', 'accepted');
  act.persona('jiwoo'); ok(!isOwner() && isPm(), 'PM은 휴가자가 아니라 승인하는 사람'); eq(visibleAbsences().map((a) => a.id), ['ab-doyun', 'ab-serin'], 'PM은 팀원의 휴가를 모두 봄');
  eq(waitingForPm(), 1, '승인을 기다리는 카드'); act.pmDecide('k1', 'approved'); eq([live().handoff.k1.state, waitingForPm()], ['approved', 0], '승인');
  act.reset(); return `k1 받는 사람 ${to}`;
});

await test('7.1', '업무 카드: 자리를 비우는 사람의 카드와 평소 카드가 한 모양으로 모이고, 받는 쪽이 추천인지 확정인지 구별된다', () => {
  act.reset(); act.persona('jiwoo');
  const first = allCards(), mine = (list) => list.filter((c) => c.who === 'doyun');
  eq([first.length, first.filter((c) => c.full).length, first.filter((c) => !c.full).length], [25, 13, 12], '카드 수');
  eq([mine(first).filter((c) => !c.cover).length, mine(first).filter((c) => c.cover?.to === 'agent').length, cardFacts(first).none.length], [6, 4, 10], '카드를 만들기 전에는 사람에게 갈 카드의 받는 쪽이 없음');
  act.persona('doyun'); act.collect();
  const made = allCards(); eq(cardFacts(made).none.length, 4, '카드를 만들면 받는 쪽 추천이 붙음');
  ok(mine(made).filter((c) => c.cover.to !== 'agent').every((c) => c.cover.soft) && mine(made).filter((c) => c.cover.to === 'agent').every((c) => !c.cover.soft), '사람에게 가는 카드는 확정 전까지 추천');
  act.reviewAll(); let qs, guard = 0; while ((qs = openQuestions()).length && guard++ < 60) act.answer(qs[0], defaultAnswer(qs[0]), qs[0].options[0]?.label);
  act.confirmPlan();
  const done = mine(allCards()); ok(done.every((c) => !c.cover.soft && c.checked && !c.gaps), '확정하면 추천 표시와 빈칸이 사라짐');
  ok(done.filter((c) => c.cover.to !== 'agent').every((c) => c.cover.state === 'requested'), '받을 사람에게 요청이 감');
  const solo = made.filter((c) => !c.full && !c.cover).map((c) => c.id); act.reset(); return `받을 사람이 없는 평소 카드 ${solo.join(' ')}`;
});
await test('7.2', '자리에 있는 사람: 한 주를 통째로 비우는 사람만 빼고, 남는 시간을 더한다', () => {
  const s = spareFacts();
  eq([s.here.length, s.hours, s.away], [7, 62, ['doyun', 'serin']], '다음 주');
  ok(!s.here.includes('doyun') && s.here.includes('serin'), '하루만 겹치는 사람은 자리에 있는 것으로 셈');
});
await test('7.3', '주간 보고서: 문장마다 출처가 있고, 받는 쪽이 추천일 뿐이면 그렇게 적는다', () => {
  act.reset(); act.persona('doyun'); act.collect(); act.persona('jiwoo');
  const w = weekly(), text = (id) => w.sections.find((x) => x.p.id === id).lines.map((l) => l.t).join(' ');
  eq(w.sections.map((x) => x.p.id), ['pay', 'partner', 'mobile'], '일정이 있는 프로젝트');
  ok(w.sections.every((x) => x.lines.length >= 2 && x.lines.every((l) => l.t && l.s.length)) && w.todo.every((l) => l.s.length), '모든 문장에 출처');
  ok(w.head.includes('2명이 자리를 비워요') && w.head.includes('62시간'), '머리말의 숫자');
  ok(text('pay').includes('추천, 확정 전') && !text('pay').includes('정해졌어요'), '추천을 확정처럼 적지 않음');
  ok(text('pay').includes('윤하린 님이 두 곳에 필요해요') && text('partner').includes('받을 사람이 없는 업무'), '겹친 일정과 받을 사람 없는 업무');
  ok(w.todo.some((l) => l.t.includes('확정하기')) && w.todo.some((l) => l.t.includes('겹친 일정 풀기')), '정할 일');
  const copy = weeklyText(w); ok(copy.includes('결제 개편') && !/undefined|null|NaN/.test(copy), '글로 복사');
  act.reset(); return w.head;
});
await test('7.4', '인수인계 문서: 카드 한 장이 한 줄이고, 빈칸은 빈칸이라고 적는다', () => {
  act.reset(); act.persona('doyun'); act.collect();
  const rows = handoverDoc(J).flatMap((x) => x.rows);
  eq([rows.length, rows.filter((r) => r.to === 'agent').length, rows.filter((r) => !r.to).length], [10, 4, 0], '줄 수와 받는 쪽');
  ok(rows.every((r) => r.title && r.due && r.soft), '확정 전에는 추천으로 표시'); ok(rows.some((r) => r.gaps.length), '빈칸이 남은 카드는 그대로 드러남');
  const n = rows.filter((r) => r.gaps.length).length; act.reset(); return `빈칸이 남은 카드 ${n}장`;
});
await test('7.5', '카드의 칸을 직접 적으면 내가 적은 값이 되고 그 질문이 사라진다. 직접 더한 카드는 기한과 다음 행동을 갖는다', () => {
  act.reset(); act.persona('doyun'); act.collect();
  ok(openQuestions().some((q) => q.id === 'k2:missing:approver'), '처음에는 승인자를 물음'); ok(!act.setField('k2', 'approver', ''), '빈 값은 받지 않음');
  ok(act.setField('k2', 'approver', '한지우'), '적기'); const k2 = live().cards.find((c) => c.id === 'k2');
  eq([k2.approver.v, k2.approver.by], ['한지우', 'me'], '내가 적은 값'); ok(!openQuestions().some((q) => q.id === 'k2:missing:approver'), '그 질문은 사라짐');
  const before = live().cards.length; act.addCard('장애 연락망 고치기', 'pay', { due: '2026-12-02', next: '연락망 문서를 고쳐요' });
  const c = live().cards.at(-1); eq([live().cards.length, c.kind, c.due.v, c.next.v, c.required.includes('due')], [before + 1, 'deadline', '2026-12-02', '연락망 문서를 고쳐요', true], '기한이 있는 카드');
  act.addCard('회의록 찾아 두기', 'pay'); eq([live().cards.at(-1).kind, live().cards.at(-1).required.includes('due')], ['inbox', false], '기한이 없는 카드');
  act.reset();
});

await test('7.6', 'AI에게 넘기기: 카드에 적힌 것만 스킬 문서로 옮기고, 빈칸은 빈칸이라고 적는다', () => {
  act.reset(); act.persona('doyun'); act.collect();
  const all = allCards(), k5 = all.find((c) => c.id === 'k5'), k2 = all.find((c) => c.id === 'k2'), w10 = all.find((c) => c.id === 'w10');
  const meta = (c) => ({ who: c.who, to: c.cover?.to, soft: !!c.cover?.soft, absence: c.abs || null, pm: c.abs?.pm });
  const doc = skillDoc(k5.raw, meta(k5)), d = skillData(k5.raw, meta(k5));
  ok(doc.startsWith('---\nname: phew-k5\ndescription: 고객 변경 요청 영향 조사하기'), '머리말에 이름과 설명'); ok(['## 하는 순서', '## 판단 기준과 조심할 것', '## 이렇게 물으면 이렇게 답한다', '## 자료가 있는 곳', '## 비어 있는 칸'].every((h) => doc.includes(h)), '정해진 묶음');
  eq([d.steps.length, d.faq.length, d.schema, d.owner.name], [4, 3, 'phew.workcard/1', '박도윤 님'], '카드의 순서와 문답이 그대로'); ok(doc.includes('회사 밖으로 나가는 답은 사람이 확인한 뒤에 보낸다'), '밖으로 나가는 일의 기준');
  ok(skillData(k2.raw, meta(k2)).blanks.length > 0 && skillDoc(k2.raw, meta(k2)).includes('추천, 확정 전'), '빈칸과 확정 전을 숨기지 않음');
  ok(skillDoc(w10, meta(w10)).includes('카드에 아직 없다') && !/undefined|null|NaN/.test(doc + skillDoc(w10, meta(w10))), '요약뿐인 카드는 없는 것을 없다고 적음');
  act.reset(); return `스킬 문서 ${doc.length}자`;
});
await test('7.7', '쓰는 대로 업무 카드 만들기: 이름표와 번호가 붙은 줄은 그 칸으로 가고, 판 번호와 수치는 날짜로 읽지 않는다', () => {
  const c = extractInput({ id: 't9', kind: 'paste', name: samples[2].name, text: samples[2].text }).card;
  eq([c.title, c.steps.length, c.cautions.length, c.faq.length, c.due.v, c.project], ['결제 장애 첫 대응하기', 3, 1, 1, '', 'pay'], '노하우 메모'); ok(c.why.includes('고객 문의') && c.approver.v === '한지우 님' && c.approver.by === 'me', '이름표가 붙은 값은 내가 적은 값');
  ok(c.files.some((f) => f.name === '결제 장애 대응 순서.docx') && c.tags.includes('노하우') && c.faq[0].a.includes('확인하고 있다고'), '자료와 문답');
  eq([parseDay('모바일 앱 4.2 출시'), parseDay('실패율 0.5%'), parseDay('12월 3일(목)까지'), parseDay('12/4'), parseDay('13/40')], ['', '', '2026-12-03', '2026-12-04', ''], '날짜만 날짜로');
  eq(extractInput({ id: 't8', kind: 'paste', name: '메모', text: '제목: 연동 확인\n언제: 12월 4일\n다음: 시험 결과를 이수아 님과 같이 봐요' }).card.due, { v: '2026-12-04', src: ['t8'], by: 'me' }, '언제 줄');
});
await test('7.8', '역할에 따라 화면이 갈린다. 그날 하는 일은 부재, 일정, 가까운 마감에서 나온다', () => {
  act.reset(); act.persona('jiwoo'); ok(amPm(), '한지우는 운영하는 PM'); act.persona('doyun'); ok(!amPm(), '박도윤은 사원');
  const list = allCards(), d1 = doing('doyun', '2026-12-01', list), d2 = doing('harin', '2026-12-03', list), d3 = doing('doyun', '2026-11-27', list);
  ok(d1.away?.kind === '휴가' && !d3.away, '부재 중인 날과 아닌 날'); eq(d2.events.map((e) => e.time), ['14:00', '15:00'], '윤하린의 12월 3일은 두 일정이 겹침');
  ok(d3.next.length === 2 && d3.next[0].due <= d3.next[1].due && d3.always.length > 0, '가까운 마감 둘과 상시로 맡은 일');
  eq([stateOf({ cover: null }), stateOf({ cover: { to: 'harin', soft: true }, checked: true, gaps: 0 }), stateOf({ cover: { to: 'harin' }, checked: false }), stateOf({ cover: { to: 'sua' }, checked: true, gaps: 1 }), stateOf({ cover: { to: 'sua' }, checked: true, gaps: 0 }), stateOf({ cover: { to: 'pre' }, checked: true, gaps: 0 })], ['gap', 'check', 'check', 'check', 'ok', 'ok'], '열매의 세 가지 상태: 빈자리, 확인 필요, 이어짐');
  act.reset();
});

await test('7.9', '모든 업무 카드가 육하원칙 여섯 칸을 갖고, 칸마다 채워짐, 입력 필요, 확인 필요를 가린다', () => {
  act.reset(); act.persona('jiwoo');
  const list = allCards(); ok(list.length === 25 && list.every((c) => c.raw && sixW(c.raw).length === 6), '25장 모두 여섯 칸');
  const w10 = list.find((c) => c.id === 'w10'), s10 = Object.fromEntries(sixState(w10.raw).map((w) => [w.key, w.s]));
  eq([s10.where, s10.how, s10.what, s10.why], ['need', 'need', 'check', 'ok'], '정산 데이터 검증하기: 어디서와 어떻게는 입력 필요, 무엇을은 AI가 넣어 확인 필요');
  eq([w10.gaps, stateOf(w10)], [2, 'gap'], '빈칸 둘, 이어받을 사람이 없어 빈자리');
  const w1 = list.find((c) => c.id === 'w1'); eq([w1.gaps, stateOf(w1)], [0, 'ok'], '다 채운 카드는 이어짐');
  // 초록은 정보가 있다는 뜻이지 확인했다는 뜻이 아니다: AI 추정값은 채워져 있어도 확인 필요로 남는다
  const one = (done) => sixState({ required: ['done'], done, why: 'x', files: [], faq: [] })[0].s;
  eq([one({ v: '끝', src: [], by: 'guess' }), one({ v: '', src: [], by: 'ai' }), one({ v: '끝', src: [], by: 'me' })], ['check', 'need', 'ok'], '추정값, 빈칸, 직접 넣은 값');
  return `입력 필요한 카드 ${list.filter((c) => c.gaps).length}장`;
});
await test('7.10', '빈칸을 채워 달라고 요청하면 담당자에게 가고, 담당자가 다 채우면 저절로 닫힌다', () => {
  act.reset(); act.persona('jiwoo');
  ok(act.askFill('w10', 'taeo') && !act.askFill('w10', 'taeo'), '같은 카드에 두 번 요청하지 않음'); ok(!act.askFill('w1', 'jiwoo'), '내 카드에는 요청하지 않음');
  eq(openAsks().map((a) => [a.card, a.from, a.to]), [['w10', 'jiwoo', 'taeo']], '열린 요청 한 건');
  const card = () => allCards().find((c) => c.id === 'w10');
  act.setField('w10', 'files', '공유 드라이브/정산'); eq([card().gaps, openAsks().length], [1, 1], '어디서를 채우면 빈칸이 하나 줄고, 남은 빈칸 때문에 요청은 열려 있음');
  act.setField('w10', 'rule', '차이가 0.5%를 넘으면 정산을 멈추고 이수아 님에게 알려요');
  for (const x of card().raw.faq.filter((q) => !q.a)) act.setField('w10', `faq:${x.id}`, '차이가 난 건을 적어 이수아 님에게 알려요');
  eq([card().gaps, openAsks().length], [0, 0], '다 채우면 요청이 닫힘'); ok(card().raw.rule.by === 'me', '직접 넣은 값은 직접 입력으로 남음');
  act.confirmField('w10', 'done'); ok(sixState(card().raw).find((w) => w.key === 'what').s === 'ok', 'AI가 넣은 값은 담당자가 맞다고 하면 채워짐이 됨');
  act.askFill('k1', 'doyun'); act.unask('k1'); ok(!state.team.asks.some((a) => a.card === 'k1'), '요청을 거둘 수 있음');
  act.reset(); ok(!state.team.asks.length && !Object.keys(state.team.fills).length && card().gaps === 2, '처음 상태로 돌리면 요청과 채운 칸도 비워짐');
});
await test('7.11', '한 번에 하나만: 연달아 누르면 한 번만 부르고, 무효가 된 요청의 답은 버리고, 실패하면 다시 할 수 있다', async () => {
  const s = single(); let calls = 0, go; const slow = () => { calls++; return new Promise((r) => { go = r; }); };
  const a = s.run(slow), b = await s.run(slow); ok(b.skipped && calls === 1 && s.busy, '진행 중에는 새 요청을 받지 않음'); go('첫 답'); eq(await a, { value: '첫 답', failed: false }, '첫 요청의 답'); ok(!s.busy, '끝나면 잠금이 풀림');
  const c = s.run(slow); s.cancel(); go('늦은 답'); ok((await c).stale && !s.busy, '처음부터 다시 한 뒤에 온 답은 쓰지 않음');
  let who = 'doyun'; const d = s.run(slow, () => who === 'doyun'); who = 'jiwoo'; go('남의 답'); ok((await d).stale, '보는 사람이 바뀌면 이전 사람의 답을 쓰지 않음');
  const e = await s.run(() => Promise.reject(new Error('x'))); ok(e.failed && !s.busy, '실패하면 잠금이 풀려 다시 할 수 있음');
  return `요청 ${calls}번`;
});

await test('7.12', '넣는 글은 2만 자까지 읽고, 넘으면 얼마나 잘랐는지 함께 알린다', () => {
  const short = clip('짧은 글'), long = clip('가'.repeat(INPUT_MAX + 345));
  eq([short.text, short.cut, short.total], ['짧은 글', 0, 4], '짧은 글은 그대로'); eq([long.text.length, long.cut, long.total], [INPUT_MAX, 345, INPUT_MAX + 345], '긴 글은 앞의 2만 자와 자른 길이');
  eq([clip(null).text, clip(undefined).cut], ['', 0], '글이 아니어도 깨지지 않음');
});

await test('7.13', '서버에서 온 카드의 번호, 프로젝트, 종류, 시간이 정한 모양이 아니면 받지 않는다', () => {
  act.reset(); const abs = JSON.parse(JSON.stringify(state.abs)), id = Object.keys(abs)[0];
  ok(adopt({ abs: JSON.parse(JSON.stringify(abs)) }), '지금 것과 같은 모양은 받음');
  const bad = (x) => { const a = JSON.parse(JSON.stringify(abs)); a[id].cards = [{ id: 'k1', project: 'pay', kind: 'deadline', hours: 3, title: '제목', ...x }]; return adopt({ abs: a }); };
  eq([bad({ id: 'k1" onmouseover="x' }), bad({ project: '<img src=x>' }), bad({ kind: 'script' }), bad({ hours: '3' })], [false, false, false, false], '모양이 틀린 카드');
  ok(cardShape({ id: 'in_t0', project: 'CM', kind: 'skill', hours: 0.5 }) && cardShape({ id: 'n3' }), '넣은 자료와 직접 더한 카드의 번호도 받음'); act.reset();
});

await test('7.14', '그래프 보기는 프로젝트별 묶음이다: 점은 프로젝트, 사람, 카드 셋, 선은 일함, 맡음 둘. 넘길 때는 일정과 부재, 이어받는 관계까지 담는다', () => {
  act.reset(); act.persona('jiwoo');
  const list = allCards(), g = grouped(list, stateOf), kinds = [...new Set(g.nodes.map((n) => n.t))].sort(), rel = [...new Set(g.edges.map((e) => e.t))].sort();
  eq([kinds, rel], [['card', 'person', 'project'], ['owns', 'works']], '점 세 가지, 선 두 가지');
  eq(g.nodes.filter((n) => n.t === 'card').map((n) => n.key).sort(), list.map((c) => c.id).sort(), '카드는 한 장도 빠지지 않고 한 번씩 나옴');
  ok(g.edges.every((e) => g.by.get(e.a).p === g.by.get(e.b).p), '선은 묶음 밖으로 나가지 않음');
  const doyun = g.nodes.filter((n) => n.t === 'person' && n.key === 'doyun').map((n) => n.p).sort(); eq(doyun, ['CM', 'mobile', 'partner', 'pay'], '여러 프로젝트에서 일하는 사람은 프로젝트마다 한 번씩');
  const pos = arrange(g, new Map()), pay = g.by.get('p:pay'), far = (a, b) => Math.hypot(pos.get(a).x - pos.get(b).x, pos.get(a).y - pos.get(b).y);
  ok(g.nodes.every((n) => pos.has(n.id)) && g.nodes.filter((n) => n.p === 'pay').every((n) => far(n.id, 'p:pay') <= pay.halo), '묶음의 점은 모두 그 묶음의 둘레 안에 놓임');
  const ps = g.nodes.filter((n) => n.t === 'project'); ok(ps.every((a, i) => ps.slice(i + 1).every((b) => far(a.id, b.id) >= a.halo + b.halo)), '묶음끼리 겹치지 않음');
  eq(JSON.stringify([...arrange(g, new Map())]), JSON.stringify([...pos]), '같은 자료는 같은 모양');
  eq([carried(g, 'p:pay').length, carried(g, 'u:harin@pay').sort(), near(g, 'c:w3').has('p:pay')], [g.nodes.filter((n) => n.p === 'pay').length, ['c:w3', 'u:harin@pay'], true], '프로젝트를 끌면 묶음이, 사람을 끌면 그 사람의 카드가 함께');
  const full = world(list, stateOf, { file: true, feature: true }), relFull = new Set(full.edges.map((e) => e.t)), text = toText(full, '2026-11-27'), data = toJSON(full, '2026-11-27');
  ok(['cover', 'has', 'away', 'hits', 'uses', 'does'].every((t) => relFull.has(t)) && full.nodes.filter((n) => n.t === 'person' && n.key === 'doyun').length === 1, '넘기는 그래프에는 관계가 모두 있고 사람은 한 번만 나옴');
  ok(data.schema === 'phew.graph/1' && data.nodes.length === full.nodes.length && text.includes('## 업무 카드 25') && text.includes('빈자리'), '글과 데이터로 내보냄');
  return `보는 점 ${g.nodes.length}개와 선 ${g.edges.length}개, 넘기는 점 ${full.nodes.length}개와 선 ${full.edges.length}개`;
});

await test('7.15', '계정이 바뀌면 물어보기에 주고받은 말과 펼친 답, 밝혀 둔 것이 남지 않는다', async () => {
  act.reset(); act.persona('jiwoo');
  if (chat.isOpen()) chat.actions['chat-toggle'](); // 첫 화면의 묻는 칸은 패널을 접었을 때 사용한다.
  await chat.submits.ask({ elements: { q: { value: '지금 누가 뭐 해요?' } } }); await chat.submits.chat({ elements: { q: { value: '빈자리가 어디예요?' } } });
  eq([chat.answerHTML().includes('지금 누가 뭐 해요?'), chat.isOpen(), chat.panelHTML().includes('빈자리가 어디예요?')], [true, true, true], '물은 것이 화면에 있음');
  ok(focus.cards.length + focus.people.length > 0, '답이 가리키는 카드와 사람을 밝힘');
  act.logout();
  eq([chat.answerHTML(), chat.isOpen(), focus.cards.length, focus.people.length], ['', true, 0, 0], '로그아웃하면 대화가 지워지고 기본 열림 상태로 돌아감');
  act.signedIn('doyun'); chat.actions['chat-open']();
  ok(chat.panelHTML().includes('askp-empty') && !chat.panelHTML().includes('빈자리가 어디예요?'), '다음 사람에게는 빈 화면');
  chat.submits.chat({ elements: { q: { value: '오늘 내가 할 일이 뭐예요?' } } }); act.persona('jiwoo');
  eq([chat.isOpen(), chat.answerHTML()], [true, ''], '계정을 바꾸면 빈 물어보기가 열림'); act.reset();
});

await test('7.16', '업무 카드 만들기는 누를 때마다 자료에서 새로 만들고, 그 전의 카드는 되돌릴 수 있다', () => {
  document.documentElement.dataset.motion = 'less'; // 검사에서는 찍는 장면을 건너뛴다
  act.reset(); act.persona('doyun'); act.absence('ab-doyun');
  handover.actions.collect(); const n = live().cards.length; ok(live().collected && n > 0 && state.tab === 'cards', '처음 만들기');
  act.reviewAll(); eq(Object.keys(live().reviewed).length, n, '모두 확인');
  act.excludeItem(absences[0].sources.find((s) => s.items.length).items[0]); handover.actions.collect();
  ok(live().collected && Object.keys(live().reviewed).length === 0, '새로 만들면 확인 표시가 비워짐');
  eq(undo(), '카드 새로 만들기', '되돌릴 이름'); eq(Object.keys(live().reviewed).length, n, '되돌리면 그 전의 카드와 확인 표시가 돌아옴');
  act.persona('jiwoo'); act.absence('ab-doyun'); const before = JSON.stringify(live().cards); handover.actions.collect();
  eq(JSON.stringify(live().cards), before, '주인이 아니면 새로 만들지 못함');
  document.documentElement.dataset.motion = ''; act.reset();
  return `카드 ${n}장`;
});

await test('7.17', '가용 시간 안에서 나눌 수 없어 한도를 풀면, 실제로 푼 한도를 알린다', () => {
  const ctx = ctxOf(J, cards0()); for (const p of Object.values(ctx.cand)) p.base = p.cap; // 모든 후보의 여유를 0시간으로
  const r = assign(ctx), top = Math.max(...Object.values(r.loads).map((x) => x.pct));
  ok(!r.infeasible && r.relaxed >= top, `알리는 한도가 가장 바쁜 사람의 부하보다 작지 않음 (한도 ${r.relaxed}%, 부하 ${top}%)`);
  ok(assign(ctx, 'fit', r.relaxed - 20).relaxed === r.relaxed, '그보다 한 단계 낮은 한도에서는 나눌 수 없음');
  ok(assign(ctxOf(J, cards0())).relaxed === undefined, '가용 시간 안에서 나눌 수 있으면 풀지 않음');
  return `한도 ${r.relaxed}%, 가장 바쁜 사람 ${top}%`;
});

await test('7.18', '업무 카드 만들기: 분수와 보낸 날짜를 기한으로 읽지 않고, 님을 붙여 부른 사람과 판 번호로 시작하는 파일 이름을 읽는다', () => {
  eq([parseDay('문구 정리는 3/4 정도 끝났어요'), parseDay('by 12/3.'), parseDay('12/3.5 판'), parseDay('1/2쯤 왔어요')], ['', '2026-12-03', '', ''], '분수와 문장 끝의 날짜');
  const read = (text, kind = 'paste', name = '메모') => extractInput({ id: 't0', kind, name, text });
  eq(read('제목: 규격 확인 부탁드립니다\n보낸 사람: 파트너 B 담당자\n날짜: 11월 20일\n바뀌는 규격을 12월 9일(수)까지 알려 주세요.').due, '2026-12-09', '보낸 날짜가 아니라 까지 옆의 날짜');
  eq(read('메모\n시안은 2/3 정도 됐어요.\n나머지는 다음 주에 해요.').due, '', '날짜가 없는 글에서 기한을 만들지 않음');
  eq(read('Please check the release notes v2.pdf by 12/4.').due, '2026-12-04', '영어 문장의 by');
  eq(read('세린 님, 시안 12/2까지 부탁해요. 민재 님께도 알려 주세요.').persons.sort(), ['minjae', 'serin'], '이름 두 자에 님');
  eq(read('준비와 대응은 지우개로 지우 듯이').persons, [], '님이 붙지 않은 두 글자는 사람으로 보지 않음');
  eq(read('제목: 5.0 계획\n1월 5일(화)까지 초안을 보내 주세요.\n자료: 5.0 범위 초안.docx').named, ['5.0 범위 초안.docx'], '판 번호로 시작하는 파일 이름은 하나로');
  eq(read('Please check the release notes v2.pdf by 12/4.').named, ['release notes v2.pdf'], '앞에 딸려 온 영어 낱말은 뗌');
});

await test('7.19', '대신 답하기: 묻는 말의 판 번호가 근거의 카드에 없으면 다른 판의 사실로 답하지 않고 넘긴다', () => {
  const cards = answerAll(cards0()), r = (t) => ask(t, { cards, rules: DEFAULT_RULES });
  const no = r('모바일 5.1 출시 체크리스트 어디 있어요?'), yes = r('4.2 출시 체크리스트 어디 있어요?');
  eq([no.route, no.cites.length], ['delegate', 0], '자료에 없는 판'); ok(no.trace.some((t) => t.result.includes('5.1')), '넘긴 까닭을 남김');
  eq(yes.route, 'answer', '있는 판은 그대로 답함');
  eq(runEval(evalset, cards, DEFAULT_RULES).wrongAuto, 0, '개발용 묶음의 잘못된 자동 답변');
});

await test('7.20', '대안 셋을 같은 조건에서 견주고, 먼저 볼 것에 따라 추천이 바뀐다. 직접 고른 대안은 조건이 바뀌어도 그대로다', () => {
  act.reset(); act.persona('doyun'); act.absence('ab-doyun'); act.collect();
  const c = compared(); eq([c.alts.map((a) => a.id), OBJECTIVES.length, PRIORITIES.length], [['fit', 'even', 'auto'], 3, 3], '대안 셋, 먼저 볼 것 셋');
  ok(c.alts.every((a) => a.placed === a.total && !a.relaxed && !a.unauth.length && a.searched > 0), '세 대안 모두 필수 조건 안에서 모든 카드에 받는 쪽이 있음');
  eq([c.best, plan().objective, plan().recommended, plan().followed], ['fit', 'fit', 'fit', true], '처음에는 추천을 따름');
  const [fit, even, auto] = c.alts; ok(fit.high > even.high && even.busiest.pct < fit.busiest.pct, '연속성 우선은 잘 아는 사람에게 더 많이, 균형 우선은 가장 큰 부담이 더 낮게');
  eq([auto.sameAs, auto.drafts, c.why], ['fit', 0, 'high'], '초안을 맡길 카드가 없으면 자동화 우선은 연속성 우선과 같다고 알리고, 추천한 까닭은 다른 대안과 견줘 적음');
  act.priority('even'); eq([compared().best, plan().objective, compared().why, plan().followed], ['even', 'even', 'load', true], '부담 균형을 먼저 보면 추천이 바뀜');
  act.priority('keep'); act.objective('even'); eq([plan().objective, plan().recommended, plan().followed], ['even', 'fit', false], '직접 고르면 추천과 달라도 그 대안');
  act.condition('ev3'); eq(plan().objective, 'even', '조건이 바뀌어도 고른 대안은 그대로'); ok(compared().alts[0].searched !== fit.searched, '조건이 바뀌면 다시 견줌');
  act.objective(''); eq([plan().objective, plan().followed], [compared().best, true], '추천 따르기');
  act.condition('ev3'); act.priority('even'); act.confirmPlan(); const d = live().decisions[0], cf = live().confirmed;
  eq([d.alt, d.recommended, d.priority, cf.objective, cf.recommended, d.by], ['부담 균형 우선', '부담 균형 우선', '부담 균형', 'even', 'even', '박도윤 님'], '무엇을 골랐고 추천은 무엇이었는지 기록에 남김');
  eq(plan().objective, 'even', '확정한 뒤에는 확정한 대안'); act.reset();
  return `연속성 ${fit.high}/${fit.people}장, ${fit.busiest.pct}% | 균형 ${even.high}/${even.people}장, ${even.busiest.pct}%`;
});

await test('7.21', '자동화 우선: 초안을 맡길 수 있는 카드는 확인하는 시간만 세고, 사람 손을 줄이는 것을 먼저 보면 추천된다', () => {
  const cards = answerAll(cards0()), human = cards.filter((x) => !x.skill).slice(0, 4).map((x) => x.id);
  const ctx = ctxOf(J, cards.map((x) => (human.includes(x.id) ? { ...x, draft: 0.5 } : x)));
  const fit = altFacts(ctx, 'fit'), auto = altFacts(ctx, 'auto');
  ok(auto.drafts > 0 && auto.drafts <= 4 && fit.drafts === 0, `초안을 쓰는 카드 (${auto.drafts}장)`);
  ok(auto.busiest.hours < fit.busiest.hours, `가장 큰 부담이 줄어듦 (${fit.busiest.hours}시간에서 ${auto.busiest.hours}시간)`);
  const a = compare(ctx, 'auto'), k = compare(ctx, 'keep');
  eq([a.best, a.why, a.alts[2].sameAs], ['auto', 'agent', null], '사람 손 줄이기를 먼저 보면 자동화 우선을 추천');
  ok(k.alts.find((x) => x.id === 'auto').placed === cards.length, '자동화 우선에서도 모든 카드에 받는 쪽이 있음');
  const base = ctxOf(J, cards); eq(JSON.stringify(altFacts(base, 'auto').routes), JSON.stringify(altFacts(base, 'fit').routes), '초안을 맡길 카드가 없으면 연속성 우선과 같은 배정');
  return `초안 ${auto.drafts}장, 가장 큰 부담 ${fit.busiest.hours}시간에서 ${auto.busiest.hours}시간`;
});

// ---------------------------------------------------------------- 9. 보강: 날짜가 아닌 값, 가용 시간이 없는 사람, 그대로 들어가던 값
await test('9.1', '날짜가 아닌 값이 와도 날짜 계산이 끝난다 (기한 칸에 글이 들어오거나 저장된 값이 깨졌을 때)', () => {
  const { bizDays, addBiz } = engineMore;
  eq([bizDays('zzz', '2026-12-03'), bizDays('2026-11-27', '다음 주 금요일'), bizDays(undefined, null)], [0, 0, 0], '세지 않고 0');
  eq(bizDays('2026-11-27', '2026-12-03'), 4, '날짜는 그대로 센다');
  eq(addBiz('zzz', 3), 'zzz', '옮기지 않고 받은 값을 돌려준다');
  eq(addBiz('2026-11-27', 3), '2026-12-02', '날짜는 그대로 옮긴다');
});
await test('9.2', '기한을 묻는 질문에 날짜로 읽을 수 없는 답이 오면 기한을 바꾸지 않는다', () => {
  const from = cards0().find((c) => (c.required || []).includes('due')), card = { ...from, due: { v: '', src: [], by: 'ai' }, conflicts: [] }; // 기한이 빈 카드
  ok(card, '기한을 묻는 카드가 있다');
  const q = questions(card).find((x) => x.type === 'missing' && x.field === 'due'), before = card.due?.v || '';
  eq(applyAnswer(card, q, '다음 주 금요일쯤').due?.v || '', before, '읽지 못한 글은 넣지 않는다');
  eq(applyAnswer(card, q, '12월 4일').due.v, '2026-12-04', '날짜는 넣는다');
});
await test('9.3', '가용 시간이 0 이하인 사람에게는 카드를 주지 않고, 그 사람의 부하는 넘친 것으로 본다', () => {
  const live = { cards: answerAll(cards0()), conditions: [{ type: 'capacity', person: 'minjae', cap: -24 }], today: '2026-11-27', wishes: [] };
  const ctx = buildCtx(J, live), a = assign(ctx, 'fit');
  ok(ctx.cand.minjae.cap <= 0, '조건으로 가용 시간이 없어진 사람');
  ok(!Object.values(a.routes).includes('minjae'), '그 사람에게 간 카드가 없다');
  ok(loads({ ...a.routes, [ctx.cards[0].id]: 'minjae' }, ctx).minjae.pct > LOAD_LIMIT, '손으로 옮기면 넘친 것으로 나온다');
});
await test('9.4', '배정 탐색에는 상한이 있고, 기본 시나리오는 상한에 닿지 않는다', () => {
  const ctx = buildCtx(J, { cards: answerAll(cards0()), conditions: [], today: '2026-11-27', wishes: [] }), a = assign(ctx, 'fit');
  ok(a.searched < engineMore.SEARCH_MAX && !a.partial, `${a.searched}가지`);
  const many = { ...ctx, cards: Array.from({ length: 14 }, (_, i) => ({ ...ctx.cards.find((c) => !c.skill), id: `x${i}`, hours: 0 })) };
  const t0 = performance.now(), b = assign(many, 'fit');
  ok(b.partial && b.searched === engineMore.SEARCH_MAX && performance.now() - t0 < 5000, `${b.searched}가지, ${Math.round(performance.now() - t0)}ms`);
});
await test('9.5', '카드의 순서와 조심할 것은 목록일 때만 센다 (목록이 아닌 값의 길이를 화면에 찍지 않는다)', () => {
  const l = live('ab-doyun'), kept = [l.cards, l.collected], odd = { ...cards0()[0], steps: { length: '<b>' }, cautions: 'abc' };
  try {
    l.cards = [odd]; l.collected = true; act.refresh();
    const k = allCards().find((c) => c.id === odd.id).know;
    eq([k.steps, k.cautions], [0, 0], '세지 않는다');
  } finally { [l.cards, l.collected] = kept; act.refresh(); }
});

const pass = results.filter((r) => r.ok).length;
document.title = `${pass === results.length ? 'PASS' : 'FAIL'} ${pass}/${results.length}`;
document.getElementById('out').textContent = JSON.stringify(results, null, 1);
