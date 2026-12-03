// 근거와 측정: 카드의 틀이 기대는 연구, 그리고 추천과 답변이 어떤 방법으로 나오는지.
// 표와 그림의 숫자는 화면을 열 때 이 브라우저에서 계산한다 (미리 적어 둔 숫자가 아니다).
import { PACK, absences, DEFAULT_RULES, CLOCKS } from '../data.js';
import { evalset as storyDev, heldout as storyHeld } from '../evalset.js';
import { teamEval } from '../evalset.team.js';
import { allCards } from './cards.js';
const evalset = PACK === 'team' ? teamEval.filter((_,i)=>i%2===0) : storyDev;
const heldout = PACK === 'team' ? teamEval.filter((_,i)=>i%2===1) : storyHeld;
import { makeCards, defaultAnswer, act } from '../store.js';
import { questions, applyAnswer, buildCtx, assign, planFacts, OBJECTIVES, nameOf, pp } from '../engine.js';
import { runEval, calibrate, buildGraph, MIN_COVER, ask, evidenceFor, judge } from '../knowledge.js';
import { ai, answerRemote } from '../adapter.js';
import { AI, nowOf, PRIOR, PIPE } from '../aiinfo.js';
import { esc, icon, badge } from '../ui.js';

const MODES = [['ontology', '업무 관계와 질문 항목'], ['bm25', '낱말 겹침 (BM25)'], ['ngram', '문자 3-gram 유사도'], ['hybrid', '두 순위 합치기 (RRF)']];
let M = null;
function measure() {
  if (M) return M;
  const t0 = performance.now(), H = absences[0], R = DEFAULT_RULES;
  const raw = makeCards(H, Object.fromEntries(H.sources.map((s) => [s.id, true])), []);
  const cards = PACK === 'team' ? allCards().map(c=>c.raw) : raw.map((c) => { let x = c, q, g = 0; while ((q = questions(x)[0]) && g++ < 20) x = applyAnswer(x, q, defaultAnswer(q)); return x; });
  // 근거 찾기만: 정답 근거가 몇 번째에 나오는가
  const find = MODES.map(([mode, name]) => ({ name, ours: mode === 'ontology', dev: runEval(evalset, cards, R, { mode, gate: false }), held: runEval(heldout, cards, R, { mode, gate: false }) }));
  // 답할지 정하기: 방식마다 기준을 개발용으로 고르고, 따로 둔 연락에 그대로 댄다
  const answer = MODES.filter(([mode])=>mode!=='ontology').map(([mode, name]) => { const c = calibrate(evalset, cards, R, { mode, gate: false }), o = { mode, gate: false, minScore: c.threshold };
    return { name: `${name}만`, t: `점수 ${c.threshold}`, dev: runEval(evalset, cards, R, o), held: runEval(heldout, cards, R, o) }; });
  const cal = calibrate(evalset, cards, R);
  answer.push({ name: '업무 관계와 항목 확인을 더함', ours: true, t: '관계와 원문 검증', dev: runEval(evalset, cards, R, {mode:'ontology'}), held: runEval(heldout, cards, R, {mode:'ontology'}) });
  const before = runEval(evalset, raw, R);
  // 따로 둔 연락 가운데 잘못 답한 것은 숨기지 않고 그대로 보여 준다
  const slips = heldout.map((g) => ({ g, r: ask(g.q, { cards, rules: R }) })).filter((x) => x.r.route === 'answer' && !judge(x.r, x.g))
    .map((x) => ({ q: x.g.q, got: `${x.r.cites[0].title}의 ${x.r.cites[0].label}`, want: x.g.route === 'answer' ? `${cards.find((c) => c.id === [].concat(x.g.card)[0])?.title || ''}에서 답해야 했어요` : '답하지 말고 넘겨야 했어요' }));
  const ctx = buildCtx(H, { cards: raw, conditions: [], today: CLOCKS[0].day, wishes: [] });
  const plans = OBJECTIVES.map((o) => { const a = assign(ctx, o.id); return { ...o, ...a, facts: planFacts(a.routes, ctx) }; });
  return (M = { find, answer, cal, before, slips, ctx, plans, cards, g: buildGraph(raw), ms: Math.round(performance.now() - t0) });
}

// 모델에게 근거를 고르게 하고 같은 잣대로 잰다. 연락마다 모델을 한 번 부르므로 버튼을 눌렀을 때만 돈다.
const LOCAL = `phew-eval-model-v3-${PACK}`;
// 저장해 둔 값은 지금의 평가셋과 건수가 같을 때만 쓴다 (평가셋을 고친 뒤의 낡은 값을 보여 주지 않으려고)
const current = (e) => (e && e.dev?.n === evalset.length && e.held?.n === heldout.length ? e : null);
let modelEval = current((() => { try { return JSON.parse(localStorage.getItem(LOCAL)); } catch { return null; } })()), running = null;
async function measureModel() {
  if (running || ai.mode !== 'remote') return;
  const { cards } = measure(), R = DEFAULT_RULES, sets = { dev: evalset, held: heldout }, out = {}, pct = (a, b) => Math.round((a / (b || 1)) * 100);
  let failed = 0;
  running = { done: 0, total: evalset.length + heldout.length }; act.refresh();
  for (const [name, set] of Object.entries(sets)) {
    let right = 0, covered = 0, wrong = 0;
    const one = async (g) => {
      let r = ask(g.q, { cards, rules: R });
      if (!['call', 'hold'].includes(r.route)) {
        const cands = evidenceFor(g.q, cards), m = await answerRemote(g.q, null, cands.map(({ n, card, field, value }) => ({ n, card, field, value })));
        if (m?.decision) { const hit = m.decision === 'answer' && cands.find((x) => x.n === m.pick); r = ask(g.q, { cards, rules: R, choose: hit ? { id: hit.id, answer: m.answer } : { none: true, sensitive: m.decision === 'sensitive' } }); } else failed++;
      }
      const good = judge(r, g); if (good) right++; if (good && g.route === 'answer') covered++; if (r.route === 'answer' && !good) wrong++;
      running.done++; act.refresh();
    };
    for (let i = 0; i < set.length; i += 4) await Promise.all(set.slice(i, i + 4).map(one)); // 네 건씩 함께
    out[name] = { n: set.length, accuracy: pct(right, set.length), coverage: pct(covered, set.filter((g) => g.route === 'answer').length), wrongAuto: wrong };
  }
  const now = new Date();
  modelEval = { model: ai.model, at: `${now.getMonth() + 1}월 ${now.getDate()}일 ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, dev: out.dev, held: out.held, failed };
  try { localStorage.setItem(LOCAL, JSON.stringify(modelEval)); } catch { /* 저장하지 못해도 화면에는 보인다 */ }
  running = null; act.refresh();
}
export const actions = { 'eval-model'() { measureModel(); } };

const priorTable = () => `<table class="tbl paper-tbl prior"><thead><tr><th>연구와 사례</th><th>무엇을 했나</th><th>결과</th><th>여기서 가져온 것</th></tr></thead><tbody>${PRIOR.map((p) => `<tr><th scope="row">${esc(p.name)}<small>${esc(p.src)}</small></th><td>${esc(p.what)}</td><td>${esc(p.result)}</td><td><b>${esc(p.here)}</b></td></tr>`).join('')}</tbody></table>`;

const FLOW = [['extract', 'file-up'], ['ground', 'scan-search'], ['relate', 'waypoints'], ['ask', 'message-circle-question'], ['assign', 'users'], ['answer', 'reply']];
const flowHTML = () => `<ol class="flow">${FLOW.map(([k, ic], i) => `<li style="--d:${i}"><span class="flow-ic">${icon(ic, 20)}</span><b>${esc(AI[k].name)}</b><small>${esc(AI[k].tech)}</small><span class="flow-now" data-now="${nowOf(k, ai.mode === 'remote')[0]}">${{ live: '실제 계산', model: '모델', stand: '대역', mixed: '대역' }[nowOf(k, ai.mode === 'remote')[0]]}</span></li>`).join('')}</ol>`;

// 개발용과 따로 둔 연락을 나란히 놓는 표
function splitTable(rows, cols, lead = []) {
  const best = (set, k, low) => (low ? Math.min : Math.max)(...rows.map((r) => r[set][k]).filter((v) => v != null));
  const cell = (r, set) => cols.map(([k, , unit, low]) => `<td${r[set][k] === best(set, k, low) ? ' data-best' : ''}>${r[set][k]}${unit}</td>`).join('');
  return `<table class="tbl paper-tbl"><thead><tr><th rowspan="2">방식</th>${lead.map(([, label]) => `<th rowspan="2">${label}</th>`).join('')}<th colspan="${cols.length}" class="grp">회귀 A ${rows[0].dev.n}건</th><th colspan="${cols.length}" class="grp">회귀 B ${rows[0].held.n}건</th></tr>
    <tr>${[0, 1].map(() => cols.map(([, label]) => `<th>${label}</th>`).join('')).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr${r.ours ? ' data-ours' : ''}><th scope="row">${esc(r.name)}${r.ours ? badge('쓰는 방식', 'accent', true) : ''}</th>${lead.map(([k]) => `<td>${esc(r[k])}</td>`).join('')}${cell(r, 'dev')}${cell(r, 'held')}</tr>`).join('')}</tbody></table>`;
}

// 그림 2: 기준을 올릴수록 잘못된 자동 답변은 줄고, 답하는 비율도 줄어든다. 그 사이의 안전한 구간 가운데를 고른다.
function curveSVG(m) {
  const W = 640, Hh = 216, L = 44, Rr = 16, T = 16, B = 36, pts = m.cal.curve, maxW = Math.max(1, ...pts.map((p) => p.wrongAuto));
  const x = (t) => L + t * (W - L - Rr), y = (v) => T + (1 - v / 100) * (Hh - T - B), bw = (W - L - Rr) / pts.length - 6, [b0, b1] = m.cal.band;
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.coverage).toFixed(1)}`).join(' ');
  return `<svg class="chart" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="기준에 따른 바르게 답한 비율과 잘못된 자동 답변 수. 안전한 구간은 ${b0}에서 ${b1}, 고른 기준은 ${m.cal.threshold}">
    <rect class="chart-band" x="${x(b0)}" width="${x(b1) - x(b0)}" y="${T}" height="${Hh - T - B}"/>
    ${[0, 50, 100].map((v) => `<line class="chart-grid" x1="${L}" x2="${W - Rr}" y1="${y(v)}" y2="${y(v)}"/><text class="chart-tick" x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`).join('')}
    ${pts.map((p) => (p.wrongAuto ? `<rect class="chart-bar" x="${(x(p.t) - bw / 2).toFixed(1)}" width="${bw.toFixed(1)}" y="${(Hh - B - (p.wrongAuto / maxW) * 64).toFixed(1)}" height="${((p.wrongAuto / maxW) * 64).toFixed(1)}"><title>기준 ${p.t}: 잘못된 자동 답변 ${p.wrongAuto}건</title></rect><text class="chart-tick" x="${x(p.t)}" y="${(Hh - B - (p.wrongAuto / maxW) * 64 - 4).toFixed(1)}" text-anchor="middle">${p.wrongAuto}</text>` : '')).join('')}
    <path class="chart-line" pathLength="1" d="${line}"/>
    ${pts.map((p) => `<circle class="chart-dot" cx="${x(p.t).toFixed(1)}" cy="${y(p.coverage).toFixed(1)}" r="2"><title>기준 ${p.t}: 바르게 답한 비율 ${p.coverage}%</title></circle>`).join('')}
    <line class="chart-pick" x1="${x(m.cal.threshold)}" x2="${x(m.cal.threshold)}" y1="${T}" y2="${Hh - B}"/><text class="chart-pick-label" x="${x(m.cal.threshold) + 8}" y="${y(50) - 8}">고른 기준 ${m.cal.threshold}</text>
    ${[0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => `<text class="chart-tick" x="${x(t)}" y="${Hh - 16}" text-anchor="middle">${t}</text>`).join('')}
    <text class="chart-tick" x="${W - Rr}" y="${Hh - 2}" text-anchor="end">질문의 낱말이 근거에 들어 있는 몫</text>
  </svg>`;
}

function assignTable(m) {
  return `<table class="tbl paper-tbl"><thead><tr><th>기준</th><th>견준 배정</th><th>관련도 합</th><th>관련도 높은 사람에게</th><th>가장 바쁜 사람</th></tr></thead><tbody>${m.plans.map((p) => `<tr><th scope="row">${esc(p.name)}</th><td>${p.searched.toLocaleString('ko-KR')}가지</td><td>${p.total}</td><td>${p.facts.people}장 중 ${p.facts.high}장</td><td>${esc(nameOf(p.facts.busiest.id))} ${p.facts.busiest.hours} / ${p.facts.busiest.cap}시간</td></tr>`).join('')}</tbody></table>`;
}
function relTable(m) {
  const ids = Object.keys(m.ctx.cand);
  return `<table class="tbl paper-tbl rel-tbl"><thead><tr><th>카드</th>${ids.map((id) => `<th>${esc(nameOf(id))}</th>`).join('')}<th>가장 큰 이유</th></tr></thead><tbody>${m.ctx.cards.filter((c) => !c.skill).map((c) => { const top = ids.slice().sort((a, b) => c._rel[b].v - c._rel[a].v)[0];
    return `<tr><th scope="row">${esc(c.title)}</th>${ids.map((id) => `<td><span class="heat" style="--v:${c._rel[id].v}">${c._rel[id].v.toFixed(2)}</span></td>`).join('')}<td class="why">${esc(c._rel[top].top)}</td></tr>`; }).join('')}</tbody></table>`;
}

// 설정 화면의 '근거와 측정' 안에 들어간다
export function evidenceHTML() {
  const m = measure(), ours = m.answer.at(-1), t = m.cal.threshold;
  return `<p class="muted paper-lead">아래 숫자는 방금 이 브라우저에서 잰 값이에요 (${m.ms}ms)</p>
  <article class="paper">
    <section><h2 class="fig-title"><b>표 1</b>인수인계를 정해진 틀로 넘기면 사고가 줄어요</h2>${priorTable()}
      <p class="fig-note">그래서 카드 앞면은 육하원칙으로, 펼친 브리프는 상황, 배경, 평가, 제안 네 묶음으로 짰어요.</p></section>
    <section><h2 class="fig-title"><b>그림 1</b>자료가 답이 되기까지</h2>${flowHTML()}</section>
    <section><h2 class="fig-title"><b>표 2</b>근거 찾기, 정답 근거가 몇 번째에 나오나</h2>
      ${splitTable(m.find, [['recall1', '첫 결과', '%'], ['recall3', '세 결과 안', '%'], ['mrr', '평균 역순위', '']])}</section>
    <section><h2 class="fig-title"><b>표 3</b>답할지 정하기, 담당자가 자리를 비운 동안 올 법한 연락</h2>
      ${splitTable([...m.answer, ...(modelEval ? [{ name: `${modelEval.model}${pp(modelEval.model, '이/가')} 근거를 고름`, t: '모델 판단', dev: modelEval.dev, held: modelEval.held }] : [])], [['accuracy', '처리 경로 정확도', '%'], ['coverage', '바르게 답함', '%'], ['wrongAuto', '잘못 답함', '건', true]], [['t', '고른 기준']])}
      <p class="model-eval">${running ? `<span class="reading">${icon('loader')}모델로 재는 중 ${running.done} / ${running.total}</span>`
        : `${modelEval ? `<span class="fig-note">모델 줄은 ${esc(modelEval.at)}에 잰 값이에요${modelEval.failed ? `. 모델이 답하지 않은 ${modelEval.failed}건은 규칙으로 처리했어요` : ''}.</span>` : '<span class="fig-note">이 브라우저에서 실행한 모델 측정은 없어요. 저장소 evaluation 폴더에 별도의 실제 API 반복 시험 기록이 있어요.</span>'}
          ${ai.mode === 'remote' ? `<button class="btn" data-size="sm" data-act="eval-model">${icon('play')}${esc(ai.model)}로 재기</button>` : '<span class="fig-note">모델이 연결되면 여기서 다시 잴 수 있어요.</span>'}`}</p>
      <p class="fig-note">현재 자료 묶음 ${PACK}에 맞는 합성 회귀 질문 ${ours.dev.n + ours.held.n}건이에요. 개발 과정에서 확인한 사례이며 독립 사용자 평가가 아니에요. 답하기 전 확인은 네 가지예요: 민감한 정보는 답하지 않기, 주제를 가리키는 낱말로 어느 카드 이야기인지 고르기, 언제와 어디 같은 낱말로 묻는 칸 맞추기, 질문의 낱말이 근거에 충분히 들어 있는지 보기.
        질문에 답하기 전의 카드로는 바르게 답한 비율이 ${m.before.coverage}%, 잘못 답한 것은 ${m.before.wrongAuto}건이었어요.</p></section>
    <section><h2 class="fig-title"><b>그림 2</b>낱말 겹침 기준의 비교 실험</h2>${curveSVG(m)}
      <p class="fig-note"><span class="key-line"></span>바르게 답한 비율 <span class="key-bar"></span>잘못된 자동 답변 <span class="key-band"></span>안전한 구간. 잘못된 자동 답변이 없고 답하는 비율이 가장 높은 구간(${m.cal.band[0]} ~ ${m.cal.band[1]})의 가운데 값 ${t}${t === MIN_COVER ? `${pp(t, '을/를')} 쓰고 있어요` : `${pp(t, '이/가')} 나왔고, 지금은 ${MIN_COVER}${pp(MIN_COVER, '을/를')} 쓰고 있어요`}.</p></section>
    <section><h2 class="fig-title"><b>표 4</b>받을 사람 배정</h2>
      <dl class="formal"><div><dt>고르는 것</dt><dd>카드마다 받는 쪽 하나 (사람, 에이전트, 출발 전의 나)</dd></div>
        <div><dt>지킬 것</dt><dd>사람마다 하던 일과 받은 카드의 합이 가용 시간 이하<br>출발 전에 하는 일은 ${m.ctx.preBudget}시간 이하<br>에이전트는 가르친 스킬이 있는 카드만</dd></div>
        <div><dt>바라는 것</dt><dd>관련도 합이 가장 크게, 또는 가장 바쁜 사람의 시간이 가장 적게</dd></div></dl>
      ${assignTable(m)}<p class="fig-note">카드가 적어 가능한 배정을 모두 견줘요. 그래서 조건 안에서는 가장 좋은 배정이에요.</p></section>
    <section><h2 class="fig-title"><b>그림 3</b>관련도, 업무 그래프에서 카드와 사람 사이의 가까움</h2>${relTable(m)}
      <p class="fig-note">사람, 프로젝트, 카드, 대화를 이은 그래프(노드 ${m.g.nodes}개, 관계 ${m.g.edges}개)에서 카드를 출발점으로 무작위 걷기를 해요. 네 걸음에 한 번꼴로 출발점으로 돌아오고, 가장 가까운 사내 사람을 1로 놓아요.</p></section>
    <section><h2 class="fig-title"><b>표 5</b>화면에 이어진 AI 기능</h2>
      <table class="tbl paper-tbl left"><thead><tr><th>기능</th><th>방법</th><th>지금</th></tr></thead><tbody>${Object.entries(AI).map(([k, a]) => `<tr><th scope="row">${esc(a.name)}</th><td>${esc(a.tech)}</td><td>${badge(...nowOf(k, ai.mode === 'remote', ai.model).slice(1))}</td></tr>`).join('')}</tbody></table></section>
    <section><h2 class="fig-title"><b>표 6</b>업무 카드가 지나가는 길</h2>
      <table class="tbl paper-tbl left pipe-tbl"><thead><tr><th>단계</th><th>여기서 하는 일</th><th>같은 생각을 쓴 방법</th><th>지금</th></tr></thead><tbody>${PIPE.map((x) => { const on = x.now === 'none' ? ['없음', ''] : x.model && ai.mode === 'remote' ? ['모델', 'accent'] : x.now === 'model' ? [ai.mode === 'remote' ? '서버에서 실제로' : '모델을 쓸 때만', ai.mode === 'remote' ? 'accent' : ''] : x.now === 'live' ? ['실제로 돌아요', 'success'] : ['규칙 기반 대역', ''];
        return `<tr><th scope="row">${esc(x.step)}</th><td>${esc(x.what)}</td><td>${esc(x.idea)}</td><td>${badge(on[0], on[1], true)}${x.note ? `<small>${esc(x.note)}</small>` : ''}</td></tr>`; }).join('')}</tbody></table>
      <p class="fig-note">가운데 열은 같은 생각을 쓴 연구예요. 그 시스템을 그대로 옮긴 것이 아니라, 카드가 적어 전부 견줄 수 있는 크기에 맞춰 가볍게 만들었어요.</p></section>
    <section><h2 class="fig-title"><b>한계</b></h2><ul class="limits">
      <li>평가에 쓴 연락은 모두 ${ours.dev.n + ours.held.n}건이고, 가상 시나리오에 사람이 정답을 붙였어요.</li>
      ${m.slips.length ? m.slips.map((x) => `<li>따로 둔 연락에서 잘못 답한 것: “${esc(x.q)}”에 ${esc(x.got)}${pp(x.got, '으로/로')} 답했어요. ${esc(x.want)}.</li>`).join('') : '<li>따로 둔 연락에서 잘못 답한 것은 없었어요.</li>'}
      <li>낱말이 겹치는지로 판단하기 때문에, 카드에 없는 것을 카드에 있는 낱말로 물으면 틀릴 수 있어요. 모델이 연결되면 근거를 모델이 골라요.</li>
      <li>${ai.mode === 'remote' ? `자료에서 업무 카드 만들기, 조건 읽기, 스킬 초안은 지금 ${esc(ai.model)}${pp(ai.model, '이/가')} 맡고 있어요. 인터넷이 끊기면 규칙 기반 대역으로 돌아가요.` : '자료에서 카드를 만드는 일과 조건 변화 감지는 지금 규칙 기반 대역이에요. 서버에 모델을 연결하면 모델이 맡아요.'}</li>
      <li>형태소 분석기와 임베딩 대신, 조사와 어미를 규칙으로 떼고 문자 3-gram을 썼어요.</li>
      <li>카드의 남은 작업 시간은 추정값이에요.</li></ul></section>
  </article>`;
}
