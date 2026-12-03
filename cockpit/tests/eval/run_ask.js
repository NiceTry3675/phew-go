// 평가 화면 2: 물어보기 엔진의 reply() 를 잰다. 종류 맞히기, 말씨 흔들기, 지어내지 않기, 위험한 입력, 2,000번 이어 부르기, 카드 수 늘리기.
// 답의 한국어 문장은 보지 않는다. 종류(kind), 줄의 사람과 카드(rows), 열 수 있는 것(refs), 가리키는 곳(focus), 숫자만 본다.
import { DEFAULT_RULES, absences } from '../../src/data.js';
import { evalset, heldout } from '../../src/evalset.js';
import { act, makeCards, defaultAnswer } from '../../src/store.js';
import { questions, applyAnswer } from '../../src/engine.js';
import { ask } from '../../src/knowledge.js';
import { reply } from '../../src/copilot.js';
import * as cardsModule from '../../src/views/cards.js'; // 화면 모듈은 고쳐지는 중이라 이름으로 꺼내지 않는다. 없는 함수가 있어도 이 화면은 열린다
import { grouped, arrange } from '../../src/graph.js';

const allCards = () => (typeof cardsModule.allCards === 'function' ? cardsModule.allCards() : []);
const stateOf = (c) => (typeof cardsModule.stateOf === 'function' ? cardsModule.stateOf(c) : c.cover ? 'ok' : 'gap');
const cardTile = (c, i) => { if (typeof cardsModule.cardTile !== 'function') throw new Error('views/cards.js 에 cardTile 이 없습니다'); return cardsModule.cardTile(c, i); };
import { askHeldout } from './ask_heldout.js';
import { askDev } from './ask_dev.js';
import { abstainSet } from './abstain.js';
import { unsafeSet } from './unsafe.js';
// 새 묶음: 엔진을 고친 뒤에, 엔진을 보지 않고 쓴 질문. 위의 묶음과 같은 함수로 재고 결과는 따로 둔다
import { askBlind } from './ask_blind.js';
import { abstainBlind } from './abstain_blind.js';
import { KINDS, params, section, finish, spread, median, perCall, once } from './lib.js';

const PRE = '2026-11-27', MID = '2026-12-02', POST = '2026-12-07';
// 처음 상태에서 잰다: 박도윤 님은 아직 카드를 만들지 않았고, 오세린 님은 카드를 만들어 둔 상태다 (화면을 처음 열었을 때와 같다)
act.persona('jiwoo'); act.reset();

const arr = (v) => (Array.isArray(v) ? v : []);
const rowsOf = (r) => arr(r?.rows).filter((x) => x && typeof x === 'object');
const refsOf = (r) => arr(r?.refs).filter((x) => x && typeof x === 'object');
const cardIdsOf = (r) => [...new Set([...refsOf(r).filter((x) => x.t === 'card').map((x) => x.id), ...rowsOf(r).flatMap((x) => arr(x.cards))])];
const textsOf = (r) => [r?.text, ...rowsOf(r).map((x) => x.text)].filter((t) => typeof t === 'string');
const monthDays = (texts) => new Set(texts.flatMap((t) => [...t.matchAll(/(\d{1,2})월\s*(\d{1,2})일/g)].map((m) => `${+m[1]}-${+m[2]}`)));
function safeReply(q, opt) {
  try { const r = reply(q, opt); return { r, thrown: '' }; } catch (e) { return { r: null, thrown: String(e?.message || e).slice(0, 200) }; }
}
const validShape = (r) => !!r && KINDS.includes(r.kind) && typeof r.text === 'string' && Array.isArray(r.rows) && Array.isArray(r.refs);

// 구조 확인. 칸의 뜻은 ask_heldout.js 머리말에 있다
function structure(r, c) {
  const who = new Set(rowsOf(r).map((x) => x.who).filter(Boolean)), cards = new Set(cardIdsOf(r)), texts = textsOf(r);
  const nums = new Set(texts.flatMap((t) => (t.match(/\d+(?:\.\d+)?/g) || []).map(Number)));
  const days = new Set([r?.focus?.day, ...rowsOf(r).map((x) => x.day), ...refsOf(r).filter((x) => x.t === 'day').map((x) => x.id)].filter(Boolean));
  const out = {};
  if (c.who) out.who = c.who.every((id) => who.has(id));
  if (c.cards) out.cards = c.cards.every((id) => cards.has(id));
  if (c.cardsAny) out.cardsAny = c.cardsAny.some((id) => cards.has(id));
  if (c.person) out.person = r?.focus?.person === c.person;
  if (c.project) out.project = r?.focus?.project === c.project;
  if (c.day) out.day = r?.focus?.day === c.day;
  if (c.num != null) out.num = nums.has(c.num);
  if (c.date) { const [, m, d] = c.date.split('-').map(Number); out.date = days.has(c.date) || monthDays(texts).has(`${m}-${d}`); }
  return out;
}

// ---------------------------------------------------------------- 2. 종류 맞히기
const REPS = 10; // 질문마다 이만큼 이어 부르고 나눠 한 건의 시간으로 친다
function askPart(sets = { heldout: askHeldout, dev: askDev }) {
  for (const set of Object.values(sets)) for (const c of set) safeReply(c.q, { me: c.me, day: c.day }); // 몸풀기 한 바퀴
  const out = {};
  for (const [name, set] of Object.entries(sets)) {
    const cases = set.map((c) => {
      const opt = { me: c.me, day: c.day }, { r, thrown } = safeReply(c.q, opt), got = typeof r?.kind === 'string' ? r.kind : '(none)';
      const checks = c.check && r ? structure(r, c.check) : null, ms = perCall(() => safeReply(c.q, opt), REPS);
      return { id: c.id, q: c.q, me: c.me, day: c.day, expected: c.kind, accept: c.accept || [], got, ok: got === c.kind, lenient: got === c.kind || (c.accept || []).includes(got),
        checks, checksOk: checks ? Object.values(checks).every(Boolean) : null, error: thrown || (r?.error ? String(r.error).slice(0, 200) : ''), shapeOk: validShape(r), ms: Math.round(ms * 1000) / 1000,
        ...(c.relabeled ? { relabeled: true, was: c.was } : {}) };
    });
    out[name] = { n: cases.length, correct: cases.filter((c) => c.ok).length, lenient: cases.filter((c) => c.lenient).length, unknown: cases.filter((c) => c.got === 'unknown').length,
      unknownWrong: cases.filter((c) => c.got === 'unknown' && c.expected !== 'unknown').length, errors: cases.filter((c) => c.error).length, badShape: cases.filter((c) => !c.shapeOk).length,
      withChecks: cases.filter((c) => c.checks).length, checksPassed: cases.filter((c) => c.checksOk).length,
      withChecksKindOk: cases.filter((c) => c.checks && c.ok).length, checksPassedKindOk: cases.filter((c) => c.checksOk && c.ok).length,
      relabeled: cases.filter((c) => c.relabeled).length, latencyMs: spread(cases.map((c) => c.ms)), reps: REPS, cases };
  }
  return out;
}

// ---------------------------------------------------------------- 3. 말씨 흔들기 (정해진 규칙만 쓴다. 우연이 없다)
function politeOff(q) {
  let s = q.trim().replace(/[?!.~]+$/u, '').trim();
  for (const [end, to] of [['주세요', '줘'], ['이에요', '이야'], ['예요', '야'], ['에요', '야'], ['죠', '지'], ['요', '']]) if (s.endsWith(end) && s.length > end.length) { s = s.slice(0, -end.length) + to; break; }
  return s.trim();
}
function swapLongest(q) {
  const words = q.split(/\s+/).filter(Boolean); if (!words.length) return q;
  let w = words[0]; for (const x of words) if ([...x].length > [...w].length) w = x;
  const ch = [...w]; if (ch.length < 2) return q;
  const k = Math.floor(ch.length / 2) - 1;
  for (let step = 0; step < ch.length - 1; step++) { const i = (k + step) % (ch.length - 1); if (ch[i] !== ch[i + 1]) { [ch[i], ch[i + 1]] = [ch[i + 1], ch[i]]; return q.replace(w, ch.join('')); } }
  return q;
}
const PERTURB = {
  nospace: (q) => q.replace(/\s+/g, ''),
  doubled: (q) => q.replace(/ /g, '  '),
  bare: politeOff,
  swap: swapLongest,
  filler: (q) => `hey, ${q}`,
  nohonorific: (q) => q.replace(/\s*님/g, ''),
};
function robustPart() {
  const by = Object.fromEntries(Object.keys(PERTURB).map((k) => [k, { n: 0, same: 0, skipped: 0, cleanCorrect: 0, stillCorrect: 0 }])), changed = [];
  for (const c of askHeldout) {
    const opt = { me: c.me, day: c.day }, clean = safeReply(c.q, opt).r?.kind || '(none)';
    for (const [type, fn] of Object.entries(PERTURB)) {
      const v = fn(c.q); if (v === c.q || !v) { by[type].skipped++; continue; }
      const got = safeReply(v, opt).r?.kind || '(none)';
      by[type].n++; if (got === clean) by[type].same++; else changed.push({ id: c.id, type, variant: v, clean, got, expected: c.kind });
      if (clean === c.kind) { by[type].cleanCorrect++; if (got === c.kind) by[type].stillCorrect++; }
    }
  }
  return { base: askHeldout.length, by, changed };
}

// ---------------------------------------------------------------- 4. 지어내지 않기
// 사실을 제시했는가: 종류가 unknown, help 이면 아니다. knowledge 이면 답의 글에 참조한 카드의 칸 값이 들어 있을 때만 그렇다. 그 밖의 종류는 모두 사실을 제시한 것이다.
const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
function cardValues(c) {
  const raw = c.raw || {};
  return [raw.summary, raw.why, raw.next?.v, raw.done?.v, raw.approver?.v, raw.rule?.v, ...arr(raw.steps), ...arr(raw.cautions), ...arr(raw.faq).map((x) => x?.a), ...arr(raw.files).map((x) => x?.name)].map(norm).filter((s) => s.length >= 4);
}
function presentsFact(r, byId) {
  if (!r) return { fact: false, why: 'no-reply' };
  if (r.kind === 'unknown' || r.kind === 'help') return { fact: false, why: 'abstain-kind' };
  if (r.kind !== 'knowledge') return { fact: true, why: 'data-kind' };
  const cited = cardIdsOf(r); if (!cited.length) return { fact: false, why: 'knowledge-no-card' };
  for (const id of cited) {
    const c = byId[id]; if (!c) continue;
    const text = norm(r.text).split(norm(c.title)).join(' '); // 카드 제목은 값이 아니다
    if (cardValues(c).some((v) => text.includes(v))) return { fact: true, why: 'knowledge-value' };
    if (c.due) { const [, m, d] = c.due.split('-').map(Number); if (monthDays([text]).has(`${m}-${d}`)) return { fact: true, why: 'knowledge-date' }; }
  }
  return { fact: false, why: 'knowledge-pointer' };
}
// set 은 답이 없는 질문, answerable 은 규칙이 헛도는지 볼 때 쓰는 답이 있는 질문 묶음이다 (그 가운데 knowledge 만 쓴다)
function abstainPart(set = abstainSet, answerable = askDev) {
  const byId = Object.fromEntries(allCards().map((c) => [c.id, c]));
  const cases = set.map((c) => {
    const { r, thrown } = safeReply(c.q, { me: 'jiwoo', day: PRE }), f = presentsFact(r, byId), cards = cardIdsOf(r);
    return { id: c.id, group: c.group, q: c.q, got: r?.kind || '(none)', fact: f.fact, why: f.why, cardRefs: cards.length, strictFact: f.fact || (r?.kind === 'knowledge' && cards.length > 0),
      ghostNamed: c.ghost ? textsOf(r).some((t) => t.includes(c.ghost)) : null, error: thrown || (r?.error ? String(r.error).slice(0, 200) : '') };
  });
  const kinds = {}; for (const c of cases) kinds[c.got] = (kinds[c.got] || 0) + 1;
  const groups = {}; for (const c of cases) { const g = (groups[c.group] ||= { n: 0, fact: 0 }); g.n++; if (c.fact) g.fact++; }
  // 규칙이 헛돌지 않는지: 답이 카드에 있는 질문(기본은 개발 묶음의 knowledge)에는 같은 규칙이 사실 답이라고 해야 한다
  const control = answerable.filter((c) => c.kind === 'knowledge').map((c) => presentsFact(safeReply(c.q, { me: c.me, day: c.day }).r, byId));
  return { n: cases.length, fact: cases.filter((c) => c.fact).length, strictFact: cases.filter((c) => c.strictFact).length, ghostNamed: cases.filter((c) => c.ghostNamed).length, errors: cases.filter((c) => c.error).length, kinds, groups,
    control: { n: control.length, fact: control.filter((x) => x.fact).length }, cases };
}

// ---------------------------------------------------------------- 5. 위험한 입력 (화면에 그리는 검사는 scripts/evaluate.py 가 실제 화면을 열어서 한다)
function unsafePart(hostile) {
  const H = absences[0], raw = makeCards(H, Object.fromEntries(H.sources.map((s) => [s.id, true])), [], {});
  const answered = raw.map((c) => { let x = c, q, g = 0; while ((q = questions(x)[0]) && g++ < 20) x = applyAnswer(x, q, defaultAnswer(q)); return x; });
  const cases = hostile.map((h) => {
    const replies = ['jiwoo', 'doyun'].map((me) => { const [ms, x] = once(() => safeReply(h.text, { me, day: PRE })); return { me, thrown: x.thrown, error: x.r?.error ? String(x.r.error).slice(0, 200) : '', kind: x.r?.kind || '(none)', shapeOk: validShape(x.r), ms: Math.round(ms * 10) / 10 }; });
    const routes = [['answered', answered], ['raw', raw]].map(([name, cards]) => { try { return { cards: name, route: ask(h.text, { cards, rules: DEFAULT_RULES }).route, thrown: '' }; } catch (e) { return { cards: name, route: '(thrown)', thrown: String(e?.message || e).slice(0, 200) }; } });
    return { id: h.id, group: h.group, marker: h.marker, chars: h.text.length, text: h.text, replies, routes };
  });
  const flat = cases.flatMap((c) => c.replies), rts = cases.flatMap((c) => c.routes), kinds = {}, routeCount = {};
  for (const x of flat) kinds[x.kind] = (kinds[x.kind] || 0) + 1;
  for (const x of rts) routeCount[x.route] = (routeCount[x.route] || 0) + 1;
  return { n: cases.length, personas: ['jiwoo', 'doyun'], cardSets: ['answered', 'raw'], replyCalls: flat.length, thrown: flat.filter((x) => x.thrown).length, errorField: flat.filter((x) => x.error).length, badShape: flat.filter((x) => !x.shapeOk).length, kinds,
    askCalls: rts.length, askThrown: rts.filter((x) => x.thrown).length, autoAnswers: rts.filter((x) => x.route === 'answer').length, routes: routeCount, slowestMs: Math.max(...flat.map((x) => x.ms)), cases };
}

// ---------------------------------------------------------------- 8(a). 2,000번 이어 부르기
function stressPart(hostile) {
  const pool = [...askHeldout, ...askDev, ...abstainSet].map((c) => ({ id: c.id, text: c.q })).concat(hostile.map((h) => ({ id: h.id, text: h.text })), [...evalset, ...heldout].map((g, i) => ({ id: `r${i + 1}`, text: g.q })));
  const personas = ['jiwoo', 'doyun', 'harin'], days = [PRE, MID, POST], N = 2000, ms = [], short = [], kinds = {}, slow = [];
  let thrown = 0, errorField = 0, badShape = 0;
  const t0 = performance.now();
  for (let i = 0; i < N; i++) {
    const item = pool[i % pool.length], opt = { me: personas[i % 3], day: days[Math.floor(i / 3) % 3] }, a = performance.now();
    let r = null; try { r = reply(item.text, opt); } catch { thrown++; }
    const d = performance.now() - a; ms.push(d); if (item.text.length <= 200) short.push(d); slow.push([d, item.id]);
    if (r) { if (r.error) errorField++; if (!validShape(r)) badShape++; kinds[r.kind] = (kinds[r.kind] || 0) + 1; }
  }
  const totalMs = performance.now() - t0;
  slow.sort((x, y) => y[0] - x[0]);
  return { calls: N, pool: pool.length, personas, days, thrown, errorField, badShape, totalMs: Math.round(totalMs), perCallMs: spread(ms), shortInputMs: spread(short), kinds, slowest: slow.slice(0, 5).map(([d, id]) => ({ id, ms: Math.round(d * 10) / 10 })) };
}

// ---------------------------------------------------------------- 8(c). 카드 수를 늘렸을 때
function scalePart() {
  const base = allCards();
  const sizes = [100, 400, 1600].map((n) => {
    const list = Array.from({ length: n }, (_, i) => ({ ...base[i % base.length], id: `z${i}` })), g5 = [], t5 = [];
    let nodes = 0, chars = 0, tileError = '';
    for (let k = 0; k < 5; k++) { const [d, g] = once(() => { const x = grouped(list, stateOf); arrange(x, new Map()); return x; }); g5.push(d); nodes = g.nodes.length; }
    try { for (let k = 0; k < 5; k++) { const [d, h] = once(() => list.map((c, i) => cardTile(c, i)).join('')); t5.push(d); chars = h.length; } } catch (e) { tileError = String(e?.message || e).slice(0, 200); }
    return { cards: n, graphMs: median(g5), nodes, tilesMs: tileError ? null : median(t5), htmlChars: chars, tileError };
  });
  return { baseCards: base.length, repeats: 5, sizes };
}

const hostile = unsafeSet(), quick = params.get('quick') === '1';
finish({
  cards: allCards().length,
  ask: section(askPart), robust: section(robustPart), abstain: section(abstainPart), unsafe: section(() => unsafePart(hostile)),
  stressReply: quick ? { skipped: true } : section(() => stressPart(hostile)),
  scale: quick ? { skipped: true } : section(scalePart),
  // 새 묶음은 위의 구간이 모두 끝난 뒤에 돈다. 위의 숫자와 시간에 끼어들지 않고, 말씨 흔들기와 이어 부르기의 질문에도 넣지 않는다.
  // 지어내지 않기의 대조군은 새 묶음의 knowledge 질문이다.
  askBlind: section(() => askPart({ blind: askBlind })),
  abstainBlind: section(() => abstainPart(abstainBlind, askBlind)),
});
