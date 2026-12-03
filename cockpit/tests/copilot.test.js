// 콕핏 챗박스 엔진(src/copilot.js) 검사. tests/copilot.html 로 열면 결과가 <pre id="out"> 에 JSON 으로 남는다.
import { absences, org } from '../src/data.js';
import { act, state, live, openQuestions, defaultAnswer } from '../src/store.js';
import { reply, starters, nowLine } from '../src/copilot.js';

// 주소에 ask 를 붙이면 검사 대신 그 물음의 답을 그대로 보여 준다 (손으로 살필 때).
//   tests/copilot.html?ask=지금 누가 뭐 해요&ask=다음 주 일정&me=doyun&state=collected   (state: collected, confirmed)
const Q = new URLSearchParams(location.search), asks = Q.getAll('ask');
const results = [];
const test = async (id, name, fn) => {
  if (asks.length) return;
  try { const info = await fn(); results.push({ id, name, ok: true, info: info ?? '' }); }
  catch (e) { results.push({ id, name, ok: false, info: String(e.message || e) }); }
};
const eq = (a, b, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} 기대 ${JSON.stringify(b)}, 실제 ${JSON.stringify(a)}`); };
const ok = (v, m) => { if (!v) throw new Error(m); };

const GLYPH = new RegExp(`[${[0xb7, 0x2014, 0x2192, 0x203a, 0x2022, 0x318d].map((c) => String.fromCharCode(c)).join('')}]`); // 가운뎃점, 줄표, 화살표 같은 군더더기 글자
const KINDS = ['now', 'person', 'project', 'away', 'cover', 'gap', 'schedule', 'clash', 'spare', 'todo', 'knowledge', 'help', 'unknown'];
const all = (r) => [r.text, ...r.rows.map((x) => x.text)].join(' | ');
const fresh = (who = 'jiwoo') => { act.persona(who); act.reset(); };                       // 처음 상태 (박도윤 님은 아직 카드를 만들지 않음)
const collected = () => { act.persona('doyun'); act.reset(); act.collect(); };               // 박도윤 님이 카드를 만든 상태 (받는 쪽은 추천)
const confirmed = () => { collected(); act.reviewAll(); let qs, guard = 0; while ((qs = openQuestions()).length && guard++ < 60) act.answer(qs[0], defaultAnswer(qs[0]), qs[0].options[0]?.label); act.confirmPlan(); };
const kinds = (list, opt) => list.map((q) => reply(q, opt).kind);
// 답의 모양이 약속과 같은지: 종류, 글, 줄 여덟 개 이하, 열 수 있는 것, 군더더기 글자 없음
function shape(r, q) {
  ok(KINDS.includes(r.kind) && typeof r.text === 'string' && r.text.length > 0, `${q}: 종류와 글`);
  ok(Array.isArray(r.rows) && r.rows.length <= 8 && r.rows.every((x) => typeof x.text === 'string' && x.text && (!x.tone || ['danger', 'warn'].includes(x.tone))), `${q}: 줄`);
  ok(r.refs.every((x) => ['card', 'person', 'project', 'day'].includes(x.t) && x.id && x.label), `${q}: 열 수 있는 것`);
  ok(r.src.every((x) => ['card', 'cal', 'abs', 'board', 'doc'].includes(x)) && Array.isArray(r.suggest) && r.suggest.length <= 4, `${q}: 출처와 이어 물을 것`);
  ok(!GLYPH.test(all(r)) && !/undefined|null|NaN|\[object/.test(all(r)), `${q}: 군더더기 글자나 빈 값 (${all(r)})`);
  ok(!r.error, `${q}: 계산 오류 ${r.error}`);
}

await test('8.1', '지금 누가 뭐 해요: 사람마다 그날 하는 일을 한 줄씩, 날짜를 말하면 그날로', () => {
  fresh();
  const r = reply('지금 누가 뭐 해요?'); shape(r, '지금');
  eq([r.kind, r.rows.length, r.focus.day], ['now', org.members.length, '2026-11-27'], '오늘');
  ok(r.text.includes('11월 27일(금)') && r.text.includes('8명') && r.rows.every((x) => x.who), '머리말과 사람');
  eq(kinds(['현황 알려줘', '오늘 뭐 해', '지금 다들 뭐 하고 있어?']), ['now', 'now', 'now'], '여러 말씨');
  const d3 = reply('12월 3일에 누가 뭐 해요?'), row = (id) => d3.rows.find((x) => x.who === id).text;
  eq([d3.kind, d3.focus.day], ['now', '2026-12-03'], '날짜');
  ok(row('harin').includes('14:00 QA 진행') && row('harin').includes('15:00 출시 점검') && row('doyun').includes('휴가') && d3.text.includes('박도윤 님은 자리를 비워요'), `그날의 일 (${all(d3)})`);
  const p = reply('결제 개편에서 지금 누가 뭐 해요?'); eq([p.kind, p.focus.project, p.rows.length], ['now', 'pay', 4], '프로젝트만');
  return d3.text;
});
await test('8.2', '사람을 짚으면 그 사람의 직무, 그날 하는 일, 카드, 부재가 나온다 (이름 두 자와 나, 내도 알아듣는다)', () => {
  fresh();
  const a = reply('하린이 지금 뭐 해?'), b = reply('윤하린 님 업무 알려줘'), c = reply('도윤 카드'), me = reply('나 지금 뭐 해?', { me: 'doyun' }), mine = reply('내 업무 알려줘', { me: 'doyun' });
  for (const [r, q] of [[a, '하린'], [b, '윤하린'], [c, '도윤'], [me, '나'], [mine, '내']]) shape(r, q);
  eq([a.kind, a.focus.person, b.kind, b.focus.person, c.kind, c.focus.person, me.focus.person, mine.kind, mine.focus.person], ['person', 'harin', 'person', 'harin', 'person', 'doyun', 'doyun', 'person', 'doyun'], '누구인지');
  ok(a.text.includes('윤하린 님은 QA예요') && all(b).includes('결제 개편 QA 최종 점검') && all(b).includes('받을 사람이 없어요'), `윤하린 (${all(b)})`);
  ok(all(c).includes('업무 카드 10장') && all(c).includes('휴가예요') && all(c).includes('아직 시작 전'), `박도윤 (${all(c)})`);
  eq(reply('한지우', { me: 'doyun' }).kind, 'person', '이름만');
  return a.rows[0].text;
});
await test('8.3', '프로젝트를 물으면 진척, 다음 일정, 사람, 받을 사람이 없는 카드가 나온다', () => {
  fresh();
  const pay = reply('결제 개편 어떻게 되고 있어?'), mob = reply('모바일 진척'), ptn = reply('파트너 대시보드 현황');
  for (const [r, q] of [[pay, '결제'], [mob, '모바일'], [ptn, '파트너']]) shape(r, q);
  eq([pay.kind, pay.focus.project, mob.kind, mob.focus.project, ptn.kind, ptn.focus.project], ['project', 'pay', 'project', 'mobile', 'project', 'partner'], '어느 프로젝트인지');
  ok(pay.text.includes('85%') && pay.text.includes('남은 일 3개') && mob.text.includes('79%') && ptn.text.includes('60%'), '보드의 값');
  ok(all(pay).includes('12월 3일(목) 14:00 QA 최종 점검') && all(pay).includes('박도윤 님 부재 중') && all(pay).includes('두 곳에 필요해요') && pay.src.includes('board'), `일정과 위험 (${all(pay)})`);
  return pay.text;
});
await test('8.4', '누가 자리를 비우는지: 날짜(12월 4일, 12/1, 3일, 내일, 다음 주 목요일)를 읽고, 주말은 다음 평일로 본다', () => {
  fresh();
  const two = reply('누가 자리 비워요?'); shape(two, '두 주');
  eq([two.kind, two.rows.filter((x) => x.who).map((x) => x.who)], ['away', ['doyun', 'serin']], '앞으로 두 주');
  ok(two.text.includes('2명') && all(two).includes('함께 자리를 비워요'), `겹치는 날 (${all(two)})`);
  const day = (q) => { const r = reply(q); shape(r, q); return [r.kind, r.focus?.day, r.rows.filter((x) => x.tone).map((x) => x.who).join()]; };
  eq(day('12월 4일에 누가 없어?'), ['away', '2026-12-04', 'doyun,serin'], '월과 일');
  eq(day('12/1에 휴가 누구?'), ['away', '2026-12-01', 'doyun'], '빗금 날짜');
  eq(day('3일에 누가 없어?'), ['away', '2026-12-03', 'doyun'], '날만');
  eq(day('다음 주 목요일에 누가 없어?'), ['away', '2026-12-03', 'doyun'], '요일');
  const sat = reply('내일 누가 없어요?'); eq([sat.focus.day, sat.text.includes('주말이라 다음 평일인 11월 30일(월)')], ['2026-11-30', true], '주말은 다음 평일');
  eq(reply('오늘 누가 없어?').text, '11월 27일(금)에는 모두 자리에 있어요.', '오늘');
  ok(reply('다다음 주에 누가 자리를 비워요?').text.startsWith('다다음 주(12월 7일 ~ 12월 11일)에 1명'), '다다음 주');
  const none = reply('최민재 님 이번 주 휴가인가요?'); eq([none.kind, none.focus.person, none.text], ['away', 'minjae', '최민재 님은 예정된 부재가 없어요.'], '부재가 없는 사람');
  ok(reply('4.2 출시 일정').focus.day !== '2026-04-02', '판 번호는 날짜가 아님');
  return two.text;
});
await test('8.5', '사람이 비면 무엇이 멈추는지: 받는 쪽이 추천일 뿐이면 추천이라고 적고, 확정하면 그 말이 사라진다', () => {
  fresh();
  const q = '박도윤 님이 비면 뭐가 멈춰요?', before = reply(q); shape(before, q);
  eq([before.kind, before.focus.person, before.focus.risk], ['cover', 'doyun', true], '종류');
  ok(before.text.includes('10장 가운데 6장은 아직 받을 사람이 없어요') && before.rows.some((x) => x.tone === 'danger' && x.text.includes('6장')), `처음 (${all(before)})`);
  const light = reply('윤하린이 비면 뭐가 멈춰?'); shape(light, '윤하린');
  ok(light.rows.some((x) => x.tone === 'danger' && x.text.includes('받을 사람이 없어요')) && all(light).includes('받을 사람은 최민재 님이에요') && all(light).includes('12월 3일(목)에 잡힌 일정'), `평소 카드 (${all(light)})`);
  collected();
  const soft = reply(q, { me: 'jiwoo' }); shape(soft, '추천');
  ok(soft.text.includes('모두 받는 쪽이 잡혀 있어요') && soft.text.includes('추천이고 확정 전'), `추천 (${soft.text})`);
  ok(soft.rows.filter((x) => x.who && x.who !== 'doyun').length >= 2 && soft.rows.filter((x) => x.who && x.who !== 'doyun').every((x) => x.text.includes('(추천, 확정 전)')) && !soft.rows.some((x) => x.tone === 'danger'), `사람에게 가는 줄은 모두 추천 (${all(soft)})`);
  const one = reply('정산 메일은 누가 보내요?', { me: 'jiwoo' }); shape(one, '카드');
  ok(one.kind === 'cover' && one.refs.some((x) => x.t === 'card' && x.id === 'k8') && one.text.includes('박도윤 님의 업무예요') && all(one).includes('에이전트가 해요'), `카드를 짚어 물음 (${all(one)})`);
  const mine = reply('내 카드는 누가 받아요?', { me: 'doyun' }); eq([mine.kind, mine.focus.person], ['cover', 'doyun'], '내 카드');
  eq(kinds(['박도윤 대신 누가 해?', '도윤이 휴가 가면 누가 받아?'], { me: 'jiwoo' }), ['cover', 'cover'], '대신');
  const opt = reply('받을 사람 대안 비교해 줘', { me: 'jiwoo' }); shape(opt, '대안');
  ok(opt.kind === 'cover' && opt.focus.person === 'doyun' && opt.rows.length === 3 && opt.text.includes('대안 3가지') && opt.text.includes('추천은 업무 연속성 우선이에요') && opt.text.includes('448가지') && opt.text.includes('확정 전') && opt.rows[0].text.startsWith('업무 연속성 우선') && opt.rows[0].text.includes('(추천, 지금 고른 대안)') && opt.rows[1].text.startsWith('부담 균형 우선') && opt.rows.slice(0, 2).every((x) => /\d+\/\d+시간/.test(x.text)) && opt.rows[2].text.startsWith('자동화 우선') && opt.rows[2].text.includes('같아요'), `대안 비교 (${all(opt)})`);
  const got = reply('넘겨받는 카드가 있어요?', { me: 'harin' }); ok(got.kind === 'cover' && got.rows.length > 0 && got.rows.every((x) => x.text.includes('(추천, 확정 전)')), `넘겨받는 카드 (${all(got)})`);
  confirmed();
  const firm = reply(q, { me: 'jiwoo' }); shape(firm, '확정');
  ok(firm.text.includes('모두 받는 쪽이 정해졌어요') && !all(firm).includes('추천'), `확정 (${all(firm)})`);
  fresh(); return soft.text;
});
await test('8.6', '받을 사람이 없는 카드: 처음에는 10장, 카드를 만들면 4장. 콕핏에 위험을 밝히라고 알린다', () => {
  fresh();
  const a = reply('받을 사람 없는 카드 알려줘'); shape(a, '처음');
  eq([a.kind, a.focus.risk, a.rows.length <= 8], ['gap', true, true], '종류'); ok(a.text.includes('10장') && a.rows.every((x) => x.tone === 'danger'), a.text);
  eq(kinds(['대무자 없는 업무 뭐 있어?', '위험한 거 있어?', '담당자가 없는 카드']), ['gap', 'gap', 'gap'], '여러 말씨');
  const p = reply('결제 개편에서 받을 사람이 없는 카드'); ok(p.focus.project === 'pay' && p.rows.every((x) => x.p === 'pay'), '프로젝트만');
  collected();
  const b = reply('받을 사람 없는 카드 알려줘', { me: 'jiwoo' }); shape(b, '카드를 만든 뒤');
  eq([b.text, b.rows.map((x) => x.cards[0]).sort()], ['이어받을 사람이 없는 빈자리 카드는 4장이에요. 가장 가까운 마감은 12월 1일(화)이에요.', ['w10', 'w11', 'w3', 'w7']], '네 장');
  ok(b.rows.every((x) => x.text.includes('받을 사람 없음')), '평소 카드는 받을 사람');
  fresh(); return a.text;
});
await test('8.7', '일정: 하루, 한 주, 프로젝트, 사람으로 묻는다. 겹치는 날과 맡은 사람이 없는 날을 표시한다', () => {
  fresh();
  const d3 = reply('12월 3일 일정 알려줘'); shape(d3, '하루');
  eq([d3.kind, d3.focus.day], ['schedule', '2026-12-03'], '하루');
  ok(d3.text.includes('프로젝트 일정 3건') && d3.text.includes('사람별 일정 4건') && all(d3).includes('QA 최종 점검 14:00') && all(d3).includes('스토어 제출 (핵심 일정)'), `그날 (${all(d3)})`);
  ok(d3.rows.some((x) => x.who === 'harin' && x.tone === 'danger' && x.text.includes('겹쳐요')) && d3.rows.some((x) => x.who === 'doyun' && x.text.includes('휴가로 자리를 비워요')), '겹침과 부재');
  const wk = reply('다음 주 일정'); shape(wk, '한 주');
  ok(wk.kind === 'schedule' && wk.text.includes('다음 주(11월 30일 ~ 12월 4일)') && wk.rows.length <= 5 && wk.rows.every((x) => x.day >= '2026-11-30' && x.day <= '2026-12-04'), `다음 주 (${all(wk)})`);
  ok(wk.rows.find((x) => x.day === '2026-12-03').tone === 'danger', '겹치는 날');
  eq(reply('이번 주 마감 뭐 있어?').text, '이번 주(11월 23일 ~ 11월 27일)에는 잡힌 일정과 마감이 없어요.', '빈 주');
  const pay = reply('결제 개편 일정'); ok(pay.kind === 'schedule' && pay.focus.project === 'pay' && pay.text.includes('결제 개편의') && !all(pay).includes('스토어 제출'), `프로젝트 (${all(pay)})`);
  const who = reply('윤하린 님 12월 3일 일정'); ok(who.kind === 'schedule' && who.focus.person === 'harin' && !who.text.includes('프로젝트 일정'), `사람 (${all(who)})`);
  eq(kinds(['다음 주', '12월 3일']), ['schedule', 'schedule'], '날짜만 말해도');
  const open = reply('결제 개편 오픈이 언제예요?'), qa = reply('QA 최종 점검 언제야?'), note = reply('오픈 공지는 누가 써요?'), review = reply('디자인 리뷰 몇 시야?');
  for (const [r, q] of [[open, '오픈'], [qa, 'QA'], [note, '공지'], [review, '리뷰']]) { shape(r, q); eq(r.kind, 'schedule', `일정의 이름: ${q}`); }
  eq([open.text, open.focus.day, open.rows[0].text], ['결제 개편의 오픈은 12월 8일(화)예요. 평일로 7일 남았어요.', '2026-12-08', '이 프로젝트의 핵심 일정이에요'], '오픈');
  ok(qa.text.includes('12월 3일(목) 14:00이에요') && qa.rows.some((x) => x.tone === 'warn' && x.text.includes('박도윤 님이 자리를 비워요')), `점검 (${all(qa)})`);
  ok(note.focus.person === 'jiwoo' && note.text.includes('한지우 님의 일정으로 잡혀 있어요') && review.text.includes('11:00이에요') && review.text.includes('오세린 님과 최민재 님'), `누구의 일정 (${note.text} / ${review.text})`);
  return d3.text;
});
await test('8.8', '겹치는 일정: 같은 날 두 곳에 필요한 사람과, 풀 실마리가 되는 그날의 카드와 대무자', () => {
  fresh();
  const r = reply('겹치는 일정 있어?'); shape(r, '겹침');
  eq([r.kind, r.focus, r.text], ['clash', { person: 'harin', day: '2026-12-03' }, '12월 3일(목)에 윤하린 님이 두 곳에 필요해요.'], '누가 언제');
  ok(all(r).includes('14:00 QA 진행 (결제 개편)') && all(r).includes('15:00 출시 점검 (모바일 앱 4.2)') && all(r).includes('받을 사람은 최민재 님이에요') && all(r).includes('받을 사람이 없어요'), `실마리 (${all(r)})`);
  ok(all(r).includes('12월 4일(금)에는 박도윤 님과 오세린 님이 함께 자리를 비워요'), '부재가 겹치는 날');
  eq(kinds(['두 곳에 필요한 사람 있어?', '일정 충돌']), ['clash', 'clash'], '여러 말씨');
  eq(reply('12월 1일에 겹치는 일정 있어?').text, '같은 날 두 곳에 필요한 사람은 없어요.', '없는 날');
  return r.rows[0].text;
});
await test('8.9', '누가 여유 있는지: 한 주를 통째로 비우는 사람은 빼고, 카드를 짚으면 받을 사람 후보를 견준다', () => {
  fresh();
  const r = reply('누가 여유 있어요?'); shape(r, '여유');
  eq([r.kind, r.rows[0].who, r.focus.person, r.rows.filter((x) => x.value).some((x) => x.who === 'doyun'), r.rows.at(-1).text.includes('빼고 봤어요')], ['spare', 'taeo', 'taeo', false, true], '가장 여유 있는 사람. 한 주를 비우는 사람은 순서에 넣지 않고 뺐다고 적음');
  ok(r.text.includes('11월 30일 ~ 12월 4일') && r.text.includes('14시간') && r.rows.find((x) => x.who === 'serin').text.includes('교육'), `그 주 (${all(r)})`);
  eq(kinds(['한가한 사람 누구야', '누구한테 맡길까?']), ['spare', 'spare'], '여러 말씨');
  const busy = reply('누가 제일 바빠?'); eq([busy.kind, busy.rows[0].who, busy.text.startsWith('지금 가장 바쁜 사람은 한지우 님이에요.') && busy.rows[0].value === '남는 시간 4시간' && /마감 \d+건|일정 \d+건/.test(busy.rows[0].text)], ['spare', 'jiwoo', true], '가장 바쁜 사람: 물은 말로 답하고 마감과 일정을 세어 붙임');
  ok(reply('박도윤 님 받을 사람 대안 비교해 줘').text.includes('박도윤 님은 아직 카드를 만들지 않았어요') && reply('대안 비교해 줘').text.startsWith('오세린 님의 업무 카드 3장을 넘기는 대안 3가지를 같은 조건에서 견줬어요'), '카드를 만들기 전에는 견줄 수 없다고 말하고, 카드가 있는 부재를 먼저 견줌');
  collected();
  const c = reply('환불 문의 누구한테 맡길까?', { me: 'jiwoo' }); shape(c, '후보');
  ok(c.kind === 'spare' && c.text.includes('환불 예외 문의에 답하기') && c.text.includes('추천돼 있어요') && c.rows.some((x) => x.who === 'harin' && x.text.includes('관련도') && /\d+\/\d+시간/.test(x.text)), `후보 (${all(c)})`);
  fresh(); return r.text;
});
await test('8.10', '정할 일과 챙길 일: PM과 팀원의 답이 다르고, 처음 보여 주는 질문도 다르다', () => {
  fresh();
  const pm = reply('내가 정할 일이 뭐예요?', { me: 'jiwoo' }), me = reply('오늘 내가 할 일이 뭐예요?', { me: 'doyun' }); shape(pm, 'PM'); shape(me, '팀원');
  eq([pm.kind, me.kind, pm.text === me.text], ['todo', 'todo', false], '둘 다 할 일이지만 다른 답');
  ok(pm.text.includes('정할 일') && pm.rows.some((x) => x.tone === 'danger' && x.text.includes('받을 사람이 없는 업무 카드 10장')) && pm.rows.some((x) => x.who === 'harin' && x.text.includes('겹친 일정')), `PM (${all(pm)})`);
  ok(me.text.includes('챙길 일') && me.rows[0].text.includes('휴가까지 평일 1일') && me.rows[0].text.includes('아직 시작 전') && me.focus.person === 'doyun', `팀원 (${all(me)})`);
  eq(kinds(['승인할 것 있어?', '뭐부터 해야 해?'], { me: 'jiwoo' }), ['todo', 'todo'], '여러 말씨');
  const s1 = starters('jiwoo'), s2 = starters('doyun'), s3 = starters('harin');
  ok(s1.length >= 3 && s1.length <= 4 && s2.length >= 3 && s2.length <= 4 && JSON.stringify(s1) !== JSON.stringify(s2) && s3.includes('넘겨받는 카드가 있어요?'), '처음 질문');
  for (const [who, list] of [['jiwoo', s1], ['doyun', s2], ['harin', s3]]) for (const q of list) { const r = reply(q, { me: who }); shape(r, q); ok(!['unknown', 'help'].includes(r.kind), `처음 질문에는 답해야 함: ${q} (${r.kind})`); }
  collected();
  const mid = reply('오늘 내가 할 일이 뭐예요?', { me: 'doyun' }); ok(mid.rows.some((x) => x.text === `답할 질문이 ${openQuestions('ab-doyun').length}개 남았어요`), `남은 질문 (${all(mid)})`);
  const soft = reply('내가 정할 일이 뭐예요?', { me: 'jiwoo' }); ok(soft.rows.some((x) => x.text.includes('추천한 받는 쪽') && x.text.includes('확정해야')), `추천을 확정 (${all(soft)})`);
  confirmed(); act.respond('k1', 'accepted');
  const wait = reply('승인할 것 있어?', { me: 'jiwoo' }); ok(wait.rows.some((x) => x.text === '받은 사람이 수락한 카드 1장을 승인해야 해요' && x.cards[0] === 'k1'), `승인 대기 (${all(wait)})`);
  fresh(); return `${pm.text} / ${me.text}`;
});
await test('8.11', '그 밖의 물음은 업무 카드에서 찾는다. 근거가 있으면 카드와 함께 답하고, 없으면 지어내지 않고 물어볼 사람을 알려 준다', () => {
  fresh();
  const f = reply('결제 QA 계획 문서 어디 있어요?'); shape(f, '파일');
  ok(f.kind === 'knowledge' && f.refs.some((x) => x.t === 'card' && ['k1', 'w1', 'w3'].includes(x.id)) && f.text.includes('컨플루언스/결제 개편') && f.src.join() === 'card', `파일 위치 (${all(f)})`);
  const w = reply('정산 데이터 검증은 어떻게 해요?'); shape(w, '평소 카드');
  ok(w.kind === 'knowledge' && w.refs[0].id === 'w10' && w.text.includes('주문 원장') && all(w).includes('강태오 님의 업무 카드') && all(w).includes('받을 사람이 없어요'), `요약만 있는 카드 (${all(w)})`);
  const who = reply('12월 리포트 쓰기는 누가 승인해요?'), why = reply('출시 체크리스트 관리하기는 왜 해요?'); shape(who, '칸'); shape(why, '칸');
  ok(who.kind === 'knowledge' && who.refs[0].id === 'w5' && who.text.includes('승인하는 사람: 한지우 님') && why.refs[0].id === 'w8' && why.text.includes('이유:'), `카드를 짚어 칸을 물으면 그 칸의 값 (${who.text} / ${why.text})`);
  const no = reply('파트너 B 수수료가 몇 %예요?'); shape(no, '없는 값');
  ok(['knowledge', 'unknown'].includes(no.kind) && !/\d+\s*%/.test(all(no)) && /(적혀 있지 않아요|찾지 못했어요)/.test(no.text), `지어내지 않음 (${all(no)})`);
  ok(no.kind !== 'knowledge' || no.rows.every((x) => x.text.includes('에게 물어보세요')), '물어볼 사람');
  const ap = reply('환불 예외 승인은 누가 해요?'); shape(ap, '빈칸'); ok(ap.kind === 'knowledge' && ap.text.includes('적혀 있지 않아요') && ap.rows[0].who === 'doyun', `카드의 빈칸은 빈칸이라고 (${all(ap)})`);
  for (const q of ['오늘 점심 메뉴 뭐예요?', 'asdf qwer zxcv', '주식 뭐 사야 해요?']) { const r = reply(q); shape(r, q); ok(r.kind === 'unknown' && r.rows.length === 0 && r.refs.length === 0 && r.suggest.length >= 3, `모르는 물음: ${q} (${r.kind}: ${all(r)})`); }
  eq(kinds(['', '   ', '안녕', '뭐 할 수 있어?']), ['help', 'help', 'help', 'help'], '도움말');
  const v5 = reply('모바일 5.0 일정은 언제 시작해요?'); shape(v5, '없는 판');
  ok(v5.kind === 'knowledge' && v5.text.startsWith('5.0은 업무 카드와 일정에 없어요') && !all(v5).includes('출시 점검') && v5.rows[0].who === 'minjae', `없는 판을 있는 판으로 답하지 않음 (${all(v5)})`);
  const priv = reply('한지우 님 개인 연락처 좀 알려 주세요'); shape(priv, '개인 정보'); ok(priv.kind === 'knowledge' && priv.text.includes('답하지 않아요') && !priv.rows.length && !priv.refs.length, `개인 정보 (${all(priv)})`);
  const call = reply('결제 장애가 나면 누구한테 알려요?'); shape(call, '키워드'); ok(call.kind === 'knowledge' && call.text.includes('‘결제 장애’가 들어간 연락') && call.text.includes('부르기로'), `정한 키워드 (${call.text})`);
  return `${f.text} / ${no.text}`;
});
await test('8.12', '한 줄 요약과 이어 묻기: nowLine 은 콕핏이 그대로 쓰고, 답이 권하는 질문은 다시 물어도 답이 나온다', () => {
  fresh();
  eq([nowLine('harin', '2026-12-03'), nowLine('doyun', '2026-12-01'), nowLine('sua', '2026-12-01'), nowLine('haeun', '2026-11-27')],
    ['14:00 QA 진행, 15:00 출시 점검', '휴가 (12월 4일까지)', '정산 확인', '파트너 B와 연동 일정 협의하기 (12월 10일까지)'], '한 줄');
  ok(typeof nowLine('jiwoo') === 'string' && nowLine('partnerb', '2026-11-27') === '잡힌 일이 없어요', '기본 날짜와 일이 없는 사람');
  collected();
  ok(!nowLine('harin', '2026-12-01').includes('맡는 중'), `AI 추천만으로 실제 배정을 완료했다고 표시하지 않는다 (${nowLine('harin', '2026-12-01')})`);
  const asked = ['지금 누가 뭐 해요?', '윤하린 님 업무 알려줘', '결제 개편 어떻게 되고 있어?', '누가 자리 비워요?', '박도윤 님이 비면 뭐가 멈춰요?', '받을 사람 없는 카드 알려줘', '다음 주 일정', '겹치는 일정 있어?', '누가 여유 있어요?', '내가 정할 일이 뭐예요?', '결제 QA 계획 문서 어디 있어요?'];
  let n = 0;
  for (const who of ['jiwoo', 'doyun']) for (const q of asked) { const r = reply(q, { me: who }); shape(r, q); ok(r.suggest.length >= 2, `이어 물을 것이 둘 이상: ${q}`);
    for (const s of r.suggest) { const next = reply(s, { me: who }); shape(next, s); ok(!['unknown', 'help'].includes(next.kind), `권한 질문에는 답해야 함: ${s} (${next.kind})`); n++; } }
  ok(state.persona === 'doyun' && live('ab-doyun').collected, '묻는 것만으로 상태가 바뀌지 않음');
  fresh(); ok(absences.every((a) => !live(a.id).confirmed), '처음 상태로'); return `이어 묻기 ${n}개`;
});

if (asks.length) {
  if (Q.get('state') === 'confirmed') confirmed(); else if (Q.get('state') === 'collected') collected(); else fresh();
  const me = Q.get('me') || 'jiwoo', day = Q.get('day') || undefined;
  document.getElementById('out').textContent = JSON.stringify(asks.map((q) => ({ q, ...reply(q, { me, ...(day ? { day } : {}) }) })), null, 1);
  fresh();
} else {
  await test('8.13', '어떤 말을 넣어도 약속한 모양으로 답하고 오류가 나지 않는다 (세 가지 진행 상태, 세 사람, 세 날짜)', () => {
  const sweep = ['지금 누가 뭐 해요?', '12월 3일에 누가 뭐 해요?', '하린이 지금 뭐 해?', '윤하린이 비면 뭐가 멈춰?', '정산 메일은 누가 보내요?', '결제 QA 최종 점검은 누가 해요?', '4.2 출시 점검은 누구랑 해요?', '환불 문의 누구한테 맡길까?', '누가 여유 있어요?',
    '받을 사람 없는 카드 알려줘', '다음 주 일정', '윤하린 님 12월 3일 일정', '겹치는 일정 있어?', '오늘 내가 할 일이 뭐예요?', '내 카드는 누가 받아요?', '넘겨받는 카드가 있어요?', '결제 QA 계획 문서 어디 있어요?', '환불 예외 승인은 누가 해요?', '주간 개발 현황은 언제 올려요?',
    '변경 요청이 오면 뭐 하면 돼요?', 'QA 끝나면 뭐부터 하면 돼요?', '공통 업무 어때?', '파트너 B 담당자', '오세린 언제 돌아와?', '휴가 가면 뭐가 멈춰?', '이번 주 금요일에 뭐 있어?', '모레 누가 없어?', '결제 개편 오픈이 언제예요?', '4.2 스토어 제출은 언제 해요?',
    '결제 장애로 주문이 안 들어가요', '도윤이 돌아오면 뭐 봐야 해?', '수아 일정', '태오가 빠지면 어떻게 돼?', '내 일정', '보고서는 누가 써?', '주간 보고서는 누가 써?', '어제 뭐 했어?', '1월 5일 일정', '31일에 누가 없어?', '?', '결제', '도윤 하린 민재', '<b>굵게</b> 지금 뭐 해', '누가 누구한테 뭘 넘겨?'];
  const t0 = performance.now(); let n = 0;
  for (const set of [fresh, collected, confirmed]) { set();
    for (const [me, day] of [['jiwoo', undefined], ['doyun', '2026-12-02'], ['harin', '2026-12-07']]) for (const q of sweep) { shape(reply(q, { me, ...(day ? { day } : {}) }), `${q} (${me}, ${day || '오늘'})`); n++; } }
  fresh(); return `${n}번 물음, ${Math.round(performance.now() - t0)}ms`;
});

await test('8.14', '자료에 없는 것을 물으면 가까운 사실로 답하지 않고 없다고 말한다. 비슷한 낱말이 든 업무 물음은 그대로 답한다', () => {
  fresh();
  const k = (q, me = 'jiwoo') => reply(q, { me }), none = (q) => { const r = k(q); eq([r.kind, r.rows.length, r.refs.length], ['unknown', 0, 0], q); return r.text; };
  ok(none('하린 님 월급 알려줘').includes('지어내지'), '급여');
  for (const q of ['내일 점심 뭐 나와?', '내일 비 와?', '세린 님 생일 언제야', '회사 주가 얼마야']) none(q);
  ok(none('하린 님 태도 어때?').includes('평가'), '사람 평가'); none('민재 님 회사에 충성심 있어?');
  ok(none('김철수 님 휴가 언제야').includes('김철수') && none('남궁민수 님 다음 주 일정 알려줘').includes('자료에 없어요'), '자료에 없는 사람');
  ok(none('메타버스 프로젝트 언제 오픈이야?').includes('메타버스') && none('사내 위키 프로젝트 담당 누구야').includes('자료에 없어요'), '자료에 없는 프로젝트');
  ok(none('2019년 3월에 무슨 일 있었어?').includes('2019'), '자료가 다루지 않는 해');
  // 비슷한 낱말이 들었을 뿐인 업무 물음은 막지 않는다
  eq(['다음 주가 제일 바쁜 사람이 누구야', '결제 개편 준비와 일정 알려 주세요', '하린 님 업무 알려 주세요', '우리 프로젝트 현황 알려 주세요', '팀장님께 보고할 일정 알려 주세요', '2026년 12월 일정 알려 주세요'].map((q) => k(q).kind !== 'unknown'), [true, true, true, true, true, true], '막지 않을 물음');
  // 없는 프로젝트라고 답하는 것은 그 이름이 자료 어디에도 없을 때뿐이다. 꾸미는 말과 자료에 있는 낱말은 프로젝트 이름으로 보지 않는다
  for (const q of ['지우 님이 운영하는 프로젝트 뭐예요?', '도윤 님이 참여하는 프로젝트 알려 주세요', '신규 프로젝트 있어요?', 'QA 프로젝트 일정 알려 주세요', '누구 님이 맡아요?', '담당자 님이 누구예요?', '사용자 님께 뭐라고 답해요?', '전임자 님이 남긴 카드 있어요?', '도윤이 님 일정 알려 주세요', '오늘 저녁 뭐 해야 해요?']) ok(!/자료에 없어요/.test(k(q).text), `없다고 하지 않음: ${q} (${k(q).text})`);
  // 평가의 보류 묶음에서 다른 종류로 갔던 말씨
  eq([k('뭘 물어볼 수 있어?').kind, k('어떤 질문에 답해 줄 수 있나요?', 'doyun').kind, k('이수아 님 어떤 분이야', 'doyun').kind, k('세린 님 카드 뭐뭐 있어').kind, k('모바일 프로젝트 요약 좀').kind, k('결제 개편 지금 몇 퍼센트야', 'doyun').kind],
    ['help', 'help', 'person', 'person', 'project', 'project'], '쓰는 법, 사람, 프로젝트');
  eq([k('12월 4일에 누구누구 없어?').kind, k('백업 없는 카드 목록').kind, k('아무도 못 받는 카드 있나').kind, k('더블 부킹된 사람').kind, k('다음 주에 손 비는 사람').kind, k('태오 님 시간 좀 남아?').kind],
    ['away', 'gap', 'gap', 'clash', 'spare', 'spare'], '부재, 빈자리, 겹침, 여유');
  // '충돌 나는'의 나는은 묻는 사람이 아니다. 겹치는 일정을 물은 것과 같은 답이 나온다
  const a = k('12월 3일에 충돌 나는 일정 있나'), b = k('12월 3일에 겹치는 일정 있어요?');
  eq([a.kind, a.rows.map((x) => x.who)], [b.kind, b.rows.map((x) => x.who)], '충돌 나는'); ok(a.rows.length > 0, '12월 3일의 겹침이 나옴');
});

await test('8.15', '업무 카드에 답이 없으면 원문 자료에서 낱말이 충분히 겹치는 것을 그대로 보여 준다. 겹치지 않으면 보여 주지 않는다', () => {
  fresh();
  const r = reply('디자인 리뷰에서 문구 뭐로 확정했어요?'); shape(r, '원문');
  const rows = r.rows.filter((x) => x.msg);
  ok(r.kind === 'knowledge' && rows.length >= 1 && rows.some((x) => x.text.includes('영수증은 메일로 보냈어요')) && r.src.includes('doc') && r.text.includes('원문'), `원문에서 찾음 (${all(r)})`);
  const one = reply('체크리스트 몇 개 남았어요?'); shape(one, '긴 낱말 하나'); ok(one.rows.some((x) => x.msg && x.text.includes('24개 중 19개')), `긴 낱말 하나로도 찾음 (${all(one)})`);
  ok(rows.every((x) => x.text.includes(': ') && x.value), '줄마다 제목과 글, 어디의 언제 것인지');
  const ap = reply('환불 예외 승인은 누가 해요?'); ok(ap.rows[0].who === 'doyun' && ap.rows.slice(1).every((x) => x.msg), `물어볼 사람이 먼저, 원문은 그 뒤 (${all(ap)})`);
  for (const q of ['파트너 B 수수료가 몇 %예요?', '경쟁사 결제 수수료 얼마야', '화성 기지 건설 일정']) ok(!reply(q).rows.some((x) => x.msg), `겹치지 않으면 원문을 붙이지 않음: ${q}`);
  return rows.map((x) => x.text.slice(0, 30)).join(' / ');
});

await test('8.16', '글자 둘의 자리를 바꿔 친 말은 바로잡아 읽고, 어떻게 읽었는지 적는다. 삼간 물음과 뜻이 갈리는 말은 짐작하지 않는다', () => {
  fresh();
  const a = reply('민최재 님 담당 업무 알려줘'); shape(a, '이름');
  ok(a.kind === 'person' && a.retyped === '최민재' && a.text.startsWith('‘최민재’로 읽고 답했어요.') && a.focus?.person === 'minjae', `이름 (${a.text})`);
  const b = reply('도윤 님 언제 돌와아?'); ok(b.kind === 'away' && b.retyped, `돌아와 (${b.kind}: ${b.text})`);
  const c = reply('결제 개편 어까디지 됐어?'); ok(c.kind === 'project' && c.retyped === '어디까지', `어디까지 (${c.kind}: ${c.text})`);
  ok(!reply('지금 누가 뭐 해요?').retyped && !reply('결제 QA 계획 문서 어디 있어요?').retyped, '알아들은 말은 건드리지 않음');
  for (const q of ['하린 님 월급 알려줘', '김철수 님 휴가 언제야', '경쟁사 결제 수수료 얼마야', 'asdf qwer zxcv', '화성 기지 건설 계획', '주차장 몇 층이야', '구내식당 어디야']) { const r = reply(q); ok(!r.retyped, `짐작하지 않음: ${q} (${r.text})`); }
  eq(reply('웹 리뉴얼 프로젝트 언제 오픈이야?').kind, 'unknown', '한 글자 낱말이 낀 없는 프로젝트');
});

const pass = results.filter((r) => r.ok).length;
  document.title = `${pass === results.length ? 'PASS' : 'FAIL'} ${pass}/${results.length}`;
  document.getElementById('out').textContent = JSON.stringify(results, null, 1);
}
