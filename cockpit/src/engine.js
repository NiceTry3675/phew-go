// 계산 엔진. 화면과 저장소를 모르는 순수 함수만 둔다 (백엔드로 옮기기 쉽게).
// 받을 사람 배정은 제약이 있는 최적화 문제로 푼다. 관련도는 업무 그래프에서 온다 (knowledge.js).
import { people, projects, absences } from './data.js';
import { relateAll } from './knowledge.js';

export const SEARCH_MAX = 200000; // 배정을 이만큼 견주면 멈춘다 (기본 시나리오는 448가지)
export const LOAD_LIMIT = 100; // 받는 사람의 가용 시간을 넘기지 않는다
// 대안 셋. 같은 카드와 같은 조건에서 무엇을 먼저 보느냐만 다르다.
// 자동화 우선은 초안을 맡길 수 있는 카드(draft 가 적힌 카드)를 에이전트가 먼저 쓰고 사람은 확인만 한다고 보고 시간을 센다.
export const OBJECTIVES = [
  { id: 'fit', name: '업무 연속성 우선', hint: '그 일을 가장 잘 아는 사람에게' },
  { id: 'even', name: '부담 균형 우선', hint: '한 사람에게 몰리지 않게' },
  { id: 'auto', name: '자동화 우선', hint: '에이전트가 초안을 쓰고 사람은 확인만' },
];
// PM이 먼저 볼 것. 대안 셋을 이 순서로 견줘 하나를 추천한다.
export const PRIORITIES = [
  { id: 'keep', name: '기한과 연속성', hint: '급한 일이 낯선 사람에게 가지 않게' },
  { id: 'even', name: '부담 균형', hint: '가장 바쁜 사람의 부담을 낮게' },
  { id: 'auto', name: '사람 손 줄이기', hint: '에이전트가 맡는 일을 많게' },
];
// 인력 변동의 길이. 단기(휴가, 출장, 병가, 교육)는 돌아오는 날이 있고, 장기(이동, 퇴사)는 돌아오지 않는다.
export const isLong = (a) => a?.term === 'long';
export const spanText = (a) => (isLong(a) ? `${fmtDay(a.start)}부터` : `${fmtDay(a.start)}부터 ${fmtDay(a.end)}까지`);
export const backText = (a) => (isLong(a) ? '돌아오지 않아요' : `${fmtDay(a.back)}에 돌아와요`);
export const SPECIAL = {
  agent: { name: 'Phew 에이전트', sub: '배운 스킬을 실행해요' },
  pre: { name: '출발 전에 끝내기', sub: '자리를 비우기 전에 끝내요' },
  end: { name: '종료', sub: '더 하지 않아요' },
  keep: { name: '보관', sub: '쉬게 두고 이력과 스킬은 남겨요' },
};

// ---------------------------------------------------------------- 날짜와 조사
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const d = (iso) => new Date(String(iso ?? '').slice(0, 10) + 'T00:00:00');
const isDay = (x) => !Number.isNaN(x.getTime());
const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
export const fmtDay = (v) => { const x = d(v); return `${x.getMonth() + 1}월 ${x.getDate()}일(${DOW[x.getDay()]})`; };
export const fmtShort = (v) => { const x = d(v); return `${x.getMonth() + 1}월 ${x.getDate()}일`; };
export function bizDays(from, to) {
  const a = d(from), b = d(to); let n = 0; const step = a <= b ? 1 : -1;
  if (!isDay(a) || !isDay(b)) return 0; // 날짜가 아닌 값이 오면 세지 않는다 (그대로 두면 끝나지 않는다)
  for (const x = new Date(a); x.getTime() !== b.getTime();) { x.setDate(x.getDate() + step); if (x.getDay() % 6) n += step; }
  return n;
}
export function addBiz(from, n) { const x = d(from); if (!isDay(x)) return String(from ?? ''); while (n > 0) { x.setDate(x.getDate() + 1); if (x.getDay() % 6) n--; } return iso(x); }
// 조사 고르기: pp('나누기', '을/를') 는 '를'
export function pp(word, pair) {
  const [a, b] = pair.split('/'), ch = String(word).trim().slice(-1), code = ch.charCodeAt(0), ro = pair.startsWith('으로');
  let has = false;
  if (code >= 0xac00 && code <= 0xd7a3) { const j = (code - 0xac00) % 28; has = j !== 0 && !(ro && j === 8); }
  else if (/\d/.test(ch)) has = ro ? /[036]/.test(ch) : /[013678]/.test(ch);
  else has = /[lmnr]/i.test(ch);
  return has ? a : b;
}
export const nameOf = (id) => SPECIAL[id]?.name || (people[id] ? `${people[id].name}${people[id].title ? ' ' + people[id].title : ''}` : id);

// ---------------------------------------------------------------- 계산 맥락
// ab: 부재 원형, live: {cards, conditions, today, wishes}
export function buildCtx(ab, live) {
  const cand = Object.fromEntries(Object.entries(ab.candidates).map(([k, v]) => [k, { ...v }]));
  const due = {};
  for (const c of live.conditions || []) {
    if (c.type === 'due') due[c.card] = c.to;
    if (c.type === 'capacity' && cand[c.person]) { cand[c.person].cap += c.cap || 0; cand[c.person].base += c.base || 0; }
  }
  const wishes = [...(ab.wishes || []), ...(live.wishes || [])], ids = Object.keys(cand);
  const rel = relateAll(live.cards, ids, ab.owner, wishes);
  const cards = live.cards.map((c) => ({ ...c, _due: due[c.id] || c.due?.v || '', _rel: rel[c.id] }));
  // 후보가 같은 때 자리를 비우는 기간 (다른 인력 변동). 그날 없는 사람에게 카드를 주지 않으려고 본다
  const away = Object.fromEntries(ids.map((id) => [id, absences.filter((x) => x.owner === id && x.id !== ab.id).map((x) => ({ start: x.start, end: x.end, kind: x.kind }))]));
  return { ab, today: live.today, cards, cand, primary: ab.primary, wishes, preBudget: ab.preBudget ?? 4, away };
}

// ---------------------------------------------------------------- 카드 한 장
export const slackOf = (card, ctx) => (card._due ? bizDays(ctx.today, card._due) : null);
const slackTerm = (s) => (s == null ? 0 : s <= 1 ? 0.7 : s === 2 ? 0.25 : s === 3 ? 0.18 : s === 4 ? 0.08 : 0);
// 얼마나 깨지기 쉬운 일인가: 기한이 가깝고, 외부 고객이고, 승인이 걸려 있을수록 크다
export const fragility = (card, ctx) => 0.1 + 0.1 * (card.external ? 1 : 0) + 0.12 * (card.approval === 'pending' ? 1 : 0) + slackTerm(slackOf(card, ctx));

export function importance(card, ctx) {
  const s = slackOf(card, ctx); const f = []; let p = 0;
  const add = (n, t) => { p += n; f.push(t); };
  if (s != null && s <= 1) add(3, `기한까지 ${Math.max(s, 0)}일`); else if (s != null && s <= 3) add(2, `기한까지 ${s}일`); else if (s != null && s <= 5) add(1, `기한까지 ${s}일`);
  const key = projects.find((x) => x.id === card.project)?.events.find((e) => e.key && e.day === card._due);
  if (key) add(2, `프로젝트의 핵심 일정(${key.label})과 같은 날`);
  if (card.dependsOn?.length) add(1, '같은 날 두 곳에 필요한 사람이 걸려 있음');
  if (card.tags?.includes('계약 조건')) add(2, '계약 조건');
  if (card.tags?.includes('고객 오픈 선행')) add(2, '고객 오픈의 선행 조건');
  if (card.tags?.includes('경영진 보고')) add(2, '경영진 보고에 쓰임');
  if (card.external) add(1, '외부 고객');
  if (card.approval === 'pending') add(1, '승인 대기 중');
  if (card.tags?.includes('상시 응대')) add(1, '끊기면 안 되는 응대');
  if (card.tags?.includes('판단 필요')) add(1, '판단이 필요함');
  return { level: p >= 4 ? 'high' : p >= 2 ? 'mid' : 'low', label: p >= 4 ? '높음' : p >= 2 ? '보통' : '낮음', factors: f, points: p };
}

// 핵심 변수: 카드에서 감싸 둔 값 가운데 계산에 쓰이는 것
export function variables(card, ctx) {
  const out = [], s = slackOf(card, ctx);
  if (card._due) out.push({ key: 'due', name: '기한', type: 'date', value: fmtDay(card._due), note: s != null ? `영업일로 ${Math.max(s, 0)}일` : '', used: ['중요도', '미리 끝낼지 판단'], src: card.due?.src || [] });
  if (card.approver?.v) out.push({ key: 'approver', name: '승인', type: 'person', value: card.approver.v, used: ['겹침 감지'], src: card.approver.src || [] });
  out.push({ key: 'hours', name: '남은 작업', type: 'amount', value: `${card.hours}시간`, note: '추정', used: ['받는 사람의 여력'], src: [] });
  for (const m of new Set(`${card.summary} ${card.next?.v || ''}`.match(/[가-힣]+ ?\d+(?:\.\d+)?\s?(?:%|개)/g) || [])) out.push({ key: `cond:${m}`, name: '조건', type: 'amount', value: m, used: ['판단 기준'], src: card.next?.src || [] });
  if (card.external) out.push({ key: 'ext', name: '상대', type: 'person', value: '외부 고객', used: ['보내기 전 확인'], src: [] });
  return out;
}

export function filled(card, key) {
  if (key === 'why') return !!card.why;
  if (key === 'files') return card.files.length > 0 && !card.files.some((x) => (x.local && !x.kept) || !x.where);
  return !!card[key]?.v;
}
export function readiness(card) {
  const missing = card.required.filter((k) => !filled(card, k)), total = card.required.length;
  return { total, done: total - missing.length, missing, pct: Math.round(((total - missing.length) / total) * 100) };
}
export const FIELD = { due: '기한', next: '다음 행동', done: '완료 조건', approver: '승인하는 사람', files: '파일 위치', rule: '판단 기준', why: '이유' };
// 육하원칙: 카드 앞면의 여섯 칸. 항목마다 어느 칸을 채우는지 정해 둔다.
const W = { done: '무엇을', why: '왜', due: '언제', approver: '누가', files: '어디서', next: '어떻게', rule: '어떻게' };
export function sixW(card) {
  const need = (k) => card.required.includes(k), has = (k) => !need(k) || filled(card, k);
  return [
    { key: 'what', label: '무엇을', ok: has('done') },
    { key: 'why', label: '왜', ok: !!card.why },
    { key: 'when', label: '언제', ok: has('due') && !(card.conflicts || []).some((c) => !c.resolved) },
    { key: 'who', label: '누가', ok: has('approver') },
    { key: 'where', label: '어디서', ok: has('files') && !card.files.some((x) => (x.local && !x.kept) || !x.where) },
    { key: 'how', label: '어떻게', ok: has('next') && has('rule') && !(card.faq || []).some((x) => !x.a) },
  ];
}

// 질문: 빈 필수 항목, 자료 사이 모순, 받을 사람이 물을 질문에서 만든다
export function questions(card) {
  const out = [];
  const q = (type, field, o) => out.push({ id: `${card.id}:${type}:${field}`, card: card.id, type, field, src: [], options: [], w: W[o.target || field] || (type === 'faq' ? '어떻게' : '어디서'), ...o });
  for (const c of card.conflicts || []) {
    if (c.resolved) continue;
    q('conflict', c.id, { text: `${c.label}${pp(c.label, '이/가')} 자료마다 달라요. 어느 쪽이 맞나요?`, why: `${fmtShort(c.a.v)}이라는 자료와 ${fmtShort(c.b.v)}이라는 자료가 있어요.`, src: [c.a.src, c.b.src],
      options: [{ v: c.b.v, label: `${fmtDay(c.b.v)}이 맞아요` }, { v: c.a.v, label: `${fmtDay(c.a.v)}이 맞아요` }], target: c.field });
  }
  const local = card.files.find((x) => x.local && !x.kept);
  if (local) {
    const to = card.files.find((x) => !x.local)?.where || '공유 드라이브/프로젝트 폴더';
    q('move', 'files', { text: `${local.name} 파일이 내 PC에만 있어요. 공유 위치로 옮겨 둘까요?`, why: '자리를 비운 동안에는 내 PC를 열 수 없어요.', src: local.src || [],
      options: [{ v: 'move', label: `${to}로 옮길게요` }, { v: 'keep', label: '옮기지 않을게요' }], to });
  } else if (card.required.includes('files') && !card.files.length) {
    q('missing', 'files', { text: `‘${card.title}’에 쓰는 문서는 어디에 있나요?`, why: '자료에서 위치를 찾지 못했어요.', options: (card.fileHints || []).map((v) => ({ v, label: v })), free: '위치를 직접 적기' });
  }
  const lost = card.files.find((x) => !x.where);
  if (lost) q('where', `file:${lost.name}`, { text: `${lost.name} 파일은 어디에 있나요?`, why: '자료에 이름만 있고 위치가 없어요.', src: lost.src || [], options: (card.fileHints || []).map((v) => ({ v, label: v })), free: '위치를 직접 적기' });
  const ask = {
    approver: [`‘${card.title}’에서 승인은 누가 하나요?`, '자료에 승인하는 사람이 없어요.'],
    due: [`‘${card.title}’의 기한은 언제인가요?`, '기한이 있어야 중요도를 알 수 있어요.'],
    next: [`‘${card.title}’에서 다음에 할 일은 무엇인가요?`, '받는 사람이 첫날 무엇부터 할지 알아야 해요.'],
    done: [`‘${card.title}’${pp(card.title, '은/는')} 어떻게 되면 끝난 건가요?`, '끝나는 조건이 있어야 손을 뗄 수 있어요.'],
    why: [`‘${card.title}’${pp(card.title, '이/가')} 늦어지면 어떤 일이 생기나요?`, '받는 사람이 얼마나 급한 일인지 알아야 해요.'],
  };
  for (const k of card.required) {
    if (!ask[k] || filled(card, k) || (card.conflicts || []).some((c) => !c.resolved && c.field === k)) continue; // 모순이 걸린 칸은 모순 질문으로 묻는다
    const opts = (card[`${k}Hints`] || []).map((x) => (people[x] ? nameOf(x) : x)).map((v) => ({ v, label: v }));
    q('missing', k, { text: ask[k][0], why: ask[k][1], options: opts, free: k === 'due' ? '날짜 적기 (예: 12/3)' : '직접 적기', src: card.next?.src || [] });
  }
  for (const fq of card.faq || []) {
    if (fq.a) continue;
    // ask 가 있으면 자료에서 찾은 사실을 들어 그대로 묻는다 (예: 깃 기록의 변경을 보고 까닭을 묻는다). lead 는 먼저 물을 순서다.
    q('faq', fq.id, { text: fq.ask || (fq.asker ? `${nameOf(fq.asker)}${pp(nameOf(fq.asker), '이/가')} “${fq.q}”라고 물으면 어떻게 할까요?` : `“${fq.q}”라는 질문이 오면 어떻게 답할까요?`), why: fq.note || '받을 사람이 물을 질문이에요.', src: fq.src || [],
      options: (fq.options || []).map((v) => ({ v, label: v })), free: '직접 적기', asker: fq.asker, target: fq.field || 'next', model: !!fq.model, lead: fq.lead || 0, skill: fq.type || '' });
  }
  if (card.required.includes('rule') && !filled(card, 'rule') && !(card.faq || []).some((x) => x.field === 'rule' && !x.a)) {
    q('missing', 'rule', { text: `‘${card.title}’에서 받는 사람이 따를 판단 기준은 무엇인가요?`, why: '기준이 없으면 요청마다 나에게 물어야 해요.', free: '직접 적기' });
  }
  return out;
}
export function applyAnswer(card, q, value) {
  const c = structuredClone(card); const me = (v, src = []) => ({ v, src, by: 'me' });
  if (q.type === 'conflict') {
    const cf = c.conflicts.find((x) => x.id === q.field); cf.resolved = true;
    c[cf.field] = me(value, [value === cf.a.v ? cf.a.src : cf.b.src]);
  } else if (q.type === 'move') {
    const file = c.files.find((x) => x.local && !x.kept);
    if (value === 'move') { file.local = false; file.where = q.to; file.moved = true; } else { file.kept = true; c.cautions.push(`${file.name} 파일은 내 PC에만 있어요. 자리를 비운 동안에는 열 수 없어요.`); }
  } else if (q.type === 'where') {
    const file = c.files.find((x) => !x.where); file.where = value; file.by = 'me';
  } else if (q.type === 'faq') {
    const fq = c.faq.find((x) => x.id === q.field); fq.a = value;
    if (fq.field) c[fq.field] = me(value); else c.cautions.push(`“${fq.q}”라고 물으면: ${value}`);
  } else if (q.field === 'files') {
    c.files.push({ name: `${c.title.replace(/하기$|기$/, '')} 문서`, where: value, src: [], by: 'me' });
  } else if (q.field === 'why') {
    c.why = value;
  } else {
    if (q.field === 'due') { const day = parseDay(value); if (day) c.due = me(day); } else c[q.field] = me(value);
  }
  return c;
}
// 글에서 날짜를 찾는다. '12월 3일'과 '12/3'만 날짜로 본다. '4.2' 같은 판 번호, '0.5%' 같은 수치, '2/3 정도' 같은 분수는 날짜가 아니다.
export function parseDay(text) {
  const t = String(text);
  if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(t)) return t;
  const m = t.match(/([0-9]{1,2}) ?월 ?([0-9]{1,2})/) || t.match(/(?<![0-9.])([0-9]{1,2})[/]([0-9]{1,2})(?![0-9%]|\.[0-9])(?!\s*(?:정도|쯤|가량|만큼|지점|분량|수준|이상|이하|가까이))/);
  if (!m) return '';
  const mo = Number(m[1]), d = Number(m[2]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return '';
  return `${mo === 1 ? 2027 : 2026}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// ---------------------------------------------------------------- 받을 사람 배정 (제약이 있는 최적화)
// 결정 변수: 카드마다 받는 쪽 하나. 제약: 받는 사람의 가용 시간, 출발 전에 쓸 수 있는 시간, 스킬이 있는 카드만 에이전트.
// 목적: 관련도 합을 최대로(관련도 우선) 또는 가장 바쁜 사람의 부하를 최소로(고르게 나누기). 크기가 작아 전수 탐색으로 최적해를 구한다.
const needOf = (c) => (c.kind === 'coord' ? '내부 일정 결정' : c.external ? '외부 발송 확인' : null);
// 받을 사람이 그 카드를 맡아야 하는 때에 자리를 비우는가. 기한이 있는 카드는 기한 날에, 기한이 없는 카드는 넘기는 사람이 비우는 동안 하루라도 겹치면 그렇다.
// 돌아오지 않는 변동(퇴사, 이동)은 기간이 길어서 기한 날만 본다.
export const awayFor = (id, c, ctx) => (ctx.away?.[id] || []).find((w) => (c._due ? w.start <= c._due && c._due <= w.end : !isLong(ctx.ab) && w.start <= ctx.ab.end && ctx.ab.start <= w.end)) || null;
function optionsFor(c, ctx) {
  if (c.skill) return ['agent'];
  const o = Object.keys(ctx.cand).filter((id) => !awayFor(id, c, ctx)); // 그때 자리에 없는 사람은 후보에서 뺀다
  if (c.early && c.hours <= ctx.preBudget) o.push('pre'); // 떠나기 전에 미리 끝낼 수 있는 일만
  return o;
}
export function valueOf(c, r, ctx) {
  if (r === 'agent') return 1;
  const s = slackOf(c, ctx), urgent = s != null && s <= 1;
  if (r === 'pre') return Math.min(1, 0.3 + 0.6 * fragility(c, ctx));
  const p = ctx.cand[r], need = needOf(c);
  // 기한이 하루 안이면 받는 사람이 맥락을 익힐 시간이 없다
  return Math.max(0, c._rel[r].v * (urgent ? 0.6 : 1) - (need && !(p.can || []).includes(need) ? 0.3 : 0));
}
// 카드가 받는 사람에게 얹는 시간. 자동화 우선에서는 초안을 맡길 수 있는 카드의 확인 시간만 센다 (카드에 적어 둔 추정값).
export const drafted = (c, objective) => objective === 'auto' && c.draft != null && !c.skill;
export const hoursOf = (c, objective) => (drafted(c, objective) ? c.draft : c.hours);
export function loads(routes, ctx, objective = ctx.objective) {
  const out = {};
  for (const [id, p] of Object.entries(ctx.cand)) {
    const add = ctx.cards.filter((c) => routes[c.id] === id).reduce((a, c) => a + hoursOf(c, objective), 0);
    out[id] = { base: p.base, add, cap: p.cap, hours: p.base + add, pct: p.cap > 0 ? Math.round(((p.base + add) / p.cap) * 100) : 999 }; // 가용 시간이 없으면 넘친 것으로 본다
  }
  return out;
}
export function assign(ctx, objective = 'fit', limit = LOAD_LIMIT) {
  const cards = ctx.cards, ids = Object.keys(ctx.cand), opts = cards.map((c) => optionsFor(c, ctx));
  const hours = Object.fromEntries(ids.map((id) => [id, ctx.cand[id].base])), cur = {};
  let pre = 0, best = null, searched = 0;
  const better = (k) => !best || k[0] > best.key[0] + 1e-9 || (Math.abs(k[0] - best.key[0]) < 1e-9 && k[1] > best.key[1] + 1e-9);
  (function go(i, total) {
    if (searched >= SEARCH_MAX) return; // 카드가 많아져도 화면이 멈추지 않게 한다. 이때는 그때까지 본 것 가운데 고른다
    if (i === cards.length) {
      searched++;
      const max = Math.max(...ids.map((id) => hours[id] / ctx.cand[id].cap));
      const key = objective === 'even' ? [-max, total] : [total, -max]; // 자동화 우선은 줄어든 시간으로 연속성을 가장 크게
      if (better(key)) best = { key, routes: { ...cur }, total };
      return;
    }
    const c = cards[i];
    for (const r of opts[i]) {
      if (ctx.cand[r]) { const h = hoursOf(c, objective); if (!(ctx.cand[r].cap > 0) || ((hours[r] + h) / ctx.cand[r].cap) * 100 > limit) continue; hours[r] += h; cur[c.id] = r; go(i + 1, total + valueOf(c, r, ctx)); hours[r] -= h; }
      else if (r === 'pre') { if (pre + c.hours > ctx.preBudget) continue; pre += c.hours; cur[c.id] = r; go(i + 1, total + valueOf(c, r, ctx)); pre -= c.hours; }
      else { cur[c.id] = r; go(i + 1, total + valueOf(c, r, ctx)); }
    }
  })(0, 0);
  // 가용 시간 안에서 나눌 수 없으면 한도를 20%씩 풀어 다시 찾는다. relaxed 는 실제로 답을 찾은 한도다 (여러 번 풀었으면 마지막 값).
  if (!best) { if (limit >= 200) return { routes: {}, total: 0, searched, infeasible: true, objective }; const r = assign(ctx, objective, limit + 20); return { ...r, relaxed: r.relaxed || limit + 20 }; }
  return { routes: best.routes, total: Math.round(best.total * 100) / 100, searched, objective, loads: loads(best.routes, ctx, objective), ...(searched >= SEARCH_MAX ? { partial: true } : {}) };
}

// 대안 한 벌의 사실. 모두 세어서 나온 값이다.
// placed: 필수 조건 안에서 받는 쪽이 정해진 카드, high: 그 일을 잘 아는 사람에게 간 카드, busiest: 가장 큰 부담,
// strange: 기한이 평일 이틀 안인데 그 일을 잘 모르는 사람에게 간 카드, agent 와 drafts: 에이전트가 실행하는 카드와 초안을 쓰는 카드, unauth: 필요한 권한이 없는 사람에게 간 카드.
export function altFacts(ctx, objective) {
  const c = { ...ctx, objective }, a = assign(c, objective), routes = a.routes || {}, L = a.infeasible ? {} : loads(routes, c, objective);
  const toPeople = c.cards.filter((x) => c.cand[routes[x.id]]), over = new Set(Object.keys(L).filter((id) => L[id].pct > LOAD_LIMIT));
  const busiest = Object.entries(L).sort((p, q) => q[1].pct - p[1].pct || q[1].add - p[1].add)[0];
  const strange = toPeople.filter((x) => { const s = slackOf(x, c); return s != null && s <= 2 && x._rel[routes[x.id]].v < 0.7; });
  const unauth = toPeople.filter((x) => { const need = needOf(x); return need && !(c.cand[routes[x.id]].can || []).includes(need); });
  return { id: objective, routes, loads: L, searched: a.searched || 0, score: a.total || 0, infeasible: !!a.infeasible, relaxed: a.relaxed || 0, total: c.cards.length,
    placed: a.infeasible ? 0 : c.cards.filter((x) => routes[x.id] && !over.has(routes[x.id])).length, people: toPeople.length, high: toPeople.filter((x) => x._rel[routes[x.id]].v >= 0.7).length,
    busiest: busiest ? { id: busiest[0], ...busiest[1] } : null, strange: strange.map((x) => x.id), unauth: unauth.map((x) => x.id),
    agent: c.cards.filter((x) => routes[x.id] === 'agent').length, drafts: toPeople.filter((x) => drafted(x, objective)).length, pre: c.cards.filter((x) => routes[x.id] === 'pre').length };
}
// 견주는 기준. 값이 클수록 좋게 맞춰 둔다. 먼저 볼 것마다 기준의 순서가 다르다.
const METRIC = { strange: (f) => -f.strange.length, high: (f) => f.high, score: (f) => f.score, load: (f) => -(f.busiest?.pct ?? 0), agent: (f) => f.agent + f.drafts };
const ORDER = { keep: ['strange', 'high', 'score', 'load'], even: ['load', 'strange', 'high', 'score'], auto: ['agent', 'load', 'strange', 'high'] };
const broken = (f) => (f.infeasible ? 4 : 0) + (f.relaxed ? 2 : 0) + (f.unauth.length ? 1 : 0); // 필수 조건(가용 시간, 권한)을 지키지 못한 정도
// 대안 셋을 견줘 하나를 추천한다. 필수 조건을 지킨 대안이 먼저고, 그 안에서는 먼저 볼 것의 순서대로 견준다. 끝까지 같으면 앞에 놓인 대안이다.
// why: 추천한 대안이 둘째와 처음으로 갈린 기준 (화면이 그 기준의 센 값으로 까닭을 적는다). best 마다: 줄마다 가장 좋은 값을 가진 대안들.
export function compare(ctx, priority = 'keep') {
  const order = ORDER[priority] || ORDER.keep, alts = OBJECTIVES.map((o, i) => ({ ...o, i, ...altFacts(ctx, o.id) }));
  const rank = [...alts].sort((a, b) => broken(a) - broken(b) || order.reduce((d, k) => d || METRIC[k](b) - METRIC[k](a), 0) || a.i - b.i);
  // 배정도 에이전트가 맡는 일도 앞의 대안과 같으면 같은 대안이다 (초안을 맡길 카드가 없으면 자동화 우선은 연속성 우선과 같다)
  const face = (a) => JSON.stringify([a.routes, a.drafts, a.infeasible]);
  for (const a of alts) a.sameAs = alts.find((b) => b.i < a.i && face(b) === face(a))?.id || null;
  const first = rank[0], other = rank.find((a) => a !== first && face(a) !== face(first)) || null;
  const why = !other ? 'same' : broken(first) !== broken(other) ? 'rule' : order.find((k) => METRIC[k](first) !== METRIC[k](other)) || 'same';
  const top = (k) => { const m = Math.max(...alts.map((a) => METRIC[k](a))); return alts.filter((a) => METRIC[k](a) === m && alts.some((b) => METRIC[k](b) !== m)).map((a) => a.id); };
  return { alts, best: first.id, priority: ORDER[priority] ? priority : 'keep', order, why, other: other?.id || null, tops: { strange: top('strange'), high: top('high'), load: top('load'), agent: top('agent') } };
}

// 카드 한 장의 받을 사람 후보: 관련도, 받은 뒤의 여력, 필요한 권한
export function candidatesFor(card, ctx, routes) {
  const L = loads({ ...routes, [card.id]: null }, ctx), out = [];
  for (const [id, p] of Object.entries(ctx.cand)) {
    const h = hoursOf(card, ctx.objective), after = Math.round(((L[id].hours + h) / p.cap) * 100), need = needOf(card), auth = !need || (p.can || []).includes(need);
    const gone = awayFor(id, card, ctx); // 그때 자리를 비우는 사람은 맨 아래에 놓고 까닭을 적는다
    out.push({ id, value: gone ? -1 : valueOf(card, id, ctx), rel: Math.round(card._rel[id].v * 100), after, hours: `${L[id].hours + h}/${p.cap}시간`, over: after > LOAD_LIMIT, auth, need, away: !!gone, why: gone ? `${gone.kind}, ${fmtShort(gone.start)}부터 ${fmtShort(gone.end)}까지 자리를 비워요` : card._rel[id].why });
  }
  if (card.skill) out.push({ id: 'agent', value: 1, why: `가르친 스킬 ‘${card.skill.name}’, 예행연습 ${card.skill.rehearsal}` });
  if (card.early && card.hours <= ctx.preBudget) out.push({ id: 'pre', value: valueOf(card, 'pre', ctx), why: `출발 전에 ${card.hours}시간 더 일해요` });
  out.sort((a, b) => b.value - a.value);
  return { list: out, unavailable: (ctx.ab.unavailable || []).map((u) => ({ ...u, name: nameOf(u.id) })) };
}
export const relLabel = (v) => (v >= 70 ? '높음' : v >= 40 ? '보통' : '낮음');
// 배치 한 벌의 사실: 관련도가 높은 사람에게 간 카드 수, 가장 바쁜 사람, 가용 시간을 넘긴 사람이 있는지
export function planFacts(routes, ctx) {
  const L = loads(routes, ctx), toPeople = ctx.cards.filter((c) => ctx.cand[routes[c.id]]);
  const busiest = Object.entries(L).sort((a, b) => b[1].pct - a[1].pct)[0];
  return { people: toPeople.length, high: toPeople.filter((c) => c._rel[routes[c.id]].v >= 0.7).length,
    busiest: busiest ? { id: busiest[0], ...busiest[1] } : null, over: Object.values(L).some((x) => x.pct > LOAD_LIMIT) };
}

// ---------------------------------------------------------------- 진행 단계와 지연
export const STEPS = [
  { id: 'collect', label: '자료 넣기' }, { id: 'cards', label: '카드 확인' }, { id: 'interview', label: '질문 답하기' },
  { id: 'route', label: '받을 사람 정하기' }, { id: 'accept', label: '수락 기다리기' },
];
export function progress(live) {
  const open = live.cards.reduce((a, c) => a + questions(c).length, 0);
  const done = [!!live.collected, live.collected && live.cards.length > 0, live.collected && live.cards.length > 0 && open === 0, !!live.confirmed,
    !!live.confirmed && live.cards.every((c) => ['accepted', 'approved', 'auto', 'mine', 'ended', 'kept'].includes(live.handoff?.[c.id]?.state))];
  let at = done.findIndex((x) => !x); if (at < 0) at = STEPS.length;
  const total = live.cards.reduce((a, c) => a + readiness(c).total, 0), ok = live.cards.reduce((a, c) => a + readiness(c).done, 0);
  return { done, at, open, ready: total ? Math.round((ok / total) * 100) : 0, finished: at >= STEPS.length };
}
// 출발까지 남은 영업일에 비해 단계가 늦거나, 이틀 넘게 멈춰 있으면 표시한다
export function delay(ab, live, today) {
  const p = progress(live); if (p.finished) return null;
  const left = bizDays(today, ab.start); if (left < 0) return null;
  const expect = left <= 1 ? 4 : left <= 3 ? 3 : left <= 5 ? 2 : 0;
  const idle = live.lastActive ? bizDays(live.lastActive, today) : 0, late = p.at < expect, stalled = idle >= 2;
  if (!late && !stalled) return null;
  return { late, stalled, idle, left, step: STEPS[p.at].label,
    text: [late && `${isLong(ab) ? '떠나기' : '출발'} ${left}일 전인데 ${STEPS[p.at].label}${pp(STEPS[p.at].label, '이/가')} 남았어요`, stalled && `${idle}일째 멈춰 있어요`].filter(Boolean).join(', ') };
}
export function prepStatus(live) {
  const p = progress(live);
  if (p.finished) return { main: '넘길 준비 끝', sub: '' };
  if (!live.collected) return { main: '넘길 준비 전', sub: '카드 확인 전' };
  return { main: '넘길 준비 중', sub: p.at <= 2 ? '인수인계 작성 중' : p.at === 3 ? '받을 사람 정하는 중' : '수락 기다리는 중' };
}
