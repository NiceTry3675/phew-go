// 평가 화면 1: 화면 모듈 없이 도는 것만 잰다. 대신 답하기(근거 검색과 처리 경로), 카드 만들기, 받을 사람 추천.
// tests/eval/ 로 열면 결과가 <pre id="out"> 에 남는다. ?model=prep, ?model=judge 는 모델 측정에 쓴다 (scripts/evaluate.py --model).
import { absences, DEFAULT_RULES, people, projects, workCards } from '../../src/data.js';
import { evalset, heldout } from '../../src/evalset.js';
import { ask, judge, buildIndex, calibrate, evidenceFor, MIN_COVER } from '../../src/knowledge.js';
import { makeCards, defaultAnswer } from '../../src/store.js';
import { questions, applyAnswer, buildCtx, assign, valueOf, candidatesFor, OBJECTIVES, LOAD_LIMIT } from '../../src/engine.js';
import { extractInput } from '../../src/adapter.js';
import { extractSet } from './extract_set.js';
import { extractBlind } from './extract_blind.js'; // 새 묶음: 엔진을 고친 뒤에, 엔진을 보지 않고 쓴 입력
import { params, section, finish, spread, perCall } from './lib.js';

const H = absences[0], R = DEFAULT_RULES, TODAY = '2026-11-27';
const allOn = (ab) => Object.fromEntries(ab.sources.map((s) => [s.id, true]));
const rawCards = () => makeCards(H, allOn(H), [], {});
// 질문에 모두 답한 뒤의 카드 (src/evalset.js 의 정답이 이 카드를 기준으로 붙어 있다)
const answerAll = (cards) => cards.map((c) => { let x = c, q, g = 0; while ((q = questions(x)[0]) && g++ < 20) x = applyAnswer(x, q, defaultAnswer(q)); return x; });

// ---------------------------------------------------------------- 1. 대신 답하기
function routerPart() {
  const cards = answerAll(rawCards()), index = buildIndex(cards);
  const split = (set) => {
    const cases = set.map((g, i) => {
      const r = ask(g.q, { cards, rules: R, index }), ok = judge(r, g);
      return { i, q: g.q, expected: g.route, got: r.route, ok, wrongAuto: r.route === 'answer' && !ok,
        cite: r.cites?.[0] ? `${r.cites[0].card}#${r.cites[0].field}` : '', gold: g.route === 'answer' ? `${[].concat(g.card).join('|')}#${[].concat(g.field).join('|')}` : '' };
    });
    // 기대한 경로와 실제 경로. 자동으로 답한 것은 근거가 맞았는지(answer_right)와 틀렸는지(answer_wrong)로 나눈다
    const confusion = {};
    for (const c of cases) { const row = (confusion[c.expected] ||= {}), k = c.got === 'answer' ? (c.ok ? 'answer_right' : 'answer_wrong') : c.got; row[k] = (row[k] || 0) + 1; }
    // 기준(질문의 낱말이 근거에 들어 있는 몫)을 0 에서 1 까지 올리며 잰다
    const sweep = [];
    for (let s = 0; s <= 20; s++) {
      const t = +(s * 0.05).toFixed(2); let answered = 0, wrong = 0, right = 0, correct = 0;
      for (const g of set) { const r = ask(g.q, { cards, rules: R, index, minCover: t }), ok = judge(r, g); if (ok) correct++; if (r.route === 'answer') { answered++; if (ok) right++; else wrong++; } }
      sweep.push({ t, answered, rightAuto: right, wrongAuto: wrong, correct });
    }
    // 화면이 부르는 것과 같이 색인을 넘기지 않고 부른 시간 (부를 때마다 색인을 새로 만든다)
    const ms = set.map((g) => perCall(() => ask(g.q, { cards, rules: R }), 3));
    return { n: set.length, answerable: set.filter((g) => g.route === 'answer').length, correct: cases.filter((c) => c.ok).length, wrongAuto: cases.filter((c) => c.wrongAuto).length,
      confusion, sweep, latencyMs: spread(ms), failures: cases.filter((c) => !c.ok) };
  };
  const cal = calibrate(evalset, cards, R);
  return { minCover: MIN_COVER, calibrated: { threshold: cal.threshold, band: cal.band }, cards: cards.length, dev: split(evalset), heldout: split(heldout) };
}

// ---------------------------------------------------------------- 6. 카드 만들기
function extractPart(set = extractSet) {
  const fields = ['due', 'people', 'files', 'steps', 'why', 'caution', 'faq'];
  const tally = Object.fromEntries(fields.map((f) => [f, { tp: 0, fp: 0, fn: 0 }])), mismatches = [];
  let noDate = 0, noDateWithDate = 0, thrown = 0, exact = 0;
  const setScore = (f, gold, got) => { const g = new Set(gold), p = new Set(got); for (const v of p) (g.has(v) ? tally[f].tp++ : tally[f].fp++); for (const v of g) if (!p.has(v)) tally[f].fn++; return g.size === p.size && [...g].every((v) => p.has(v)); };
  const flag = (f, gold, got) => { if (gold && got) tally[f].tp++; else if (got) tally[f].fp++; else if (gold) tally[f].fn++; return gold === got; };
  for (const x of set) {
    let out;
    try { out = extractInput({ id: x.id, kind: x.kind, name: x.name, text: x.text }); } catch (e) { thrown++; mismatches.push({ id: x.id, field: 'error', gold: '', got: String(e?.message || e).slice(0, 120) }); continue; }
    const card = out?.card || {}, g = x.gold;
    const got = { due: out?.due || '', people: [...(out?.persons || [])], files: (card.files || []).map((f) => f.name), steps: (card.steps || []).length, why: !!card.why, caution: (card.cautions || []).length > 0, faq: (card.faq || []).length > 0 };
    const same = {};
    if (g.due && got.due === g.due) tally.due.tp++; else { if (got.due) tally.due.fp++; if (g.due) tally.due.fn++; }
    same.due = got.due === g.due;
    same.people = setScore('people', g.people, got.people);
    same.files = setScore('files', g.files, got.files);
    tally.steps.tp += Math.min(g.steps, got.steps); tally.steps.fp += Math.max(0, got.steps - g.steps); tally.steps.fn += Math.max(0, g.steps - got.steps); same.steps = g.steps === got.steps;
    same.why = flag('why', g.why, got.why); same.caution = flag('caution', g.caution, got.caution); same.faq = flag('faq', g.faq, got.faq);
    if (!g.due) { noDate++; if (got.due) noDateWithDate++; }
    if (fields.every((f) => same[f])) exact++;
    for (const f of fields) if (!same[f]) mismatches.push({ id: x.id, name: x.name, field: f, gold: g[f], got: got[f] });
  }
  return { n: set.length, exact, thrown, tally, noDate, noDateWithDate, mismatches };
}

// ---------------------------------------------------------------- 7. 받을 사람 추천
// 엔진과 따로, 가지치기 없이 가능한 조합을 모두 만들어 견준다.
const better = (a, b) => a[0] > b[0] + 1e-9 || (Math.abs(a[0] - b[0]) < 1e-9 && a[1] > b[1] + 1e-9);
function enumerate(ctx, wide) {
  const ids = Object.keys(ctx.cand), cards = ctx.cards, n = cards.length, pre = (c) => (c.early && c.hours <= ctx.preBudget ? ['pre'] : []);
  // 좁은 공간: 스킬이 있는 카드는 에이전트만 (엔진이 쓰는 선택지). 넓은 공간: 스킬이 있는 카드도 사람이 받을 수 있다고 본다
  const opts = cards.map((c) => (wide ? [...ids, ...(c.skill ? ['agent'] : []), ...pre(c)] : c.skill ? ['agent'] : [...ids, ...pre(c)]));
  const val = cards.map((c, i) => Object.fromEntries(opts[i].map((r) => [r, valueOf(c, r, ctx)]))), pick = new Array(n);
  let total = 0, feasible = 0, bestFit = null, bestEven = null;
  const rec = (i) => {
    if (i < n) { for (const r of opts[i]) { pick[i] = r; rec(i + 1); } return; }
    total++;
    const h = {}; for (const id of ids) h[id] = ctx.cand[id].base;
    let preH = 0, sum = 0;
    for (let k = 0; k < n; k++) { const r = pick[k]; if (ctx.cand[r]) h[r] += cards[k].hours; else if (r === 'pre') preH += cards[k].hours; sum += val[k][r]; }
    if (preH > ctx.preBudget) return;
    let max = 0;
    for (const id of ids) { const ratio = h[id] / ctx.cand[id].cap; if (ratio * 100 > LOAD_LIMIT) return; if (ratio > max) max = ratio; }
    feasible++;
    if (!bestFit || better([sum, -max], bestFit)) bestFit = [sum, -max];
    if (!bestEven || better([-max, sum], bestEven)) bestEven = [-max, sum];
  };
  rec(0);
  // 자동화 우선은 초안을 맡길 카드(draft)가 없는 이 자료 묶음에서는 연속성 우선과 같은 문제다. 초안 카드가 있을 때의 계산은 검사 7.21 이 본다.
  return { total, feasible, best: { fit: bestFit, even: bestEven, auto: bestFit } };
}
function facts(routes, ctx) {
  const ids = Object.keys(ctx.cand), h = {}; for (const id of ids) h[id] = ctx.cand[id].base;
  let preH = 0, sum = 0, unrouted = 0, agentWithoutSkill = 0;
  for (const c of ctx.cards) { const r = routes[c.id]; if (!r) { unrouted++; continue; } if (ctx.cand[r]) h[r] += c.hours; else if (r === 'pre') preH += c.hours; else if (r === 'agent' && !c.skill) agentWithoutSkill++; sum += valueOf(c, r, ctx); }
  const max = Math.max(...ids.map((id) => h[id] / ctx.cand[id].cap));
  // 권한: 엔진이 후보마다 알려 주는 auth 값을 그대로 읽는다
  const noAuth = ctx.cards.filter((c) => ctx.cand[routes[c.id]]).filter((c) => candidatesFor(c, ctx, routes).list.find((x) => x.id === routes[c.id])?.auth === false).map((c) => `${c.id}:${routes[c.id]}`);
  return { sum, max, maxPct: Math.round(max * 1000) / 10, overCapacity: max * 100 > LOAD_LIMIT, preOver: preH > ctx.preBudget, unrouted, agentWithoutSkill, noAuth };
}
function assignPart() {
  const ctxOf = (conditions) => buildCtx(H, { cards: rawCards(), conditions, today: TODAY, wishes: [] });
  const ctx = ctxOf([]), narrow = enumerate(ctx, false), wide = enumerate(ctx, true);
  const objectives = OBJECTIVES.map((o) => {
    const r = assign(ctx, o.id), f = r.infeasible ? null : facts(r.routes, ctx), key = f ? (o.id === 'even' ? [-f.max, f.sum] : [f.sum, -f.max]) : null;
    return { id: o.id, searched: r.searched, infeasible: !!r.infeasible, relaxed: r.relaxed || null, total: r.total ?? null, maxPct: f?.maxPct ?? null,
      hardOk: !!f && !f.overCapacity && !f.preOver && !f.unrouted && !f.agentWithoutSkill, noAuth: f?.noAuth || [],
      optimalNarrow: !!key && !!narrow.best[o.id] && !better(narrow.best[o.id], key), optimalWide: !!key && !!wide.best[o.id] && !better(wide.best[o.id], key),
      bruteBest: narrow.best[o.id]?.map((v) => Math.round(v * 1e6) / 1e6) || null, engineKey: key?.map((v) => Math.round(v * 1e6) / 1e6) || null };
  });
  // 가용 시간을 줄였을 때: (가) 모두 여유 0시간, (나) 모두 1시간
  const cut = (to) => ctxOf(Object.keys(H.candidates).map((id) => ({ type: 'capacity', person: id, cap: to(H.candidates[id]) - H.candidates[id].cap })));
  const squeeze = [['zeroSpare', cut((p) => p.base)], ['oneHour', cut(() => 1)]].map(([name, c]) => {
    const fits = enumerate(c, false).feasible, r = assign(c, 'fit'), f = r.infeasible ? null : facts(r.routes, c);
    return { name, feasibleAt100: fits, infeasible: !!r.infeasible, relaxed: r.relaxed || null, routed: Object.keys(r.routes || {}).length, maxPct: f?.maxPct ?? null,
      silentOver: !r.infeasible && !r.relaxed && !!f && f.overCapacity };
  });
  return { cards: ctx.cards.length, candidates: Object.keys(ctx.cand).length, limitPct: LOAD_LIMIT, preBudgetHours: ctx.preBudget, narrow: { total: narrow.total, feasible: narrow.feasible }, wide: { total: wide.total, feasible: wide.feasible }, objectives, squeeze };
}

// ---------------------------------------------------------------- 9. 모델 측정에 쓰는 두 걸음
// prep: 연락마다 규칙이 먼저 본 경로와, 모델에게 보여 줄 근거 후보 여덟 개. judge: 모델이 정한 것을 받아 화면과 같은 잣대로 채점한다.
const SETS = [['dev', evalset], ['heldout', heldout]];
function modelPrep() {
  const cards = answerAll(rawCards()), out = {};
  for (const [name, set] of SETS) out[name] = set.map((g) => { const r = ask(g.q, { cards, rules: R }), need = !['call', 'hold'].includes(r.route);
    return { q: g.q, need, cands: need ? evidenceFor(g.q, cards).map(({ n, card, field, value }) => ({ n, card, field, value })) : [] }; });
  return out;
}
// dec: 연락 순서대로 쉼표로 이은 표시. a3 은 3번 후보로 답함, h 는 넘김, s 는 민감한 정보, f 는 모델이 답하지 않음, x 는 모델을 부르지 않음
function modelJudge(dec) {
  const cards = answerAll(rawCards()), toks = dec.split(',').filter(Boolean), out = {}; let k = 0;
  for (const [name, set] of SETS) {
    const cases = set.map((g, i) => {
      const tok = toks[k++] || 'f'; let r = ask(g.q, { cards, rules: R });
      if (!['call', 'hold'].includes(r.route) && /^(a\d+|h|s)$/.test(tok)) {
        const hit = tok[0] === 'a' ? evidenceFor(g.q, cards).find((x) => x.n === +tok.slice(1)) : null;
        r = ask(g.q, { cards, rules: R, choose: hit ? { id: hit.id, answer: '' } : { none: true, sensitive: tok === 's' } });
      }
      const ok = judge(r, g);
      return { i, q: g.q, expected: g.route, got: r.route, ok, wrongAuto: r.route === 'answer' && !ok, model: tok };
    });
    out[name] = { n: set.length, answerable: set.filter((g) => g.route === 'answer').length, correct: cases.filter((c) => c.ok).length, wrongAuto: cases.filter((c) => c.wrongAuto).length,
      failed: cases.filter((c) => c.model === 'f').length, failures: cases.filter((c) => !c.ok) };
  }
  return out;
}

const mode = params.get('model');
if (mode === 'prep') finish({ modelPrep: section(modelPrep) });
else if (mode === 'judge') finish({ modelJudge: section(() => modelJudge(params.get('dec') || '')) });
else finish({
  app: { cards: workCards.length + absences.reduce((n, a) => n + a.templates.length, 0), people: Object.keys(people).length, projects: projects.length },
  router: section(routerPart), extract: section(extractPart), assign: section(assignPart),
  extractBlind: section(() => extractPart(extractBlind)), // 새 묶음은 위의 구간이 모두 끝난 뒤에 돈다
});
