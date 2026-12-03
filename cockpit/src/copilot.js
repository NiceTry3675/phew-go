// 콕핏에 묻는 말에 답한다. 사실은 업무 카드, 일정, 부재에서 계산하고 지어내지 않는다.
// 순서: 묻는 말에서 사람, 프로젝트, 날짜, 카드를 찾고, 어떤 물음인지 규칙으로 가른 뒤, 그 물음에 맞는 사실만 모아 문장으로 만든다.
// 모델을 부르지 않는다. 가르지 못한 물음은 업무 카드의 근거 검색(knowledge.ask)에 넘기고, 근거가 없으면 없다고 답하고 물어볼 사람을 알려 준다.
import { people, projects, org, work, absences, calendar, spare, messages, DEFAULT_RULES } from './data.js';
import { state, live, plan, compared, flipped, planInputs, clock, openQuestions } from './store.js';
import { nameOf, pp, fmtDay, fmtShort, addBiz, bizDays, progress, delay, STEPS, candidatesFor, relLabel, isLong, spanText, backText } from './engine.js';
import { ask, tokens } from './knowledge.js';
import { ai, copilotRemote } from './adapter.js';
import { allCards, doing } from './views/cards.js';
import { tally, skillFacts, hasPlans, planLabel, whyOf, whatIf, tradeBetween, tradeText, AIMS } from './staffing.js';

// 돌아오지 않는 변동(이동, 퇴사)의 카드는 '자리를 비우면'이 아니라 '떠난 뒤에는'이라고 말한다
const awayWord = (c) => (c.abs?.term === 'long' ? '떠난 뒤에는' : '자리를 비우면');

// ---------------------------------------------------------------- 날짜와 이름
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const D = (iso) => new Date(iso + 'T00:00:00');
const ISO = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
const plus = (iso, n) => { const x = D(iso); x.setDate(x.getDate() + n); return ISO(x); };
const weekOf = (iso, k = 0) => { const mon = plus(iso, 7 * k - ((D(iso).getDay() + 6) % 7)); return [mon, plus(mon, 4)]; }; // 그 주의 월요일과 금요일
const workday = (iso) => { const g = D(iso).getDay(); return g === 6 ? plus(iso, 2) : g === 0 ? plus(iso, 1) : iso; };
const SPARE_WEEK = ['2026-11-30', '2026-12-04']; // data.js 의 spare 가 가리키는 주
const P = (word, pair) => `${word}${pp(word, pair)}`; // 낱말에 조사를 붙인다
const N = (id, pair) => (pair ? P(nameOf(id), pair) : nameOf(id));
const names = (ids) => { const n = ids.map((id) => nameOf(id)); return n.length === 2 ? `${P(n[0], '과/와')} ${n[1]}` : n.join(', '); };
const quote = (c) => `‘${c.title}’`;
const titles = (cards, k = 2) => `${cards.slice(0, k).map(quote).join(', ')}${cards.length > k ? ` 외 ${cards.length - k}장` : ''}`;
const ids = (cards, k = 4) => cards.slice(0, k).map((c) => c.id);
const projOf = (id) => projects.find((p) => p.id === id);
const period = (a) => spanText(a); // 장기 변동(이동, 퇴사)은 떠나는 날만 말한다
const awayOn = (id, day) => absences.find((a) => a.owner === id && a.start <= day && day <= a.end) || null;
const absenceOf = (id) => absences.find((a) => a.owner === id) || null;
const isPm = (me) => absences.some((a) => a.pm === me && a.owner !== me);
const rc = (c) => ({ t: 'card', id: c.id, label: c.title });
const rp = (id) => ({ t: 'person', id, label: nameOf(id) });
const rj = (p) => ({ t: 'project', id: p.id, label: p.name });
const rd = (day) => ({ t: 'day', id: day, label: fmtDay(day) });

// 묻는 말에서 날짜를 읽는다. 하루(day)이거나 기간(range)이다. 주말이면 다음 평일로 옮기고, 옮겼다고 알린다.
function when(text, base) {
  const wk = /다다음\s*주/.test(text) ? 2 : /다음\s*주|담주|차주/.test(text) ? 1 : /이번\s*주|금주/.test(text) ? 0 : null, y = D(base).getFullYear();
  const near = (m, dd) => {
    if (m < 1 || m > 12 || dd < 1 || dd > 31) return null;
    let x = new Date(y, m - 1, dd); const gap = (x - D(base)) / 864e5;
    if (gap < -183) x = new Date(y + 1, m - 1, dd); else if (gap > 183) x = new Date(y - 1, m - 1, dd);
    return x.getMonth() === m - 1 ? ISO(x) : null;
  };
  // 날만 말하면 앞뒤 두 주 안에서 그 날을 찾는다 (앞으로 오는 날 먼저)
  const dayOfMonth = (n) => { for (let i = 0; i <= 21; i++) if (D(plus(base, i)).getDate() === n) return plus(base, i); for (let i = 1; i <= 7; i++) if (D(plus(base, -i)).getDate() === n) return plus(base, -i); return null; };
  const md = text.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일?/) || text.match(/(?<![\d.])(\d{1,2})\s*\/\s*(\d{1,2})(?![\d./])/);
  const dom = !md && text.match(/(?<![\d월./]|월\s)(\d{1,2})\s*일(?!\s*(?:째|전|후|뒤|동안|간|마다|정|이\s*지난|안에|이내|넘|걸|이면|짜리))/);
  const dow = text.match(/([월화수목금토일])요일/);
  let raw = null;
  if (md) raw = near(+md[1], +md[2]);
  else if (dom) raw = dayOfMonth(+dom[1]);
  else if (dow) { const want = DOW.indexOf(dow[1]); if (wk != null) raw = plus(weekOf(base, wk)[0], (want + 6) % 7); else for (let i = 0; i < 7 && !raw; i++) if (D(plus(base, i)).getDay() === want) raw = plus(base, i); }
  else if (/모레/.test(text)) raw = plus(base, 2);
  else if (/내일/.test(text)) raw = plus(base, 1);
  else if (/어제/.test(text)) raw = plus(base, -1);
  const day = raw ? workday(raw) : null;
  const range = raw ? null : wk != null ? weekOf(base, wk) : /앞으로|향후|두\s*주|2\s*주|당분간/.test(text) ? [base, addBiz(base, 9)] : null;
  const label = range ? (wk != null ? `${['이번 주', '다음 주', '다다음 주'][wk]}(${fmtShort(range[0])} ~ ${fmtShort(range[1])})` : '앞으로 두 주') : '';
  return { day, explicit: !!raw, shifted: !!raw && day !== raw, range, label, today: /오늘|지금|현재|요즘/.test(text) };
}
const shiftNote = (W, d) => (W.shifted ? `주말이라 다음 평일인 ${fmtDay(d)} 기준으로 봤어요. ` : '');

// 사람: 이름 석 자나 이름 두 자(도윤, 하린이)로 찾는다. 나, 내, 저, 제는 묻는 사람이다.
const GIVEN = Object.fromEntries(Object.entries(people).filter(([, p]) => /^[가-힣]{3}$/.test(p.name)).map(([id, p]) => [id, p.name.slice(1)]));
function whoIn(text) {
  const flat = text.replace(/\s+/g, ''), hit = [];
  for (const [id, p] of Object.entries(people)) { const i = flat.indexOf(p.name.replace(/\s+/g, '')), at = i >= 0 ? i : GIVEN[id] ? flat.indexOf(GIVEN[id]) : -1; if (at >= 0) hit.push([at, id]); }
  return hit.sort((a, b) => a[0] - b[0]).map((x) => x[1]);
}
// '충돌 나는 일정', '문제 나는 곳'의 나는은 묻는 사람이 아니다
const ME = /(^|[\s,(])(내가|제가|(?<!(?:충돌|문제|사고|오류|에러|장애|차이|구멍|펑크|소리|생각|기억|고장|소문|탈|티|화|열|불)\s?)나는|저는|나도|저도|나한테|저한테|나에게|저에게|내|제|나|저)(?=[\s,?!.]|$)/;
// 프로젝트: 이름을 그대로 말하면 strong, 별칭만 걸리면 weak (별칭은 다른 물음에도 흔히 나온다)
function projectIn(text) {
  const flat = text.replace(/\s+/g, '').toLowerCase(), has = (s) => flat.includes(s.replace(/\s+/g, '').toLowerCase());
  for (const p of projects) if ([p.name, p.short, p.name.replace(/\s*[\d.]+$/, '')].some((n) => n.length >= 2 && has(n))) return { p, strong: true };
  const hit = projects.map((p) => ({ p, n: p.aliases.filter(has).length })).filter((x) => x.n).sort((a, b) => b.n - a.n);
  return hit.length ? { p: hit[0].p, strong: false } : null;
}
// 카드: 제목이나 짧은 이름의 낱말이 묻는 말에 얼마나 들어 있는지로 찾는다 (낱말 다섯에 셋 이상, 적어도 두 낱말). 비슷한 카드가 둘이면 둘 다 돌려준다.
// 제목 끝의 '하기'는 떼고 견준다 (대응하기, 진행하기 같은 말이 낱말 수만 불리지 않게).
// 근거를 찾을 카드: 자리를 비우는 사람의 카드와, 육하원칙을 채운 팀 카드 (순서, 판단 기준, 묻고 답하기까지 읽는다)
const fullCards = (list = []) => Object.fromEntries([...absences.flatMap((a) => { const l = live(a.id); return (l.collected ? l.cards : a.templates).map((c) => [c.id, c]); }), ...list.filter((c) => !c.full && c.raw).map((c) => [c.id, c.raw])]);
// 줄 오른쪽에 놓는 짧은 값: 기한
const dueOf = (c) => (c.due ? `${fmtShort(c.due)}까지` : '상시');
function cardsIn(text, list, full) {
  const q = new Set(tokens(text)), scored = [];
  for (const c of list) {
    let best = 0;
    for (const label of [c.title, full[c.id]?.short]) {
      if (!label) continue;
      const words = label.replace(/(하기|기)(?=\s|$)/g, '').split(/\s+/).map((w) => [...new Set(tokens(w))]).filter((t) => t.length);
      const n = words.filter((t) => t.filter((x) => q.has(x)).length / t.length >= 0.6).length; // 낱말마다 한 표
      if (words.length && n >= Math.min(2, words.length)) best = Math.max(best, n / words.length);
    }
    if (best >= 0.6) scored.push({ c, s: best });
  }
  scored.sort((a, b) => b.s - a.s);
  return scored.filter((x) => x.s >= scored[0].s - 0.1).slice(0, 2).map((x) => x.c);
}

// 일정: 프로젝트 일정과 사람별 일정의 이름으로 찾는다. 긴 이름이 먼저다 (오픈 공지와 오픈). 프로젝트를 말했으면 그 프로젝트 것을 먼저 본다.
function eventsIn(text, p) {
  const flat = text.replace(/\s+/g, ''), all = [...projects.flatMap((q) => q.events.map((e) => ({ ...e, p: q.id }))), ...calendar];
  const hit = all.filter((e) => flat.includes(e.label.replace(/\s+/g, ''))).sort((a, b) => b.label.length - a.label.length);
  if (!hit.length) return [];
  const top = hit.filter((e) => e.label.length === hit[0].label.length), mine = top.filter((e) => p && e.p === p.id);
  return mine.length ? mine : top;
}

// ---------------------------------------------------------------- 사실을 모으는 작은 함수
const HSTATE = { requested: '응답을 기다리는 중', accepted: '수락함, 승인 전', declined: '거절함', approved: '승인됨', rejected: '반려됨' };
// 받는 쪽을 한 마디로. 확정 전의 추천은 추천이라고 적는다.
function coverText(c) {
  if (!c.cover) return c.full ? '받을 사람을 아직 정하지 않았어요' : '받을 사람이 없어요';
  const { to, soft, backup } = c.cover, note = soft ? ' (추천, 확정 전)' : HSTATE[c.cover.state] ? ` (${HSTATE[c.cover.state]})` : '';
  if (to === 'agent') return `${N('agent', '이/가')} 해요`;
  if (to === 'pre') return `떠나기 전에 직접 끝내요${note}`;
  return backup ? `받을 사람은 ${N(to, '이에요/예요')}` : `${N(to, '이/가')} 받아요${note}`;
}
const softNote = (cs) => { const n = cs.filter((c) => c.cover?.soft).length; return !n ? '' : n === cs.length ? ' (추천, 확정 전)' : ` (이 가운데 ${n}장은 추천, 확정 전)`; };
function prep(a) { const l = live(a.id), p = progress(l); return p.finished ? '넘길 준비를 마쳤어요' : !l.collected ? '넘길 준비는 아직 시작 전이에요' : `넘길 준비는 ‘${STEPS[p.at].label}’ 차례예요`; }
// 같은 날 두 곳에 시간이 잡힌 사람
function clashesOf() {
  const by = {};
  for (const e of calendar) if (e.time) (by[`${e.who}|${e.day}`] ||= []).push(e);
  return Object.entries(by).filter(([, v]) => v.length > 1).map(([k, v]) => ({ who: k.split('|')[0], day: k.split('|')[1], events: [...v].sort((a, b) => a.time.localeCompare(b.time)) }));
}
// 두 사람 이상이 함께 자리를 비우는 평일
function together(from, to) {
  const out = [];
  for (let x = from; x <= to; x = plus(x, 1)) { if (!(D(x).getDay() % 6)) continue; const who = absences.filter((a) => a.start <= x && x <= a.end).map((a) => a.owner); if (who.length > 1) out.push({ day: x, who }); }
  return out;
}
// 그날 그 사람이 하는 일을 한 줄로: 부재, 그날 일정, 가까운 마감, 대신 맡은 카드, 상시 업무 순서로 가장 앞의 것
function lineOf(x) {
  if (x.away) return `${x.away.kind} (${fmtShort(x.away.end)}까지)`;
  const more = x.got.length ? `, ${N(x.got[0].who)}의 카드 ${x.got.length}장도 맡는 중` : '';
  if (x.events.length) { const ev = [...x.events].sort((a, b) => (a.time || '').localeCompare(b.time || '')); return `${ev.slice(0, 2).map((e) => `${e.time ? `${e.time} ` : ''}${e.label}`).join(', ')}${ev.length > 2 ? ` 외 ${ev.length - 2}건` : ''}${more}`; }
  if (x.next.length) return `${x.next[0].title} (${fmtShort(x.next[0].due)}까지)${more}`;
  if (x.got.length) return `${N(x.got[0].who)}의 카드 ${x.got.length}장을 맡는 중`;
  if (x.always.length) return `${x.always[0].title} (상시)`;
  return '잡힌 일이 없어요';
}
export const nowLine = (id, day = clock().day, list = allCards()) => lineOf(doing(id, day, list));

// ---------------------------------------------------------------- 답의 모양
const KINDS = ['now', 'person', 'project', 'away', 'cover', 'gap', 'schedule', 'clash', 'spare', 'todo', 'knowledge', 'help', 'unknown'];
function out(kind, text, { rows = [], refs = [], focus = null, src = [], suggest = [] } = {}) {
  const seen = new Set();
  return { kind: KINDS.includes(kind) ? kind : 'unknown', text, rows: rows.slice(0, 8), refs: refs.filter((r) => r && !seen.has(r.t + r.id) && seen.add(r.t + r.id)).slice(0, 8), focus, src, suggest: suggest.slice(0, 4) };
}
// 처음에 보여 줄 질문. PM 에게는 운영하는 사람의 질문을, 팀원에게는 자기 일과 팀 카드의 질문을 준다.
export function starters(me = state.persona) {
  const a = absences.find((x) => x.pm === me && x.owner !== me);
  if (a) return ['지금 누가 뭐 해요?', '받을 사람이 없는 카드 알려 주세요', `${N(a.owner, '이/가')} 비면 뭐가 멈춰요?`, '내가 정할 일이 뭐예요?'];
  const file = absences.flatMap((x) => x.templates).flatMap((c) => c.files || []).find((f) => f.where && !f.local);
  return ['오늘 내가 할 일이 뭐예요?', absenceOf(me) ? '내 카드는 누가 받아요?' : '넘겨받는 카드가 있어요?', '다음 주 일정 알려 주세요', ...(file ? [`${file.name} 문서 어디 있어요?`] : [])];
}
const more = (X, ...mine) => [...mine, ...(X.pm ? ['받을 사람이 없는 카드 알려 주세요', '겹치는 일정이 있어요?', '지금 누가 뭐 해요?'] : ['오늘 내가 할 일이 뭐예요?', '다음 주 일정 알려 주세요', '지금 누가 뭐 해요?'])].filter((s, i, a) => s && a.indexOf(s) === i && s !== X.q).slice(0, 3);

// ---------------------------------------------------------------- 물음마다 답 만들기
const help = (X) => out('help', '업무 카드와 일정, 부재에서 찾아 답해요. 이런 것을 물어보세요.', { suggest: starters(X.me) });
const unknown = (X) => out('unknown', '업무 카드와 일정에서 답을 찾지 못했어요. 이렇게 물어보면 답할 수 있어요.', { suggest: starters(X.me) });

function now(X) {
  const { d, list, W } = X, p = X.proj?.p, team = org.members.filter((id) => !p || work.some((w) => w.who === id && w.p === p.id)), view = p ? list.filter((c) => c.p === p.id) : list;
  const rows = team.map((id) => {
    const x = doing(id, d, view); if (p) x.events = x.events.filter((e) => e.p === p.id);
    const main = p?.id || x.events[0]?.p || x.next[0]?.p || x.got[0]?.p || x.always[0]?.p || work.find((w) => w.who === id)?.p || '';
    return { who: id, p: main, day: d, text: lineOf(x), cards: ids([...x.next.slice(0, 1), ...x.got.slice(0, 1)]), ...(x.away ? { tone: 'warn' } : {}) };
  }).sort((a, b) => projects.findIndex((q) => q.id === a.p) - projects.findIndex((q) => q.id === b.p));
  const gone = team.filter((id) => awayOn(id, d)), next = projects.flatMap((q) => q.events.map((e) => e.day)).filter((x) => x > d).sort()[0];
  const text = `${shiftNote(W, d)}${p ? `${fmtDay(d)}에 ${p.name}에서는 ${team.length - gone.length}명이 일해요.` : `${fmtDay(d)}에는 ${team.length - gone.length}명이 자리에 있어요.`}${gone.length ? ` ${names(gone)}${pp(nameOf(gone.at(-1)), '은/는')} 자리를 비워요.` : ''}`;
  const cards = rows.flatMap((r) => r.cards).map((id) => list.find((c) => c.id === id)).filter(Boolean);
  return out('now', text, { rows, refs: [rd(d), ...(p ? [rj(p)] : []), ...cards.map(rc)], focus: { day: d, ...(p ? { project: p.id } : {}) }, src: ['cal', 'card', 'abs'], suggest: more(X, next ? `${fmtShort(next)}에는 누가 뭐 해요?` : '') });
}

function person(X, id) {
  const { d, list, W } = X, name = nameOf(id), x = doing(id, d, list), mine = list.filter((c) => c.who === id), a = absenceOf(id), none = mine.filter((c) => !c.cover);
  const jobs = work.filter((w) => w.who === id), gets = list.filter((c) => c.full && c.cover?.to === id), groups = {};
  for (const c of mine) if (c.cover) (groups[c.cover.to] ||= []).push(c);
  const rows = [{ who: id, day: d, text: `${fmtDay(d)}: ${lineOf(x)}`, cards: ids(x.next, 1), ...(x.away ? { tone: 'warn' } : {}) }];
  if (jobs.length) rows.push({ p: jobs[0].p, text: `직무: ${jobs.map((w) => `${projOf(w.p).short} ${w.task}`).join(', ')}` });
  if (mine.length) rows.push({ cards: ids(none.length ? none : mine), text: `업무 카드 ${mine.length}장을 맡고 있어요${none.length ? `. ${none.length}장은 ${a ? '받을 사람이' : '받을 사람이'} 없어요` : ''}`, ...(none.length ? { tone: 'danger' } : {}) });
  for (const c of [...mine].sort((p, q) => (p.due || '9').localeCompare(q.due || '9')).slice(0, 3)) rows.push({ p: c.p, cards: [c.id], text: c.title, value: dueOf(c), ...(c.cover ? {} : { tone: 'danger' }) }); // 맡은 카드 가운데 가까운 것 셋
  if (a) rows.push({ who: id, day: a.start, tone: 'warn', text: `${period(a)} ${P(a.kind, '이에요/예요')}. ${prep(a)}` });
  if (a && Object.keys(groups).length) rows.push({ text: `받는 쪽은 ${Object.entries(groups).map(([to, cs]) => `${to === 'pre' ? '떠나기 전에 직접' : nameOf(to)} ${cs.length}장`).join(', ')}이에요${mine.some((c) => c.cover?.soft) ? '. 사람에게 가는 카드는 추천이고 확정 전이에요' : ''}` });
  if (gets.length) rows.push({ cards: ids(gets), text: `${names([...new Set(gets.map((c) => c.who))])}에게서 카드 ${gets.length}장을 넘겨받아요${softNote(gets)}` });
  if (spare[id] != null && !(a && a.start <= SPARE_WEEK[0] && a.end >= SPARE_WEEK[1])) rows.push({ text: `${fmtShort(SPARE_WEEK[0])} ~ ${fmtShort(SPARE_WEEK[1])} 주에 ${spare[id]}시간 더 받을 수 있어요` });
  return out('person', `${shiftNote(W, d)}${P(name, '은/는')} ${P(people[id].role, '이에요/예요')}.`, { rows, refs: [rp(id), ...(none.length ? none : mine).slice(0, 4).map(rc), ...(a ? [rd(a.start)] : [])],
    focus: { person: id, ...(W.explicit ? { day: d } : {}) }, src: ['card', 'cal', 'abs'], suggest: more(X, `${P(name, '이/가')} 비면 뭐가 멈춰요?`, `${name} 일정 알려 주세요`) });
}

function project(X) {
  const { list, base } = X, p = X.proj.p, mine = list.filter((c) => c.p === p.id), none = mine.filter((c) => !c.cover), team = [...new Set(work.filter((w) => w.p === p.id).map((w) => w.who))];
  const ev = p.events.filter((e) => e.day >= base).sort((a, b) => (a.day + (a.time || '')).localeCompare(b.day + (b.time || '')));
  const rows = ev.slice(0, 2).map((e) => { const gone = team.filter((id) => awayOn(id, e.day));
    return { p: p.id, day: e.day, text: `다음 일정: ${fmtDay(e.day)}${e.time ? ` ${e.time}` : ''} ${e.label}${e.key ? ' (핵심 일정)' : ''}${gone.length ? `, ${names(gone)} 부재 중` : ''}`, ...(gone.length ? { tone: 'warn' } : {}) }; });
  if (team.length) rows.push({ p: p.id, text: `${team.length}명이 일해요: ${team.map((id) => nameOf(id)).join(', ')}` });
  for (const a of absences) if (team.includes(a.owner) && a.end >= base) rows.push({ who: a.owner, day: a.start, tone: 'warn', text: `${period(a)} 자리를 비워요 (${a.kind})` });
  rows.push({ p: p.id, cards: ids(none), text: none.length ? `업무 카드 ${mine.length}장 가운데 ${none.length}장은 받을 사람이 없어요: ${titles(none)}` : `업무 카드 ${mine.length}장은 모두 받는 쪽이 있어요`, ...(none.length ? { tone: 'danger' } : {}) });
  for (const c of clashesOf().filter((c) => c.day >= base && c.events.some((e) => e.p === p.id))) rows.push({ who: c.who, day: c.day, tone: 'danger', text: `${fmtDay(c.day)}에 ${N(c.who, '이/가')} 두 곳에 필요해요` });
  for (const c of mine.filter((k) => k.due && k.due >= base).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 2)) rows.push({ who: c.who, p: p.id, cards: [c.id], text: c.title, value: dueOf(c), ...(c.cover ? {} : { tone: 'danger' }) }); // 가까운 마감 둘
  const text = p.progress != null ? `${p.name}의 진척은 ${Math.round(p.progress * 100)}%예요. 보드에는 ‘${p.left}’${pp(p.left, '으로/로')} 적혀 있어요.` : `${P(p.name, '은/는')} 보드가 없는 묶음이에요. 업무 카드가 ${mine.length}장 있어요.`;
  return out('project', text, { rows, refs: [rj(p), ...none.slice(0, 4).map(rc), ...(ev[0] ? [rd(ev[0].day)] : [])], focus: { project: p.id }, src: ['board', 'cal', 'card', 'abs'], suggest: more(X, `${p.short} 일정 알려 주세요`, `${p.short}에서 지금 누가 뭐 해요?`) });
}

function away(X) {
  const { W, d, base, list } = X, id = X.who && !/누가|누구/.test(X.q) ? X.who : null;
  const row = (a) => ({ who: a.owner, day: a.start, tone: 'warn', text: `${period(a)} ${P(a.kind, '이에요/예요')}. ${backText(a)}. ${prep(a)}` });
  if (id) { // 한 사람의 부재
    const a = absenceOf(id), name = nameOf(id), mine = list.filter((c) => c.who === id), none = mine.filter((c) => !c.cover);
    if (!a) return out('away', `${P(name, '은/는')} 예정된 부재가 없어요.`, { refs: [rp(id)], focus: { person: id }, src: ['abs'], suggest: more(X, '누가 자리를 비워요?') });
    return out('away', `${P(name, '은/는')} ${period(a)} ${P(a.kind, '이에요/예요')}. ${backText(a)}.`, { rows: [{ who: id, text: prep(a) },
      { cards: ids(none), text: none.length ? `업무 카드 ${mine.length}장 가운데 ${none.length}장은 받을 사람이 없어요` : `업무 카드 ${mine.length}장은 모두 받는 쪽이 있어요${mine.some((c) => c.cover?.soft) ? ' (추천, 확정 전)' : ''}`, ...(none.length ? { tone: 'danger' } : {}) }],
    refs: [rp(id), rd(a.start), ...none.slice(0, 3).map(rc)], focus: { person: id, day: a.start }, src: ['abs', 'card'], suggest: more(X, `${P(name, '이/가')} 비면 뭐가 멈춰요?`) });
  }
  if (W.explicit || (W.today && !W.range)) { // 하루
    const on = absences.filter((a) => a.start <= d && d <= a.end), next = absences.filter((a) => a.start > d).sort((a, b) => a.start.localeCompare(b.start))[0];
    const text = `${shiftNote(W, d)}${on.length ? `${fmtDay(d)}에는 ${names(on.map((a) => a.owner))}${pp(nameOf(on.at(-1).owner), '이/가')} 자리를 비워요.` : `${fmtDay(d)}에는 모두 자리에 있어요.`}`;
    const rows = on.length ? on.map(row) : next ? [{ who: next.owner, day: next.start, text: `가장 가까운 부재는 ${N(next.owner)}의 ${P(next.kind, '이에요/예요')}. ${fmtDay(next.start)}부터예요` }] : [];
    return out('away', text, { rows, refs: [rd(d), ...on.map((a) => rp(a.owner))], focus: { day: d }, src: ['abs', 'card'], suggest: more(X, on[0] ? `${N(on[0].owner, '이/가')} 비면 뭐가 멈춰요?` : '') });
  }
  const [from, to] = W.range || [base, addBiz(base, 9)], on = absences.filter((a) => a.start <= to && a.end >= from), span = W.range ? `${W.label}에` : '앞으로 두 주 동안';
  const rows = [...on.map(row), ...together(from, to).slice(0, 1).map((t) => ({ day: t.day, tone: 'warn', text: `${fmtDay(t.day)}에는 ${names(t.who)}${pp(nameOf(t.who.at(-1)), '이/가')} 함께 자리를 비워요` }))];
  return out('away', on.length ? `${span} ${on.length}명이 자리를 비워요.` : `${span} 자리를 비우는 사람이 없어요.`, { rows, refs: on.flatMap((a) => [rp(a.owner), rd(a.start)]), focus: on.length ? { day: on[0].start >= from ? on[0].start : from } : null, src: ['abs', 'card'],
    suggest: more(X, on[0] ? `${N(on[0].owner, '이/가')} 비면 뭐가 멈춰요?` : '') });
}

// 한 사람이 비면: 카드마다 받는 쪽. 카드가 많으면 받는 쪽마다 묶는다.
function cover(X, id) {
  const { list, base } = X;
  if (!id) {
    const rows = absences.map((a) => { const mine = list.filter((c) => c.who === a.owner), none = mine.filter((c) => !c.cover);
      return { who: a.owner, day: a.start, cards: ids(none), text: `${a.kind}, ${fmtShort(a.start)}부터 ${fmtShort(a.end)}까지: 업무 카드 ${mine.length}장 ${none.length ? `가운데 ${none.length}장은 받을 사람이 없어요` : `모두 받는 쪽이 있어요${mine.some((c) => c.cover?.soft) ? ' (추천, 확정 전)' : ''}`}`, ...(none.length ? { tone: 'danger' } : {}) }; });
    return out('cover', `자리를 비우는 사람은 ${absences.length}명이에요.`, { rows, refs: absences.map((a) => rp(a.owner)), focus: { risk: rows.some((r) => r.tone) }, src: ['abs', 'card'], suggest: more(X, absences[0] ? `${N(absences[0].owner, '이/가')} 비면 뭐가 멈춰요?` : '') });
  }
  const name = nameOf(id), mine = list.filter((c) => c.who === id), a = absenceOf(id), none = mine.filter((c) => !c.cover), soft = mine.some((c) => c.cover?.soft), n = mine.length;
  if (!n) return out('cover', `${P(name, '은/는')} 맡은 업무 카드가 없어요.`, { refs: [rp(id)], focus: { person: id }, src: ['card'], suggest: more(X) });
  const text = a ? (none.length ? `${name}의 업무 카드 ${n}장 가운데 ${none.length}장은 아직 받을 사람이 없어요.` : `${name}의 업무 카드 ${n}장은 모두 받는 쪽이 ${soft ? '잡혀 있어요. 사람에게 가는 카드는 추천이고 확정 전이에요.' : '정해졌어요.'}`)
    : none.length ? `${P(name, '이/가')} 비면 업무 카드 ${n}장 가운데 ${none.length}장이 받을 사람이 없어 멈춰요.` : `${P(name, '이/가')} 비어도 업무 카드 ${n}장은 받을 사람이 맡을 수 있어요.`;
  const rows = a ? [{ who: id, day: a.start, tone: 'warn', text: `${isLong(a) && a.lastDay ? `${fmtDay(a.lastDay)}까지 일하고 ${a.kind}해요` : `${period(a)} ${P(a.kind, '이에요/예요')}`}. ${prep(a)}` }] : [];
  // 돌아오지 않는 변동은 스킬(순서, 판단 기준, 예외 처리)이 어디까지 옮겨졌는지도 센다
  const sk = a && isLong(a) && live(a.id).collected ? skillFacts(live(a.id).cards) : null;
  if (sk?.total) rows.push({ who: id, text: `스킬은 ${sk.total}개 가운데 ${sk.done}개를 옮겼어요${sk.exceptions ? `. 남은 예외 처리 스킬이 ${sk.exceptions}개예요` : ''}`, ...(sk.open.length ? { tone: 'warn' } : {}) });
  if (n <= 6) for (const c of mine) rows.push({ ...(people[c.cover?.to] ? { who: c.cover.to } : {}), p: c.p, cards: [c.id], text: `${quote(c)}: ${coverText(c)}`, ...(c.cover ? {} : { tone: 'danger' }) });
  else {
    const by = {}; for (const c of mine) (by[c.cover ? c.cover.to : 'none'] ||= []).push(c);
    const order = ['none', ...Object.keys(by).filter((k) => people[k]), 'agent', 'pre', 'end', 'keep'].filter((k) => by[k]);
    for (const k of order) { const cs = by[k], mark = cs.some((c) => c.cover?.soft) ? ' (추천, 확정 전)' : '';
      rows.push(k === 'none' ? { tone: 'danger', cards: ids(cs), text: `받을 사람이 없는 카드 ${cs.length}장: ${titles(cs)}` }
        : k === 'agent' ? { cards: ids(cs), text: `${N('agent', '이/가')} ${cs.length}장을 해요: ${titles(cs)}` }
        : k === 'pre' ? { cards: ids(cs), text: `떠나기 전에 직접 끝낼 카드 ${cs.length}장${mark}: ${titles(cs)}` }
        : k === 'end' ? { cards: ids(cs), text: `더 하지 않고 끝낼 카드 ${cs.length}장${mark}: ${titles(cs)}` }
        : k === 'keep' ? { cards: ids(cs), text: `쉬게 두고 보관할 카드 ${cs.length}장${mark}: ${titles(cs)}` }
        : { who: k, cards: ids(cs), text: `${N(k, '이/가')} ${cs.length}장을 받아요${mark}: ${titles(cs)}` }); }
  }
  let cal = false;
  if (!a) { // 자리를 비울 예정이 없는 사람: 앞으로 잡힌 일정과, 다른 사람에게서 넘겨받는 카드도 함께 멈춘다
    const days = {}; for (const e of calendar) if (e.who === id && e.day >= base && e.day <= addBiz(base, 9)) (days[e.day] ||= []).push(e);
    for (const [day, ev] of Object.entries(days).sort().slice(0, 2)) { cal = true; rows.push({ who: id, day, tone: 'warn', text: `${fmtDay(day)}에 잡힌 일정: ${ev.map((e) => `${e.label}${e.time ? ` ${e.time}` : ''}`).join(', ')}` }); }
    const gets = list.filter((c) => c.full && c.cover?.to === id);
    if (gets.length) rows.push({ cards: ids(gets), tone: 'warn', text: `${names([...new Set(gets.map((c) => c.who))])}에게서 넘겨받는 카드 ${gets.length}장도 받을 사람을 다시 정해야 해요` });
  }
  return out('cover', text, { rows, refs: [rp(id), ...none.slice(0, 4).map(rc), ...(a ? [rd(a.start)] : [])], focus: { person: id, ...(none.length ? { risk: true } : {}) }, src: ['card', 'abs', ...(cal ? ['cal'] : [])],
    suggest: more(X, none.length ? '누가 여유 있어요?' : `${name} 일정 알려 주세요`) });
}
// 카드를 짚어 물었을 때: 누구의 업무이고 비면 누가 받는가
function coverCard(X) {
  const cs = X.found, c = cs[0];
  const rows = cs.map((k) => ({ who: k.who, p: k.p, cards: [k.id], text: `${quote(k)}: ${N(k.who)}의 업무예요. ${!k.cover || k.cover.backup ? coverText(k) : `${awayWord(k)} ${coverText(k)}`}`, ...(k.cover ? {} : { tone: 'danger' }) }));
  return out('cover', cs.length === 1 ? `${quote(c)}${pp(c.title, '은/는')} ${N(c.who)}의 업무예요.` : `비슷한 업무 카드가 ${cs.length}장 있어요.`, { rows, refs: [...cs.map(rc), ...cs.map((k) => rp(k.who))], focus: { person: c.who }, src: ['card', 'abs'],
    suggest: more(X, `${N(c.who, '이/가')} 비면 뭐가 멈춰요?`) });
}
// 내가 넘겨받는 카드
function got(X) {
  const { me, list } = X, mine = list.filter((c) => c.full && c.cover?.to === me), soft = mine.length && mine.every((c) => c.cover.soft);
  const rows = mine.map((c) => ({ who: c.who, p: c.p, cards: [c.id], text: `${quote(c)}, ${N(c.who)}에게서, ${c.due ? `${fmtShort(c.due)}까지` : '상시'}${c.cover.soft ? ' (추천, 확정 전)' : HSTATE[c.cover.state] ? ` (${HSTATE[c.cover.state]})` : ''}` }));
  return out('cover', mine.length ? `넘겨받는 카드가 ${mine.length}장 있어요.${soft ? ' 추천이고 확정 전이에요.' : ''}` : '넘겨받는 카드가 없어요.', { rows, refs: mine.slice(0, 6).map(rc), focus: { person: me }, src: ['card', 'abs'], suggest: more(X) });
}

function gap(X) {
  const { list, who } = X, p = X.proj?.strong ? X.proj.p : null;
  const none = list.filter((c) => !c.cover && (!who || c.who === who) && (!p || c.p === p.id)).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
  const scope = who ? `${N(who)}의 업무 카드 가운데 ` : p ? `${p.name}에서 ` : '', shown = none.slice(0, none.length > 8 ? 7 : 8), rest = none.slice(shown.length);
  const rows = shown.map((c) => ({ who: c.who, p: c.p, cards: [c.id], tone: 'danger', text: `${c.title} (${c.full ? '받을 사람 없음' : '받을 사람 없음'})`, value: dueOf(c) }));
  if (rest.length) rows.push({ cards: ids(rest), tone: 'danger', text: `그 밖에 ${rest.length}장이 더 있어요: ${titles(rest, 1)}` });
  const first = none[0];
  return out('gap', none.length ? `${scope}이어받을 사람이 없는 빈자리 카드는 ${none.length}장이에요.${first?.due ? ` 가장 가까운 마감은 ${fmtDay(first.due)}이에요.` : ''}` : `${scope}이어받을 사람이 없는 빈자리 카드가 없어요.`, { rows, refs: none.slice(0, 6).map(rc), focus: { risk: true, ...(who ? { person: who } : {}), ...(p ? { project: p.id } : {}) }, src: ['card', 'abs'],
    suggest: more(X, none.length ? '누가 여유 있어요?' : '', first ? `${N(first.who, '이/가')} 비면 뭐가 멈춰요?` : '') });
}

function schedule(X) {
  const { W, d, base, list, who } = X, p = X.proj?.p, one = W.explicit || (W.today && !W.range), [from, to] = W.range || (one ? [d, d] : [base, addBiz(base, 9)]);
  const inside = (day) => day >= from && day <= to;
  // 프로젝트 일정은 사람을 짚어 물으면 빼고, 프로젝트를 짚으면 그 프로젝트 것만 넣는다
  const ev = who ? [] : projects.filter((q) => !p || q.id === p.id).flatMap((q) => q.events.filter((e) => inside(e.day)).map((e) => ({ ...e, p: q.id })));
  const cal = calendar.filter((e) => inside(e.day) && (!who || e.who === who) && (!p || e.p === p.id)), dues = list.filter((c) => c.due && inside(c.due) && (!who || c.who === who) && (!p || c.p === p.id));
  const cl = clashesOf().filter((c) => inside(c.day) && (!who || c.who === who)), gone = (q, day) => work.filter((w) => w.p === q).map((w) => w.who).filter((id) => awayOn(id, day));
  const evText = (e) => `${e.label}${e.time ? ` ${e.time}` : ''}${e.key ? ' (핵심 일정)' : ''}`, calText = (e) => `${e.time ? `${e.time} ` : ''}${e.label}`;
  const span = one ? `${fmtDay(d)}에는` : W.range ? `${W.label}에는` : '앞으로 두 주 동안', scope = who ? `${N(who)}의 ` : p ? `${p.name}의 ` : '';
  const parts = [ev.length && `프로젝트 일정 ${ev.length}건`, cal.length && `사람별 일정 ${cal.length}건`, dues.length && `카드 마감 ${dues.length}건`].filter(Boolean);
  const text = `${shiftNote(W, d)}${parts.length ? `${span} ${scope}${parts.join(', ')}이 있어요.` : `${span} ${scope}잡힌 일정과 마감이 없어요.`}`;
  let rows = [];
  if (one) {
    for (const a of absences) if (a.start <= d && d <= a.end && (!who || a.owner === who) && (!p || work.some((w) => w.who === a.owner && w.p === p.id))) rows.push({ who: a.owner, day: d, tone: 'warn', text: `${P(a.kind, '으로/로')} 자리를 비워요` });
    for (const e of ev) { const g = gone(e.p, d); rows.push({ p: e.p, day: d, text: `${projOf(e.p).name}: ${evText(e)}${g.length ? `, ${names(g)} 부재 중` : ''}`, ...(g.length ? { tone: 'warn' } : {}) }); }
    if (dues.length) rows.push(dues.length > 2 ? { day: d, cards: ids(dues), text: `업무 카드 마감 ${dues.length}건: ${titles(dues)}` } : { day: d, cards: ids(dues), text: `업무 카드 마감: ${titles(dues)}` });
    for (const id of [...new Set(cal.map((e) => e.who))]) { const mine = cal.filter((e) => e.who === id).sort((a, b) => (a.time || '').localeCompare(b.time || '')), hit = cl.some((c) => c.who === id);
      rows.push({ who: id, p: mine[0].p, day: d, text: `${mine.map(calText).join(', ')}${hit ? ' (두 일정이 겹쳐요)' : ''}`, ...(hit ? { tone: 'danger' } : {}) }); }
  } else {
    const days = [...new Set([...ev.map((e) => e.day), ...cal.map((e) => e.day), ...dues.map((c) => c.due)])].sort();
    rows = days.slice(0, 8).map((day) => { const e = ev.filter((x) => x.day === day), k = dues.filter((c) => c.due === day), m = cal.filter((x) => x.day === day), hit = cl.some((c) => c.day === day), g = e.some((x) => gone(x.p, day).length);
      const bits = [...e.map(evText), ...(who ? m.map(calText) : m.length ? [`사람별 일정 ${m.length}건`] : []), ...(k.length ? [`카드 마감 ${k.length}건`] : [])];
      return { day, cards: ids(k, 3), text: `${fmtDay(day)}: ${bits.join(', ')}${hit ? ' (겹치는 일정이 있어요)' : g ? ' (맡은 사람이 부재 중)' : ''}`, ...(hit ? { tone: 'danger' } : g ? { tone: 'warn' } : {}) }; });
  }
  const at = one ? d : [...ev.map((e) => e.day), ...dues.map((c) => c.due), ...cal.map((e) => e.day)].sort()[0] || from;
  return out('schedule', text, { rows, refs: [rd(at), ...(p ? [rj(p)] : []), ...(who ? [rp(who)] : []), ...dues.slice(0, 4).map(rc)], focus: { day: at, ...(who ? { person: who } : {}), ...(p ? { project: p.id } : {}) }, src: ['cal', 'card', ...(rows.some((r) => r.tone === 'warn') ? ['abs'] : [])],
    suggest: more(X, cl.length ? '겹치는 일정이 있어요?' : '', one ? `${fmtShort(d)}에는 누가 뭐 해요?` : '') });
}

// 일정 하나를 짚어 물었을 때: 언제인지, 누구의 일정인지, 그날 비는 사람이 있는지
function eventOf(X) {
  const { base } = X, ev = X.events, e = ev[0], p = projOf(e.p), left = bizDays(base, e.day), at = `${fmtDay(e.day)}${e.time ? ` ${e.time}` : ''}`;
  const end = e.time ? pp(e.time, '이에요/예요') : pp(DOW[D(e.day).getDay()], '이에요/예요'), whos = [...new Set(ev.filter((x) => x.who).map((x) => x.who))];
  const gone = work.filter((w) => w.p === e.p).map((w) => w.who).filter((id) => awayOn(id, e.day)), hit = clashesOf().filter((c) => c.day === e.day && whos.includes(c.who));
  const text = `${p.name}의 ${P(e.label, '은/는')} ${at}${end}.${whos.length ? ` ${names(whos)}의 일정으로 잡혀 있어요.` : ''}${left > 0 ? ` 평일로 ${left}일 남았어요.` : left === 0 ? ' 바로 이날이에요.' : ' 이미 지났어요.'}`;
  const rows = [];
  if (e.key) rows.push({ p: e.p, day: e.day, text: '이 프로젝트의 핵심 일정이에요' });
  if (gone.length) rows.push({ p: e.p, day: e.day, tone: 'warn', text: `이날 ${names(gone)}${pp(nameOf(gone.at(-1)), '이/가')} 자리를 비워요` });
  for (const c of hit) rows.push({ who: c.who, day: c.day, tone: 'danger', text: `${N(c.who, '은/는')} 이날 ${c.events.map((x) => `${x.time} ${x.label}`).join(', ')}${pp(c.events.at(-1).label, '이/가')} 겹쳐요` });
  return out('schedule', text, { rows, refs: [rd(e.day), rj(p), ...whos.map(rp)], focus: { day: e.day, project: e.p, ...(whos.length === 1 ? { person: whos[0] } : {}) }, src: ['cal', ...(gone.length ? ['abs'] : [])],
    suggest: more(X, `${fmtShort(e.day)} 일정 알려 주세요`, `${fmtShort(e.day)}에는 누가 뭐 해요?`) });
}

function clash(X) {
  const { list, base, who, W, d } = X;
  const cl = clashesOf().filter((c) => c.day >= base && (!who || c.who === who) && (!W.explicit || c.day === d) && (!W.range || (c.day >= W.range[0] && c.day <= W.range[1])));
  const rows = [];
  for (const c of cl) {
    rows.push({ who: c.who, day: c.day, tone: 'danger', text: `${fmtDay(c.day)}: ${c.events.map((e) => `${e.time} ${e.label} (${projOf(e.p).short})`).join(', ')}` });
    for (const k of list.filter((x) => x.who === c.who && x.due === c.day)) rows.push({ who: c.who, p: k.p, cards: [k.id], text: `${quote(k)}: ${coverText(k)}`, ...(k.cover ? {} : { tone: 'danger' }) }); // 풀 방법의 실마리: 그날 그 사람의 카드와 받을 사람
  }
  const tg = together(base, addBiz(base, 9)).slice(0, 1);
  for (const t of tg) rows.push({ day: t.day, tone: 'warn', text: `${fmtDay(t.day)}에는 ${names(t.who)}${pp(nameOf(t.who.at(-1)), '이/가')} 함께 자리를 비워요` });
  const n = new Set(cl.map((c) => c.who)).size, c0 = cl[0];
  const text = n === 1 && cl.length === 1 ? `${fmtDay(c0.day)}에 ${N(c0.who, '이/가')} 두 곳에 필요해요.` : n ? `같은 날 두 곳에 필요한 사람이 ${n}명 있어요.` : '같은 날 두 곳에 필요한 사람은 없어요.';
  return out('clash', text, { rows, refs: cl.flatMap((c) => [rp(c.who), rd(c.day)]), focus: c0 ? { person: c0.who, day: c0.day } : tg[0] ? { day: tg[0].day } : null, src: ['cal', 'card', 'abs'],
    suggest: more(X, c0 ? `${fmtShort(c0.day)} 일정 알려 주세요` : '', '누가 여유 있어요?') });
}

// 누가 여유 있는가. 카드를 짚어 물으면 그 카드의 받을 사람 후보를 관련도와 받은 뒤의 시간으로 견준다.
function spareOf(X) {
  const { found, list } = X, c = found.find((x) => x.full && live(x.abs.id).collected);
  if (c) {
    const l = live(c.abs.id), pl = plan(c.abs.id), card = pl.ctx.cards.find((k) => k.id === c.id);
    if (card) {
      const r = candidatesFor(card, pl.ctx, pl.routes), cur = pl.routes[c.id];
      const rows = r.list.slice(0, 5).map((x) => (people[x.id]
        ? { who: x.id, cards: [c.id], text: `관련도 ${relLabel(x.rel)}, 받으면 ${x.hours}${x.over ? ', 가용 시간을 넘어요' : ''}${x.auth ? '' : `, ${x.need} 권한이 없어요`}${x.why ? `. ${x.why}` : ''}`, ...(x.over || !x.auth ? { tone: 'warn' } : {}) }
        : { cards: [c.id], text: `${nameOf(x.id)}: ${x.why}` }));
      for (const u of r.unavailable.slice(0, 2)) rows.push({ who: u.id, tone: 'warn', text: u.why });
      const nowTo = !cur ? '' : cur === 'pre' ? ` 지금은 떠나기 전에 직접 끝내는 것으로 ${l.confirmed ? '정해져 있어요' : '추천돼 있어요'}.` : ` 지금은 ${N(cur, '이/가')} 받는 것으로 ${l.confirmed ? '정해져 있어요' : '추천돼 있어요 (추천, 확정 전)'}.`;
      return out('spare', `${quote(c)}${pp(c.title, '을/를')} 받을 사람 후보예요.${nowTo}`, { rows, refs: [rc(c), ...r.list.filter((x) => people[x.id]).slice(0, 3).map((x) => rp(x.id))], focus: { person: c.who }, src: ['card', 'cal'], suggest: more(X, '누가 여유 있어요?') });
    }
  }
  const [from, to] = SPARE_WEEK, whole = (id) => absences.some((a) => a.owner === id && a.start <= from && a.end >= to);
  const busy = /(바빠|바쁜|바쁘|일이\s*(많|몰))/.test(X.q), end = addBiz(X.d, 4); // 앞으로 평일 닷새
  // 사람마다 셀 수 있는 것만 센다: 닷새 안의 카드 마감, 잡힌 일정, 넘겨받는 카드. 남는 시간은 가용 시간에서 하던 일을 뺀 값이다.
  const load = (id) => ({ due: list.filter((k) => k.who === id && k.due && k.due >= X.d && k.due <= end).length, ev: calendar.filter((e) => e.who === id && e.day >= X.d && e.day <= end).length, gets: list.filter((k) => k.full && k.cover?.to === id).length });
  const pool = Object.keys(spare).filter((id) => !whole(id)), L = Object.fromEntries(pool.map((id) => [id, load(id)])), sum = (id) => L[id].due + L[id].ev;
  const who = pool.filter((id) => busy || spare[id] > 0).sort((a, b) => (busy ? spare[a] - spare[b] || sum(b) - sum(a) : spare[b] - spare[a] || sum(a) - sum(b))), top = who[0];
  const facts = (id) => [L[id].due ? `마감 ${L[id].due}건` : '', L[id].ev ? `일정 ${L[id].ev}건` : '', L[id].gets ? `넘겨받는 카드 ${L[id].gets}장` : ''].filter(Boolean);
  const rows = who.slice(0, 7).map((id) => { const a = absences.find((x) => x.owner === id && x.start <= to && x.end >= from);
    return { who: id, value: `남는 시간 ${spare[id]}시간`, text: `${facts(id).join(', ') || '닷새 안에 마감과 일정이 없어요'}${a ? `, ${fmtShort(a.start)}부터 ${a.kind}` : ''}`, ...(a ? { tone: 'warn' } : {}) }; });
  const gone = Object.keys(spare).filter(whole);
  if (gone.length) rows.push({ who: gone[0], tone: 'warn', text: `${gone.length > 1 ? `${names(gone)}${pp(nameOf(gone.at(-1)), '은/는')} ` : ''}그 주에 자리를 비워서 빼고 봤어요` });
  const week = `${weekOf(X.base, 0)[0] === from ? '이번 주' : weekOf(X.base, 1)[0] === from ? '다음 주' : '그 주'}(${fmtShort(from)} ~ ${fmtShort(to)})`;
  const near = top ? [L[top].due ? `마감 ${L[top].due}건` : '', L[top].ev ? `일정 ${L[top].ev}건` : ''].filter(Boolean) : [];
  const text = !top ? `${week}에 더 받을 수 있는 사람이 없어요.`
    : busy ? `지금 가장 바쁜 사람은 ${N(top, '이에요/예요')}. ${week}에 남는 시간이 ${spare[top]}시간으로 가장 적어요.${near.length ? ` 앞으로 닷새 동안 ${near.join('과 ')}이 있어요.` : ''}`
      : `가장 여유가 있는 사람은 ${N(top, '이에요/예요')}. ${week}에 ${spare[top]}시간을 더 받을 수 있어요.`;
  return out('spare', text, { rows, refs: who.slice(0, 3).map(rp), focus: top ? { person: top } : null, src: ['cal', 'card'],
    suggest: more(X, busy ? '누가 여유 있어요?' : '', '받을 사람이 없는 카드 알려 주세요') });
}

// 받을 사람을 나누는 방법을 견준다 (대안 비교). 가능한 배정을 모두 견줘 고른 두 기준의 결과를 같은 사실로 나란히 놓는다.
function options(X) {
  const { me, list } = X, pool = absences.filter((a) => (X.who ? a.owner === X.who : !X.pm || a.pm === me)), a = pool.find((x) => live(x.id).collected && !live(x.id).confirmed) || pool.find((x) => live(x.id).collected) || pool[0] || absences[0];
  const l = live(a.id), name = nameOf(a.owner), mine = list.filter((c) => c.who === a.owner);
  if (!l.collected) return out('cover', `받을 사람을 나누는 방법은 카드를 만든 뒤에 견줄 수 있어요. ${P(name, '은/는')} 아직 카드를 만들지 않았어요.`, { refs: [rp(a.owner)], focus: { person: a.owner }, src: ['card', 'abs'], suggest: more(X, `${P(name, '이/가')} 비면 뭐가 멈춰요?`) });
  // 화면의 대안 비교와 같은 계산이다: 대안 셋을 같은 조건에서 견주고, 먼저 볼 것에 따라 하나를 추천한다
  const pl = plan(a.id), cmp = compared(a.id), rows = [], best = cmp.alts.find((o) => o.id === cmp.best);
  if (cmp.long) { // 장기 변동: 인력 대안을 화면과 같은 사실로 나란히 놓는다 (자리 잡는 날, 카드마다의 처리, 다른 프로젝트에서 밀리는 일정)
    for (const o of cmp.alts) {
      const tags = [o.id === cmp.best && !o.broken.length ? '추천' : '', pl.objective === o.id ? '지금 고른 대안' : '', o.made ? '규칙으로 만든 대안' : ''].filter(Boolean).join(', ');
      rows.push({ ...(o.who[0] ? { who: o.who[0] } : {}), ...(o.broken.length ? { tone: 'danger' } : {}), text: `${o.tag} ${o.name}: ${o.broken.length ? o.broken.map((b) => b.text).join(', ') : !o.counts.hand ? '넘길 카드가 없어요' : `평일 ${o.settle}일 뒤 ${fmtShort(o.date)}에 자리 잡아요`}. ${tally(o.counts)}${o.cross.events.length ? `. ${projects.find((x) => x.id === o.cross.project)?.short || ''} 일정 ${o.cross.events.length}건이 밀려요` : ''}${tags ? ` (${tags})` : ''}` });
    }
    const label = `${best.tag} ${best.name}`.trim();
    return out('cover', `${name}의 업무 카드 ${mine.length}장을 어떻게 넘길지 대안 ${cmp.alts.length}가지를 같은 조건에서 견줬어요. 추천은 ${P(label, '이에요/예요')}.${l.confirmed ? '' : ' 아직 확정 전이에요.'}`, { rows, refs: [rp(a.owner), rd(a.start)], focus: { person: a.owner }, src: ['card', 'cal'],
      suggest: more(X, `${P(name, '이/가')} 비면 뭐가 멈춰요?`, '누가 여유 있어요?') });
  }
  let searched = 0;
  for (const o of cmp.alts) {
    if (o.infeasible) { rows.push({ tone: 'danger', text: `${o.name}: 가용 시간 안에서 나눌 방법이 없어요` }); continue; }
    searched = searched || o.searched;
    const tags = [o.id === cmp.best ? '추천' : '', pl.objective === o.id && !pl.custom ? '지금 고른 대안' : ''].filter(Boolean).join(', '), b = o.busiest;
    if (o.sameAs) { rows.push({ text: `${o.name}: 초안을 맡길 카드가 없어서 ${cmp.alts.find((x) => x.id === o.sameAs).name}${pp(cmp.alts.find((x) => x.id === o.sameAs).name, '과/와')} 같아요${tags ? ` (${tags})` : ''}` }); continue; }
    rows.push({ ...(b ? { who: b.id } : {}), text: `${o.name}: 사람에게 가는 ${o.people}장 가운데 ${o.high}장이 그 일을 잘 아는 사람에게 가요${b ? `. 가장 바쁜 사람은 ${N(b.id)} ${b.hours}/${b.cap}시간` : ''}${o.drafts ? `. 에이전트가 초안을 쓰는 카드 ${o.drafts}장` : ''}${o.relaxed ? '. 가용 시간을 넘어요' : ''}${tags ? ` (${tags})` : ''}`, ...(o.relaxed ? { tone: 'warn' } : {}) });
  }
  if (pl.custom) rows.push({ text: '지금은 사람이 카드를 직접 옮긴 배치를 쓰고 있어요' });
  return out('cover', `${name}의 업무 카드 ${mine.length}장을 넘기는 대안 ${cmp.alts.length}가지를 같은 조건에서 견줬어요. 추천은 ${P(best.name, '이에요/예요')}.${searched ? ` 가능한 배정 ${searched}가지를 모두 견줬어요.` : ''}${l.confirmed ? '' : ' 아직 확정 전이에요.'}`, { rows, refs: [rp(a.owner), rd(a.start)], focus: { person: a.owner }, src: ['card', 'cal'],
    suggest: more(X, `${P(name, '이/가')} 비면 뭐가 멈춰요?`, '누가 여유 있어요?') });
}

// 대안 비교에 관한 물음. 화면의 표와 같은 계산(compared, flipped)으로 답한다: 왜 추천인지, 둘 가운데 무엇이 나은지, 무엇이 바뀌면 추천이 바뀌는지, 가정을 넣으면 어떻게 되는지.
// 알아듣지 못한 물음은 null 을 돌려 다른 갈래로 넘긴다.
const PLAN_TAG = /플랜\s*([A-Za-z])\s*(′|'|’|프라임|다시)?/g;
function planTalk(X) {
  const { q, me } = X, a = absences.find((x) => hasPlans(x) && (!X.pm || x.pm === me) && live(x.id).collected);
  if (!a) return null;
  const cmp = compared(a.id), best = cmp.alts.find((o) => o.id === cmp.best), label = planLabel(best), name = nameOf(a.owner), st = a.staffing, every = [...cmp.alts, ...cmp.made.filter((m) => !m.shown)];
  const named = [...q.matchAll(PLAN_TAG)].map((m) => every.find((o) => o.tag === `플랜 ${m[1].toUpperCase()}${m[2] ? '′' : ''}`)).filter(Boolean);
  const done = (text, rows = [], suggest = []) => out('cover', text, { rows, refs: [rp(a.owner)], focus: { person: a.owner }, src: ['card', 'cal'], suggest: more(X, ...suggest) });
  const asks = { flip: '추천이 바뀌려면 뭐가 달라져야 해요?', why: `${best.tag}가 왜 추천이에요?`, plans: `${name} 업무를 어떻게 넘길지 대안을 견줘 주세요` };
  // 누가 무엇을 왜 정했나: 확정하거나 조건을 끄면 남는 기록에서 답한다
  if (/(누가|무엇을|뭘|뭐를|왜).*(결정했|정했)|정한\s*기록|결정\s*(기록|내역)/.test(q)) {
    const log = absences.filter((x) => !X.pm || x.pm === me).flatMap((x) => (live(x.id).decisions || []).map((d) => ({ d, x })));
    if (!log.length) return done(`아직 정한 기록이 없어요. 대안을 확정하면 누가 무엇을 왜 골랐는지 남아요.`, [], [asks.plans]);
    return done(`정한 기록은 ${log.length}건이에요.`, log.slice(0, 5).map(({ d, x }) => ({ who: x.owner, text: `${d.at}, ${P(d.by, '이/가')} ${d.title}${d.alt ? `: ${d.alt}` : ''}${d.off ? `: ${(d.conditions || []).join(', ')}` : ''}${d.why ? `. 까닭: ${d.why}` : ''}` })), [asks.flip]);
  }
  if (cmp.none) return /(플랜|대안|추천)/.test(q) ? done('인계할 카드가 없어서 받을 사람을 견주지 않았어요. 카드를 모두 자동화하거나 끝내기로 했어요.') : null;
  // 가정: 투입, 교육, 옮기는 기간에 날 수를 넣어 다시 견준다
  const num = (re) => { const m = q.match(re); return m ? Number(m[1]) : null; };
  const hyp = [['join', num(/투입[^0-9]{0,12}(\d+)\s*일/), '투입이'], ['course', num(/교육[^0-9]{0,12}(\d+)\s*일/), '도메인 교육이'], ['pull', num(/(?:옮기|이동|데려오)[^0-9]{0,14}(\d+)\s*일/), '옮기는 기간이']].find((h) => h[1] != null && h[1] <= 60);
  if (hyp && /(면|되면|걸리면|이라면|라면|된다면|\?)/.test(q)) {
    const { ctx, ab, opts } = planInputs(a.id), r = whatIf(ctx, ab, opts, { k: hyp[0], v: hyp[1] });
    if (r) { const nb = r.alts.find((o) => o.id === r.best), nl = planLabel(nb), was = flipped(a.id).all.find((f) => f.k === hyp[0]);
      return done(`${hyp[2]} 평일 ${hyp[1]}일이면 추천은 ${r.best === cmp.best ? `그대로 ${P(nl, '이에요/예요')}` : `${label}에서 ${P(nl, '으로/로')} 바뀌어요`}. ${nb.settle != null ? `${nb.tag}는 평일 ${nb.settle}일 뒤 ${fmtShort(nb.date)}에 자리 잡아요.` : ''}`,
        r.alts.map((o) => ({ ...(o.who[0] ? { who: o.who[0] } : {}), ...(o.broken.length ? { tone: 'danger' } : {}), text: `${planLabel(o)}: ${o.broken.length ? o.broken.map((b) => b.text).join(', ') : `평일 ${o.settle}일 뒤`}${o.id === r.best ? ' (추천)' : ''}` })).concat(was ? [{ text: `바뀌는 곳: ${was.text}` }] : []), [asks.flip]); }
  }
  // 무엇이 바뀌면 추천이 바뀌나
  if (/(추천|순위|결과).*(바뀌|뒤집|달라지)|뒤집히|바뀌려면|민감/.test(q)) {
    const f = flipped(a.id);
    return f.list.length ? done(`지금 추천은 ${P(label, '이에요/예요')}. 값이 이렇게 달라지면 추천이 바뀌어요.`, f.all.slice(0, 5).map((x) => ({ text: x.text })), [asks.why]) : done(`지금 추천은 ${P(label, '이에요/예요')}. 투입, 교육, 옮기는 기간을 평일 20일까지 움직여 봐도 추천이 바뀌지 않아요.`, [], [asks.why]);
  }
  // 둘 가운데 무엇이 나은가
  if (named.length >= 2 && named[0] !== named[1]) {
    const t = tradeBetween(cmp, named[0].id, named[1].id), aim = AIMS.find((o) => o.id === cmp.aim).name;
    if (t) return done(`먼저 볼 것이 ${aim}일 때는 ${P(planLabel(t.first), '이/가')} 앞서요.${t.other.broken.length ? ` ${t.other.tag}는 조건을 지키지 못해요: ${t.other.broken.map((b) => b.text).join(', ')}.` : ''}`, [{ text: tradeText(t.trade, t.other.tag, 3) }], [asks.flip]);
  }
  // 왜 이 대안이 추천인가 (다른 대안을 짚었으면 추천과 견준다)
  if (/(왜|이유|까닭|근거)/.test(q) && /(추천|플랜|대안)/.test(q)) {
    const rows = cmp.trade.map((t) => ({ text: tradeText(t, every.find((o) => o.id === t.id).tag) }));
    if (cmp.offPrefer) rows.push({ tone: 'warn', text: `적어 둔 선호(${(st.prefer || []).join(', ')})와는 어긋나요. 품질을 먼저 보려면 고객 대응 품질을 골라요` });
    return done(`추천은 ${P(label, '이에요/예요')}. ${whyOf(cmp)}`, rows, [asks.flip]);
  }
  // 사람을 옮기면 그 프로젝트에서 무엇이 밀리나
  const pulled = cmp.alts.find((o) => o.cross.project && (!X.who || o.cross.who === X.who));
  if (pulled && /(옮기|이동|데려오|빼 ?오)/.test(q) && /(밀리|밀려|지연|늦어|영향|며칠)/.test(q)) {
    const c = pulled.cross, pj = projects.find((x) => x.id === c.project)?.short || '';
    return done(`${N(c.who, '을/를')} 옮기면 ${pj} 일정 ${c.events.length}건이 평일 ${c.days}일 밀려요. 옮기는 기간은 적어 둔 어림값이에요.`, [...c.events.map((e) => ({ who: c.who, p: c.project, text: `${e.label}, ${fmtDay(e.day)}` })), ...(c.cards.length ? [{ who: c.who, text: `그 사이 기한이 걸린 ${N(c.who)}의 카드 ${c.cards.length}장` }] : [])], [asks.flip]);
  }
  // 추가 인력의 한도
  if (/(외부|추가)\s*인력|사람을?\s*(더|새로)/.test(q) && /(두|세|네|[2-9])\s*명/.test(q)) return done(`추가 인력은 최대 ${st.maxHires}명으로 정해 두었어요. 그보다 많이 쓰는 대안은 조건을 지키지 못해요.`, [], [asks.plans]);
  // 종료해도 되는 카드
  if (/(종료|끝내도|없애도|삭제|안 ?해도)/.test(q) && /(카드|업무|일|뭐|무엇|어떤)/.test(q)) {
    const cards = live(a.id).cards, alt = plan(a.id).alt, end = cards.filter((c) => alt.tri[c.id].mode === 'end'), chk = cards.filter((c) => alt.tri[c.id].check);
    return done(end.length ? `종료를 제안한 카드는 ${end.length}장이에요. 정하는 사람은 PM이에요.` : '지금 종료를 제안한 카드는 없어요.', [...end.map((c) => ({ who: a.owner, text: `${c.no ? `${Number(c.no)}번 ` : ''}${c.title}: ${alt.tri[c.id].why.join(', ')}` })), ...chk.map((c) => ({ who: a.owner, tone: 'warn', text: `${c.title}: 연 적은 없지만 종료를 권하지 않아요. ${alt.tri[c.id].why.slice(1).join(', ')}` }))], [asks.plans]);
  }
  return null;
}

// 내가 정하거나 챙길 일. PM 은 승인, 받는 쪽, 겹친 일정을, 팀원은 자기 부재 준비와 넘겨받는 카드를 본다.
function todo(X) {
  const { me, list, base, pm } = X, rows = [];
  if (pm) {
    const mineAbs = absences.filter((a) => a.pm === me && a.owner !== me), under = (c) => c.full && mineAbs.includes(c.abs);
    const wait = list.filter((c) => under(c) && c.cover?.state === 'accepted'), no = list.filter((c) => under(c) && c.cover?.state === 'declined'), none = list.filter((c) => !c.cover), soft = list.filter((c) => c.cover?.soft);
    if (wait.length) rows.push({ cards: ids(wait), tone: 'warn', text: `받은 사람이 수락한 카드 ${wait.length}장을 승인해야 해요` });
    if (none.length) rows.push({ cards: ids(none), tone: 'danger', text: `받을 사람이 없는 업무 카드 ${none.length}장의 받는 쪽을 정해야 해요` });
    if (no.length) rows.push({ cards: ids(no), tone: 'danger', text: `거절된 카드 ${no.length}장의 받는 쪽을 다시 정해야 해요` });
    if (soft.length) rows.push({ cards: ids(soft), text: `추천한 받는 쪽 ${soft.length}장을 확정해야 해요` });
    for (const c of clashesOf().filter((x) => x.day >= base).slice(0, 2)) rows.push({ who: c.who, day: c.day, tone: 'danger', text: `${fmtDay(c.day)} ${N(c.who)}의 겹친 일정을 풀어야 해요` });
    for (const a of mineAbs) { const d0 = delay(a, live(a.id), base); if (d0) rows.push({ who: a.owner, day: a.start, tone: 'warn', text: `${N(a.owner)}의 넘길 준비가 늦어요. ${d0.text}` }); }
    return out('todo', rows.length ? `지금 정할 일이 ${rows.length}가지 있어요.` : '지금 정할 일은 없어요.', { rows, refs: [...none, ...wait].slice(0, 6).map(rc), focus: none.length ? { risk: true } : null, src: ['card', 'abs', 'cal'], suggest: more(X, none.length ? '누가 여유 있어요?' : '') });
  }
  const a = absenceOf(me), x = doing(me, base, list), gets = list.filter((c) => c.full && c.cover?.to === me);
  if (a && base < a.start) rows.push({ who: me, day: a.start, ...(progress(live(a.id)).finished ? {} : { tone: 'warn' }), text: `${a.kind}까지 평일 ${bizDays(base, a.start)}일 남았어요. ${prep(a)}` });
  else if (a && base <= a.end) rows.push({ who: me, day: a.start, text: isLong(a) ? `${fmtDay(a.start)}부터 ${P(a.kind, '이에요/예요')}` : `지금 ${a.kind} 중이에요. ${backText(a)}` });
  if (a && live(a.id).collected && !live(a.id).confirmed) { const n = openQuestions(a.id).length; if (n) rows.push({ who: me, text: `답할 질문이 ${n}개 남았어요` }); }
  if (gets.length) { const ask_ = gets.filter((c) => c.cover.state === 'requested').length; rows.push({ cards: ids(gets), text: `넘겨받는 카드가 ${gets.length}장 있어요${softNote(gets)}${ask_ ? `. ${ask_}장은 수락할지 답해야 해요` : ''}: ${titles(gets)}` }); }
  if (x.events.length) rows.push({ who: me, day: base, text: `${fmtDay(base)} 일정: ${x.events.map((e) => `${e.time ? `${e.time} ` : ''}${e.label}`).join(', ')}` });
  if (x.next.length) rows.push({ cards: ids(x.next, 1), text: `가까운 마감은 ${quote(x.next[0])}${pp(x.next[0].title, '이에요/예요')} (${fmtShort(x.next[0].due)}까지)` });
  return out('todo', rows.length ? `지금 챙길 일이 ${rows.length}가지 있어요.` : '지금 챙길 일은 없어요.', { rows, refs: [...x.next, ...gets].slice(0, 6).map(rc), focus: { person: me }, src: ['card', 'abs', 'cal'], suggest: more(X, a ? '내 카드는 누가 받아요?' : '넘겨받는 카드가 있어요?') });
}

// 그 밖의 물음은 업무 카드에서 근거를 찾는다. 근거가 기준에 못 미치면 답하지 않고, 누구에게 물으면 되는지 알려 준다.
const PRIVATE = /(개인\s*연락처|전화\s*번호|휴대폰|핸드폰|집\s*주소|주민\s*번호|비밀번호|패스워드|계좌|연봉|급여|인사\s*평가)/;
const STOP = new Set(tokens('언제 어디 누가 누구 무엇 뭐 어떻게 알려 주세요 있어요 해요 하나요 인가요 지금 오늘 좀 그리고 그런데'));
const REASON = { '카드에 근거가 없어요': '카드에 그 내용이 적혀 있지 않아요', '판단이 필요한데 카드에 기준이 없어요': '판단이 필요한 일인데 카드에 기준이 적혀 있지 않아요' };
function askWho(c, day) {
  if (!awayOn(c.who, day)) return { id: c.who, why: '이 카드를 맡은 사람이에요' };
  if (c.cover && people[c.cover.to]) return { id: c.cover.to, why: `${N(c.who, '이/가')} 자리를 비운 동안 이 카드를 받는 사람이에요${c.cover.soft ? ' (추천, 확정 전)' : ''}` };
  const to = projOf(c.p)?.delegate || c.abs?.pm;
  return to ? { id: to, why: '이 프로젝트에서 판단을 맡은 사람이에요' } : null;
}
// 카드를 짚어 물었을 때 묻는 칸을 가린다. 그 카드에 적힌 값만 옮기고, 비어 있으면 답하지 않는다.
const ASKS = [[/(승인|결재|컨펌|허락)/, 'approver', '승인하는 사람'], [/(왜|이유|목적)/, 'why', '이유'], [/(조심|주의|실수|유의)/, 'cautions', '조심할 것'], [/(기준|판단)/, 'rule', '판단 기준'],
  [/(어디|파일|문서|위치|자료)/, 'files', '자료 위치'], [/(순서|절차|어떻게|방법)/, 'steps', '하는 순서'], [/(끝난|완료|다\s*됐|끝내)/, 'done', '완료 조건'], [/(언제|기한|마감|며칠)/, 'due', '기한']];
function fieldOf(raw, q) {
  for (const [re, k, label] of ASKS) {
    if (!re.test(q)) continue;
    const v = k === 'why' ? raw.why : k === 'cautions' ? (raw.cautions || []).join(' ') : k === 'files' ? (raw.files || []).filter((f) => f.where && !(f.local && !f.kept)).map((f) => `${f.name} (${f.where})`).join(', ')
      : k === 'steps' ? (raw.steps || []).map((s, i) => `${i + 1}. ${s}`).join(' ') : k === 'due' ? (raw.due?.v ? fmtDay(raw.due.v) : '') : raw[k]?.v || '';
    return { label, v: String(v || '').trim(), guess: raw[k]?.by === 'guess', strong: ['approver', 'why', 'cautions', 'rule', 'due'].includes(k) }; // strong: 묻는 칸이 분명한 말
  }
  return null;
}
// 원문 찾기: 묻는 말의 낱말(사람 이름과 묻는 말은 빼고)이 원문의 제목과 글에 둘 이상, 열에 여섯 넘게 들어 있는 것만 고른다. 많이 겹치는 순서로 둘까지.
// 긴 낱말(체크리스트, 스크린샷)이 들어 있으면 낱말 하나로도 고른다: 겹친 낱말의 길이(두 글자 조각의 수)가 셋 이상이고 전체의 열에 여섯을 넘을 때.
const CHN = { board: '보드', doc: '문서', cal: '캘린더', chat: '메신저', mail: '메일', local: '내 PC' };
function sourceIn(q, nameTok) {
  const words = q.split(/\s+/).map((w) => [...new Set(tokens(w))].filter((t) => /[가-힣\d]/.test(t) && !STOP.has(t) && !nameTok.has(t))).filter((t) => t.length);
  const total = words.reduce((a, t) => a + t.length, 0); if (!total) return [];
  return Object.entries(messages).map(([id, m]) => { const mt = new Set(tokens(`${m.title} ${m.text}`)), hit = words.filter((t) => t.filter((x) => mt.has(x)).length / t.length >= 0.6), w = hit.reduce((a, t) => a + t.length, 0); return { id, m, n: hit.length, cover: hit.length / words.length, w, heavy: w / total }; })
    .filter((x) => (x.n >= 2 && x.cover >= 0.6) || (x.w >= 3 && x.heavy >= 0.6)).sort((a, b) => b.heavy - a.heavy || b.n - a.n).slice(0, 2);
}
function knowledge(X) {
  const { q, list, full, d } = X, qt = tokens(q), routes = {}, nameTok = new Set(X.ppl.flatMap((id) => tokens(people[id].name)));
  if (!qt.length) return unknown(X);
  for (const c of list) if (c.full && c.cover && people[c.cover.to]) routes[c.id] = c.cover.to;
  const r = ask(q, { cards: Object.values(full), rules: DEFAULT_RULES, routes });
  if (r.route === 'call') { const kw = DEFAULT_RULES.keywords.find((k) => q.replace(/\s/g, '').includes(k.replace(/\s/g, ''))) || '';
    return out('knowledge', `‘${kw}’${pp(kw, '이/가')} 들어간 연락은 자리를 비운 동안에도 담당자를 부르기로 정해 두었어요. 에이전트가 대신 답하지 않아요.`, { src: ['abs'], suggest: more(X) }); }
  // 카드를 짚어 그 카드의 칸을 물었으면 그 칸에 적힌 값을 옮긴다. 묻는 칸이 분명하면(승인, 이유, 조심할 것, 기준, 기한) 낱말이 비슷한 다른 칸보다 먼저다.
  const pick = X.found[0], fa = pick && full[pick.id] ? fieldOf(full[pick.id], q) : null;
  const fieldAnswer = () => out('knowledge', `${quote(pick)} 카드에 적혀 있어요. ${fa.label}: ${fa.v}${/[.?!]$/.test(fa.v) ? '' : '.'}${fa.guess ? ' AI가 넣은 값이고 담당자가 아직 확인하지 않았어요.' : ''}`,
    { rows: [{ who: pick.who, p: pick.p, cards: [pick.id], text: `${N(pick.who)}의 업무 카드예요. ${!pick.cover || pick.cover.backup ? coverText(pick) : `${awayWord(pick)} ${coverText(pick)}`}`, value: dueOf(pick), ...(pick.cover ? {} : { tone: 'danger' }) }], refs: [rc(pick), rp(pick.who)], focus: { person: pick.who }, src: ['card'],
      suggest: more(X, `${N(pick.who, '이/가')} 비면 뭐가 멈춰요?`) });
  if (fa?.v && fa.strong) return fieldAnswer();
  // 묻는 말이 짚은 카드와 근거를 찾은 카드가 다르면 그 근거를 믿지 않는다 (제목이 비슷한 다른 카드에서 답을 가져오지 않게)
  const cite = r.route === 'answer' ? r.cites[0] : null, hit = cite && (!X.found.length || X.found.some((x) => x.id === cite.card)) ? cite : null;
  const c = list.find((x) => x.id === (hit ? hit.card : X.found[0]?.id || r.near));
  if (hit && c) {
    const v = String(hit.value).trim(), tail = !c.cover || c.cover.backup ? coverText(c) : `${awayWord(c)} ${coverText(c)}`;
    return out('knowledge', `${quote(c)} 카드에 적혀 있어요. ${hit.label}: ${v}${/[.?!]$/.test(v) ? '' : '.'}`, { rows: [{ who: c.who, p: c.p, cards: [c.id], text: `${N(c.who)}의 업무 카드예요. ${tail}` }], refs: [rc(c), rp(c.who)], focus: { person: c.who }, src: ['card'],
      suggest: more(X, `${N(c.who, '이/가')} 비면 뭐가 멈춰요?`) });
  }
  // 근거 검색이 기준에 못 미쳤어도, 그 카드의 다른 칸(자료 위치, 순서, 완료 조건)을 물었으면 적힌 값을 옮긴다
  if (fa?.v) return fieldAnswer();
  // 요약만 있는 평소 카드를 짚어 물었으면 그 카드에 적힌 요약을 그대로 옮긴다
  const light = X.found.find((x) => !x.full && x.summary);
  if (light) return out('knowledge', `${quote(light)} 카드에 이렇게 적혀 있어요. ${light.summary}`, { rows: [{ who: light.who, p: light.p, cards: [light.id], text: `${N(light.who)}의 업무 카드예요${light.cycle ? `. 주기는 ${light.cycle}` : ''}. ${coverText(light)}`, ...(light.cover ? {} : { tone: 'danger' }) }],
    refs: [rc(light), rp(light.who)], focus: { person: light.who }, src: ['card'], suggest: more(X, `${N(light.who, '이/가')} 비면 뭐가 멈춰요?`) });
  // 카드에 답이 없으면 카드가 근거로 삼는 원문에서 낱말이 충분히 겹치는 것을 함께 보여 준다. 원문은 그대로 옮기고, 줄을 누르면 뜬다.
  const srcs = sourceIn(q, nameTok), srcRows = srcs.map((x) => ({ msg: x.id, ch: x.m.ch, text: `${x.m.title}: ${x.m.text}`, value: `${CHN[x.m.ch] || '자료'}, ${x.m.at}` }));
  const srcNote = srcs.length ? ` 관련된 원문 ${srcs.length}건을 함께 보여 드려요.` : '', srcOf = srcs.length ? ['card', 'doc'] : ['card'];
  // 묻는 말의 낱말이 그 카드의 제목, 상황, 파일 이름 어디에도 없으면 엉뚱한 카드다. 가리키지 않는다.
  const face = c && new Set(tokens(`${c.title} ${full[c.id]?.summary || c.summary || ''} ${(full[c.id]?.files || []).map((f) => f.name).join(' ')} ${projOf(c.p)?.aliases.join(' ') || ''}`));
  if (c && qt.some((t) => /[가-힣\d]/.test(t) && !STOP.has(t) && !nameTok.has(t) && face.has(t))) { // 영문 두 글자 조각과 사람 이름은 우연히 겹치는 일이 많아 세지 않는다
    const to = askWho(c, d), why = REASON[r.reason] || r.reason || REASON['카드에 근거가 없어요'];
    return { ...out('knowledge', `${quote(c)} 카드를 찾아봤어요. ${why}.${srcNote}`, { rows: [...(to ? [{ who: to.id, cards: [c.id], text: `${N(to.id)}에게 물어보세요. ${to.why}` }] : []), ...srcRows], refs: [rc(c), ...(to ? [rp(to.id)] : [])], focus: to ? { person: to.id } : null, src: srcOf, suggest: more(X) }), miss: !srcs.length };
  }
  const to = X.proj?.p.delegate;
  if (to) return { ...out('knowledge', `업무 카드에 그 내용이 적혀 있지 않아요.${srcNote}`, { rows: [{ who: to, p: X.proj.p.id, text: `${N(to)}에게 물어보세요. ${X.proj.p.name}에서 판단을 맡은 사람이에요` }, ...srcRows], refs: [rj(X.proj.p), rp(to)], focus: { person: to }, src: srcOf, suggest: more(X) }), miss: !srcs.length };
  if (srcs.length) return out('knowledge', `업무 카드에는 그 내용이 없어요. 원문 자료에는 이렇게 적혀 있어요.`, { rows: srcRows, src: ['doc'], suggest: more(X) });
  return unknown(X);
}

// ---------------------------------------------------------------- 답하지 않는 물음
// 업무 자료에 없는 것(급여, 날씨, 식사, 주가, 신상). 가까운 낱말이 걸렸다고 일정이나 사람의 사실로 답하지 않는다.
const OFF = /(월급|급여|연봉|보너스|성과급|인센티브|(점심|저녁|식당)\s*(메뉴|맛집)|(점심|저녁)\s*(뭐|뭘)\s*(먹|나와|나오)|(뭐|뭘)\s*먹|맛집|날씨|기온|미세\s*먼지|우산|(^|\s)(비|눈)가?\s*(와|오|올|내리)|(회사|우리)\s*주가|주가\s*(얼마|어때|올라|내려)|주식|환율|코인|생일|(^|\s)나이(가|는|를)?(\s|\?|$)|몇\s*살|혈액형|mbti|종교|정치\s*성향)/i;
// 사람을 평가해 달라는 말. 업무 기록은 일을 잇는 데만 쓰고, 사람의 태도나 성격을 짐작하는 데 쓰지 않는다.
const JUDGE = /(태도|성격|인성|충성|성실|게으|평판|일을?\s*잘\s*(해|하)|일을?\s*못\s*(해|하)|능력이?\s*(어때|있|없)|믿을\s*만|(누구를?|누가)\s*(싫어|좋아)|기분이?\s*(어때|좋|나쁘|안)|감정이?\s*(어때|상)|속마음|인사\s*평가|고과|성과\s*(평가|점수)|누가\s*(제일|가장)\s*(못|일을\s*안|놀))/;
// 낱말에서 이웃한 두 글자의 자리를 바꾼 것들 (민최재 에서 최민재)
const swapsOf = (w) => Array.from({ length: Math.max(0, w.length - 1) }, (_, j) => w.slice(0, j) + w[j + 1] + w[j] + w.slice(j + 2)).filter((v) => v !== w);
// '님'을 붙여 부른 이름 가운데 자료에 없는 사람. 직함(팀장님, 고객님)은 이름이 아니다.
const TITLE = /^(팀장|부장|과장|차장|대리|사원|대표|이사|상무|전무|본부장|실장|센터장|사장|회장|수석|책임|선임|주임|인턴|신입|팀원|동료|직원|고객|손님|선생|담당자|매니저|리더|여러분|모든|다른|누구|아무|본인|상대|각자|모두|저희|우리)$/;
const KNOWN = Object.values(people).flatMap((p) => [p.name.replace(/\s+/g, ''), ...(/^[가-힣]{3}$/.test(p.name) ? [p.name.slice(1)] : [])]);
// 이름으로 보는 것: 흔한 성으로 시작하는 석 자, 또는 두 자 성으로 시작하는 넉 자. 역할을 가리키는 끝말(자, 장, 원)로 끝나면 이름이 아니다. 이름 두 자만 부른 것은 가리지 못하므로 넘어간다.
const SURNAME = /^[김이박최정강조윤장임한오서신권황안송류전홍고문양손배백허유남심노하곽성차주우구민진지엄채천방공현함변염여추도소석선설마길연위표명기반왕금옥육맹모탁국어은편용]/;
const looksLikeName = (n) => (/^[가-힣]{3}$/.test(n) && SURNAME.test(n) && !/(자|장|원|부|팀|사|님|분)$/.test(n)) || /^(남궁|황보|제갈|선우|서문|독고|사공)[가-힣]{2}$/.test(n);
const strangers = (text) => [...text.matchAll(/([가-힣]{2,4})\s*(?:님|팀장|부장|과장|대리|사원|이사|매니저)/g)].map((m) => m[1]).filter((n) => looksLikeName(n) && !TITLE.test(n) && !KNOWN.some((k) => n.includes(k) || k.includes(n)));
// '무슨무슨 프로젝트'라고 불렀는데 자료에 없는 프로젝트. 가리키는 말(이, 우리), 꾸미는 말(운영하는, 신규), 조사가 붙은 말(님이)은 이름이 아니다.
// 정상적인 물음을 막지 않게, 남은 낱말이 자료(프로젝트, 사람, 일정, 카드 제목) 어디에도 없을 때만 없는 프로젝트로 본다.
const GENERIC = /^(이|그|저|우리|팀|모든|전체|전|전부|모두|각|각각|세|네|두|한|다른|어떤|무슨|어느|지금|현재|진행|내|제|이번|해당|여러|회사|부서|새|신규|다음|요즘|주요|관련|참여|운영|담당|소속|큰|작은)$/;
const MODIFIER = /(하는|되는|있는|없는|같은|맡은|맡는|하던|했던|중인|관련된|새로운|남은|바쁜|급한|중요한|님(이|의|과|도|은|는|께서|한테|에게)?)$/;
function strangeProject(text, hay) {
  const m = text.match(/((?:[가-힣A-Za-z0-9.]+\s+){0,1}[가-힣A-Za-z0-9.]+)\s*프로젝트/); if (!m) return '';
  const words = m[1].trim().split(/\s+/).filter((w) => !GENERIC.test(w) && !MODIFIER.test(w)); if (!words.length) return '';
  if (projectIn(words.join(' ')) || projectIn(words.at(-1))) return '';
  const long = words.filter((w) => w.length >= 2); // 한 글자 낱말(웹)은 견주지 않는다
  return long.length && long.every((w) => !hay.includes(w.toLowerCase())) ? words.join(' ') : '';
}
// 자료가 다루는 해. 그 밖의 해를 물으면 기록이 없다고 답한다.
const YEARS = new Set(JSON.stringify([projects, calendar, absences]).match(/20\d{2}(?=-\d{2}-\d{2})/g) || []);
function refuse(X) {
  const { q } = X, none = (text, suggest = starters(X.me)) => ({ ...out('unknown', text, { suggest }), refused: true });
  if (JUDGE.test(q)) return none('사람을 평가하는 물음에는 답하지 않아요. 업무 기록은 일을 잇는 데만 써요. 맡은 업무와 일정은 알려 드릴 수 있어요.', X.who ? [`${N(X.who)} 업무 알려 주세요`, ...starters(X.me).slice(0, 2)] : starters(X.me));
  if (OFF.test(q)) return none('그 내용은 업무 카드와 일정에 없어요. 없는 것은 지어내지 않아요.');
  if (/(?:비|눈)(?:이|가)?\s*(?:온|올|내릴)|결혼|이혼|연애|휴가\s*(?:어디로|여행지|행선지)/.test(q)) return none('날씨나 개인 생활은 업무 기록으로 확인할 수 없어요.');
  // 특정 조직이나 프로젝트를 물었는데 그 범위가 없으면 전체 팀으로 바꾸어 집계하지 않는다.
  const scopeHay = JSON.stringify([projects, people, calendar, X.list.map(c=>[c.title,c.summary])]).replace(/\s+/g,'');
  const department = q.match(/([가-힣A-Za-z]{2,}(?:팀|부서|본부))(?=에|은|는|의|\s|$)/)?.[1];
  if (department && !/^(우리팀|전체팀|프로젝트팀)$/.test(department) && !scopeHay.includes(department)) return none(`‘${department}’의 업무 범위가 현재 자료에 없어 팀 전체 일정으로 대신 답하지 않아요.`);
  const namedChange = q.match(/([가-힣A-Za-z0-9]+\s+개편)(?=\s|은|는|의|$)/)?.[1];
  if (namedChange && !GENERIC.test(namedChange.split(/\s+/)[0]) && !projects.some(p=>p.name.includes(namedChange)||p.short===namedChange)) return none(`‘${namedChange}’의 프로젝트 일정은 현재 자료에 없어요.`);
  const nextRelease = q.match(/(?:다음|차기|후속)\s*(?:배포|출시)/)?.[0];
  if (nextRelease && /(언제|며칠|날짜|기한|일정)/.test(q) && !projects.some(p=>p.events.some(e=>e.label.replace(/\s+/g,'').includes(nextRelease.replace(/\s+/g,''))))) return none('후속 배포의 날짜는 일정에 없어요. 현재 오픈 날짜와 구분해 확인해야 해요.');
  const who = strangers(q)[0], typo = who && swapsOf(who).find((v) => KNOWN.includes(v)); // 이름의 글자 순서만 바뀐 것이면 없는 사람이 아니다
  if (typo) { const r = route(q.replace(who, typo), X.me, X.base); return { ...r, text: `‘${typo}’${pp(typo, '으로/로')} 읽고 답했어요. ${r.text}`, retyped: typo }; }
  if (who) return none(`${who} 님은 이 팀의 자료에 없어요. 자료에 있는 사람은 ${Object.values(people).filter((p) => !p.external).map((p) => p.name).join(', ')} 님이에요.`);
  const proj = strangeProject(q, `${JSON.stringify([projects, people, calendar])} ${X.list.map((c) => `${c.title} ${c.summary || ''}`).join(' ')}`.toLowerCase());
  if (proj) return none(`‘${proj} 프로젝트’는 자료에 없어요. 지금 있는 프로젝트는 ${projects.filter((p) => p.board).map((p) => p.name).join(', ')}${pp(projects.filter((p) => p.board).at(-1)?.name || '', '이에요/예요')}.`);
  const year = q.match(/(?:19|20)\d{2}(?=\s*년)/)?.[0];
  if (year && YEARS.size && !YEARS.has(year)) return none(`${year}년의 기록은 없어요. 지금 자료는 ${[...YEARS].sort().join('년, ')}년의 업무 카드와 일정이에요.`);
  return null;
}

// ---------------------------------------------------------------- 어떤 물음인지 가르기
const CUE = {
  help: /^(안녕|하이|hi|hello|도움말?|help|뭘?\s*할\s*수\s*있|무엇을\s*할\s*수|뭐\s*할\s*수|뭐\s*물어|사용법|어떻게\s*써)/i,
  can: /((뭘|뭐|무엇을?|어떤\s*(것|걸|질문)(에|을)?)\s*(물어|질문|답해)|(뭐|뭘|무엇을?)\s*할\s*수\s*있|답해\s*줄\s*수\s*있)/, // 무엇을 물을 수 있는지 (문장 어디에 있어도)
  clash: /(겹치|겹친|겹쳐|겹침|충돌|두\s*곳|두\s*군데|동시에|더블\s*부킹|이중\s*(예약|일정|배정)|중복\s*(일정|배정))/,
  gap: /((받을|맡을|넘겨받을|이어받을|대신할)\s*사람이?\s*(없|미정|안\s*정)|아무도\s*(못|안)\s*(받|맡)|백업이?\s*없|대무자?가?\s*(없|미정)|담당자?가?\s*없|비어\s*있는|빈\s*(업무|카드|자리|곳|공간|데)|비었|위험|리스크|구멍|공백|미정인|안\s*정해진)/,
  cover: /(비면|비우면|빠지면|없으면|쉬면|(휴가|교육|출장|부재)\s*(가면|가서|중에|중이면|때|이면)|멈춰|멈추|멈춤|막히|누가\s*(받|이어)|누구(한테|에게)\s*(가|넘어)|대신|넘겨받|넘어가|인수인계|이어받|대무)/,
  spare: /(여유|한가|바빠|바쁜|바쁘|일이\s*(많|몰)|손이?\s*비|시간이?\s*(좀\s*)?(남|되는|있는|돼|되나)|더\s*받을\s*수|받을\s*만한|누구(한테|에게)\s*(맡|시키|줄|부탁|넘기)|누가\s*(받을\s*수|할\s*수|도와|맡을\s*수)|맡길\s*(사람|까)|맡기면|도와줄|여력|가용)/,
  todo: /(정할\s*(일|것|거|게)|결정(할|해야)|승인(할|해야|\s*대기|\s*기다)|내\s*차례|할\s*일|챙길|챙겨야|놓친|밀린|급한\s*(일|것|거)|먼저\s*(볼|봐야|할|해야)|뭐부터|무엇부터|우선순위)/,
  away: /(자리를?\s*비(우|운|워)|부재|휴가|교육|출장|연차|쉬는|없는\s*사람|자리에\s*없|(누가|누구누구|누구랑\s*누구)\s*(없|빠지|쉬|안\s*나)|안\s*나오|언제\s*(돌아|복귀)|돌아오|복귀)/,
  schedule: /(일정|스케줄|마감|기한|데드라인|뭐가?\s*있|무슨\s*일이?\s*있|마일스톤|캘린더|달력)/,
  now: /(누가\s*(뭐|뭘|무엇|무슨|어떤)|뭐\s*(해|하|함)|뭘\s*(해|하)|무슨\s*일을?\s*(해|하)|무엇을\s*(해|하)|하고\s*있|하는\s*중|현황|상황|돌아가|굴러가|브리핑|한눈에|요약)/,
  person: /(업무|카드|담당|직무|역할|맡은|맡고|하는\s*일|어때|누구|어떤\s*(분|사람)|소개)/,
  status: /(어떻게\s*(되|돼|됐|굴러|돌아)|진척|진행|현황|상태|상황|어디까지|어때|괜찮|문제\s*없|얼마나\s*(됐|되|진행|남)|남은\s*(일|것|거|업무)|요약|정리해|브리핑)/,
  file: /(어디|파일|문서|위치|링크|경로)/,
  owner: /(누가|담당|누구의|누구\s*(예요|에요|야|죠|인가|일|거|것|업무))/,
  options: /(대안|견줘|비교|선택지|옵션|나누는\s*(방법|기준)|어떻게\s*나누)/,
  when: /(언제|며칠|날짜|몇\s*시|무슨\s*요일|시간이?\s*(어떻게|언제|몇))/,
};
// '몇 퍼센트'는 프로젝트의 진척을 물을 때만 상태 물음이다. 다른 것의 비율(수수료가 몇 %)을 진척으로 답하지 않는다: 프로젝트 이름과 때를 가리키는 말을 빼고 남는 낱말이 없어야 한다.
const pctOf = (q, p) => /몇\s*(퍼센트|프로|%)/.test(q) && !/[가-힣A-Za-z]{2,}/.test([p.name, p.short, p.name.replace(/\s*[\d.]+$/, ''), ...p.aliases].sort((a, b) => b.length - a.length).reduce((s, n) => s.split(n).join(' '), q)
  .replace(/지금|현재|요즘|오늘|진척|진행|진도|완료|프로젝트/g, ' ').replace(/몇\s*(퍼센트|프로|%)\s*(이?야|예요|이에요|인가요?|인지|쯤|정도|됐어요?|됐나요?|돼요?|까지|나)?/g, ' '));
function route(q, me, base) {
  const W = when(q, base), d = W.day || base, list = allCards(), full = fullCards(list);
  const ppl = whoIn(q), self = ME.test(q), others = ppl.filter((id) => id !== me), proj = projectIn(q), found = cardsIn(q, list, full), short = q.replace(/\s+/g, '').length;
  const X = { q, me, base, d, W, list, full, ppl, self, proj, found, pm: isPm(me), who: others[0] || ppl[0] || (self ? me : null) };
  const has = (k) => CUE[k].test(q);
  if (!q || has('help')) return help(X);
  if (!ppl.length && !proj && !found.length && CUE.can.test(q)) return help(X);
  if (PRIVATE.test(q)) return { ...out('knowledge', '개인 연락처나 비밀번호 같은 정보는 업무 카드에 두지 않아요. 여기서도 답하지 않아요.', { suggest: more(X) }), refused: true };
  const no = refuse(X); if (no) return no;
  // 프로젝트를 말하면서 자료에 없는 판 번호를 물으면 (모바일 5.0) 있는 판의 사실로 답하지 않는다
  const known = new Set(JSON.stringify([projects, Object.values(full), list.map((c) => [c.title, c.summary])]).match(/\d+\.\d+/g) || []), odd = proj ? (q.match(/\d+\.\d+/g) || []).find((v) => !known.has(v)) : null;
  if (odd) { const to = proj.p.delegate; return out('knowledge', `${P(odd, '은/는')} 업무 카드와 일정에 없어요. 지금 있는 것은 ${P(proj.p.name, '이에요/예요')}.`, { rows: to ? [{ who: to, p: proj.p.id, text: `${N(to)}에게 물어보세요. ${proj.p.name}에서 판단을 맡은 사람이에요` }] : [], refs: [rj(proj.p), ...(to ? [rp(to)] : [])], focus: { project: proj.p.id }, src: ['card', 'cal'], suggest: more(X, `${proj.p.short} 일정 알려 주세요`) }); }
  const pt = planTalk(X); if (pt) return pt; // 대안 비교에 관한 물음은 화면과 같은 계산으로 답한다
  if (has('clash')) return clash(X);
  if (has('gap')) return gap(X);
  if (/넘겨받(는|을|은)|받는\s*카드|받을\s*카드/.test(q) && !others.length) return got(X);
  if (has('options')) return options(X);
  if (has('spare')) return spareOf(X);
  if (X.who && has('cover')) return cover(X, X.who);
  if (found.length && (has('cover') || (has('owner') && !/(승인|결재|컨펌|허락)/.test(q)))) return coverCard(X);
  if (has('cover') && /(멈춰|멈추|멈춤|비면|비우면|빠지면|인수인계|넘어가)/.test(q) && !has('file')) return cover(X, null);
  if (has('todo') && !others.length && !found.length && (!proj || self)) return todo(X);
  if (has('away')) return away(X);
  // 사람을 짚어 그 사람의 카드나 업무를 물으면 일정이 아니라 그 사람이다 ('세린 님 카드 뭐뭐 있어')
  if (ppl.length && /(카드|업무|맡은|담당)/.test(q) && !W.explicit && !W.range && !/(일정|스케줄|마감|기한|데드라인)/.test(q) && !has('file') && !found.length) return person(X, X.who);
  if (has('schedule') && (W.explicit || W.range || !found.length)) return schedule(X);
  if (proj && (has('status') || (proj.strong && pctOf(q, proj.p))) && !/누가/.test(q) && (proj.strong || !found.length) && !others.length) return project(X);
  if (has('now') && (!found.length || ppl.length || W.today || /누가/.test(q))) return X.who && !/누가/.test(q) ? person(X, X.who) : now(X);
  // 일정의 이름을 짚어 언제인지, 누가 하는지 묻는 말. 두 글자 이름(오픈)은 짧게 언제인지 물을 때만 받는다
  X.events = eventsIn(q, proj?.p);
  if (X.events.length && (has('when') ? X.events[0].label.length > 2 || short <= 24 : has('owner') && X.events[0].label.length > 2 && !found.length)) return eventOf(X);
  if (ppl.length && !has('file') && (has('person') || short <= 8)) return person(X, X.who);
  if (self && !has('file') && /(카드|업무|직무|담당|맡은)/.test(q)) return person(X, me);
  if (proj?.strong && short <= proj.p.name.replace(/\s+/g, '').length + 6) return project(X);
  if ((W.explicit || W.range) && tokens(q).length <= 4) return schedule(X);
  return knowledge(X);
}
// 글자 둘의 자리를 바꿔 친 말(민최재, 어까디지)을 알아듣는다. 처음에 답을 찾지 못했을 때만, 낱말 하나에서 이웃한 두 글자를 바꿔 다시 가른다.
// 바꾼 말이 한 가지 종류로만 답이 될 때 그렇게 읽고, 어떻게 읽었는지 답의 맨 앞에 적는다. 여러 가지로 읽히면 짐작하지 않는다. 삼간 물음은 다시 읽지 않는다.
// 카드 내용을 찾는 답(knowledge)은 낱말 조각이 우연히 겹치기 쉬워서 바로잡은 말로는 받지 않는다. 사람, 부재, 일정처럼 계산하는 종류만 받는다.
// 바로잡은 낱말은 아는 말이어야 한다: 묻는 말에 쓰는 말(언제, 부재, 겹치)이나 자료에 나오는 말(사람, 프로젝트, 일정, 카드 제목)에 조사나 어미가 붙은 꼴.
// 우연히 다른 말의 앞머리와 같아진 것(주차장을 차주장으로)은 받지 않는다. 이미 아는 말인 낱말은 건드리지 않는다.
const ASKWORDS = '언제 어디 어디까지 누가 누구 무엇 어떻게 지금 오늘 내일 모레 어제 다음 이번 일정 스케줄 마감 기한 부재 휴가 교육 출장 연차 복귀 돌아 자리 비우 비워 비운 비면 빠지 쉬는 대무 대신 담당 겹치 겹친 겹쳐 충돌 여유 한가 바쁜 바빠 바쁘 업무 카드 진척 진행 현황 상태 상황 요약 승인 결정 정할 정해 받을 맡을 사람 빈자리 위험 공백 프로젝트 문서 파일 위치 멈추 멈춰 넘겨 넘어 인수인계 이어받 역할 직무 도와 맡길 우선순위'.split(' ');
const TAIL = /^(|은|는|이|가|을|를|에|의|도|로|와|과|야|요|인|자|지|고|서|면|니|나|죠|까|들|진|된|까지|부터|에서|에게|한테|으로|이야|예요|에요|인가|인지|는지|하는|하면|해요|했어|됐어|돼요|와요|워요|이에요)$/;
const knownWord = (w, voc) => voc.some((v) => w.startsWith(v) && TAIL.test(w.slice(v.length)));
const missed = (r) => r.kind === 'unknown' || !!r.miss;
function retype(q, me, base) {
  const parts = q.split(/(\s+)/), found = [];
  const voc = [...ASKWORDS, ...KNOWN, ...new Set(`${JSON.stringify([projects, calendar])} ${allCards().map((c) => c.title).join(' ')}`.match(/[가-힣]{2,}/g) || [])];
  for (let i = 0; i < parts.length; i++) {
    const w = parts[i].match(/[가-힣]{2,}/)?.[0]; if (!w || knownWord(w, voc)) continue;
    for (const fixed of swapsOf(w)) {
      if (!knownWord(fixed, voc)) continue;
      let r; try { r = route([...parts.slice(0, i), parts[i].replace(w, fixed), ...parts.slice(i + 1)].join(''), me, base); } catch { continue; }
      if (!missed(r) && !r.refused && !['help', 'knowledge'].includes(r.kind)) found.push({ r, fixed });
    }
  }
  if (!found.length || new Set(found.map((x) => x.r.kind)).size > 1) return null;
  const { r, fixed } = found[0];
  return { ...r, text: `‘${fixed}’${pp(fixed, '으로/로')} 읽고 답했어요. ${r.text}`, retyped: fixed };
}
export function reply(text, { me = state.persona, day = clock().day } = {}) {
  const q = String(text ?? '').trim();
  if (q.length > 2000) return { ...out('unknown', '질문은 2,000자 이내로 나누어 주세요. 긴 업무 자료는 업무 카드 만들기에 넣고 필요한 내용을 물어볼 수 있어요.'), refused: true };
  try { const r = route(q, me, day); return (missed(r) && !r.refused && q.length <= 60 && retype(q, me, day)) || r; }
  catch (e) { return { ...out('unknown', '답을 만드는 중에 문제가 생겼어요. 다른 말로 다시 물어봐 주세요.', { suggest: starters(me) }), error: String(e?.message || e) }; }
}

export function replySmart(text, options = {}) {
  const fallback = reply(text, options);
  if (ai.mode !== 'remote' || fallback.refused || !missed(fallback)) return { ...fallback, by: 'rule' };
  return (async () => {
  const words = tokens(String(text)), cards = allCards();
  const sources = [...cards.map((c) => ({ id: `card:${c.id}`, title: c.title, text: [c.title, c.summary, c.raw?.why, ...(c.raw?.steps || []), c.raw?.next?.v, c.raw?.rule?.v, ...(c.raw?.faq || []).map((f) => f.a)].filter(Boolean).join('\n').slice(0, 1600) })),
    ...Object.entries(messages).map(([id, m]) => ({ id: `doc:${id}`, title: m.title || '', text: String(m.text || '').slice(0, 1600) }))];
  const ranked = sources.map((s) => ({ ...s, rank: words.filter((w) => `${s.title} ${s.text}`.includes(w)).length })).sort((a, b) => b.rank - a.rank).slice(0, 24).map(({ rank, ...s }) => s);
  let budget = 12000;
  for (const source of ranked) { source.text = source.text.slice(0, Math.max(0, budget)); budget -= source.text.length; }
  const result = await copilotRemote(text, ranked);
  if (!result) return { ...fallback, by: 'rule', fallback: true };
  if (result.refused) return { ...fallback, text: result.answer, rows: [], refs: [], src: [], refused: true, by: 'model' };
  const evidence = (result.evidence || []).filter((e) => ranked.some((s) => s.id === e.id && s.text.includes(e.quote)));
  if (!evidence.length) return { ...fallback, by: 'rule', fallback: true };
  const rows = evidence.map((e) => e.id.startsWith('doc:') ? { msg: e.id.slice(4), text: e.title, ch: messages[e.id.slice(4)]?.ch } : { cards: [e.id.slice(5)], text: e.title });
  return { kind: 'knowledge', text: evidence.map((e) => e.quote).join('\n'), rows, refs: [], focus: null, src: ['card', 'doc'], suggest: fallback.suggest || [], by: 'model', model: result.model, grounded: true };
  })();
}
