// 화면 상태. 부재(휴가) 한 건마다 진행 상태를 따로 갖는다. 브라우저에만 저장한다.
import { absences, messages, CLOCKS, DEFAULT_RULES, people, accounts, DEMO_PASS, workCards, PACK } from './data.js';
import { buildCtx, loads, questions, applyAnswer, nameOf, importance, compare, pp, OBJECTIVES, PRIORITIES } from './engine.js';
import { hasPlans, comparePlans, flips, firstAim, whyOf, planLabel, AIMS, MODES } from './staffing.js';
import { answeredSet } from './knowledge.js';
import { evalset } from './evalset.js';
import { extractInput, cardFromModel } from './adapter.js';
import { strict } from './session.js';
import { push, saved } from './sync.js';

const KEY = PACK === 'story' ? 'phew-cockpit-v5' : `phew-cockpit-v5:${PACK}`; // 자료 묶음마다 저장한 화면 상태를 따로 둔다 (변동의 수가 다르다)
export const HOME = absences[0].pm; // 계정을 고르기 전에 보이는 자리: 첫 변동을 살피는 PM
const listeners = new Set();
let undoStack = [];
export let state = load() || fresh();
for (const l of Object.values(state.abs)) for (const i of l.inputs || []) register(i); // 넣은 자료를 근거 원문으로 다시 올린다

function fresh() {
  const s = { v: 5, user: null, welcomed: false, persona: HOME, absenceId: absences[0].id, clock: 'pre', view: 'home', tab: 'collect', theme: 'system', motion: 'system', aiOff: false, nav: true, panel: null, abs: {}, team: { fills: {}, asks: [] }, teamFresh: null };
  for (const ab of absences) s.abs[ab.id] = freshLive(ab);
  return s;
}
function freshLive(ab) {
  const on = Object.fromEntries(ab.sources.map((x) => [x.id, x.on]));
  const live = {
    collected: false, sourcesOn: on, excluded: {}, seen: {}, inputs: [], cards: [], removed: [], reviewed: {}, lastActive: ab.seed.lastActive, log: [],
    conditions: ab.events.map((e) => ({ ...e, on: PACK === 'team' && !hasPlans(ab) })), condUnknown: [], wishes: [],
    objective: null, priority: hasPlans(ab) ? firstAim(ab) : 'keep', triage: {}, added: [], custom: null, confirmed: null, handoff: {}, decisions: [], nudged: null, // objective 가 비어 있으면 추천을 따른다. triage 는 PM이 카드의 처리를 바꾼 것이다
    rules: structuredClone(DEFAULT_RULES), skills: [], teach: null,
  };
  if (ab.seed.collected) { live.collected = true; live.cards = makeCards(ab, on, [], {}); }
  // 시연이 PM 화면에서 시작해도 떠나는 사람이 이미 답한 질문은 답한 것으로 둔다 (카드를 새로 만들면 다시 묻는다)
  for (const [cardId, faqId, value] of (live.collected && ab.seed.answers) || []) {
    const i = live.cards.findIndex((c) => c.id === cardId), q = i < 0 ? null : questions(live.cards[i]).find((x) => x.type === 'faq' && x.field === faqId);
    if (q) { live.cards[i] = applyAnswer(live.cards[i], q, value); live.log.push({ q: q.id, card: cardId, text: q.text, a: value, field: live.cards[i].faq.find((x) => x.id === faqId)?.field || 'next' }); }
  }
  return live;
}
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (!(s?.v === 5 && s.abs && absences.every((a) => s.abs[a.id]))) return null; s.team = cleanTeam(s.team); s.teamFresh = null; return s; } catch { return null; }
}
// 팀 카드에 담당자가 직접 채운 칸(fills)과, 빈칸을 채워 달라는 요청(asks). 모양이 틀린 것은 버린다.
function cleanTeam(t) {
  const str = (x) => typeof x === 'string' && x.length < 400;
  const fills = {}; for (const [id, f] of Object.entries(t?.fills && typeof t.fills === 'object' ? t.fills : {})) if (workCards.some((w) => w.id === id) && f && typeof f === 'object') fills[id] = Object.fromEntries(Object.entries(f).filter(([k, v]) => str(k) && v && typeof v === 'object' && (v.ok === true || str(v.v))).map(([k, v]) => [k, v.ok === true ? { ok: true, by: String(v.by || '') } : { v: v.v, by: String(v.by || ''), at: String(v.at || '') }]));
  const asks = (Array.isArray(t?.asks) ? t.asks : []).filter((a) => a && str(a.card) && people[a.from] && people[a.to]).slice(-200).map((a) => ({ id: String(a.id || ''), card: a.card, from: a.from, to: a.to, at: String(a.at || ''), why: str(a.why) ? a.why.slice(0, 160) : '' }));
  // PM이 빈자리에 정한 받을 사람: 카드 번호 -> { to 받을 사람, by 정한 사람, why 까닭, at 정한 날 }
  const covers = {}; for (const [id, c] of Object.entries(t?.covers && typeof t.covers === 'object' ? t.covers : {})) if (workCards.some((w) => w.id === id) && c && people[c.to] && people[c.by]) covers[id] = { to: c.to, by: c.by, why: str(c.why) ? c.why.slice(0, 200) : '', at: String(c.at || '') };
  return { fills, asks, covers };
}
// 함께 쓰는 것은 업무 카드와 진행 상태다. 보는 화면, 밝기 같은 것은 창마다 따로 둔다.
const pack = () => Object.fromEntries(Object.entries(state.abs).map(([k, v]) => [k, { ...v, teach: null }]));
let shared = '';
// 서버에 올릴 것. 변동을 새로 올리는 것은 PM만 할 수 있어서(server/policy.py), PM이 아니면 서버에 있는 변동만 올린다.
let known = null; // 서버에서 받은 것에 들어 있던 변동의 번호
const mayAdd = () => absences.some((a) => a.pm === state.persona);
const outgoing = (abs = pack()) => JSON.stringify({ abs: known && !mayAdd() ? Object.fromEntries(Object.entries(abs).filter(([k]) => known.has(k))) : abs, team: state.team });
function save() {
  const abs = pack();
  try { localStorage.setItem(KEY, JSON.stringify({ ...state, panel: null, abs })); } catch { /* 저장 공간이 없으면 화면에만 유지 */ }
  if (saved.empty && !mayAdd()) return; // 서버에 작업 공간이 아직 없다. PM이 처음 올릴 때까지는 이 브라우저에만 둔다 (PM이 같은 브라우저로 들어오면 함께 올라간다)
  const now = outgoing(abs);
  if (now !== shared) { shared = now; push(JSON.parse(now)); } // 바뀐 것이 있을 때만 서버에 올린다
}
// 지금 화면의 것을 서버에 올린다 (서버가 비어 있을 때)
export function share() { shared = ''; save(); }
// 서버나 다른 창에서 온 것으로 바꾼다. 모양이 맞지 않으면 받지 않는다.
export function adopt(data) {
  if (!data?.abs) return false;
  const had = new Set(Object.keys(data.abs)), mine = absences.find((a) => a.owner === state.persona);
  // 서버가 비어 있는 동안 이 브라우저에서 해 둔 내 일(카드, 답)은 서버의 것을 받을 때 잃지 않게 얹는다. 내가 바꿀 수 있는 칸만 얹는다
  const keep = saved.empty && mine && data.abs[mine.id] && state.abs[mine.id] ? state.abs[mine.id] : null;
  for (const a of absences) if (!data.abs[a.id] && state.abs[a.id]) data.abs[a.id] = state.abs[a.id]; // 더 작은 자료 묶음에서 올린 것이면 빠진 변동은 지금 화면의 것으로 채운다
  if (keep) for (const k of ['collected', 'sourcesOn', 'excluded', 'seen', 'inputs', 'cards', 'removed', 'reviewed', 'lastActive', 'log', 'skills', 'wishes', 'fresh']) if (k in keep) data.abs[mine.id][k] = keep[k];
  if (!absences.every((a) => Array.isArray(data.abs[a.id]?.cards) && data.abs[a.id].sourcesOn)) return false;
  if (!Object.values(data.abs).every((l) => (l.cards || []).every(cardShape))) return false; // 카드 번호와 프로젝트, 종류는 화면이 속성으로 그대로 쓴다
  for (const a of absences) data.abs[a.id].teach = state.abs[a.id]?.teach || null; // 가르치는 중인 화면은 이 창의 것이다
  state.abs = data.abs; if (data.team) state.team = cleanTeam(data.team); undoStack = []; qCache = { key: '', list: [] };
  for (const l of Object.values(state.abs)) for (const i of l.inputs || []) register(i);
  known = had; saved.empty = false;
  shared = outgoing(); emit('remote');
  // PM이면 서버에 빠져 있던 변동을 채워 올리고, 맡은 사람이면 비어 있는 동안 해 둔 것을 올린다
  if ((mayAdd() && absences.some((a) => !had.has(a.id))) || keep) share();
  return true;
}
const IDENT = /^[A-Za-z0-9_:.-]{1,64}$/;
export const cardShape = (c) => !!c && typeof c === 'object' && typeof c.id === 'string' && IDENT.test(c.id) && (!c.project || (typeof c.project === 'string' && IDENT.test(c.project)))
  && ['deadline', 'inbox', 'coord', 'skill'].includes(c.kind || 'inbox') && (c.hours == null || (typeof c.hours === 'number' && c.hours >= 0 && c.hours <= 400));
function register(i) { messages[i.id] = { ch: 'me', from: i.name, at: '직접 넣음', title: i.name, where: '넣은 자료', text: i.text ? i.text.slice(0, 400) : `${i.name} (이름만 읽었어요)`, marks: i.marks || [] }; }

export const subscribe = (fn) => (listeners.add(fn), () => listeners.delete(fn));
// 계정이 바뀌면 화면들이 들고 있던 것(주고받은 말, 펼친 답, 쓰던 글)을 지운다. 앞 사람의 것이 다음 사람에게 보이면 안 된다. 다시 그리기보다 먼저 부른다.
const leavers = new Set(); let seat = state.user;
export const onSeat = (fn) => { leavers.add(fn); };
function emit(reason) { cmpMemo = new Map(); if (state.user !== seat) { seat = state.user; for (const fn of leavers) fn(); } save(); for (const fn of listeners) fn(reason); }
export const ab = (id = state.absenceId) => absences.find((a) => a.id === id);
export const live = (id = state.absenceId) => state.abs[id];
export const clock = () => CLOCKS.find((c) => c.id === state.clock);
export const preDay = CLOCKS[0].day;
export const isOwner = (id = state.absenceId) => ab(id).owner === state.persona;
export const visibleAbsences = () => absences.filter((a) => a.owner === state.persona || a.pm === state.persona).sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id));
// 자기 변동도 살피는 변동도 없는 사람(넘겨받는 사람)에게는 첫 변동을 기본으로 둔다. 그 사람의 화면은 넘겨받는 카드에서 시작한다.
const firstAbsence = () => (visibleAbsences()[0] || absences[0]).id;
export const canMake = () => absences.some((a) => a.owner === state.persona);
// PM: 팀원의 인수인계를 보고, 받을 사람과 규칙을 정하고, 승인한다
export const isPm = (id = state.absenceId) => ab(id).pm === state.persona && ab(id).owner !== state.persona;
// 이 화면을 운영하는 PM 인가 (누군가의 부재를 살피는 사람). 아니면 자기 업무를 다루는 사원이다
export const amPm = () => absences.some((a) => a.pm === state.persona);
export const waitingForPm = () => absences.filter((a) => a.pm === state.persona && a.owner !== state.persona).reduce((n, a) => n + Object.values(live(a.id).handoff).filter((h) => h.state === 'accepted').length, 0);
export const ctx = (id = state.absenceId) => buildCtx(ab(id), { cards: live(id).cards, conditions: live(id).conditions.filter((c) => c.on).map((c) => c.change), today: preDay, wishes: live(id).wishes });
// 대안 셋을 같은 조건에서 견준 것. 한 번 그리는 동안 여러 곳에서 부르므로, 상태가 바뀔 때까지는 계산해 둔 것을 다시 쓴다.
let cmpMemo = new Map();
export function compared(id = state.absenceId) {
  const l = live(id), a = ab(id), long = hasPlans(a), key = `${id}|${l.priority || 'keep'}|${long ? JSON.stringify([l.triage || {}, l.added || []]) : ''}`;
  // 장기 변동은 인력 대안을 견준다 (staffing.js). 조건 가운데 품질을 먼저, 일정을 바꿀 수 없는 프로젝트는 여기서 넘긴다
  if (!cmpMemo.has(key)) cmpMemo.set(key, long ? comparePlans(ctx(id), a, planOpts(id)) : compare(ctx(id), l.priority || 'keep'));
  return cmpMemo.get(key);
}
// 대안을 견줄 때 넣는 것: 먼저 볼 것, 켜 둔 조건, PM이 바꾼 카드의 처리, PM이 표에 넣은 만든 대안
const planOpts = (id = state.absenceId) => { const l = live(id); return { aim: l.priority, conds: l.conditions.filter((c) => c.on).map((c) => c.change), over: l.triage || {}, add: l.added || [] }; };
// 추천이 바뀌는 때. 값을 하나씩 움직여 다시 견준 것이라, 한 번 그리는 동안은 계산해 둔 것을 다시 쓴다
export function flipped(id = state.absenceId) {
  const key = `flip|${id}`;
  if (!cmpMemo.has(key)) cmpMemo.set(key, hasPlans(ab(id)) ? flips(ctx(id), ab(id), planOpts(id)) : { best: '', list: [], all: [] });
  return cmpMemo.get(key);
}
export const planInputs = (id = state.absenceId) => ({ ctx: ctx(id), ab: ab(id), opts: planOpts(id) }); // 물어보기가 가정을 넣어 다시 견줄 때 쓴다
// 받을 사람 배정: 대안 셋을 견줘 추천한 것을 따르고, PM이 다른 대안을 고르면 그 대안을, 카드를 옮기면 그 배치를 쓴다
export function plan(id = state.absenceId) {
  const l = live(id), rec = compared(id);
  if (rec.long) { // 장기 변동: 고른 인력 대안의 처리와 받는 쪽. 고른 대안이 조건이 바뀌어 사라졌으면 추천을 따른다
    const alt = rec.alts.find((a) => a.id === (l.confirmed?.objective || l.objective)) || rec.alts.find((a) => a.id === rec.best), c = { ...ctx(id), objective: alt.id }, routes = l.confirmed?.routes || alt.routes;
    return { ctx: c, auto: { routes: alt.routes, objective: alt.id, searched: alt.searched }, objective: alt.id, recommended: rec.best, followed: !l.confirmed && !rec.alts.some((a) => a.id === l.objective), priority: rec.aim, routes, loads: loads(routes, c, null), custom: false, long: true, alt, cmp: rec };
  }
  const objective = l.confirmed?.objective || l.objective || rec.best, c = { ...ctx(id), objective };
  const alt = rec.alts.find((a) => a.id === objective) || rec.alts[0], auto = { routes: alt.routes, total: alt.score, searched: alt.searched, objective, ...(alt.infeasible ? { infeasible: true } : {}), ...(alt.relaxed ? { relaxed: alt.relaxed } : {}) };
  // 나눌 방법이 없으면 일단 대리자에게 모아 두고 화면에서 알린다
  const routes = l.confirmed?.routes || l.custom || (auto.infeasible ? Object.fromEntries(c.cards.map((x) => [x.id, x.skill ? 'agent' : ab(id).primary])) : auto.routes);
  return { ctx: c, auto, objective, recommended: rec.best, followed: !l.objective && !l.confirmed, priority: rec.priority, routes, loads: loads(routes, c, objective), custom: !!l.custom && !l.confirmed };
}
// 남은 질문. 답했을 때 에이전트가 대신 답할 수 있게 되는 예상 질문이 많은 것부터 묻는다 (같으면 중요한 카드부터).
export const defaultAnswer = (q) => q.options[0]?.v ?? (q.field === 'due' ? '12/4' : '직접 적은 답');
let qCache = { key: '', list: [] };
export const openQuestions = (id = state.absenceId) => {
  const l = live(id), key = id + JSON.stringify(l.cards);
  if (qCache.key === key) return qCache.list;
  const c = ctx(id), now = answeredSet(evalset, l.cards, DEFAULT_RULES);
  const list = l.cards.flatMap((card) => questions(card).map((q) => {
    const after = answeredSet(evalset, l.cards.map((x) => (x.id === card.id ? applyAnswer(x, q, defaultAnswer(q)) : x)), DEFAULT_RULES);
    return { ...q, level: importance(c.cards.find((x) => x.id === card.id), c).points, unlock: [...after].filter((i) => !now.has(i)).length };
  })).sort((a, b) => (a.lead || 99) - (b.lead || 99) || b.unlock - a.unlock || b.level - a.level); // 자료에서 찾은 사실로 묻는 질문이 먼저다
  qCache = { key, list };
  return list;
};

// 허락한 연결 자료와 직접 넣은 자료로 카드를 만든다. 자료 묶음을 끄거나 한 건을 빼면 그 자료에만 있던 내용은 카드에서 빠진다.
// msgs: 카드의 근거가 되는 자료. 다른 자료 묶음의 변동으로 카드를 만들 때(평가)만 따로 넘긴다
export function makeCards(a, on, inputs = [], excluded = {}, msgs = messages) {
  const ok = (id) => msgs[id] && on[msgs[id].ch] && !excluded[id];
  const has = (src) => !src?.length || src.some(ok);
  const made = a.templates.filter((t) => t.from.some((s) => on[s])).map((t) => {
    const c = structuredClone(t);
    for (const k of ['due', 'next', 'done', 'approver', 'rule']) if (c[k] && !has(c[k].src)) c[k] = { v: '', src: [], by: 'ai' };
    c.files = c.files.filter((x) => has(x.src));
    c.contacts = (c.contacts || []).map((x) => (has(x.src) ? x : { ...x, note: '', src: [] }));
    c.faq = (c.faq || []).filter((x) => has(x.src));
    c.conflicts = (c.conflicts || []).filter((x) => {
      if (ok(x.a.src) && ok(x.b.src)) return true;
      const side = ok(x.a.src) ? x.a : ok(x.b.src) ? x.b : null; // 한쪽 자료만 읽었으면 모순을 알 수 없다
      if (side) c[x.field] = { v: side.v, src: [side.src], by: 'ai' };
      return false;
    });
    return c;
  });
  return [...made, ...inputs.map((i) => (i.ai ? cardFromModel(i, i.ai) : extractInput(i).card))];
}

// ---------------------------------------------------------------- 동작
function touch(l) { l.lastActive = preDay; }
function snapshot(label) { undoStack.push({ id: state.absenceId, label, data: JSON.stringify({ ...live(), teach: null }) }); if (undoStack.length > 12) undoStack.shift(); }
export function undo() { const u = undoStack.pop(); if (!u) return null; state.abs[u.id] = JSON.parse(u.data); emit('undo'); return u.label; }
const startState = (to) => (people[to] ? 'requested' : to === 'agent' ? 'auto' : to === 'end' ? 'ended' : to === 'keep' ? 'kept' : 'mine');

export const act = {
  // 서버가 로그인을 확인한 뒤에 부른다 (session.js). 화면은 환영 요약부터 보여 준다
  signedIn(id) { state.user = id; state.persona = id; state.welcomed = false; state.absenceId = firstAbsence(); state.view = 'home'; state.panel = null; emit('login'); },
  // 서버 없이 파일만 열렸을 때의 시연 로그인. 화면만 연다
  login(user, pass) {
    const a = accounts.find((x) => x.user === user.trim().toLowerCase());
    if (!a || pass !== DEMO_PASS) return false;
    act.signedIn(a.id); return true;
  },
  enter() { state.welcomed = true; state.view = 'home'; emit('enter'); },
  logout() { state.user = null; state.welcomed = false; state.panel = null; emit('login'); },
  welcome() { state.welcomed = false; state.panel = null; emit('login'); },
  // 시연에서 계정을 바로 바꿀 때 (로그인 화면을 거치지 않는다)
  persona(id) { state.user = id; state.persona = id; state.welcomed = true; state.absenceId = firstAbsence(); state.panel = null; emit('nav'); },

  go(view, tab) { if (!amPm() && ['leave', 'after', 'status'].includes(view)) view = 'mine'; if (!amPm() && view === 'prep' && tab === 'route') tab = 'cards'; state.view = view; if (tab) state.tab = tab; state.panel = null; emit('nav'); },
  tab(tab) { state.tab = tab; emit('tab'); },
  refresh() { emit('refresh'); },
  shift() { emit('shift'); }, // 묶는 방식을 바꿔 카드가 새 자리로 옮겨 갈 때
  absence(id) { state.absenceId = id; state.panel = null; emit('nav'); },
  clock(id) { state.clock = id; state.panel = null; emit('nav'); },
  theme(t) { state.theme = t; emit('theme'); },
  motion(v) { state.motion = v === 'less' ? 'less' : 'system'; emit('theme'); },
  aiOff(v) { state.aiOff = !!v; emit('refresh'); },
  nav() { state.nav = !state.nav; emit('refresh'); },
  panel(p) { state.panel = p; emit('panel'); },
  reset() { undoStack = []; const keep = { theme: state.theme, motion: state.motion, aiOff: state.aiOff, nav: state.nav, user: state.user, persona: state.user || HOME, welcomed: state.welcomed }; state = { ...fresh(), ...keep }; state.absenceId = firstAbsence(); emit('reset'); },

  // 인수인계 입력: 연결된 자료의 허락과 한 건씩 검토, 직접 넣은 파일과 글
  source(id) { const l = live(); l.sourcesOn[id] = !l.sourcesOn[id]; l.seen[id] = true; emit('refresh'); },
  seeSource(id) { const l = live(); if (!l.seen[id]) { l.seen[id] = true; emit('refresh'); } },
  excludeItem(id) { const l = live(); if (l.excluded[id]) delete l.excluded[id]; else l.excluded[id] = true; l.seen[messages[id].ch] = true; emit('refresh'); },
  addInput(kind, name, text) {
    const l = live(), n = l.inputs.length + 1, item = { id: `u${Date.now().toString(36)}${n}`, kind, name, text, size: text.length };
    if (l.collected) snapshot('자료 더하기');
    item.marks = extractInput(item).marks; l.inputs.push(item); register(item);
    if (l.collected) { l.cards.push(extractInput(item).card); l.custom = null; }
    touch(l); emit('input'); return item;
  },
  // 모델이 자료를 다시 읽은 결과를 붙인다. 사람이 이미 답한 카드는 건드리지 않는다.
  enrichInput(id, result, absenceId = state.absenceId) {
    const l = live(absenceId), item = l.inputs.find((x) => x.id === id); if (!item) return;
    item.ai = result; const card = cardFromModel(item, result); item.marks = card.marks; register(item);
    const i = l.cards.findIndex((c) => c.id === `in_${id}`);
    if (i >= 0 && !l.log.some((x) => x.card === `in_${id}`)) { l.cards[i] = card; l.custom = null; }
    emit('refresh');
  },
  dropInput(id) {
    const l = live(); if (l.collected) snapshot('자료 빼기');
    l.inputs = l.inputs.filter((x) => x.id !== id); l.cards = l.cards.filter((c) => c.id !== `in_${id}`); l.custom = null; emit('refresh');
  },
  collect() { const l = live(); l.cards = makeCards(ab(), l.sourcesOn, l.inputs, l.excluded); l.collected = true; l.removed = []; l.reviewed = {}; l.log = []; l.custom = null; touch(l); emit('collect'); },
  recollect(label = '처음부터 다시') { snapshot(label); const l = live(); l.collected = false; l.cards = []; l.reviewed = {}; l.confirmed = null; l.custom = null; l.handoff = {}; state.tab = 'collect'; emit('nav'); },

  // 카드 검토: AI가 만든 카드를 사람이 한 장씩 확인한다
  review(cardId) { const l = live(); if (l.reviewed[cardId]) delete l.reviewed[cardId]; else l.reviewed[cardId] = true; touch(l); emit('refresh'); },
  reviewAll() { const l = live(); for (const c of l.cards) l.reviewed[c.id] = true; touch(l); emit('refresh'); },
  answer(q, value, label) {
    const l = live(), i = l.cards.findIndex((c) => c.id === q.card); if (i < 0) return;
    snapshot('답변');
    l.cards[i] = applyAnswer(l.cards[i], q, value);
    l.log.push({ q: q.id, card: q.card, text: q.text, a: label || value, field: q.type === 'conflict' ? q.target : q.type === 'faq' ? (l.cards[i].faq.find((x) => x.id === q.field)?.field || 'next') : q.type === 'move' || q.type === 'where' ? 'files' : q.field });
    l.fresh = { card: q.card, field: l.log.at(-1).field }; touch(l); emit('answer');
  },
  // 모델이 받을 사람의 눈으로 떠올린 질문을 카드에 더한다
  addFaq(cardId, item, absenceId = state.absenceId) {
    const c = live(absenceId).cards.find((x) => x.id === cardId); if (!c || (c.faq || []).some((x) => x.q === item.q)) return false;
    (c.faq ||= []).push({ id: `m${c.faq.length + 1}`, asker: item.asker, q: item.q, a: '', src: [], note: item.why || '받을 사람이 물을 것 같은 질문이에요.', options: item.options || [], model: true });
    emit('refresh'); return true;
  },
  confirmField(cardId, key) {
    const c = live().cards.find((x) => x.id === cardId);
    if (!c && workCards.some((w) => w.id === cardId)) { (state.team.fills[cardId] ||= {})[key] = { ok: true, by: state.persona }; emit('refresh'); return; } // 팀 카드: AI가 넣은 값을 담당자가 맞다고 확인했다
    if (c?.[key]) { c[key].by = 'me'; touch(live()); emit('refresh'); }
  },
  // 빈칸을 채워 달라고 담당자에게 요청한다. 같은 카드에 같은 사람이 두 번 요청하지 않는다.
  // why: 왜 지금 필요한지 한 줄. 까닭이 없는 요청은 숙제 검사로 읽힌다
  askFill(card, to, why = '') {
    const t = state.team; if (!people[to] || to === state.persona || t.asks.some((a) => a.card === card && a.from === state.persona)) return false;
    t.asks.push({ id: `q${t.asks.length + 1}-${state.persona}`, card, from: state.persona, to, at: clock().day, why: String(why || '').slice(0, 160) }); emit('refresh'); return true;
  },
  // 빈자리 채우기: 받을 사람이 없는 팀 카드에 PM이 받을 사람을 정한다. 누가 왜 정했는지 함께 남긴다 (서버도 PM의 것만 받는다: server/policy.py)
  setCover(card, to, why = '') {
    const w = workCards.find((x) => x.id === card); if (!amPm() || !w || !people[to] || people[to].external || to === w.who) return false;
    (state.team.covers ||= {})[card] = { to, by: state.persona, why: String(why || '').slice(0, 200), at: clock().day }; emit('refresh'); return true;
  },
  clearCover(card) { if (!amPm() || !state.team.covers?.[card]) return false; delete state.team.covers[card]; emit('refresh'); return true; },
  unask(card) { const t = state.team, n = t.asks.length; t.asks = t.asks.filter((a) => !(a.card === card && a.from === state.persona)); if (t.asks.length !== n) emit('refresh'); },
  // 카드의 칸 하나를 사람이 직접 넣거나 고친다. 기한을 직접 넣으면 자료마다 달랐던 날짜도 정리된 것으로 본다
  setField(cardId, key, value) {
    const l = live(), c = l.cards.find((x) => x.id === cardId);
    if (!c && value && workCards.some((w) => w.id === cardId)) { (state.team.fills[cardId] ||= {})[key] = { v: String(value).slice(0, 300), by: state.persona, at: clock().day }; state.teamFresh = { card: cardId, field: key }; emit('answer'); return true; } // 팀 카드는 담당자가 채운 칸을 따로 둔다
    if (!c || !value) return false;
    snapshot('카드 고치기');
    if (key === 'why') c.why = value; else c[key] = { v: value, src: [], by: 'me' };
    if (key === 'due') for (const x of c.conflicts || []) if (x.field === 'due') x.resolved = true;
    l.custom = null; l.fresh = { card: cardId, field: key }; touch(l); emit('answer'); return true;
  },
  addCard(title, project, extra = {}) {
    const l = live(); snapshot('카드 추가'); const n = l.cards.length + l.removed.length + 1, blank = (v = '') => ({ v, src: [], by: 'me' });
    l.cards.push({ id: `n${n}`, project, kind: extra.due ? 'deadline' : 'inbox', from: ['me'], title, summary: '직접 더한 카드예요.', why: '', due: blank(extra.due), next: blank(extra.next), done: blank(), approver: blank(),
      files: [], systems: [], contacts: [], steps: [], cautions: [], faq: [], required: ['why', ...(extra.due ? ['due'] : []), 'next', 'done', 'approver'], hours: 2, external: false, approval: 'none', tags: [], added: true });
    l.reviewed[`n${n}`] = true; l.custom = null; touch(l); emit('cards');
  },
  removeCard(id) { const l = live(), i = l.cards.findIndex((c) => c.id === id); if (i < 0) return; snapshot('카드 빼기'); l.removed.push(...l.cards.splice(i, 1)); l.custom = null; touch(l); emit('cards'); },
  restoreCard(id) { const l = live(), i = l.removed.findIndex((c) => c.id === id); if (i < 0) return; l.cards.push(...l.removed.splice(i, 1)); l.custom = null; touch(l); emit('cards'); },

  // 받을 사람
  objective(id) { const l = live(), ok = hasPlans(ab()) ? compared().alts.some((a) => a.id === id) : OBJECTIVES.some((o) => o.id === id); l.objective = ok ? id : null; l.custom = null; emit('plan'); }, // 대안을 직접 고른다. 빈 값이면 추천을 따른다
  // 먼저 볼 것을 바꾸면 추천을 다시 따른다. 장기 변동에서 조건이 정해 둔 것(고객이 품질을 먼저 봐 달라고 함)과 다른 것을 고르면 그 조건을 끈다
  // 꺼야 하는 조건이 있으면 force 없이는 바꾸지 않고 그 조건을 돌려준다 (화면이 먼저 묻는다). 끄면 정한 기록에 남긴다
  priority(id, force = false) {
    const l = live(), long = hasPlans(ab()), next = (long ? AIMS : PRIORITIES).some((o) => o.id === id) ? id : long ? firstAim(ab()) : 'keep';
    const off = long ? l.conditions.filter((c) => c.on && c.change?.type === 'prefer' && c.change.aim !== next) : [];
    if (off.length && !force) return { blocked: off };
    l.priority = next; l.objective = null; l.custom = null;
    for (const c of off) c.on = false;
    if (off.length) l.decisions.unshift({ at: `${preDay} ${CLOCKS[0].time}`, title: '요청받은 조건을 끔', by: nameOf(state.persona), conditions: off.map((c) => c.text), why: `먼저 볼 것을 ${AIMS.find((o) => o.id === next).name}${pp(AIMS.find((o) => o.id === next).name, '으로/로')} 바꿈`, off: true });
    emit('plan'); return { blocked: [] };
  },
  // PM이 카드 한 장의 처리를 바꾼다 (자동화, 인계, 종료, 보관). 빈 값이면 제안으로 돌아간다. 가르친 스킬이 없는 카드는 자동화로 둘 수 없다
  triage(cardId, mode) { const l = live(), card = l.cards.find((c) => c.id === cardId); if (mode === 'auto' && card && !card.skill) return false; l.triage ||= {}; if (MODES[mode]) l.triage[cardId] = mode; else delete l.triage[cardId]; l.custom = null; emit('plan'); return true; },
  // 규칙으로 만든 대안을 표에 넣거나 뺀다
  planAdd(id) { const l = live(); l.added = [...new Set([...(l.added || []), id])]; l.objective = null; emit('plan'); },
  planDrop(id) { const l = live(); l.added = (l.added || []).filter((x) => x !== id); if (l.objective === id) l.objective = null; emit('plan'); },
  condition(id) { const c = live().conditions.find((x) => x.id === id); if (c) { c.on = !c.on; live().custom = null; emit('plan'); } },
  addCondition(text, r) { const l = live(); if (r.unknown) l.condUnknown.push(text); else { l.conditions.push({ id: `u${l.conditions.length + 1}`, text: r.text, src: `직접 입력: “${text}”`, change: r.change, on: true }); l.custom = null; } emit('plan'); },
  dropUnknown(i) { live().condUnknown.splice(i, 1); emit('refresh'); },
  move(cardId, to) { const l = live(), p = plan(); if (p.routes[cardId] === to) return; snapshot('카드 옮기기'); l.custom = { ...p.routes, [cardId]: to }; emit('plan'); },
  resetCustom() { live().custom = null; emit('plan'); },
  // 조건을 지키지 못한 대안은 확정하지 않는다 (화면의 단추가 꺼져 있어도 여기서 한 번 더 막는다)
  confirmPlan() {
    const l = live(), p = plan(); if (p.long && !p.cmp.none && p.alt.broken.length) return false; snapshot('요청 보내기');
    l.confirmed = { routes: { ...p.routes }, objective: p.objective, recommended: p.recommended, priority: p.priority, custom: p.custom, at: `${preDay} ${CLOCKS[0].time}` };
    l.handoff = Object.fromEntries(l.cards.map((c) => [c.id, { to: p.routes[c.id], state: startState(p.routes[c.id]) }]));
    const label = (id) => (p.long ? (p.cmp.none ? '받을 사람 없이 처리만' : planLabel(p.cmp.alts.find((x) => x.id === id))) : OBJECTIVES.find((o) => o.id === id)?.name || '');
    const alt = label(p.objective), recName = label(p.recommended);
    // 장기 변동은 확정한 대안의 사실을 함께 남긴다: 자리 잡는 날, 카드마다의 처리, PM이 제안과 다르게 둔 카드
    if (p.long) Object.assign(l.confirmed, { long: true, name: alt, recName: recName === alt ? '' : recName, settle: p.alt.settle, date: p.alt.date, modes: { ...p.alt.modes }, reviewer: p.alt.reviewer?.who || null, hires: p.alt.hires, who: [...p.alt.who] });
    const changed = p.long ? l.cards.filter((c) => l.triage?.[c.id] && l.triage[c.id] !== p.alt.tri[c.id].mode).map((c) => `${c.title}: ${MODES[p.alt.tri[c.id].mode].name}에서 ${MODES[l.triage[c.id]].name}${l.triage[c.id] === 'hand' ? '로' : '으로'}`) : [];
    l.decisions.unshift({ at: l.confirmed.at, title: p.long ? '처리와 받을 사람을 정함' : '받을 사람을 정함', by: nameOf(state.persona), custom: p.custom, conditions: l.conditions.filter((c) => c.on).map((c) => c.text),
      alt, recommended: recName, priority: (p.long ? AIMS : PRIORITIES).find((o) => o.id === p.priority)?.name || '', count: p.long ? p.cmp.alts.length : OBJECTIVES.length, changed,
      // 왜 그것이 추천이었는지와 그때 센 값도 남긴다. 나중에 "누가 무엇을 왜 정했나"에 이것으로 답한다
      ...(p.long ? { why: whyOf(p.cmp), values: p.cmp.none ? null : { settle: p.alt.settle, date: p.alt.date, cross: p.alt.cross.events.length, alone: p.alt.alone.length, reviewed: p.alt.reviewed.length, auto: p.alt.autoCust.length, load: p.alt.busiest?.pct ?? 0 } } : {}) }); // 견준 대안 가운데 무엇을 골랐고 추천은 무엇이었는지 남긴다
    touch(l); emit('plan');
  },
  reroute(cardId, to) { const l = live(); if (!l.confirmed) return; snapshot('다시 요청'); l.confirmed.routes[cardId] = to; l.handoff[cardId] = { to, state: startState(to) }; emit('plan'); },
  respond(cardId, st) { const h = live().handoff[cardId]; if (!h || h.state !== 'requested' || !['accepted', 'declined'].includes(st) || (strict() && h.to !== state.persona)) return false; h.state = st; emit('refresh'); return true; },
  // 넘겨받는 사람이 자기에게 온 카드를 수락하거나 거절한다. 다른 사람의 변동이라 번호를 함께 받는다 (서버도 같은 것만 받는다: server/policy.py)
  reply(absenceId, cardId, st) { const h = state.abs[absenceId]?.handoff?.[cardId]; if (!h || h.to !== state.persona || !['accepted', 'declined'].includes(st)) return false; h.state = st; emit('refresh'); return true; },
  pmDecide(cardId, st) { const h = live().handoff[cardId]; if (h) { snapshot(st === 'approved' ? '승인' : '반려'); h.state = st; emit('refresh'); } },
  nudge(id) { state.abs[id].nudged = `${preDay} ${CLOCKS[0].time}`; emit('refresh'); },

  // 휴가 중 규칙: 전체, 카드별, 사람별
  keyword(word, on) { const r = live().rules; r.keywords = on ? [...new Set([...r.keywords, word])] : r.keywords.filter((k) => k !== word); emit('refresh'); },
  mode(m) { live().rules.mode = m; emit('refresh'); },
  auto(id) { const a = live().rules.auto.find((x) => x.id === id); if (a && !a.locked) { a.on = !a.on; emit('refresh'); } },
  ruleCard(cardId, action) { const r = live().rules; r.byCard ||= {}; if (action === 'auto') delete r.byCard[cardId]; else r.byCard[cardId] = action; emit('refresh'); },
  rulePerson(id, action) { const r = live().rules; r.byPerson ||= {}; if (action === 'auto') delete r.byPerson[id]; else r.byPerson[id] = action; emit('refresh'); },
  teach(t) { live().teach = t; emit('refresh'); },
  attachSkill(sk, cardId, absenceId = state.absenceId) {
    const l = live(absenceId), card = l?.cards.find((c) => c.id === cardId);
    if (!card || (!isOwner(absenceId) && !amPm())) return false;
    // 카드와 대안 화면은 card.skill 의 이름과 권한을 읽는다. 번호만 두면 그 자리가 빈다
    card.skill = { id: sk.id, name: sk.name || sk.title || sk.id, grade: sk.grade || '조회', steps: Array.isArray(sk.steps) ? sk.steps.length : sk.steps ?? 0, rehearsal: sk.rehearsal || '전', taught: sk.taught || '' };
    l.skills = [...l.skills.filter((s) => s.id !== sk.id), sk];
    touch(l); emit('refresh'); return true;
  },
  saveSkill(sk) { const l = live(); l.skills.push(sk); l.teach = null; touch(l); emit('refresh'); },
  clearFresh() { delete live().fresh; },
};
