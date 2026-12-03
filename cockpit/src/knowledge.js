// 지식 계층: 업무 그래프(온톨로지), 관련도, 검색, 인용 검증, 원문 대조, 평가.
// 모두 브라우저 안에서 도는 순수 함수다. 임베딩 모델과 LLM이 붙으면 같은 자리에서 바꿔 끼운다.
import { people, projects, messages, facts, work } from './data.js';
import { taskOntology, normalizeQuery, queryFacet, facetFit } from './task-ontology.js';

const nm = (id) => (people[id] ? `${people[id].name}${people[id].title ? ' ' + people[id].title : ''}` : id);
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const day = (iso) => { const x = new Date(iso + 'T00:00:00'); return `${x.getMonth() + 1}월 ${x.getDate()}일(${DOW[x.getDay()]})`; };
const byName = (t) => Object.keys(people).find((id) => String(t).includes(people[id].name));
const evidenceIds = (c) => [...new Set(['due', 'next', 'done', 'approver', 'rule', 'testDay'].flatMap((k) => c[k]?.src || []).concat((c.files || []).flatMap((x) => x.src || []), (c.contacts || []).flatMap((x) => x.src || []), c.inputs || []))].filter((id) => messages[id]);

// ---------------------------------------------------------------- 업무 그래프
// 노드: 프로젝트, 사람, 카드, 근거 원문. 관계마다 가중치가 있다.
function adjacency(cards) {
  const adj = new Map();
  const half = (a, b, w) => { if (!adj.has(a)) adj.set(a, new Map()); adj.get(a).set(b, (adj.get(a).get(b) || 0) + w); };
  const link = (a, b, w) => { if (a && b) { half(a, b, w); half(b, a, w); } };
  for (const w of work) link(w.who, w.p, 1); // 맡은 일
  for (const f of facts) link(f.s, f.o, f.p === 'participated' ? Math.log2(1 + f.n) / 2 : ['authored', 'worked', 'knows'].includes(f.p) ? 1.5 : 0.5);
  for (const c of cards) {
    link(c.id, c.project, 1);
    for (const x of c.contacts || []) link(c.id, x.id, 0.7);
    for (const id of c.dependsOn || []) link(c.id, id, 1);
    link(c.id, c.approver?.v && byName(c.approver.v), 0.7);
    for (const m of evidenceIds(c)) { link(c.id, m, 0.5); link(m, byName(messages[m].from), 0.7); }
  }
  return adj;
}
export function buildGraph(cards) {
  const adj = adjacency(cards); let edges = 0; for (const m of adj.values()) edges += m.size;
  return { nodes: adj.size, edges: edges / 2, adj };
}
// 재시작이 있는 무작위 걷기(Random Walk with Restart): 카드에서 출발해 그래프를 걸을 때 각 사람에게 머무는 비율
function rwr(adj, start, alpha = 0.25, iters = 30) {
  let p = new Map([[start, 1]]);
  for (let t = 0; t < iters; t++) {
    const next = new Map([[start, alpha]]);
    for (const [node, mass] of p) {
      const nb = adj.get(node); if (!nb) continue;
      let sum = 0; for (const w of nb.values()) sum += w;
      for (const [to, w] of nb) next.set(to, (next.get(to) || 0) + (1 - alpha) * mass * (w / sum));
    }
    p = next;
  }
  return p;
}
// 왜 이 사람인가: 카드와 직접 이어진 사실, 맡은 일, 대화 참여 순으로 적는다
function reasons(id, card, wish) {
  const n = facts.find((f) => f.s === id && f.p === 'participated' && f.o === card.project)?.n || 0;
  const direct = facts.filter((f) => f.s === id && f.o === card.id && f.why).map((f) => f.why);
  const task = work.filter((w) => w.who === id && w.p === card.project).map((w) => `${w.task} 담당`);
  return [...direct, ...task, n ? `이 프로젝트 대화에 ${n}번 참여` : !task.length && !direct.length && '이 프로젝트 참여 이력 없음', wish && '바란 담당자'].filter(Boolean);
}
// 카드마다 받을 사람 후보의 관련도. 그 카드와 가장 가까운 사내 사람을 1로 놓고 견준다.
export function relateAll(cards, pool, owner, wishes = []) {
  const adj = adjacency(cards), out = {};
  const internal = Object.keys(people).filter((id) => !people[id].external && id !== owner);
  for (const c of cards) {
    const p = rwr(adj, c.id), ref = Math.max(1e-9, ...internal.map((id) => p.get(id) || 0));
    out[c.id] = Object.fromEntries(pool.map((id) => {
      const wish = wishes.some((w) => w.project === c.project && w.person === id), why = reasons(id, c, wish);
      return [id, { v: Math.round(Math.min(1, (p.get(id) || 0) / ref + (wish ? 0.1 : 0)) * 100) / 100, why: why.join(', '), top: why[0] || '' }];
    }));
  }
  return out;
}
// 겹침: 카드가 걸린 프로젝트 둘 이상에 묶인 사람, 승인이 겹친 사람
export function bottlenecks(cards) {
  const active = new Set(cards.map((c) => c.project)), out = [];
  for (const [p, kind] of [['assigned', 'shared'], ['approves', 'approval']]) {
    const by = {};
    for (const f of facts) if (f.p === p && active.has(f.o)) (by[f.s] ||= []).push(f.o);
    for (const [id, ps] of Object.entries(by)) if (ps.length >= 2) out.push({ person: id, kind, projects: ps });
  }
  return out;
}

// ---------------------------------------------------------------- 원문 대조 (지어낸 값 걸러내기)
export function grounded(value, srcIds) {
  if (!srcIds?.length) return { state: 'none' };
  const text = srcIds.map((id) => messages[id]?.text || '').join(' ');
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [, m, dd] = value.split('-').map(Number);
    return { state: new RegExp(`${m}\\s*[\\/.월]\\s*${dd}(?!\\d)`).test(text) ? 'ok' : 'miss' };
  }
  const keys = tokens(value).filter((t) => t.length > 1), body = new Set(tokens(text));
  return { state: keys.length && keys.filter((t) => body.has(t)).length / keys.length >= 0.4 ? 'ok' : 'weak' };
}

// ---------------------------------------------------------------- 검색 (BM25, 문자 3-gram 유사도, 둘을 합친 RRF)
// 기본 검색은 BM25 후보를 업무 관계와 질문 항목으로 다시 정렬한다. BM25, 문자 검색과 RRF는 비교 기준으로 유지한다.
// 형태소 분석기 대신 어미와 조사를 규칙으로 뗀 뒤 두 글자씩 자른다. 조사는 남는 말이 두 글자 이상일 때만 뗀다 (휴가, 결과 같은 말을 지키려고).
const ENDING = ['하나요', '있나요', '인가요', '주세요', '습니다', '합니다', '입니다', '이에요', '나요', '어요', '아요', '세요', '해요', '예요', '까요'];
const PARTICLE = ['에서', '에게', '으로', '까지', '부터', '은', '는', '이', '가', '을', '를', '에', '의', '도', '서', '로', '와', '과', '만', '야', '님', '요', '죠'];
const ASKING = ['무슨', '어느', '어떤'];
function stem(w) {
  const e = ENDING.find((x) => w.endsWith(x)); if (e) w = w.slice(0, -e.length);
  for (let i = 0; i < 2; i++) { const p = PARTICLE.find((x) => w.length - x.length >= 2 && w.endsWith(x)); if (!p) break; w = w.slice(0, -p.length); }
  return w;
}
// 낱말마다 두 글자 조각의 배열로 자른다. 4.2 같은 판 번호는 한 낱말로 묶고 (4.2 와 5.0 을 가를 수 있어야 한다), 숫자는 한 글자여도 버리지 않는다.
function wordTokens(s) {
  const out = [];
  for (const raw of String(s).toLowerCase().replace(/(\d)\.(?=\d)/g, '$1p').replace(/[^\p{L}\p{N}]+/gu, ' ').split(' ')) {
    if (/^\d+(p\d+)*$/.test(raw)) { out.push([raw]); continue; }
    const w = stem(raw); if (w.length < 2 || ASKING.includes(w)) continue; // 한 글자만 남는 말(하, 있, 되)과 묻는 말(무슨, 어느)은 근거에 나올 수 없어 버린다
    if (w.length === 2) out.push([w]); else { const a = []; for (let i = 0; i < w.length - 1; i++) a.push(w.slice(i, i + 2)); out.push(a); }
  }
  return out;
}
export const tokens = (s) => wordTokens(s).flat();
const tri = (s) => { const t = String(s).toLowerCase().replace(/\s+/g, ''); const o = {}; for (let i = 0; i < t.length - 2; i++) o[t.slice(i, i + 3)] = (o[t.slice(i, i + 3)] || 0) + 1; return o; };
const cos = (a, b) => { let dot = 0, na = 0, nb = 0; for (const k in a) { na += a[k] * a[k]; if (b[k]) dot += a[k] * b[k]; } for (const k in b) nb += b[k] * b[k]; return dot ? dot / Math.sqrt(na * nb) : 0; };
const fileText = (x) => `${x.name} (${x.where})`;
const FIELDS = [
  { key: 'due', label: '기한', cue: '기한 마감 언제 까지 며칠 날짜 일정', get: (c) => (c.due?.v ? day(c.due.v) : '') },
  { key: 'approver', label: '승인하는 사람', cue: '승인 결재 누가 컨펌 허락 담당', get: (c) => c.approver?.v || '' },
  { key: 'next', label: '다음 행동', cue: '다음 할 일 무엇 뭐부터 진행 상황 어디까지', get: (c) => c.next?.v || '' },
  { key: 'done', label: '완료 조건', cue: '완료 끝 조건', get: (c) => c.done?.v || '' },
  { key: 'rule', label: '판단 기준', cue: '판단 기준', get: (c) => c.rule?.v || '' },
  { key: 'steps', label: '하는 방법', cue: '어떻게 방법 절차 순서 하나요', get: (c) => (c.steps || []).map((s, i) => `${i + 1}) ${s}`).join(' ') },
  { key: 'cautions', label: '주의할 점', cue: '주의 예외', get: (c) => (c.cautions || []).join(' / ') },
  { key: 'summary', label: '현재 상황', cue: '상황 현황 진행 조건 내용', get: (c) => c.summary || '' },
];
const FILE_CUE = '파일 문서 자료 어디 위치 링크 경로 폴더 최신본 최신 버전';
const LABEL = { files: '파일 위치', faq: '대리자가 답한 내용', ...Object.fromEntries(FIELDS.map((f) => [f.key, f.label])) };
// 속성어: 어느 칸을 묻는지 알려 주는 말 (언제, 어디, 일정, 문서). 어느 카드 이야기인지 고를 때는 세지 않는다.
const CUE = new Set(tokens([FILE_CUE, ...FIELDS.map((f) => f.cue)].join(' ')));
export function buildIndex(cards, learned = []) {
  const docs = [];
  for (const c of cards) {
    const head = `${c.title} ${projects.find((p) => p.id === c.project)?.aliases.join(' ') || ''}`;
    for (const f of FIELDS) { const value = f.get(c); if (value) docs.push({ id: `${c.id}#${f.key}`, card: c.id, field: f.key, label: f.label, value, text: `${head} ${f.cue} ${value}`, body: value }); }
    for (const x of c.files || []) docs.push({ id: `${c.id}#file:${x.name}`, card: c.id, field: 'files', label: '파일 위치', value: fileText(x), blocked: x.local && !x.moved ? '파일이 담당자 PC에만 있어 열 수 없어요' : !x.where ? '파일 위치가 카드에 없어요' : '', text: `${head} ${FILE_CUE} ${x.name} ${x.where}`, body: `${x.name} ${x.where}` });
    // 미리 답해 둔 예상 질문은 질문 문장째로 찾을 수 있게 넣는다
    for (const x of c.faq || []) if (x.a) docs.push({ id: `${c.id}#faq:${x.id}`, card: c.id, field: x.field || 'cautions', faq: x.id, question: x.q, label: '미리 답해 둔 질문', value: x.a, text: `${head} ${x.q} ${x.a}`, body: `${x.q} ${x.a}` });
  }
  for (const [i, x] of learned.entries()) docs.push({ id: `faq#${i}`, card: x.card, field: 'faq', label: LABEL.faq, value: x.a, text: `${x.q} ${x.a}`, body: `${x.q} ${x.a}` });
  const df = {}; let total = 0;
  for (const dd of docs) { dd.tok = tokens(dd.text); dd.own = new Set(tokens(dd.body)); dd.tf = {}; for (const t of dd.tok) dd.tf[t] = (dd.tf[t] || 0) + 1; for (const t in dd.tf) df[t] = (df[t] || 0) + 1; dd.tri = tri(dd.text); total += dd.tok.length; }
  // 카드의 얼굴: 제목, 프로젝트 별칭, 상황, 예상 질문, 파일 이름. 연락이 어느 카드 이야기인지 고를 때 쓴다 (제목에 있는 말은 두 배로 센다)
  const faces = cards.map((c) => ({ card: c.id, title: new Set(tokens(c.title)),
    rest: new Set(tokens(`${projects.find((p) => p.id === c.project)?.aliases.join(' ') || ''} ${c.summary || ''} ${(c.faq || []).map((x) => x.q).join(' ')} ${(c.files || []).map((x) => x.name).join(' ')}`)) }));
  const ontology = taskOntology(cards, messages);
  for (const doc of docs) doc.sourceIds = ontology.sources.get(doc.id) || [];
  return { docs, df, avg: total / (docs.length || 1), faces, ontology, cards };
}
// cover: 질문의 낱말 가운데 근거에 들어 있는 몫. 낱말마다 한 표씩이고 (긴 낱말이 여러 표를 갖지 않게), 드문 낱말일수록 크게 센다.
// 낮으면 이름만 겹친 엉뚱한 근거다. cover 는 카드 이름과 칸 이름까지 넣어 잰 값, own 은 그 칸에 적힌 글만으로 잰 값이다.
function coverOf(idx, words, has) {
  const N = idx.docs.length, idf = (t) => Math.log(1 + (N - (idx.df[t] || 0) + 0.5) / ((idx.df[t] || 0) + 0.5));
  let got = 0, all = 0;
  for (const w of words) { const wt = w.reduce((a, t) => a + idf(t), 0) / w.length; all += wt; got += wt * (w.filter(has).length / w.length); }
  return all ? got / all : 0;
}
const uniqueWords = (text) => [...new Map(wordTokens(text).map((w) => [w.join(''), w])).values()];
// 같은 색인에 같은 질문을 다시 물으면 앞서 매긴 순위를 그대로 쓴다 (기준을 바꿔 가며 여러 번 재는 평가가 빨라진다).
const ranked = new WeakMap();
// 질문 속 업무명으로 항목을 찾는다. 본문에 흔한 '확인', '필요'가 업무명보다 우선하지 않게 한다.
function linkedTask(index, query) {
  const titles = index.cards.map(c => ({id:c.id, terms:new Set(tokens(`${c.title} ${c.short || ''}`))}));
  const generic = new Set(tokens('결과 확인 조회 필요 업무 알려 주세요'));
  const terms = [...new Set(tokens(query))].filter(t => !CUE.has(t) && !generic.has(t) && !WHEN.test(t) && titles.some(c => c.terms.has(t)));
  if (!terms.length) return null;
  const score = titles.map(c => ({id:c.id, value:terms.reduce((n,t) => n + (c.terms.has(t) ? Math.log(1 + titles.length / titles.filter(x => x.terms.has(t)).length) : 0),0)})).sort((a,b) => b.value-a.value);
  // 구분할 업무명이 부족하면 원래 검색 순서를 쓴다. 무관한 프로젝트로 강제 연결하지 않는다.
  return score[0]?.value > 0 && score[0].value > (score[1]?.value || 0) * 1.2 ? score[0].id : null;
}
export function search(index, query, k = 3, mode = 'ontology') {
  if (mode === 'ontology' || mode === 'ontology-no-relations') {
    const normalized = normalizeQuery(query), base = search(index, normalized, index.docs.length, 'bm25');
    const about = linkedTask(index, normalized), facet = queryFacet(query);
    const linked = mode === 'ontology';
    if (linked && !about) return base.slice(0,k);
    return base.map(h => ({...h, relation: linked && h.card === about ? 'field_of' : '', facet: facetFit(h, facet)}))
      .sort((a,b) => (linked ? Number(b.card === about)-Number(a.card === about) : 0) || b.facet-a.facet || b.score-a.score).slice(0,k);
  }
  if (!ranked.has(index)) ranked.set(index, new Map());
  const memo = ranked.get(index), key = `${mode}|${query}`;
  if (memo.has(key)) return memo.get(key).slice(0, k);
  const q = [...new Set(tokens(query))], qw = uniqueWords(query), N = index.docs.length, useSim = mode !== 'bm25', qt = useSim ? tri(query) : null;
  const idf = (t) => Math.log(1 + (N - (index.df[t] || 0) + 0.5) / ((index.df[t] || 0) + 0.5));
  const all = index.docs.map((dd) => {
    let s = 0;
    for (const t of q) { const f = dd.tf[t]; if (!f) continue; s += (idf(t) * f * 2.2) / (f + 1.2 * (0.25 + 0.75 * (dd.tok.length / index.avg))); }
    return { dd, bm25: s, sim: useSim ? cos(qt, dd.tri) : 0, cover: coverOf(index, qw, (t) => dd.tf[t]), own: coverOf(index, qw, (t) => dd.own.has(t)) };
  });
  if (mode === 'hybrid') {
    const r1 = new Map([...all].sort((a, b) => b.bm25 - a.bm25).map((x, i) => [x, i])), r2 = new Map([...all].sort((a, b) => b.sim - a.sim).map((x, i) => [x, i]));
    for (const x of all) x.rrf = 1 / (61 + r1.get(x)) + 1 / (61 + r2.get(x));
  }
  const by = mode === 'bm25' ? 'bm25' : mode === 'ngram' ? 'sim' : 'rrf';
  const out = all.filter((x) => (mode === 'ngram' ? x.sim > 0 : x.bm25 > 0)).sort((a, b) => b[by] - a[by])
    .map((x) => ({ ...x.dd, bm25: +x.bm25.toFixed(2), sim: +x.sim.toFixed(2), cover: +x.cover.toFixed(2), own: +x.own.toFixed(2), score: mode === 'ngram' ? +(x.sim * 20).toFixed(2) : +x.bm25.toFixed(2) }));
  memo.set(key, out);
  return out.slice(0, k);
}

// ---------------------------------------------------------------- 동료 연락 한 건 처리
// 순서: 정한 키워드, 사람별 규칙, 의도, 검색, 카드별 규칙, 인용 검증. 근거가 기준에 못 미치면 답하지 않는다.
// 답해도 되는 기준. 쓰는 방식은 질문의 낱말이 근거에 들어 있는 몫(cover)으로 거른다. 견주는 방식(답하기 전 확인 없음)은 검색 점수로 거른다.
export const MIN_COVER = 0.45; // 개발용 평가셋으로 보정한 값 (calibrate). 검사 4.5 가 같은지 확인한다
// 비밀번호 같은 민감한 정보는 근거가 있어도 에이전트가 답하지 않는다
const SENSITIVE = /(비밀번호|패스워드|password|로그인\s*정보|주민\s*번호|계좌|카드\s*번호|연봉|급여|인사\s*평가)/i;
const ABSENT = /(적혀 있지 않|찾지 못|아직 없어요|알 수 없어요|(?:문서|카드|자료|기록)에는? 없어요)/;
const INTENT = [
  { field: 'files', re: /(어디|위치|파일|문서|자료|링크|경로)/ }, { field: 'due', re: /(언제|기한|마감|며칠|까지|일정)/ },
  { field: 'approver', re: /(누가|누구).*(승인|결재|컨펌)|(승인|결재).*(누가|누구)/ }, { field: 'steps', re: /(어떻게|방법|절차|순서)/ },
  { field: 'next', re: /(다음|뭐부터|무엇부터|어디까지|진행)/ }, { field: 'done', re: /(끝|완료)/ },
];
// 판단을 구하는 말: 해도 되는지, 바꿀 수 있는지. ‘하면 되나요’는 방법을 묻는 말이라 넣지 않는다
const DECISION = /(할인|조정|해\s*주실|가능할까|가능한가|넣을\s*수|바꿔|당겨|미뤄|연기|승인해|허락|빼도|추가해|도\s*(?:되나요|될까요|돼요|되죠|괜찮))/;
// 어느 카드 이야기인가: 질문의 낱말이 카드의 얼굴에 얼마나 들어 있는지로 고른다. 비기면 검색 후보의 점수 합으로 가른다.
// 날짜와 시각의 조각(12, 2월, 3일, 14, 00). 묻거나 확인하려는 값이지 주제가 아니라서, 어느 카드 이야기인지 고를 때는 세지 않는다. 4.2 같은 판 번호는 주제다.
const WHEN = /^\d+[월일시분]?$/;
function aboutCard(idx, text, hits) {
  const all = [...new Set(tokens(text))], topic = all.filter((t) => !CUE.has(t) && !WHEN.test(t)), q = topic.length ? topic : all, N = idx.docs.length, idf = (t) => Math.log(1 + (N - (idx.df[t] || 0) + 0.5) / ((idx.df[t] || 0) + 0.5));
  const vote = {}; for (const h of hits) vote[h.card] = (vote[h.card] || 0) + h.score;
  const scored = idx.faces.map((f) => ({ card: f.card, s: q.reduce((a, t) => a + idf(t) * (f.title.has(t) ? 2 : f.rest.has(t) ? 1 : 0), 0) }))
    .sort((a, b) => b.s - a.s || (vote[b.card] || 0) - (vote[a.card] || 0));
  return scored[0]?.s > 0 ? scored[0].card : Object.keys(vote).sort((a, b) => vote[b] - vote[a])[0] || null;
}
export function ask(text, { cards, rules = {}, routes = {}, from = null, primary = null, learned = [], minScore = 0, minCover = MIN_COVER, mode = 'ontology', gate = true, index = null, choose = null }) {
  const trace = [], add = (step, result) => trace.push({ step, result });
  const end = (route, o = {}) => ({ route, trace, cites: [], ...o });
  const allowed = (id) => (rules.auto || []).find((a) => a.id === id)?.on !== false;
  const kw = (rules.keywords || []).find((k) => text.replace(/\s/g, '').includes(k.replace(/\s/g, '')));
  if (kw) { add('호출 판단', `정한 키워드 ‘${kw}’가 들어 있어요`); return end('call', { reason: `정한 키워드 ‘${kw}’` }); }
  const who = rules.byPerson?.[from];
  if (who === 'call') { add('호출 판단', `${nm(from)}의 연락은 바로 알리기로 했어요`); return end('call', { reason: `${nm(from)}의 연락` }); }
  add('호출 판단', '정한 키워드가 없어 담당자에게 알리지 않아요');
  if (who === 'hold') { add('사람별 규칙', '복귀 후에 보기로 한 사람이에요'); return end('hold', { reason: '복귀 후에 보기로 한 사람이에요' }); }
  const ontology = mode === 'ontology', facet = ontology && queryFacet(text);
  const intent = facet ? {field:facet} : INTENT.find((x) => x.re.test(text)), decision = DECISION.test(text);
  add('의도', decision ? '판단이 필요한 요청' : intent ? `${LABEL[intent.field]}${intent.field === 'files' ? '를' : '을'} 묻는 질문` : '사실을 묻는 질문');
  const idx = index || buildIndex(cards, learned), ranked = search(idx, text, gate ? idx.docs.length : 3, mode), hits = ranked.slice(0, 8);
  add('검색', hits.length ? hits.slice(0, 3).map((h) => `${cards.find((c) => c.id === h.card)?.title || '답변 기록'}의 ${h.label} (${h.score})`).join(', ') : '근거 후보 없음');
  // 답하기 전 확인: 어느 카드 이야기인지 먼저 정하고, 그 카드에서 묻는 항목과 맞는 근거만 남긴다
  const linked = ontology && linkedTask(idx, normalizeQuery(text));
  const about = linked || aboutCard(idx, ontology ? normalizeQuery(text) : text, hits);
  if (gate && SENSITIVE.test(text)) { add('근거 판단', '민감한 정보라 답하지 않아요'); return end('delegate', { reason: '비밀번호 같은 민감한 정보는 에이전트가 답하지 않아요', near: about, to: routes[about] || primary }); }
  const want = decision ? ['rule', 'cautions', 'faq'] : intent ? [intent.field, 'faq'] : null;
  // 칸을 묻는 질문(기한, 파일, 방법)은 카드 이름과 칸 이름까지 넣어 견주고, 내용을 묻는 질문은 그 칸에 적힌 글만으로 견준다.
  // 미리 답해 둔 질문은 묻는 칸이 달라도 질문과 답의 글이 맞으면 쓴다.
  const fits = (h) => h.card === about && (linked && facetFit(h, facet) === 3 && h.sourceIds.length > 0 ? true : h.faq ? h.own >= minCover : want ? want.includes(h.field) && h.cover >= minCover : h.own >= minCover);
  // 파일을 묻는 질문은 파일 이름이 질문과 가장 잘 맞는 파일을 본다 (다른 카드에 있어도). 이름이 비슷한 파일이 여러 장의 카드에 있으면 그 카드 이야기인 쪽을 고른다.
  const file = gate && !decision && intent?.field === 'files' ? ranked.filter((h) => h.field === 'files' && h.own > 0).sort((a, b) => b.own - a.own || (b.card === about) - (a.card === about))[0] || null : null;
  // choose 가 있으면 모델이 후보 가운데 근거를 골랐거나, 답이 되는 근거가 없다고 본 것이다. 없으면 규칙으로 고른다.
  const pick = choose ? ranked.find((h) => h.id === choose.id) || null
    : gate ? (file ? (file.cover >= minCover ? file : ranked.find((h) => h.faq && fits(h)) || null) : ranked.find(fits)) : hits.find((h) => h.score >= minScore);
  if (choose) add('모델 판단', pick ? `${pick.label}에서 답을 찾았어요` : choose.sensitive ? '민감한 정보라 답하지 않아요' : '답이 되는 근거가 없다고 봤어요');
  if (!pick) {
    if (choose?.sensitive) return end('delegate', { reason: '민감한 정보는 에이전트가 답하지 않아요', near: about, to: routes[about] || primary });
    if (!choose) add('근거 판단', decision ? '판단 기준이 카드에 없어요' : '기준을 넘는 근거가 없어요');
    const near = file?.card || about;
    return end('delegate', { reason: decision ? '판단이 필요한데 카드에 기준이 없어요' : '카드에 근거가 없어요', near, to: routes[near] || primary });
  }
  // 묻는 말에 판 번호(4.3)가 있는데 고른 근거의 카드에 그 번호가 없으면 다른 판의 사실이다. 답하지 않고 넘긴다.
  const vers = text.match(/\d+\.\d+/g) || [], home = cards.find((c) => c.id === pick.card);
  if (gate && !choose && vers.length && home && !vers.every((v) => JSON.stringify(home).includes(v))) {
    add('근거 판단', `묻는 판 번호(${vers.join(', ')})가 근거의 카드에 없어요`);
    return end('delegate', { reason: '카드에 근거가 없어요', near: pick.card, to: routes[pick.card] || primary });
  }
  const card = cards.find((c) => c.id === pick.card), to = routes[pick.card] || primary, cardRule = rules.byCard?.[pick.card];
  if (cardRule === 'call') { add('카드별 규칙', '이 카드는 바로 알리기로 했어요'); return end('call', { reason: `‘${card.title}’ 카드의 규칙`, near: card.id }); }
  if (cardRule === 'hold') { add('카드별 규칙', '이 카드는 복귀 후에 보기로 했어요'); return end('hold', { reason: `‘${card.title}’ 카드는 복귀 후에 보기로 했어요`, near: card.id }); }
  if (cardRule === 'delegate') { add('카드별 규칙', '이 카드는 받은 사람에게 바로 넘겨요'); return end('delegate', { reason: `‘${card.title}’ 카드는 받은 사람이 답하기로 했어요`, near: card.id, to }); }
  if (!allowed('answer')) { add('전체 규칙', '에이전트가 답하지 않기로 했어요'); return end('delegate', { reason: '에이전트가 답하지 않기로 한 규칙이에요', near: card.id, to }); }
  if (pick.field === 'files' && !allowed('open')) { add('전체 규칙', '파일 위치는 알려 주지 않기로 했어요'); return end('delegate', { reason: '파일 위치는 에이전트가 알려 주지 않기로 했어요', near: card.id, to, denied: pick.value }); }
  if (pick.blocked) { add('근거 판단', pick.blocked); return end('delegate', { reason: pick.blocked, near: card.id, to, denied: pick.value }); }
  // 근거가 ‘그 내용은 없다’고 말하고 있으면 답이 아니다
  if (ABSENT.test(pick.value)) { add('근거 판단', '카드에 그 내용이 없다고 적혀 있어요'); return end('delegate', { reason: '카드에 그 내용이 없다고 적혀 있어요', near: card.id, to }); }
  const ok = pick.field === 'faq' ? true : pick.faq ? (card.faq || []).some((x) => x.id === pick.faq && x.a === pick.value) : pick.field === 'files' ? (card.files || []).some((x) => fileText(x) === pick.value) : FIELDS.find((f) => f.key === pick.field).get(card) === pick.value;
  add('인용 검증', ok ? '인용한 값이 카드와 같아요' : '카드와 달라 답을 버렸어요');
  if (!ok) return end('delegate', { reason: '인용 검증을 통과하지 못했어요', near: card.id, to });
  const cite = { card: pick.card, title: card.title, field: pick.field, label: pick.label, value: pick.value };
  if (people[from]?.external) { add('사람별 규칙', '회사 밖 사람이라 초안만 만들어요'); return end('delegate', { reason: '회사 밖 사람에게는 초안만 만들고 사람이 확인해요', near: card.id, to, draft: `${pick.label}: ${pick.value}`, cites: [cite] }); }
  if (who === 'delegate') { add('사람별 규칙', `${nm(from)}의 연락은 받은 사람이 답하기로 했어요`); return end('delegate', { reason: `${nm(from)}의 연락은 받은 사람이 답하기로 했어요`, near: card.id, to, draft: `${pick.label}: ${pick.value}`, cites: [cite] }); }
  return end('answer', { answer: choose?.answer || `${pick.label}: ${pick.value}`, cites: [cite], external: !!card.external });
}
// 모델에게 보여 줄 근거 후보: 순위가 높은 여덟 개
export function evidenceFor(text, cards, learned = []) {
  return search(buildIndex(cards, learned), text, 8).map((h, i) => ({ n: i + 1, id: h.id, card: cards.find((c) => c.id === h.card)?.title || '답변 기록', field: h.label, value: h.value }));
}

// ---------------------------------------------------------------- 평가: 방식별 비교와 기준 보정
// 정답과 맞는가: 카드가 같고 칸이 같다. 판단 기준과 주의할 점은 같은 답을 담는 일이 많아 한 칸으로 본다. 정답의 카드와 칸은 여러 개일 수 있다.
const JUDGE = ['rule', 'cautions'];
const hit = (h, g) => !!h && [].concat(g.card).includes(h.card) && [].concat(g.field).some((x) => h.field === x || (JUDGE.includes(x) && JUDGE.includes(h.field)));
// 같은 카드 배열로 여러 번 잴 때는 색인을 한 번만 만든다. 카드 배열을 고친 뒤에는 새 배열을 넘겨야 한다.
const indexes = new WeakMap();
const indexFor = (cards) => { if (!indexes.has(cards)) indexes.set(cards, buildIndex(cards)); return indexes.get(cards); };
export function runEval(set, cards, rules, { mode = 'bm25', gate = true, minScore = 0, minCover = MIN_COVER } = {}) {
  const index = indexFor(cards), gold = set.filter((x) => x.route === 'answer');
  let r1 = 0, r3 = 0, mrr = 0, right = 0, wrongAuto = 0, covered = 0;
  for (const g of gold) { const hs = search(index, g.q, 3, mode), i = hs.findIndex((h) => hit(h, g)); if (i === 0) r1++; if (i >= 0) { r3++; mrr += 1 / (i + 1); } }
  for (const g of set) {
    const r = ask(g.q, { cards, rules, mode, gate, minScore, minCover, index });
    const good = r.route === g.route && (g.route !== 'answer' || hit(r.cites[0], g));
    if (good) right++; if (good && g.route === 'answer') covered++;
    if (r.route === 'answer' && !good) wrongAuto++;
  }
  const pct = (a, b) => Math.round((a / (b || 1)) * 100);
  return { n: set.length, answerable: gold.length, recall1: pct(r1, gold.length), recall3: pct(r3, gold.length), mrr: +(mrr / (gold.length || 1)).toFixed(2), accuracy: pct(right, set.length), coverage: pct(covered, gold.length), wrongAuto };
}
// 처리 결과가 정답과 맞는가 (모델로 잴 때도 같은 잣대를 쓴다)
export const judge = (r, g) => r.route === g.route && (g.route !== 'answer' || hit(r.cites[0], g));
// 지금 카드로 에이전트가 바르게 답할 수 있는 예상 질문의 번호 (질문 순서를 정할 때 쓴다)
export function answeredSet(set, cards, rules) {
  const index = buildIndex(cards), out = new Set();
  set.forEach((g, i) => { if (g.route !== 'answer') return; const r = ask(g.q, { cards, rules, index }); if (r.route === 'answer' && hit(r.cites[0], g)) out.add(i); });
  return out;
}
// 기준 보정: 기준을 조금씩 올리며 잰다. 잘못된 자동 답변이 가장 적고, 그 안에서 바르게 답한 비율이 가장 높은 구간의 가운데 값을 고른다.
// 쓰는 방식은 cover(0 ~ 1)를, 견주는 방식은 검색 점수(0 ~ 12)를 기준으로 삼는다.
export function calibrate(set, cards, rules, { mode = 'bm25', gate = true } = {}) {
  const curve = [], steps = gate ? 20 : 24, unit = gate ? 0.05 : 0.5;
  for (let i = 0; i <= steps; i++) {
    const t = +(i * unit).toFixed(2), r = runEval(set, cards, rules, gate ? { mode, minCover: t } : { mode, gate: false, minScore: t });
    curve.push({ t, coverage: r.coverage, wrongAuto: r.wrongAuto, accuracy: r.accuracy });
  }
  const least = Math.min(...curve.map((p) => p.wrongAuto)), safe = curve.filter((p) => p.wrongAuto === least);
  const top = Math.max(...safe.map((p) => p.coverage)), band = safe.filter((p) => p.coverage === top), best = band[Math.floor(band.length / 2)];
  return { curve, threshold: best.t, coverage: best.coverage, wrongAuto: best.wrongAuto, accuracy: best.accuracy, band: [band[0].t, band.at(-1).t] };
}
