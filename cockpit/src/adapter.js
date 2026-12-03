// AI와 백엔드를 부르는 한 곳. 화면은 여기 있는 함수만 쓴다.
// 같은 주소의 /api 에 모델 프록시가 있으면(serve.py 가 키를 갖고 있을 때) 모델을 부르고, 없거나 실패하면 규칙 기반 대역이 답한다.
// API 키는 서버에만 있다. 브라우저는 키를 받지도 보내지도 않는다.
// 대역은 정해진 표현만 알아듣는다. 못 알아들은 것은 지어내지 않고 unknown 으로 돌려준다.
import { people, projects } from './data.js';
import { nameOf, parseDay, fmtDay } from './engine.js';

export const ai = { mode: 'stand-in', model: '', label: '규칙 기반 대역', calls: 0, last: 0, models: [], effort: 'medium', reasoningMode: 'standard', ready: false, reason: '', off: false };
const listeners = new Set();
export const onAI = (fn) => listeners.add(fn);
const tell = () => { for (const fn of listeners) fn(); };
let signedOut = () => {};
export const onSignedOut = (fn) => { signedOut = fn; };

// 모델 프록시가 켜져 있는지 묻는다. 꺼져 있거나 인터넷이 없으면 대역으로 남는다.
export async function initAI() {
  try {
    const r = await fetch('/api/status', { signal: AbortSignal.timeout(2500) });
    const s = r.ok ? await r.json() : null;
    take(s);
  } catch { take(null); }
  tell();
  return ai.mode === 'remote';
}
// 서버가 알려 준 상태를 옮긴다. 모델이 연결돼 있어도 설정에서 꺼 두면 대역으로 돈다.
function take(s) {
  ai.ready = !!s?.ai; ai.reason = s?.reason || (s ? '' : 'no_server'); ai.model = s?.model || ai.model || '';
  ai.models = Array.isArray(s?.models) && s.models.length ? s.models : ai.model ? [ai.model] : []; ai.effort = s?.effort || ai.effort;
  ai.reasoningMode = s?.reasoning_mode || ai.reasoningMode;
  if (ai.ready && !ai.off) { ai.mode = 'remote'; ai.label = `모델 연결됨 (${ai.model})`; } else { ai.mode = 'stand-in'; ai.label = '규칙 기반 대역'; }
}
// 설정에서 모델을 끄고 켠다 (이 브라우저에서만)
export function useModel(on) { ai.off = !on; take({ ai: ai.ready, model: ai.model, models: ai.models, effort: ai.effort, reason: ai.reason }); tell(); }
// 설정에서 모델과 추론 강도를 바꾼다. 서버가 받아 주면 그 값으로 돈다.
export async function saveAI(change) {
  try {
    const r = await fetch('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(change), signal: AbortSignal.timeout(4000) });
    if (!r.ok) return false;
    const s = await r.json(); ai.model = s.model || ai.model; ai.effort = s.effort || ai.effort; if (Array.isArray(s.models)) ai.models = s.models;
    take({ ai: ai.ready, model: ai.model, models: ai.models, effort: ai.effort, reason: ai.reason }); tell(); return true;
  } catch { return false; }
}
// 모델을 부른다. 실패하면 null 을 돌려주고, 부른 쪽이 대역으로 넘어간다.
async function remote(path, body, ms = 310000) {
  if (ai.mode !== 'remote' && !ai.off) await initAI();
  if (ai.mode !== 'remote') return null;
  try {
    const t0 = performance.now();
    const r = await fetch(`/api${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
    if (r.status === 401) { signedOut(); return null; } // 로그인이 끝났다. 화면이 다시 로그인을 받는다
    if (!r.ok) { ai.reason = `http_${r.status}`; return null; }
    const out = await r.json(); ai.calls++; ai.last = Math.round(performance.now() - t0);
    ai.reason = ''; return out && !out.error ? out : null;
  } catch (e) { ai.reason = e.name === 'TimeoutError' ? 'timeout' : 'network'; return null; }
}
export const chatRemote = (body) => remote('/chat', body);
// 넣는 글은 2만 자까지 읽는다. 넘으면 앞부분만 읽고, 얼마나 잘랐는지 함께 돌려줘 화면이 알리게 한다 (서버도 같은 길이에서 자른다).
export const INPUT_MAX = 20000;
export const clip = (text) => { const t = String(text ?? ''); return { text: t.slice(0, INPUT_MAX), cut: Math.max(0, t.length - INPUT_MAX), total: t.length }; };
// 한 번에 하나만: 진행 중이면 새 요청을 받지 않고(연달아 누르기), 그 사이 무효가 된 요청의 답은 버린다(처음부터 다시, 대상 바꾸기).
// 답을 버리는 것이지 서버의 요청을 멈추는 것은 아니다. 실패하면 잠금을 풀어 다시 할 수 있게 한다.
export function single() {
  let seq = 0, busy = false;
  return { get busy() { return busy; }, cancel() { seq++; busy = false; },
    async run(fn, same = () => true) {
      if (busy) return { skipped: true };
      const my = ++seq; busy = true; let value = null, failed = false;
      try { value = await fn(); } catch { failed = true; }
      if (my !== seq) return { stale: true };
      busy = false; return same() ? { value, failed } : { stale: true };
    } };
}
const findPerson = (t) => Object.keys(people).find((id) => t.includes(people[id].name));
const findProject = (t) => projects.find((p) => p.aliases.some((a) => t.includes(a)));

// ---------------------------------------------------------------- 넣은 자료에서 업무 카드 만들기
// 대역: 프로젝트, 날짜, 사람, 파일 이름, 부탁하는 문장을 규칙으로 찾는다. 찾지 못한 칸은 비워 둔다.
const HEADER = /^(제목|subject|보낸 사람|받는 사람|from|to|날짜|date)\s*[:：]/i;
const SENT = /^(날짜|date|보낸 날짜|보낸 시각|sent)\s*[:：]/i; // 보낸 날을 적은 머리말. 기한이 아니다
// 기한을 가리키는 말 옆의 날짜: '12월 5일(토)까지', '12/3 마감', '기한: 12월 3일', 'by 12/3'
const DAY = /(?:[0-9]{1,2} ?월 ?[0-9]{1,2}일?|(?<![0-9.])[0-9]{1,2}\/[0-9]{1,2}(?![0-9%]))/.source;
const DUE_CUE = new RegExp(`(${DAY})(?:\\s?\\([월화수목금토일]\\))?\\s*(?:까지|전까지|마감|이내)|(?:기한|마감일?|데드라인|due|by|until)\\s*[:：은는이가]?\\s*(${DAY})`, 'i');
const EN_LEAD = /^(please|pls|review|see|check|open|read|send|attached|find|update|the)$/i;
const WHY_HINTS = ['고객과 약속한 일정이에요', '다음 일이 이 일을 기다리고 있어요', '급하지 않아요'];
const DONE_HINTS = ['받았다는 답이 오면 끝나요', '요청한 사람에게 알리면 끝나요'];
// 이름표가 붙은 줄(왜:, 언제:, 조심:, 물으면: 과 답:)과 번호가 붙은 순서는 그 칸으로 바로 옮긴다. 노하우를 적으면 매뉴얼 카드가 된다.
const LABEL = { done: /^(무엇을|끝나는 모습|완료 조건|완료)\s*[:：]\s*/, why: /^(왜|이유)\s*[:：]\s*/, due: /^(언제|기한|마감)\s*[:：]\s*/, approver: /^(누가|승인|승인하는 사람)\s*[:：]\s*/,
  files: /^(어디서|자료|파일|위치)\s*[:：]\s*/, next: /^(어떻게|다음 행동|먼저 할 일|다음)\s*[:：]\s*/, rule: /^(판단 기준|기준|판단)\s*[:：]\s*/, caution: /^(조심|주의|하지 말 것)\s*[:：]\s*/, q: /^(물으면|질문)\s*[:：]\s*/, a: /^(답|이렇게 답해요)\s*[:：]\s*/ };
const STEP = /^(\d{1,2})[.)]\s+/;
function labeled(lines) {
  const out = { steps: [], cautions: [], faq: [], used: new Set() };
  let q = null;
  for (const l of lines) {
    if (STEP.test(l)) { const v = l.replace(STEP, '').trim(); if (v) out.steps.push(v); out.used.add(l); continue; }
    const hit = Object.entries(LABEL).find(([, re]) => re.test(l)); if (!hit) continue;
    const [k, re] = hit, v = l.replace(re, '').trim(); out.used.add(l); if (!v) continue;
    if (k === 'caution') out.cautions.push(v); else if (k === 'q') q = v; else if (k === 'a') { if (q) { out.faq.push({ q, a: v }); q = null; } } else out[k] = v;
  }
  return out;
}
export function extractInput(input) {
  const text = input.text || '', base = input.name.replace(/\.[a-z0-9]+$/i, ''), hay = `${input.name}\n${text}`;
  const lines = text.split(/\n/).map((s) => s.trim()).filter(Boolean), L = labeled(lines);
  const head = lines.find((l) => /^(제목|subject)\s*[:：]/i.test(l)) || (input.kind === 'file' ? base : lines[0]) || base;
  const subject = head.replace(HEADER, '').replace(/^\s*((re|fw|fwd)\s*[:：]\s*)+/i, '').trim().slice(0, 36);
  const body = lines.filter((l) => l !== head && !HEADER.test(l) && !L.used.has(l));
  // 기한: 이름표(언제:)가 있으면 그것. 없으면 '까지, 마감, 기한' 옆의 날짜가 먼저고, 그것도 없으면 본문의 첫 날짜다. 머리말의 보낸 날짜는 세지 않는다
  const dated = lines.filter((l) => !SENT.test(l)), cue = dated.map((l) => l.match(DUE_CUE)).find(Boolean);
  const due = parseDay(L.due || (cue ? cue[1] || cue[2] : dated.join('\n'))), ask = L.next || body.find((l) => /(부탁|해\s*주세요|바랍니다|주시면|필요|확인|까지)/.test(l)) || '';
  const mine = (v) => ({ v: v.slice(0, 120), src: [input.id], by: 'me' }), listed = (L.files || '').split(/[,，]/).map((s) => s.trim()).filter(Boolean);
  // 사람: 이름 석 자, 또는 이름 두 자에 님을 붙여 부른 것 (하린 님)
  const persons = Object.keys(people).filter((id) => { const n = people[id].name; return text.includes(n) || (/^[가-힣]{3}$/.test(n) && new RegExp(`(^|[^가-힣])${n.slice(1)}\\s?님`).test(text)); });
  // 파일 이름 앞에 딸려 온 말(‘파일은’, ‘첨부한’)은 뗀다
  const trim = (f) => { const w = f.split(' '); while (w.length > 1 && (/^(파일|문서|첨부|자료)/.test(w[0]) || EN_LEAD.test(w[0]) || (w[0].length >= 3 && /(은|는|이|가|을|를|와|과|도|에|의|로|한|된)$/.test(w[0])))) w.shift(); return w.join(' '); };
  const seen = [...new Set([...(text.match(/(?:[0-9]+(?:\.[0-9]+)+ )?(?:[\w가-힣]+ ){0,3}[\w가-힣]+\.(?:xlsx|docx|pdf|pptx|csv|hwp)/g) || []).map(trim), ...listed])].filter((f) => f !== input.name);
  const named = seen.filter((f) => !seen.some((g) => g !== f && g.endsWith(f))); // 온전한 이름이 있으면 그 꼬리만 걸린 것은 버린다
  const marks = [...new Set([...(text.match(/\d{1,2}월\s?\d{1,2}일(?:\([월화수목금토일]\))?|\d{1,2}\/\d{1,2}/g) || []), ...persons.map((id) => people[id].name), ...named])].slice(0, 6);
  const project = findProject(hay) || projects.find((p) => p.id === 'CM'), blank = () => ({ v: '', src: [], by: 'ai' });
  return {
    marks, project: project.id, due, persons, named, by: 'rule',
    card: {
      id: `in_${input.id}`, project: project.id, kind: due ? 'deadline' : 'inbox', from: ['me'], inputs: [input.id], added: true, short: subject.slice(0, 8),
      title: /기$/.test(subject) ? subject : `${subject} 챙기기`, summary: (body.slice(0, 2).join(' ') || L.steps[0] || L.done || `${input.name} 파일을 넣었어요.`).slice(0, 120), why: (L.why || '').slice(0, 120),
      due: due ? { v: due, src: [input.id], by: L.due ? 'me' : 'ai' } : blank(), next: ask ? { v: ask.slice(0, 80), src: [input.id], by: L.next ? 'me' : 'ai' } : L.steps[0] ? mine(L.steps[0]) : blank(),
      done: L.done ? mine(L.done) : blank(), approver: L.approver ? mine(L.approver) : blank(), ...(L.rule ? { rule: mine(L.rule) } : {}),
      files: [...(input.kind === 'file' ? [{ name: input.name, where: '방금 올린 파일', src: [input.id] }] : []), ...named.map((f) => ({ name: f, where: '', src: [input.id] }))],
      systems: [], contacts: persons.map((id) => ({ id, role: '자료에 나온 사람', src: [input.id] })), steps: L.steps.slice(0, 12), cautions: L.cautions.slice(0, 6),
      faq: L.faq.slice(0, 6).map((x, i) => ({ id: `u${i + 1}`, asker: null, q: x.q, a: x.a, src: [input.id], found: true })), fileHints: [project.folder],
      approverHints: [...new Set([project.delegate, ...persons.filter((id) => !people[id].external)].filter(Boolean))], whyHints: WHY_HINTS, doneHints: DONE_HINTS,
      required: ['why', ...(due ? ['due'] : []), 'next', 'done', 'approver', ...(named.length ? ['files'] : []), ...(L.rule ? ['rule'] : [])], hours: 2, external: persons.some((id) => people[id].external), approval: 'none',
      tags: L.steps.length || L.faq.length || L.cautions.length ? ['노하우'] : [],
    },
  };
}
// 모델이 읽은 결과로 카드를 만든다. 모델이 인용한 구절이 원문에 그대로 있을 때만 근거가 있는 값으로 치고, 아니면 ‘확인 전’으로 둔다.
export function cardFromModel(input, m) {
  const c = extractInput(input).card, text = (input.text || '').replace(/\s+/g, ' ');
  const quoted = (q) => !!q && text.includes(String(q).replace(/\s+/g, ' ').trim());
  const fld = (v, q) => (v ? { v, src: [input.id], by: quoted(q) ? 'ai' : 'guess' } : { v: '', src: [], by: 'ai' });
  const project = projects.find((p) => p.id === m.project) || projects.find((p) => p.id === c.project);
  const persons = (m.people || []).filter((id) => people[id]), due = /^\d{4}-\d{2}-\d{2}$/.test(m.due || '') ? m.due : '';
  const files = [...(input.kind === 'file' ? [{ name: input.name, where: '방금 올린 파일', src: [input.id] }] : []), ...(m.files || []).filter((x) => x && x !== input.name).map((x) => ({ name: x, where: '', src: [input.id] }))];
  const why = quoted(m.quotes?.why) ? m.why : '';
  return {
    ...c, project: project.id, kind: due ? 'deadline' : 'inbox', model: true, title: (m.title || c.title).slice(0, 40), short: (m.title || c.title).replace(/\s?(챙기기|하기)$/, '').slice(0, 8), why,
    due: fld(due, m.quotes?.due), next: fld(m.next, m.quotes?.next), done: fld(m.done, ''), files, fileHints: [project.folder],
    contacts: persons.map((id) => ({ id, role: '자료에 나온 사람', src: [input.id] })), external: persons.some((id) => people[id].external),
    approverHints: [...new Set([project.delegate, ...persons.filter((id) => !people[id].external)].filter(Boolean))], whyHints: [...new Set([m.why, ...WHY_HINTS].filter(Boolean))],
    faq: (m.questions || []).slice(0, 2).map((q, i) => ({ id: `x${i + 1}`, asker: null, q, a: '', src: [input.id], note: '자료에서 찾지 못한 내용이에요.', options: [], model: true })),
    required: [...(why ? [] : ['why']), ...(due ? ['due'] : []), 'next', 'done', 'approver', ...(files.some((x) => !x.where) ? ['files'] : [])],
    marks: [m.quotes?.due, m.quotes?.next, ...persons.map((id) => people[id].name), ...(m.files || [])].filter((x) => x && quoted(x)).slice(0, 6),
  };
}
// 넣은 자료 한 건을 화면에 보여 줄 모양으로 읽는다 (모델이 읽었으면 그 결과, 아니면 대역)
export function readInput(input) {
  if (!input.ai) return extractInput(input);
  const card = cardFromModel(input, input.ai);
  return { marks: card.marks, project: card.project, due: card.due.v, persons: card.contacts.map((x) => x.id), named: card.files.filter((x) => !x.where).map((x) => x.name), by: 'model', card };
}
export const extractRemote = (input, today) => remote('/cards/extract', { name: input.name, kind: input.kind, text: (input.text || '').slice(0, 20000), today,
  projects: projects.filter((p) => p.id !== 'CM').map((p) => ({ id: p.id, name: p.name, aliases: p.aliases })), people: Object.entries(people).map(([id, p]) => ({ id, name: p.name })) });

// ---------------------------------------------------------------- 모델에게 근거를 고르게 하기, 받을 사람이 물을 질문 떠올리기
export const answerRemote = (question, from, candidates) => remote('/answer', { question, from: { name: from ? nameOf(from) : '', external: !!people[from]?.external }, candidates: candidates.slice(0, 8) });
export const copilotRemote = (question, evidence) => remote('/copilot', { question, evidence });
export const predictRemote = (receiver, cards, max = 3) => remote('/questions/predict', { receiver, cards: cards.slice(0, 12), max });

// 새로 들어온 조건 문장을 계산에 반영할 변화로 바꾼다
export async function parseCondition(text, ctx, today) {
  const t = text.trim(); if (!t) return { unknown: true };
  const m = await remote('/conditions/parse', { text: t, today, people: Object.keys(ctx.cand).map((id) => ({ id, name: people[id].name })), cards: ctx.cards.map((c) => ({ id: c.id, title: c.title, due: c._due || '' })) });
  if (m?.type === 'capacity' && ctx.cand[m.person] && Number(m.hours)) return { text: m.summary || `${nameOf(m.person)}의 가용 시간이 ${Math.abs(m.hours)}시간 ${m.hours < 0 ? '줄어요' : '늘어요'}`, change: { type: 'capacity', person: m.person, cap: Number(m.hours) }, by: 'model' };
  if (m?.type === 'due' && ctx.cards.some((c) => c.id === m.card) && /^\d{4}-\d{2}-\d{2}$/.test(m.to || '')) return { text: m.summary || `‘${ctx.cards.find((c) => c.id === m.card).title}’ 기한이 ${fmtDay(m.to)}로 바뀌어요`, change: { type: 'due', card: m.card, to: m.to }, by: 'model' };
  if (m?.type === 'unknown') return { unknown: true, by: 'model' };
  // 대역
  const person = findPerson(t), project = findProject(t), day = parseDay(t);
  const hours = Number(t.match(/(\d{1,2})\s*시간/)?.[1] || 0);
  if (person && ctx.cand[person] && hours && /(더|늘|여유|낼 수)/.test(t)) return { text: `${nameOf(person)}의 가용 시간이 ${hours}시간 늘어요`, change: { type: 'capacity', person, cap: hours } };
  if (person && ctx.cand[person] && hours && /(줄|덜|못\s*내)/.test(t)) return { text: `${nameOf(person)}의 가용 시간이 ${hours}시간 줄어요`, change: { type: 'capacity', person, cap: -hours } };
  if (person && ctx.cand[person] && /(외근|부재|휴가|반차|병가|교육|빠져|불가|못\s*나)/.test(t) && !/(취소|철회)/.test(t)) {
    const h = /반차/.test(t) ? 4 : 8;
    return { text: `${nameOf(person)}의 가용 시간이 ${h}시간 줄어요`, change: { type: 'capacity', person, cap: -h } };
  }
  if (person && ctx.cand[person] && /(취소|철회|가능해졌|돌아)/.test(t)) return { text: `${nameOf(person)}의 가용 시간이 8시간 늘어요`, change: { type: 'capacity', person, cap: 8 } };
  if (day && /(당겨|당김|앞당|미뤄|미룸|연기|늦춰|변경|까지|로\s*바)/.test(t)) {
    // 어느 카드인지는 제목의 낱말이 문장에 몇 개 들어 있는지로 고른다. 하나도 없으면 짐작하지 않는다 (프로젝트에 기한 있는 카드가 한 장뿐일 때만 그 카드로 본다).
    const words = (c) => c.title.split(' ').filter((w) => w.length >= 2 && !/(하기|기기|내기|리기|잡기)$/.test(w) && !/^(일정|기한|마감)/.test(w)).filter((w) => t.includes(w)).length;
    const due = ctx.cards.filter((c) => c._due), best = due.map((c) => ({ c, n: words(c) })).sort((a, b) => b.n - a.n || a.c._due.localeCompare(b.c._due))[0];
    const only = project ? due.filter((c) => c.project === project.id) : [];
    const card = best?.n ? best.c : only.length === 1 ? only[0] : null;
    if (card) return { text: `‘${card.title}’ 기한이 ${fmtDay(day)}로 바뀌어요`, change: { type: 'due', card: card.id, to: day } };
  }
  return { unknown: true };
}

// 화면으로 보여 준 단계에서 스킬 초안과 되묻는 질문을 만든다
export async function draftSkill(name, steps) {
  const m = await remote('/skills/draft', { name, steps: steps.map((s) => s.caption) });
  if (m?.steps?.length) return { name, steps: m.steps, stop: m.stop?.length ? m.stop : ['예상과 다른 화면이 나오면 멈춰요'], asks: (m.asks || []).filter((x) => x.q && x.options?.length), grade: m.grade || '조회', by: 'model' };
  const all = steps.map((s) => s.caption).join(' '), asks = [];
  if (/(보내|발송|메일|전달)/.test(all)) asks.push({ id: 'send', q: '보내기 전에 누군가 확인해야 하나요?', options: ['받은 사람이 확인한 뒤에 보내요', '확인 없이 보내요'] });
  if (/(로그인|접속|시스템|사이트)/.test(all)) asks.push({ id: 'login', q: '로그인이 안 되거나 화면이 다르면 어떻게 할까요?', options: ['멈추고 받은 사람에게 알려요'] });
  if (!asks.length || /(일정|진척|현황|수치|금액)/.test(all)) asks.push({ id: 'odd', q: '평소와 다른 값이 보이면 그대로 진행하나요?', options: ['멈추고 받은 사람에게 확인해요', '그대로 진행해요'] });
  return { name, steps: steps.map((s, i) => s.caption || `${i + 1}단계 (설명 없음)`), stop: ['예상과 다른 화면이 나오면 멈춰요'], asks, grade: /(보내|발송)/.test(all) ? '사내 발송' : '조회' };
}
