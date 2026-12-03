// 장기 변동(퇴사, 이동)의 대안. 사람이 돌아오지 않으므로 카드마다 어떻게 처리할지(자동화, 인계, 종료, 보관)를 먼저 정하고,
// 인계할 카드를 누가 받을지 인력 대안(외부 투입, 내부 이동, 기존 팀원 분산)을 같은 조건에서 견준다.
// 화면과 저장소를 모르는 순수 함수만 둔다. 견주는 값은 줄마다 세어서 나온다.
// 세는 재료 가운데 투입까지 걸리는 날, 옮기는 기간, 익히는 시간은 자료에 적어 둔 어림값이다. 그래서 그 값이 얼마나 달라지면 추천이 바뀌는지도 함께 낸다 (flips).
import { projects, workCards, work, spare, people } from './data.js';
import { assign, addBiz, bizDays, fmtDay, pp, LOAD_LIMIT } from './engine.js';

// 카드 한 장의 처리. to 는 배정표에 적히는 받는 쪽이다 (인계는 사람이라 여기서 정하지 않는다).
export const MODES = {
  auto: { name: '자동화', to: 'agent', hint: '에이전트가 배운 순서대로 해요' },
  hand: { name: '인계', hint: '사람이 넘겨받아요' },
  end: { name: '종료', to: 'end', hint: '더 하지 않아요' },
  keep: { name: '보관', to: 'keep', hint: '쉬게 두고 이력과 스킬은 남겨요' },
};
// PM이 먼저 볼 것. 대안들을 이 순서로 견줘 하나를 추천한다.
export const AIMS = [
  { id: 'steady', name: '빠른 안정화', hint: '다른 프로젝트를 건드리지 않고 빨리 자리 잡게' },
  { id: 'quality', name: '고객 대응 품질', hint: '고객에게 영향이 있는 일은 도메인을 아는 사람이' },
  { id: 'light', name: '팀 부담 줄이기', hint: '남은 사람에게 덜 얹게' },
];
export const hasPlans = (a) => !!a?.staffing?.options?.length;
// 자료에 적힌 목적이 처음의 '먼저 볼 것'이 된다
export const firstAim = (a) => AIMS.find((x) => x.name === a?.staffing?.goal)?.id || 'steady';

// ---------------------------------------------------------------- 스킬: 카드에 적힌 순서, 판단 기준, 예외 처리 하나하나
const JUDGE = ['판단 기준', '예외 처리'];
const isDate = (v) => /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(String(v ?? '')) && !Number.isNaN(new Date(`${v}T00:00:00`).getTime());
export function skillFacts(cards) {
  const all = cards.flatMap((c) => (c.faq || []).map((x) => ({ ...x, card: c.id }))), open = all.filter((x) => !x.a);
  return { total: all.length, done: all.length - open.length, open, exceptions: open.filter((x) => x.type === '예외 처리').length, pct: all.length ? Math.round(((all.length - open.length) / all.length) * 100) : 0 };
}
// 지금 속도로 남은 스킬을 다 옮기는 날. 속도는 요청한 날부터 오늘까지의 평일 수로 옮긴 수를 나눈 것이다.
// 요청한 날이 날짜가 아니거나 오늘보다 뒤면 속도를 세지 않는다 (음수인 날 수가 나오지 않게).
export function skillPace(ab, cards, today) {
  const s = skillFacts(cards);
  if (!s.done || !isDate(ab.requested) || !isDate(today) || ab.requested > today) return { ...s, spent: 0, days: null, date: '', late: 0 };
  const spent = bizDays(ab.requested, today) + 1, days = s.open.length ? Math.ceil(s.open.length / (s.done / spent)) : 0, date = addBiz(today, days), last = isDate(ab.lastDay) ? ab.lastDay : '';
  return { ...s, spent, days, date, last, late: last && date > last ? bizDays(last, date) : 0 };
}

// ---------------------------------------------------------------- 업무 판단: 자동화, 인계, 종료
const REPEAT = 4; // 지난 30일에 네 번 이상이면 되풀이하는 일로 본다 (한 주에 한 번꼴)
const WINDOW = 90; // 최근 사용을 보는 기간(날)
export const PERIODS = { day: { days: 1, name: '날마다' }, week: { days: 7, name: '주마다' }, month: { days: 30, name: '달마다' }, quarter: { days: 90, name: '분기마다' }, half: { days: 180, name: '반기마다' }, year: { days: 365, name: '해마다' } };
const count = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null); // 횟수는 0 이상의 수가 아니면 기록이 없는 것으로 본다
// 판단의 근거가 되는 사실: 반복(지난 30일에 한 횟수), 판단할 곳(판단 기준과 예외 처리 스킬의 수), 고객 영향, 최근 사용(지난 90일에 결과를 연 횟수), 주기
export const cardFacts = (c) => ({ runs: count(c.runs), judge: (c.faq || []).filter((x) => JUDGE.includes(x.type)).length, customer: [1, 2].includes(c.customer) ? c.customer : 0, used: count(c.used90), period: PERIODS[c.period] ? c.period : '' });
export const CUSTOMER = ['내부 일', '고객이 받는 결과에 영향', '고객에게 바로 나감'];
// quality: 고객이 품질을 먼저 봐 달라고 한 조건이 켜져 있다. knows: 받을 사람이 모두 이 도메인을 안다.
// swing 은 조건에 따라 판단이 갈리는 카드다 (되풀이하고 판단할 곳이 하나 이하이며 표본 검수로 바꿀 수 있는 일).
// check 는 종료를 권하지 않고 PM에게 확인을 구하는 카드다: 고객에게 영향이 있거나, 주기가 길어 90일 기록으로는 쓰이는지 알 수 없는 일.
// teach 는 되풀이하지만 가르친 스킬이 없어 아직 자동화할 수 없는 카드다.
export function triage(c, { quality = false, knows = false } = {}) {
  const f = cardFacts(c), repeat = (f.runs ?? 0) >= REPEAT, taught = !!c.skill;
  if (f.used === 0) {
    const rare = !!f.period && PERIODS[f.period].days * 2 > WINDOW; // 주기의 두 배는 봐야 쓰이지 않는다고 말할 수 있다
    if (f.customer || rare) return { mode: 'hand', check: true, facts: f, why: [`지난 ${WINDOW}일 동안 연 적 0번`, rare ? `${PERIODS[f.period].name} 하는 일이라 ${WINDOW}일 기록으로는 알 수 없음` : CUSTOMER[f.customer], 'PM 확인 필요'] };
    return { mode: 'end', facts: f, why: [`지난 ${WINDOW}일 동안 연 적 0번`, c.replaced || ''].filter(Boolean) };
  }
  if (repeat && f.judge === 0 && f.customer < 2) return taught ? { mode: 'auto', facts: f, why: [`지난 30일에 ${f.runs}번 되풀이`, '판단할 곳 없음'] } : { mode: 'hand', teach: true, facts: f, why: [`지난 30일에 ${f.runs}번 되풀이`, '가르친 스킬이 없음'] };
  if (repeat && f.judge <= 1 && f.customer < 2 && c.sample && taught) {
    if (quality) return { mode: 'hand', swing: true, facts: f, why: ['고객이 품질을 먼저 봐 달라고 함', CUSTOMER[f.customer]] };
    if (knows) return { mode: 'hand', swing: true, facts: f, why: ['받는 사람이 도메인을 알아 직접 봄', `판단할 곳 ${f.judge}곳`] };
    return { mode: 'auto', swing: true, facts: f, why: [`지난 30일에 ${f.runs}번 되풀이`, '표본 검수로 바꿀 수 있음'] };
  }
  const why = [];
  if (f.judge) why.push(`판단할 곳 ${f.judge}곳`);
  if (f.customer) why.push(CUSTOMER[f.customer]);
  if (!repeat) why.push(f.runs == null ? '지난 30일의 횟수 기록이 없음' : `지난 30일에 ${f.runs}번, 정해진 때가 없음`);
  return { mode: 'hand', facts: f, why };
}

// ---------------------------------------------------------------- 인력 대안
// 조건에서 읽는 것: 품질을 먼저(prefer), 일정을 바꿀 수 없는 프로젝트(lock). 가용 시간과 기한의 변화는 buildCtx 가 이미 반영했다.
export const flagsOf = (conds = []) => ({ quality: conds.some((c) => c.type === 'prefer' && c.aim === 'quality'), locked: conds.filter((c) => c.type === 'lock').map((c) => c.project) });
const shortOf = (id) => projects.find((p) => p.id === id)?.short || id;
const nameOf = (id) => people[id]?.name || id;
export const planLabel = (a) => (a ? `${a.tag} ${a.name}`.trim() : '');

// 대안 한 벌의 사실.
// modes: 카드마다의 처리, routes: 받는 쪽, days: 받는 사람마다 자리 잡기까지의 평일 수(투입까지, 도메인 교육, 익히는 날),
// settle: 그 가운데 가장 늦은 날 (받을 시간이 없는 사람이 있으면 null), cross: 사람을 옮기면 그 사람의 프로젝트에서 밀리는 일정,
// alone: 도메인이 처음인 사람이 혼자 맡는 고객 영향 카드, reviewed: 같은 카드를 리뷰를 받으며 맡는 것, borrow: 리뷰하는 사람에게서 빌리는 시간,
// autoCust: 에이전트에게 맡긴 고객 영향 카드, broken: 지키지 못한 조건.
function build(ctx, st, opt, flags, over, review = null) {
  const cand = ctx.cand, who = opt.who.filter((id) => cand[id]), knows = who.length > 0 && who.every((id) => !cand[id].newcomer);
  const modes = {}, tri = {};
  for (const c of ctx.cards) { tri[c.id] = triage(c, { quality: flags.quality, knows }); modes[c.id] = MODES[over[c.id]] ? over[c.id] : tri[c.id].mode; }
  const hand = ctx.cards.filter((c) => modes[c.id] === 'hand');
  // 인계할 카드를 이 대안의 사람에게 나눈다. 한 사람이면 그 사람에게, 여럿이면 가용 시간 안에서 그 일을 가장 잘 아는 사람에게 (engine 의 assign).
  let routes = {}, relaxed = 0, infeasible = false, searched = 0;
  if (who.length === 1) for (const c of hand) routes[c.id] = who[0];
  else if (who.length && hand.length) {
    const a = assign({ ...ctx, cards: hand.map((c) => ({ ...c, skill: null, early: false })), cand: Object.fromEntries(who.map((id) => [id, cand[id]])), objective: 'fit' }, 'fit');
    routes = { ...(a.routes || {}) }; relaxed = a.relaxed || 0; infeasible = !!a.infeasible; searched = a.searched || 0;
  }
  for (const c of ctx.cards) if (modes[c.id] !== 'hand') routes[c.id] = MODES[modes[c.id]].to;
  const loads = {}, days = {}, stuck = [];
  for (const id of who) {
    const mine = hand.filter((c) => routes[c.id] === id), p = cand[id], add = mine.reduce((a, c) => a + (c.hours || 0), 0);
    loads[id] = { base: p.base, add, cap: p.cap, hours: p.base + add, pct: p.cap > 0 ? Math.round(((p.base + add) / p.cap) * 100) : 999, cards: mine.length }; // 가용 시간이 없으면 넘친 것으로 본다
    if (!mine.length) continue;
    const daily = (p.cap - p.base) / 5, learn = mine.reduce((a, c) => a + (c.learn || 0), 0), course = p.newcomer ? st.domainDays || 0 : 0, study = daily > 0 ? Math.ceil(learn / daily) : null;
    // 리뷰를 받으면 도메인 교육과 카드 익히기를 따로 하지 않고 함께 한다 (겹쳐서 센다). 리뷰가 없으면 교육을 마친 뒤에 익힌다.
    const together = !!review && course > 0;
    days[id] = { join: opt.join || 0, course, learn, daily, study, together, total: study == null ? null : (opt.join || 0) + (together ? Math.max(course, study) : course + study) };
    if (study == null) stuck.push(id); // 남는 시간이 없어 익힐 수 없다. 날을 지어내지 않는다
  }
  const settle = stuck.length ? null : Math.max(0, ...Object.values(days).map((x) => x.total)), date = settle == null ? '' : addBiz(ctx.today, settle);
  const busiest = Object.entries(loads).filter(([, x]) => x.cards).sort((a, b) => b[1].pct - a[1].pct)[0];
  // 사람을 다른 프로젝트에서 데려오면 그 프로젝트에서 밀리는 것: 옮긴 기간 안에 잡힌 프로젝트 일정과 그 사람 카드의 기한. 넘길 카드가 없으면 데려오지 않는다
  let cross = { project: '', days: 0, events: [], cards: [] };
  if (opt.pull && hand.length) {
    const until = addBiz(ctx.today, opt.pull.days), within = (d) => !!d && d > ctx.today && d <= until;
    cross = { project: opt.pull.from, who: opt.pull.who, days: opt.pull.days, note: opt.pull.note || '',
      events: (projects.find((p) => p.id === opt.pull.from)?.events || []).filter((e) => within(e.day)).map((e) => ({ day: e.day, label: e.label })),
      cards: workCards.filter((w) => w.who === opt.pull.who && w.p === opt.pull.from && within(w.due)).map((w) => ({ id: w.id, day: w.due, label: w.title })) };
  }
  const newbie = hand.filter((c) => (c.customer || 0) >= 1 && cand[routes[c.id]]?.newcomer).map((c) => c.id);
  const alone = review ? [] : newbie, reviewed = review ? newbie : [];
  const borrow = review ? { ...review, locked: flags.locked.includes(review.project) } : null;
  const autoCust = ctx.cards.filter((c) => modes[c.id] === 'auto' && (c.customer || 0) >= 1).map((c) => c.id);
  const unlearned = ctx.cards.filter((c) => modes[c.id] === 'auto' && !c.skill).map((c) => c.id);
  const broken = [];
  if ((opt.hires || 0) > (st.maxHires ?? 99)) broken.push({ k: 'hires', text: `추가 인력 ${opt.hires}명, 한도는 ${st.maxHires}명` });
  if (stuck.length) broken.push({ k: 'time', text: `${stuck.map(nameOf).join(', ')} 님에게 받을 시간이 없어요` });
  if (st.deadline && hand.length && date && date > st.deadline) broken.push({ k: 'deadline', text: '고객 마감 뒤에 자리 잡아요' });
  if (opt.pull && flags.locked.includes(opt.pull.from) && cross.events.length + cross.cards.length) broken.push({ k: 'lock', text: `${shortOf(opt.pull.from)} 일정을 바꿀 수 없어요` });
  if (infeasible) broken.push({ k: 'none', text: '가용 시간 안에서 나눌 방법이 없어요' });
  else if (relaxed || Object.values(loads).some((x) => x.cards && x.pct > LOAD_LIMIT)) broken.push({ k: 'load', text: '가용 시간을 넘겨요' });
  if (review && (spare[review.who] ?? 0) < review.hours) broken.push({ k: 'review', text: '리뷰할 시간이 없어요' });
  if (unlearned.length) broken.push({ k: 'skill', text: `가르친 스킬이 없는 카드 ${unlearned.length}장을 자동화로 뒀어요` });
  const n = (m) => ctx.cards.filter((c) => modes[c.id] === m).length;
  return { id: opt.id, tag: opt.tag || '', name: opt.name, note: opt.note || '', who, hires: opt.hires || 0, join: opt.join || 0, made: !!opt.made, from: opt.from || '', reviewer: borrow, borrow, modes, tri, routes, loads, days, settle, date, cross, alone, reviewed, autoCust, broken,
    busiest: busiest ? { id: busiest[0], ...busiest[1] } : null, counts: { auto: n('auto'), hand: n('hand'), end: n('end'), keep: n('keep') }, searched, total: ctx.cards.length };
}

// 리뷰할 사람을 규칙으로 고른다: 이 대안에서 카드를 받지 않고, 이 도메인을 알고, 남는 시간이 리뷰 시간 이상인 사람 가운데
// 도메인이 처음인 사람이 받는 카드를 가장 잘 아는 사람 (카드와의 관련도 합이 가장 큰 사람, 같으면 남는 시간이 많은 사람).
function reviewerFor(ctx, st, base) {
  const r = st.review; if (!(r?.hours > 0)) return null;
  const cards = ctx.cards.filter((c) => base.modes[c.id] === 'hand' && ctx.cand[base.routes[c.id]]?.newcomer);
  if (!cards.length) return null;
  const own = cards[0].project || cards[0].p || '';
  const pool = Object.keys(ctx.cand).filter((id) => !base.who.includes(id) && !ctx.cand[id].newcomer && (spare[id] ?? 0) >= r.hours)
    .map((id) => ({ id, fit: cards.reduce((a, c) => a + (c._rel?.[id]?.v || 0), 0) })).sort((a, b) => b.fit - a.fit || (spare[b.id] ?? 0) - (spare[a.id] ?? 0));
  if (!pool.length) return null;
  const id = pool[0].id, home = workCards.find((w) => w.who === id && w.p !== own)?.p || work.find((w) => w.who === id && w.p !== own)?.p || '';
  return { who: id, hours: r.hours, weeks: r.weeks || 1, spare: spare[id], project: home, fit: Math.round(pool[0].fit * 100) / 100, note: `주 1회 ${r.hours}시간, ${r.weeks || 1}주 동안 리뷰` };
}

// 견주는 기준. 값이 클수록 좋게 맞춰 둔다. 먼저 볼 것마다 기준의 순서가 다르다.
// 다른 프로젝트를 건드리는 것은 둘로 센다: 밀리는 일정(cross)과, 일정은 그대로여도 빌려 쓰는 시간(borrow). 빌리는 시간은 밀리는 일정 바로 다음에 본다.
// 리뷰를 받으며 맡는 카드(reviewed)는 혼자 맡는 카드보다 약하게 본다: 어느 순서에서나 맨 끝에서만 견준다.
const METRIC = { cross: (f) => -f.cross.events.length, borrow: (f) => -(f.borrow?.hours || 0), days: (f) => -(f.settle ?? 9999), alone: (f) => -f.alone.length, autoCust: (f) => -f.autoCust.length, load: (f) => -(f.busiest?.pct ?? 0), reviewed: (f) => -f.reviewed.length };
const ORDER = { steady: ['cross', 'borrow', 'days', 'alone', 'load', 'reviewed'], quality: ['alone', 'autoCust', 'days', 'cross', 'borrow', 'reviewed'], light: ['load', 'cross', 'borrow', 'days', 'alone', 'reviewed'] };

// 두 대안 사이에서 얻는 것과 내주는 것. o 를 고르면 b 보다 나아지는 것(gains)과 나빠지는 것(losses)을 센 값으로 적는다.
// 순서대로만 견주면 첫 기준에서 조금 진 대안이 나머지에서 크게 이겨도 떨어지므로, 추천 옆에 이것을 함께 보인다.
function tradeOf(o, b, order) {
  const items = [], put = (k, good, text) => items.push({ k, good, text });
  if (o.settle != null && b.settle != null && o.settle !== b.settle) put('days', o.settle < b.settle, `평일 ${Math.abs(b.settle - o.settle)}일 ${o.settle < b.settle ? '빨리' : '늦게'} 자리 잡아요`);
  const oe = o.cross.events.length, be = b.cross.events.length;
  if (oe !== be) put('cross', oe < be, oe ? `${shortOf(o.cross.project)} 일정 ${oe}건이 밀려요` : '다른 프로젝트 일정을 건드리지 않아요');
  if (o.alone.length !== b.alone.length) put('alone', o.alone.length < b.alone.length, o.alone.length ? `도메인이 처음인 사람이 고객 영향 카드 ${o.alone.length}장을 혼자 맡아요` : o.reviewed.length ? '고객 영향 카드를 혼자 맡지 않고 리뷰를 받아요' : '고객 영향 카드를 도메인을 아는 사람이 봐요');
  if (o.autoCust.length !== b.autoCust.length) put('autoCust', o.autoCust.length < b.autoCust.length, o.autoCust.length ? `에이전트가 고객 영향 카드 ${o.autoCust.length}장을 맡아요` : '고객 영향 카드를 에이전트에게 맡기지 않아요');
  const op = o.busiest?.pct ?? 0, bp = b.busiest?.pct ?? 0;
  if (Math.abs(op - bp) >= 10) put('load', op < bp, `가장 바쁜 사람의 부담이 ${op}%예요`);
  if (o.borrow && !b.borrow) put('borrow', false, `${shortOf(o.borrow.project)}에서 ${nameOf(o.borrow.who)} 님의 시간을 주 ${o.borrow.hours}시간 써요`);
  if (o.hires !== b.hires) put('hires', o.hires < b.hires, o.hires ? `추가 인력이 ${o.hires}명 필요해요` : '사람을 새로 들이지 않아요');
  const at = (k) => { const i = order.indexOf(k); return i < 0 ? 99 : i; };
  items.sort((x, y) => at(x.k) - at(y.k));
  return { id: o.id, gains: items.filter((x) => x.good).map((x) => x.text), losses: items.filter((x) => !x.good).map((x) => x.text) };
}
// 견준 결과에서 두 대안을 골라 맞바꿈을 낸다 (표에 넣지 않은 만든 대안도 고를 수 있다). 앞선 쪽이 first 다.
export function tradeBetween(cmp, a, b) {
  const pick = (id) => cmp.alts.find((x) => x.id === id) || cmp.made.find((x) => x.id === id), x = pick(a), y = pick(b);
  if (!x || !y || x === y) return null;
  const first = cmp.every.indexOf(x.id) <= cmp.every.indexOf(y.id) ? x : y, other = first === x ? y : x;
  return { first, other, trade: tradeOf(other, first, cmp.order) };
}
// 한 줄로: "플랜 B는 평일 5일 빨리 자리 잡아요. 대신 파트너 API 일정 2건이 밀려요."
export const tradeText = (t, label, max = 2) => { const g = t.gains.slice(0, max), l = t.losses.slice(0, max);
  return !g.length && !l.length ? `${label}${pp(label, '은/는')} 센 값이 같아요.` : `${label}${pp(label, '은/는')} ${g.join('. ')}${g.length && l.length ? '. 대신 ' : ''}${l.join('. ')}.`; };

// 인력 대안을 견줘 하나를 추천한다. 조건을 모두 지킨 대안이 먼저고, 그 안에서는 먼저 볼 것의 순서대로 견준다.
// 규칙으로 만드는 대안(made): 도메인이 처음인 사람이 카드를 받는 대안마다, 그 카드를 아는 사람에게 남는 시간이 있으면 리뷰를 붙인 대안을 하나 더 낸다.
//   늘 만들어 다른 대안과 함께 순위를 매긴다. 그래서 추천은 표에 보이는지와 상관없이 같다.
//   표의 칸으로 보이는 것은 PM이 넣었을 때(add), 조건 때문에 탈락한 대안이 생겼을 때, 만든 대안이 가장 앞설 때다. 그 밖에는 표 아래에 무엇을 얻고 내주는지만 적는다.
// why: 추천한 대안이 둘째와 처음으로 갈린 기준. forced: 조건이 먼저 볼 것을 정했다 (고객이 품질을 먼저 봐 달라고 함).
// none: 인계할 카드가 한 장도 없어 받을 사람이 필요 없다. offPrefer: 추천이 자료에 적힌 선호(품질)와 어긋난다. trade: 추천과 다른 대안 사이의 맞바꿈.
export function comparePlans(ctx, ab, { aim = 'steady', conds = [], over = {}, add = [] } = {}) {
  const st = ab.staffing, flags = flagsOf(conds), eff = flags.quality ? 'quality' : ORDER[aim] ? aim : 'steady', order = ORDER[eff];
  const base = st.options.map((o) => build(ctx, st, o, flags, over));
  const made = [];
  st.options.forEach((o, i) => { const r = reviewerFor(ctx, st, base[i]); if (r) made.push(build(ctx, st, { ...o, id: made.length ? `mix${made.length + 1}` : 'mix', tag: `${o.tag}′`, name: `${o.name}, 주 1회 리뷰`, made: true, from: o.id }, flags, over, r)); });
  const out = base.some((a) => a.broken.some((b) => ['lock', 'hires', 'deadline', 'load', 'none', 'time'].includes(b.k)));
  const all = [...base, ...made]; all.forEach((a, i) => { a.i = i; });
  const every = [...all].sort((a, b) => a.broken.length - b.broken.length || order.reduce((d, k) => d || METRIC[k](b) - METRIC[k](a), 0) || a.i - b.i);
  for (const m of made) { m.added = add.includes(m.id); m.shown = out || m.added || every[0] === m; m.versus = tradeOf(m, base.find((a) => a.id === m.from), order); }
  const alts = all.filter((a) => !a.made || a.shown), rank = every.filter((a) => alts.includes(a));
  const first = rank[0], other = rank[1] || null, none = base.every((a) => !a.counts.hand);
  const why = none ? 'none' : !other ? 'only' : first.broken.length !== other.broken.length ? 'rule' : order.find((k) => METRIC[k](first) !== METRIC[k](other)) || 'same';
  const top = (k) => { const ok = alts.filter((a) => !a.broken.length), m = Math.max(...ok.map((a) => METRIC[k](a))); return ok.filter((a) => METRIC[k](a) === m && ok.some((b) => METRIC[k](b) !== m)).map((a) => a.id); };
  // 자료에 적힌 선호가 품질인데 다른 것을 먼저 봐서 추천이 그와 어긋나면 알린다
  const offPrefer = st.preferAim === 'quality' && eff !== 'quality' && !first.broken.length && !none && (first.alone.length || first.autoCust.length) ? { alone: first.alone.length, auto: first.autoCust.length } : null;
  return { long: true, alts, best: first.id, aim: eff, asked: ORDER[aim] ? aim : 'steady', forced: flags.quality, order, why, other: other?.id || null, flags, rank: rank.map((a) => a.id), every: every.map((a) => a.id), none, offPrefer, made,
    trade: none || first.broken.length ? [] : rank.slice(1).filter((a) => !a.broken.length).map((a) => tradeOf(a, first, order)),
    tops: { cross: top('cross'), days: top('days'), alone: top('alone'), load: top('load') } };
}

// 왜 이 대안이 추천인지 한 문장. 둘째 대안과 처음으로 갈린 기준을 센 값으로 적는다.
export function whyOf(cmp) {
  const b = cmp.alts.find((a) => a.id === cmp.best);
  if (cmp.none) return '인계할 카드가 없어서 받을 사람이 필요 없어요.';
  if (b.broken.length) return '조건을 모두 지키는 대안이 없어요. 조건을 바꾸거나 카드의 처리를 고쳐 주세요.';
  const among = cmp.aim === 'steady' ? (b.cross.events.length || b.borrow ? '' : '다른 프로젝트의 일정과 시간을 건드리지 않는 대안 가운데 ') : cmp.aim === 'quality' ? (b.alone.length || b.autoCust.length ? '' : '고객 영향이 있는 카드를 혼자 맡는 사람이 없는 대안 가운데 ') : '';
  return { only: '견줄 다른 대안이 없어요.', rule: '조건을 모두 지키는 대안이 이것 하나예요.', same: '둘째 대안과 센 값이 같아 앞에 놓인 대안이에요.',
    cross: '다른 프로젝트의 일정을 건드리지 않아요.', borrow: '다른 프로젝트의 시간을 빌리지 않아요.', days: `${among}가장 빨리 자리 잡아요. 평일 ${b.settle}일이에요.`,
    alone: `도메인이 처음인 사람이 혼자 맡는 고객 영향 카드가 ${b.alone.length}장으로 가장 적어요.`, autoCust: `에이전트에게 맡기는 고객 영향 카드가 ${b.autoCust.length}장으로 가장 적어요.`,
    load: `가장 바쁜 사람의 부담이 ${b.busiest?.pct ?? 0}%로 가장 낮아요.`, reviewed: `리뷰를 받으며 맡는 고객 영향 카드가 ${b.reviewed.length}장으로 가장 적어요.` }[cmp.why] || '';
}

// ---------------------------------------------------------------- 추천이 바뀌는 때
// 값을 하나씩 움직여 추천(best)이 바뀌는 가장 가까운 곳을 찾는다. 움직이는 값: 투입까지 걸리는 날, 도메인 교육 일수, 옮기는 기간, 하던 일의 시간, 고객 마감.
// 돌려주는 것: { k, id, now, at, dir, to, steps, text }. 대안에 적어 둔 어림값(투입, 옮기는 기간, 교육)을 먼저, 그다음 하던 일의 시간, 고객 마감 순서로 놓고 그 안에서는 가까운 것부터다.
// list 는 화면에 적을 것: 바뀌어 가는 대안마다 하나씩 먼저 고르고, 남는 자리는 순서대로 채운다.
const backBiz = (day, n) => { const x = new Date(`${day}T00:00:00`); while (n > 0) { x.setDate(x.getDate() - 1); if (x.getDay() % 6) n--; } return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const FAR = 20; // 한 값을 이만큼까지 움직여 본다
const tagOf = (r) => { const x = r.alts.find((y) => y.id === r.best); return x.tag || x.name; };
export function flips(ctx, ab, opts = {}, max = 3) {
  const st = ab.staffing, now = comparePlans(ctx, ab, opts);
  if (now.none || now.alts.find((a) => a.id === now.best).broken.length) return { best: now.best, list: [], all: [] };
  const withOpt = (id, f) => ({ ...ab, staffing: { ...st, options: st.options.map((o) => (o.id === id ? f(o) : o)) } });
  const knobs = [];
  for (const o of st.options) {
    if (o.hires || o.join) knobs.push({ k: 'join', id: o.id, who: o.who[0], now: o.join || 0, lo: 0, hi: (o.join || 0) + FAR, run: (v) => [ctx, withOpt(o.id, (x) => ({ ...x, join: v }))] });
    if (o.pull) knobs.push({ k: 'pull', id: o.id, who: o.pull.who, now: o.pull.days, lo: 1, hi: o.pull.days + FAR, run: (v) => [ctx, withOpt(o.id, (x) => ({ ...x, pull: { ...x.pull, days: v } }))] });
  }
  if (st.options.some((o) => o.who.some((id) => ctx.cand[id]?.newcomer))) knobs.push({ k: 'course', id: '', now: st.domainDays || 0, lo: 0, hi: (st.domainDays || 0) + FAR, run: (v) => [ctx, { ...ab, staffing: { ...st, domainDays: v } }] });
  for (const [id, p] of Object.entries(ctx.cand)) if (p.base > 0 && p.cap > 0) knobs.push({ k: 'base', id, who: id, now: p.base, lo: Math.max(0, p.base - FAR), hi: Math.min(p.cap, p.base + FAR), run: (v) => [{ ...ctx, cand: { ...ctx.cand, [id]: { ...p, base: v } } }, ab] });
  const all = [];
  for (const kn of knobs) {
    let hit = null;
    for (let step = 1; step <= FAR && !hit; step++) for (const v of [kn.now + step, kn.now - step]) {
      if (v < kn.lo || v > kn.hi || hit) continue;
      const [c, a] = kn.run(v), r = comparePlans(c, a, opts);
      if (r.best !== now.best && !r.alts.find((x) => x.id === r.best).broken.length) hit = { k: kn.k, id: kn.id, who: kn.who || '', now: kn.now, at: v, dir: v > kn.now ? 'up' : 'down', to: r.best, tag: tagOf(r), steps: step };
    }
    if (hit) all.push(hit);
  }
  if (isDate(st.deadline)) for (let step = 1; step <= 40; step++) { // 고객 마감은 당겨지는 쪽만 본다
    const day = backBiz(st.deadline, step); if (day <= ctx.today) break;
    const r = comparePlans(ctx, { ...ab, staffing: { ...st, deadline: day } }, opts);
    if (r.best !== now.best && !r.alts.find((x) => x.id === r.best).broken.length) { all.push({ k: 'deadline', id: '', who: '', now: st.deadline, at: day, dir: 'down', to: r.best, tag: tagOf(r), steps: step }); break; }
  }
  for (const f of all) f.text = flipText(f);
  const group = { join: 0, pull: 0, course: 0, base: 1, deadline: 2 };
  all.sort((a, b) => group[a.k] - group[b.k] || a.steps - b.steps);
  const firsts = [], seen = new Set();
  for (const f of all) if (!seen.has(f.to)) { seen.add(f.to); firsts.push(f); }
  const list = [...firsts, ...all.filter((f) => !firsts.includes(f))].slice(0, max);
  return { best: now.best, list, all };
}
export function flipText(f) {
  const to = `${f.tag}${pp(f.tag, '이/가')} 앞서요`, who = f.who ? `${nameOf(f.who)} 님` : '';
  if (f.k === 'join') return `${who}의 투입이 ${f.dir === 'up' ? `평일 ${f.at}일 이상 걸리면` : f.at ? `평일 ${f.at}일 이하로 줄면` : '바로 되면'} ${to} (지금 ${f.now}일)`;
  if (f.k === 'pull') return `${who}을 옮기는 기간이 평일 ${f.at}일 ${f.dir === 'up' ? '이상이면' : '이하면'} ${to} (지금 ${f.now}일)`;
  if (f.k === 'course') return `도메인 교육이 평일 ${f.at}일 ${f.dir === 'up' ? '이상 걸리면' : '이하로 줄면'} ${to} (지금 ${f.now}일)`;
  if (f.k === 'base') return `${who}의 하던 일이 주 ${f.at}시간 ${f.dir === 'up' ? '이상으로 늘면' : '이하로 줄면'} ${to} (지금 ${f.now}시간)`;
  return `고객 마감이 ${fmtDay(f.at)}까지 당겨지면 ${to} (지금 ${fmtDay(f.now)})`;
}
// 가정을 하나 넣어 다시 견준다 ("투입이 7일 걸리면"). k 는 flips 의 값 이름, v 는 넣을 값이다.
export function whatIf(ctx, ab, opts, { k, id = '', v }) {
  const st = ab.staffing, o = st.options.find((x) => (id ? x.id === id : k === 'join' ? x.hires || x.join : k === 'pull' ? x.pull : false));
  const withOpt = (f) => ({ ...ab, staffing: { ...st, options: st.options.map((x) => (x === o ? f(x) : x)) } });
  if (k === 'join' && o) return comparePlans(ctx, withOpt((x) => ({ ...x, join: v })), opts);
  if (k === 'pull' && o) return comparePlans(ctx, withOpt((x) => ({ ...x, pull: { ...x.pull, days: v } })), opts);
  if (k === 'course') return comparePlans(ctx, { ...ab, staffing: { ...st, domainDays: v } }, opts);
  return null;
}
// 결과를 한 줄로: 자동화 몇 장, 종료 몇 장, 보관 몇 장, 인계 몇 장
export const tally = (counts) => [['auto', '자동화'], ['hand', '인계'], ['end', '종료'], ['keep', '보관']].filter(([k]) => counts[k]).map(([k, t]) => `${t} ${counts[k]}장`).join(', ');
