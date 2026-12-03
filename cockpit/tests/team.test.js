// 시연 세계의 자료 묶음 검사. tests/team.html?pack=team 으로 열거나 `python tests/run.py 11.` 로 돌린다. 결과는 <pre id="out"> 에 JSON 으로 남는다.
// /src/data.js?pack=team 이 주는 묶음 전체를 본다: 핵심 이야기(data.pharma.js)와 그 위에 얹은 배경(data.team.js 의 MORE)이 서로 가리키는 것이 모두 있는지, 화면이 모두 그려지는지.
// 화면과 엔진 모듈은 고쳐지는 중이라 이름으로 꺼내지 않고 통째로 가져온다. 없는 함수가 있어도 이 화면은 열리고, 그 검사만 실패로 남는다.
import * as P from '../src/data.js';
import { MORE } from '../src/data.team.js';
import * as story from '../src/data.story.js';
import * as store from '../src/store.js';
import * as engine from '../src/engine.js';
import * as home from '../src/views/home.js';
import * as mine from '../src/views/mine.js';
import * as cardsView from '../src/views/cards.js';
import * as handover from '../src/views/handover.js';
import * as routing from '../src/views/routing.js';
import * as leave from '../src/views/leave.js';
import * as report from '../src/views/report.js';
import * as copilot from '../src/copilot.js';
import * as graph from '../src/graph.js';

// 주소에 show 를 붙이면 검사 대신 계산한 값을 그대로 보여 준다 (손으로 살필 때).
//   tests/team.html?pack=team&show=plan            변동마다 카드, 후보의 관련도, 대안 셋, 남은 질문
//   tests/team.html?pack=team&show=cards           모든 업무 카드의 상태
//   tests/team.html?pack=team&show=ask&q=...&me=sunghun   물음의 답
const Q = new URLSearchParams(location.search), show = Q.get('show');
const results = [];
const test = async (id, name, fn) => {
  if (show) return;
  try { const info = await fn(); results.push({ id, name, ok: true, info: info ?? '' }); }
  catch (e) { results.push({ id, name, ok: false, info: String(e?.message || e) }); }
};
const eq = (a, b, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} 기대 ${JSON.stringify(b)}, 실제 ${JSON.stringify(a)}`); };
const ok = (v, m) => { if (!v) throw new Error(m); };
const none = (list, m) => { if (list.length) throw new Error(`${m}: ${list.slice(0, 8).join(' | ')}${list.length > 8 ? ` 외 ${list.length - 8}건` : ''}`); };

const { act } = store;
const TODAY = '2026-11-27', WINDOW = ['2026-11-26', '2026-12-11'], TABS = ['collect', 'cards', 'interview', 'route'];
const IDENT = /^[A-Za-z0-9_:.-]{1,64}$/, ISO = /^\d{4}-\d{2}-\d{2}$/;
const GLYPH = new RegExp(`[${[0xb7, 0x2014, 0x2192, 0x203a, 0x2022, 0x318d].map((c) => String.fromCharCode(c)).join('')}]`); // 가운뎃점, 줄표, 화살표 같은 군더더기 글자
const validDay = (v) => ISO.test(v) && !Number.isNaN(new Date(`${v}T00:00:00`).getTime()) && new Date(`${v}T00:00:00`).getDate() === Number(v.slice(8));
const inWindow = (v) => v >= WINDOW[0] && v <= WINDOW[1];
const dup = (list) => [...new Set(list.filter((x, i) => list.indexOf(x) !== i))];
const accounts = (P.accounts || []).map((a) => a.id), PM = 'sunghun';
const myAbs = P.absences.filter((a) => MORE.absences.includes(a)), myPeople = Object.keys(MORE.people).filter((id) => P.people[id] === MORE.people[id]); // 핵심 이야기가 먼저 정의한 번호는 그쪽 것이다
const templatesOf = (list) => list.flatMap((a) => a.templates.map((t) => ({ a, t })));
const myTemplates = templatesOf(MORE.absences).map(({ t }) => t), myCardIds = [...MORE.workCards.map((w) => w.id), ...myTemplates.map((t) => t.id)];
const allOn = (a) => Object.fromEntries(a.sources.map((s) => [s.id, true]));
const fresh = (who = accounts[0]) => { act.persona(who); act.reset(); };
// 카드 한 장이 가리키는 근거 원문과 사람의 번호
const srcOf = (c) => [...['due', 'next', 'done', 'approver', 'rule'].flatMap((k) => c[k]?.src || []), ...(c.files || []).flatMap((x) => x.src || []), ...(c.contacts || []).flatMap((x) => x.src || []), ...(c.faq || []).flatMap((x) => x.src || [])];
const peopleOf = (c) => [...(c.contacts || []).map((x) => x.id), ...(c.faq || []).map((x) => x.asker).filter(Boolean), ...(c.dependsOn || [])];

await test('11.1', '배경 묶음이 핵심 이야기 위에 얹혀 있다: 프로젝트 둘, 그 사람들, 평소 카드, 짧은 변동 셋, 그 사이에 일어난 일', () => {
  eq(P.PACK, 'team', '묶음');
  eq([Object.keys(MORE.people).length, MORE.projects.map((p) => p.id), MORE.workCards.filter((w) => w.id.startsWith('po')).length, MORE.workCards.filter((w) => w.id.startsWith('pu')).length, MORE.absences.map((a) => a.kind), myTemplates.length, MORE.timeline.length],
    [9, ['portal', 'pulse'], 11, 26, ['병가', '출장', '휴가'], 9, 8], '더한 수');
  none(MORE.projects.filter((p) => !P.projects.includes(p)).map((p) => p.id), '묶음에 들어가지 않은 프로젝트'); none(MORE.workCards.filter((w) => !P.workCards.includes(w)).map((w) => w.id), '묶음에 들어가지 않은 카드');
  none(MORE.absences.filter((a) => !P.absences.includes(a)).map((a) => a.id), '묶음에 들어가지 않은 변동'); none(MORE.timeline.filter((e) => !P.timeline.includes(e)).map((e) => e.at), '묶음에 들어가지 않은 일');
  none([...MORE.work.filter((x) => !P.work.includes(x)).map((x) => `work ${x.who}`), ...MORE.calendar.filter((x) => !P.calendar.includes(x)).map((x) => `calendar ${x.who}`), ...MORE.facts.filter((x) => !P.facts.includes(x)).map((x) => `facts ${x.s}`)], '묶음에 들어가지 않은 목록');
  none([...MORE.members.filter((id) => !P.org.members.includes(id)), ...MORE.partners.filter((id) => !P.org.partners.includes(id))], '팀이나 회사 밖에 들어가지 않은 사람'); none(dup([...P.org.members, ...P.org.partners]), '팀에 두 번 들어간 사람');
  eq(P.projects.at(-1)?.id, 'CM', '공통 업무가 프로젝트의 맨 뒤'); ok(P.projects.findIndex((p) => p.id === 'portal') < P.projects.findIndex((p) => p.id === 'pulse'), '프로젝트 순서');
  // 번호로 찾는 것은 핵심 이야기에 이미 있으면 그쪽 값이 이긴다. 원문과 육하원칙이 가려지면 카드가 엉뚱한 글을 가리키므로 겹치면 안 된다
  none(Object.keys(MORE.messages).filter((id) => P.messages[id] !== MORE.messages[id]), '핵심 이야기의 근거 원문과 번호가 겹쳐 가려진 원문'); none(Object.keys(MORE.workDetail).filter((id) => P.workDetail[id] !== MORE.workDetail[id]), '핵심 이야기와 번호가 겹쳐 가려진 육하원칙');
  const shadowed = Object.keys(MORE.people).filter((id) => P.people[id] !== MORE.people[id]);
  const n = { people: Object.keys(P.people).length, inside: P.org.members.length, outside: P.org.partners.length, projects: P.projects.length, cards: P.workCards.length, absences: P.absences.length, templates: templatesOf(P.absences).length, messages: Object.keys(P.messages).length, timeline: P.timeline.length };
  return `묶음 전체: 사람 ${n.people}명 (팀 ${n.inside}, 회사 밖 ${n.outside}), 프로젝트 ${n.projects}, 평소 카드 ${n.cards}장, 변동 ${n.absences}건, 인수인계 카드 ${n.templates}장, 근거 원문 ${n.messages}건, 일어난 일 ${n.timeline}건. 이 가운데 배경: 사람 ${myPeople.length}명, 평소 카드 ${MORE.workCards.length}장, 변동 ${MORE.absences.length}건, 원문 ${Object.keys(MORE.messages).length}건${shadowed.length ? `. 핵심 이야기가 먼저 정의한 사람: ${shadowed.join(', ')}` : ''}`;
});

await test('11.2', '번호가 겹치지 않는다: 사람, 프로젝트, 카드, 근거 원문, 변동은 관련도 그래프에서 한 이름표로 쓰인다', () => {
  const ids = { people: Object.keys(P.people), projects: P.projects.map((p) => p.id), cards: [...P.workCards.map((w) => w.id), ...P.absences.flatMap((a) => a.templates.map((t) => t.id))], messages: Object.keys(P.messages), absences: P.absences.map((a) => a.id) };
  const all = Object.values(ids).flat();
  none(dup(all), '겹친 번호'); none(all.filter((id) => !IDENT.test(id)), '쓸 수 없는 글자가 든 번호');
  none(ids.cards.filter((id) => /^(n\d+|in_|u[0-9a-z]{6,})/.test(id)), '직접 더한 카드와 넣은 자료의 번호와 헷갈리는 카드 번호');
  none(Object.keys(P.workDetail).filter((id) => !P.workCards.some((w) => w.id === id)), '카드가 없는 육하원칙'); none(MORE.workCards.filter((w) => !MORE.workDetail[w.id]).map((w) => w.id), '육하원칙이 없는 배경 카드');
  none(MORE.workCards.filter((w) => !/^(po|pu)\d+$/.test(w.id)).map((w) => w.id).concat(Object.keys(MORE.messages).filter((id) => !/^(po|pu)[A-Z]/.test(id))), '프로젝트의 머리글자로 시작하지 않는 배경 카드와 원문 번호');
  const faqs = [...P.workCards.map((w) => [w.id, P.workDetail[w.id]?.faq || []]), ...templatesOf(P.absences).map(({ t }) => [t.id, t.faq || []])];
  none(faqs.flatMap(([id, f]) => dup(f.map((x) => x.id)).map((x) => `${id}:${x}`)), '한 카드 안에서 겹친 물음 번호');
  for (const a of P.absences) { none(dup(a.sources.map((s) => s.id)), `${a.id} 자료 묶음`); none(dup(a.events.map((e) => e.id)), `${a.id} 조건 변화`); none(dup(Object.keys(a.candidates).concat((a.unavailable || []).map((u) => u.id))), `${a.id} 후보와 빠진 사람`); }
  none(dup(P.absences.map((a) => a.owner)), '한 사람에게 변동이 둘 (화면은 사람마다 한 건만 본다)');
  return `번호 ${all.length}개 (사람 ${ids.people.length}, 프로젝트 ${ids.projects.length}, 카드 ${ids.cards.length}, 근거 원문 ${ids.messages.length}, 변동 ${ids.absences.length})`;
});

await test('11.3', '인수인계 카드 원형은 저장소의 카드 모양 검사를 지나고, 처음의 원형과 같은 칸을 갖는다', () => {
  const KEYS = ['id', 'cycle', 'project', 'kind', 'from', 'short', 'title', 'summary', 'why', 'due', 'next', 'done', 'approver', 'files', 'systems', 'contacts', 'steps', 'cautions', 'faq', 'required', 'hours', 'external', 'approval', 'tags'];
  ok(templatesOf(story.absences).every(({ t }) => KEYS.every((k) => k in t)), '처음의 원형이 이 칸들을 모두 가져야 견줄 수 있음');
  const bad = [];
  for (const a of P.absences) {
    none(dup(a.templates.map((t) => t.id)), `${a.id} 안에서 겹친 카드 번호`);
    for (const t of a.templates) {
      if (!store.cardShape(t)) bad.push(`${t.id}: 카드 모양`);
      for (const k of KEYS) if (!(k in t)) bad.push(`${t.id}: ${k} 없음`);
      for (const k of ['due', 'next', 'done', 'approver', 'rule']) if (k in t && !(t[k] && typeof t[k].v === 'string' && Array.isArray(t[k].src) && ['ai', 'me', 'guess'].includes(t[k].by))) bad.push(`${t.id}: ${k} 의 모양`);
      if (t.due?.v && !validDay(t.due.v)) bad.push(`${t.id}: 기한 ${t.due.v}`);
      if (!t.required?.every((k) => ['due', 'next', 'done', 'approver', 'files', 'rule', 'why'].includes(k))) bad.push(`${t.id}: 모르는 필수 칸`);
      if (!t.from?.length || !t.from.every((s) => a.sources.some((x) => x.id === s))) bad.push(`${t.id}: from 이 자료 묶음에 없음`);
      if (!Array.isArray(t.steps) || !Array.isArray(t.cautions) || !Array.isArray(t.faq) || !Array.isArray(t.files) || !Array.isArray(t.contacts) || !Array.isArray(t.tags)) bad.push(`${t.id}: 목록이어야 하는 칸`);
      for (const x of t.files || []) if (typeof x.name !== 'string' || typeof x.where !== 'string' || !Array.isArray(x.src)) bad.push(`${t.id}: 파일 ${x.name}`);
      for (const x of t.faq || []) if (!x.id || !x.q || typeof x.a !== 'string' || !Array.isArray(x.src)) bad.push(`${t.id}: 물음 ${x.id}`);
      if ('draft' in t && !(typeof t.draft === 'number' && t.draft > 0 && t.draft < t.hours && !t.skill && t.kind !== 'coord')) bad.push(`${t.id}: draft 는 사람이 판단하지 않는 카드의 확인 시간이어야 함`);
      if (!t.title || !t.short || !t.summary || !t.why) bad.push(`${t.id}: 제목, 상황, 이유`);
    }
  }
  none(bad, '원형');
  ok(myTemplates.every((t) => t.steps.length >= 3 && t.cautions.length >= 1), '배경의 원형에는 순서와 조심할 것이 있어야 함');
  ok(MORE.absences.every((a) => a.templates.length >= 2 && a.templates.length <= 4 && a.templates.some((t) => t.draft != null) && a.templates.some((t) => t.draft == null)), '변동마다 카드 두 장에서 네 장, 초안을 맡길 카드와 사람이 판단할 카드가 섞여 있어야 함');
  return `원형 ${templatesOf(P.absences).length}장. 배경에서 초안을 맡길 카드: ${myTemplates.filter((t) => t.draft != null).map((t) => `${t.id}(${t.draft}시간)`).join(' ')}`;
});

await test('11.4', '묶음 전체에서 가리키는 사람, 프로젝트, 근거 원문, 카드, 날짜가 모두 있다 (핵심 이야기와 배경이 서로 가리키는 것까지)', () => {
  const bad = [], person = (id, where) => { if (!P.people[id]) bad.push(`${where}: 없는 사람 ${id}`); }, project = (id, where) => { if (!P.projects.some((p) => p.id === id)) bad.push(`${where}: 없는 프로젝트 ${id}`); };
  const message = (id, where) => { if (!P.messages[id]) bad.push(`${where}: 없는 근거 ${id}`); };
  const day = (v, where, window = true) => { if (!validDay(v) || (window && !inWindow(v))) bad.push(`${where}: 날짜 ${v}`); };
  const cardIds = new Set([...P.workCards.map((w) => w.id), ...P.absences.flatMap((a) => a.templates.map((t) => t.id))]);
  const mineCard = (id) => MORE.workCards.some((w) => w.id === id);
  none(myPeople.filter((id) => !P.faces[id]), '얼굴이 없는 배경 사람');
  for (const id of [...P.org.members, ...P.org.partners]) person(id, '팀');
  none(myPeople.filter((id) => !P.org.members.includes(id) && !P.org.partners.includes(id)), '팀에도 회사 밖에도 없는 배경 사람');
  none(myPeople.filter((id) => (P.org.partners.includes(id) && !P.people[id].external) || (P.org.members.includes(id) && P.people[id].external)), '회사 안팎이 뒤바뀐 배경 사람');
  none(MORE.members.concat(MORE.partners).filter((id) => !MORE.work.some((w) => w.who === id)), '직무가 없는 배경 사람'); none(myPeople.filter((id) => !P.people[id].external && !(id in P.spare)), '여유 시간이 없는 배경 사람');
  for (const a of P.accounts || []) person(a.id, '시연 계정');
  for (const w of P.work) { person(w.who, 'work'); project(w.p, `work ${w.who}`); if (!w.task) bad.push(`work: ${w.who} 직무 없음`); }
  for (const e of P.calendar) { person(e.who, 'calendar'); project(e.p, `calendar ${e.who}`); day(e.day, `calendar ${e.who}`); if (!e.label || (e.time && !/^\d\d:\d\d$/.test(e.time))) bad.push(`calendar: ${e.who} ${e.day}`); }
  for (const id of Object.keys(P.spare)) person(id, 'spare');
  for (const p of P.projects) {
    if (p.delegate) person(p.delegate, p.id); if (p.board) message(p.board, `${p.id} 보드`);
    for (const e of p.events) day(e.day, `${p.id} 일정`);
    if (p.board && (!(p.progress >= 0 && p.progress <= 1) || !p.left || !p.folder || !p.aliases?.length)) bad.push(`${p.id}: 칸`);
  }
  for (const w of P.workCards) {
    person(w.who, w.id); project(w.p, w.id); if (w.backup) person(w.backup, `${w.id} 대무자`); if (w.due) day(w.due, w.id); day(w.updated, `${w.id} updated`, false);
    if (mineCard(w.id) && (w.backup === w.who || !w.title || !w.summary || !w.cycle || typeof w.checked !== 'boolean')) bad.push(`${w.id}: 칸`);
    const d = P.workDetail[w.id]; if (!d) continue;
    if (mineCard(w.id) && (d.due?.v || '') !== (w.due || '')) bad.push(`${w.id}: 카드와 육하원칙의 기한이 다름`);
    for (const id of srcOf(d)) message(id, w.id);
    for (const id of peopleOf(d)) person(id, w.id);
  }
  for (const a of P.absences) {
    person(a.owner, a.id); person(a.pm, a.id); person(a.primary, a.id); day(a.start, a.id, false); day(a.end, a.id, false); day(a.back, a.id, false);
    if (!(a.start <= a.end && a.end < a.back) || !ISO.test(a.seed?.lastActive || '') || typeof a.seed?.collected !== 'boolean') bad.push(`${a.id}: 날짜나 칸`);
    const ids = Object.keys(a.candidates); if (ids.includes(a.owner)) bad.push(`${a.id}: 자리를 비우는 사람이 후보`);
    for (const [id, c] of Object.entries(a.candidates)) { person(id, `${a.id} 후보`); if (!(c.cap > 0 && c.base >= 0 && c.cap >= c.base) || !Array.isArray(c.can)) bad.push(`${a.id}: 후보 ${id}`); }
    for (const u of a.unavailable || []) { person(u.id, `${a.id} 빠진 사람`); if (!u.why) bad.push(`${a.id}: 빠진 까닭`); }
    for (const e of a.events) { if (!e.id || !e.text || !e.change) { bad.push(`${a.id}: 조건 ${e.id}`); continue; } if (e.change.type === 'capacity' && !a.candidates[e.change.person]) bad.push(`${a.id}: ${e.id} 후보가 아닌 사람`); if (e.change.type === 'due' && !a.templates.some((t) => t.id === e.change.card)) bad.push(`${a.id}: ${e.id} 없는 카드`);
      if (e.change.type === 'capacity') { const c = a.candidates[e.change.person]; if (c && c.cap + (e.change.cap || 0) < c.base) bad.push(`${a.id}: ${e.id} 를 켜면 하던 일만으로 가용 시간을 넘김`); } }
    for (const s of a.sources) { if (!s.name || !s.icon || typeof s.on !== 'boolean') bad.push(`${a.id}: 자료 묶음 ${s.id}`);
      for (const id of s.items) if (!P.messages[id]) bad.push(`${a.id}: 없는 근거 ${id}`); else if (P.messages[id].ch !== s.id) bad.push(`${a.id}: ${id} 는 ${s.id} 의 자료가 아님`); }
    for (const t of a.templates) {
      project(t.project, t.id); for (const id of peopleOf(t)) person(id, t.id);
      for (const id of srcOf(t)) { const m = P.messages[id]; if (!m) bad.push(`${t.id}: 없는 근거 ${id}`); else if (!a.sources.some((s) => s.id === m.ch && s.items.includes(id))) bad.push(`${t.id}: ${id} 가 이 사람의 자료 묶음에 없음`); }
    }
  }
  for (const [id, m] of Object.entries(P.messages)) if (!m.ch || !m.from || !m.at || !m.title || !m.where || !m.text) bad.push(`원문 ${id}: 칸`);
  for (const [id, m] of Object.entries(MORE.messages)) if (!['board', 'doc', 'cal', 'chat', 'mail', 'local'].includes(m.ch) || !Array.isArray(m.marks) || m.marks.some((k) => !m.text.includes(k))) bad.push(`원문 ${id}: 자료 종류나 표시한 구절`);
  for (const x of P.facts) { person(x.s, 'facts'); if (!P.people[x.o] && !P.projects.some((p) => p.id === x.o) && !cardIds.has(x.o)) bad.push(`facts: ${x.s} 가 가리키는 ${x.o} 없음`); if (x.p === 'participated' && !(x.n > 0)) bad.push(`facts: ${x.s} 참여 수`); }
  for (const e of P.timeline) { if (!cardIds.has(e.card)) bad.push(`일어난 일 ${e.at}: 없는 카드 ${e.card}`); if (e.by && e.by !== 'agent') person(e.by, `일어난 일 ${e.at}`); for (const id of e.src || []) message(id, `일어난 일 ${e.at}`);
    if (!/^\d{4}-\d{2}-\d{2}T\d\d:\d\d$/.test(e.at) || !validDay(e.at.slice(0, 10)) || !e.title || !e.who || !e.detail || !e.kind) bad.push(`일어난 일 ${e.at}: 칸`); if (e.decision && !P.decisions?.[e.decision]) bad.push(`일어난 일 ${e.at}: 없는 결정 ${e.decision}`); }
  none([...new Set(bad)], '가리키는 것');
  // 배경 묶음만의 약속: 쓰이지 않는 원문이 없고, 근거가 붙은 기한은 그 원문에 같은 날짜가 적혀 있다
  const used = new Set([...Object.values(MORE.workDetail).flatMap(srcOf), ...MORE.absences.flatMap((a) => [...a.templates.flatMap(srcOf), ...a.sources.flatMap((s) => s.items)]), ...MORE.projects.map((p) => p.board), ...MORE.timeline.flatMap((e) => e.src || [])]);
  none(Object.keys(MORE.messages).filter((id) => !used.has(id)), '어디에도 쓰이지 않는 근거 원문');
  const loose = [...MORE.workCards.map((w) => [w.id, MORE.workDetail[w.id]]), ...myTemplates.map((t) => [t.id, t])].filter(([, c]) => c.due?.v && c.due.src.length)
    .filter(([, c]) => { const [, m, d] = c.due.v.split('-').map(Number); return !c.due.src.some((id) => new RegExp(`${m}월 ${d}일`).test(P.messages[id]?.text || '')); }).map(([id]) => id);
  none(loose, '원문에 그 날짜가 없는 기한');
  for (const p of MORE.projects) { if (!(p.progress > 0 && p.progress <= 1) || p.events.filter((e) => e.key).length !== 1 || p.events.length < 2 || p.events.length > 3) bad.push(`${p.id}: 진척이나 일정`); }
  none(bad, '배경 프로젝트');
  return `사람 ${Object.keys(P.people).length}명, 원문 ${Object.keys(P.messages).length}건, 카드 ${cardIds.size}장이 가리키는 것이 모두 있음`;
});

await test('11.5', '사람의 이름이 서로 헷갈리지 않고, 얼굴은 있는 생김새만 쓴다', () => {
  const HAIR = ['short', 'crop', 'part', 'swoop', 'bob', 'long', 'bun', 'curly'], EYES = ['dot', 'arc'], MOUTH = ['smile', 'flat', 'grin', 'round'];
  const three = Object.entries(P.people).filter(([, p]) => /^[가-힣]{3}$/.test(p.name));
  // 이름 두 자가 다른 사람의 이름에 들어 있으면 이름 두 자로 부를 때 가려 듣지 못한다. 배경 사람이 낀 것은 실패, 핵심 이야기 안에서 겹친 것은 알려만 준다
  const clash = three.filter(([id, p]) => Object.entries(P.people).some(([k, o]) => k !== id && o.name.replace(/\s+/g, '').includes(p.name.slice(1))));
  none(dup(Object.values(P.people).map((p) => p.name)), '같은 이름');
  none(clash.filter(([id, p]) => myPeople.includes(id) || myPeople.some((k) => k !== id && P.people[k].name.includes(p.name.slice(1)))).map(([, p]) => p.name), '배경 사람과 헷갈리는 이름 두 자');
  none(myPeople.filter((id) => { const f = MORE.faces[id]; return !f || !HAIR.includes(f.hair) || !EYES.includes(f.eyes) || !MOUTH.includes(f.mouth) || ('glasses' in f && f.glasses !== true) || Object.keys(f).some((k) => !['hair', 'eyes', 'mouth', 'glasses'].includes(k)); }), '없는 생김새');
  none(dup(myPeople.map((id) => JSON.stringify([MORE.faces[id].hair, MORE.faces[id].eyes, MORE.faces[id].mouth, !!MORE.faces[id].glasses]))), '배경 사람끼리 똑같이 생긴 얼굴');
  ok(myPeople.every((id) => MORE.people[id].title === '님' && MORE.people[id].role && /^[가-힣]{3}$/.test(MORE.people[id].name)), '배경 사람의 이름, 부르는 말, 직무');
  none(MORE.projects.flatMap((p) => p.aliases.filter((a) => P.projects.some((o) => o !== p && (o.aliases.includes(a) || o.name === a || o.short === a)))), '다른 프로젝트와 같은 별칭');
  // 이름 두 자가 흔한 묻는 말에 들어 있으면 물어보기가 그 말을 사람으로 잘못 알아들을 수 있다. 실패로 치지 않고 알려만 준다 (누구를 넣을지는 시연을 짜는 쪽이 정했다)
  const common = '지금누가뭐해요받을사람이없는카드알려주세요비면뭐가멈춰요내가정할일이뭐예요오늘내가할일이뭐예요내카드는누가받아요다음주일정알려주세요문서어디있어요어떻게되고있어요누가자리를비워요겹치는일정이있어요누가여유있어요언제돌아와요에서현황에서현재상세진행상황검수진행어느정도진행됐어요일정우선순위구현우선순위일정준비고객지원어떻게하나요누가하나요언제하나요';
  const risky = three.filter(([, p]) => common.includes(p.name.slice(1))).map(([, p]) => `${p.name}(${p.name.slice(1)})`);
  // 실제로 그렇게 듣는지 물어보기에 물어본다: 사람을 짚지 않은 말인데 답이 그 사람을 가리키면 잘못 들은 것이다
  let heard = []; try { fresh(); heard = [['이 업무는 어떻게 하나요?', 'hana'], ['고객 포털 개편에서 현황 알려 주세요', 'seohyun'], ['고객 지원 요청은 누가 받아요?', 'jiwon'], ['상세 진행 상황 알려 주세요', 'sejin']]
    .filter(([q, id]) => P.people[id] && copilot.reply(q, { me: accounts[0] }).focus?.person === id).map(([q, id]) => `“${q}”를 ${P.people[id].name} 님으로 들음`); } catch { /* 물어보기가 깨져 있으면 9.10 이 알린다 */ }
  return `사람 ${Object.keys(P.people).length}명${clash.length ? `. 핵심 이야기 안에서 겹친 이름 두 자: ${clash.map(([, p]) => p.name).join(', ')}` : ''}${risky.length ? `. 묻는 말과 겹칠 수 있는 이름 두 자: ${risky.join(', ')}` : ''}${heard.length ? `. 잘못 알아들은 물음: ${heard.join(', ')}` : ''}`;
});

await test('11.6', '변동마다 카드가 만들어지고, 대안마다 가용 시간 안에서 받는 쪽이 정해지고, 남은 질문을 셀 수 있다', () => {
  fresh();
  const out = [];
  for (const a of P.absences) {
    const mine_ = MORE.absences.includes(a), made = store.makeCards(a, allOn(a), [], {}); eq(made.length, a.templates.length, `${a.id} 자료를 모두 켜면 원형이 모두 카드가 됨`); ok(made.every(store.cardShape), `${a.id} 만든 카드의 모양`);
    const c = engine.buildCtx(a, { cards: made, conditions: [], today: TODAY, wishes: [] });
    if (mine_) { // 배경의 짧은 변동은 어느 대안에서도 가용 시간 100% 안에서 나눌 수 있어야 한다
      for (const o of engine.OBJECTIVES) { const r = engine.assign({ ...c, objective: o.id }, o.id);
        ok(!r.infeasible && !r.relaxed && made.every((x) => r.routes[x.id]), `${a.id} ${o.id}: 가용 시간 100% 안에서 나눌 수 있어야 함`); ok(Object.values(r.loads).every((l) => l.pct <= engine.LOAD_LIMIT), `${a.id} ${o.id}: 넘친 사람`); }
      for (const e of a.events) { const r = engine.assign(engine.buildCtx(a, { cards: made, conditions: [e.change], today: TODAY, wishes: [] }), 'fit'); ok(!r.infeasible && !r.relaxed, `${a.id} 조건 ${e.id} 를 켜도 나눌 수 있어야 함`); }
    }
    act.absence(a.id); if (!store.live().collected) act.collect();
    const p = store.plan(), qs = store.openQuestions();
    ok(p && p.routes && p.auto, `${a.id} plan 의 모양`); ok(!p.auto.infeasible, `${a.id} plan: 나눌 방법이 있어야 함`);
    if (mine_) { ok(!p.auto.relaxed && store.live().cards.every((x) => p.routes[x.id]), `${a.id} plan: 받는 쪽이 없는 카드`); ok(Object.values(p.loads).every((l) => l.pct <= engine.LOAD_LIMIT), `${a.id} plan: 넘친 사람`); }
    ok(Array.isArray(qs) && qs.every((q) => q.id && q.text && store.live().cards.some((x) => x.id === q.card)), `${a.id} 남은 질문의 모양`);
    out.push(`${P.people[a.owner]?.name || a.owner} ${a.kind}: 카드 ${store.live().cards.length}장, 질문 ${qs.length}개, ${Object.entries(p.routes).map(([k, v]) => `${k}:${v}`).join(' ')}`);
  }
  fresh();
  const L = Object.fromEntries(myAbs.map((a) => [a.kind, store.live(a.id)])), Qn = (a) => { act.absence(a.id); return store.openQuestions().length; };
  ok(myAbs.every((a) => L[a.kind].collected && !L[a.kind].confirmed && !Object.keys(L[a.kind].reviewed).length), '배경의 변동은 카드가 모여 있고 아직 아무것도 확정하지 않은 상태로 시작');
  const sick = myAbs.find((a) => a.sudden), trip = myAbs.find((a) => a.kind === '출장');
  eq([sick.kind, sick.start, sick.preBudget, sick.sources.filter((s) => !s.auto).every((s) => !s.on), sick.sources.filter((s) => s.auto).every((s) => s.on)], ['병가', '2026-11-30', 0, true, true], '병가는 묻지 않고 읽는 자료만으로 시작');
  ok(L['병가'].cards.length === 3 && L['병가'].cards.every((c) => ['due', 'next', 'done', 'approver', 'rule'].every((k) => c[k]?.by !== 'me')), '병가의 카드에는 담당자가 직접 적은 칸이 없어야 함');
  ok(!JSON.stringify(L['병가'].cards).includes('poPageSlack') && !L['병가'].cards.some((c) => c.faq.some((x) => x.id === 'mj1page' || x.id === 'mj2gate')), '꺼 둔 슬랙과 메일에만 있던 내용은 카드에 없어야 함');
  eq(Qn(trip), 0, '출장은 질문에 모두 답해 둔 준비된 변동'); ok(myAbs.filter((a) => a !== trip).every((a) => Qn(a) >= 1), '병가와 휴가에는 답할 질문이 남아 있어야 함');
  ok(Qn(sick) > Qn(myAbs.find((a) => a.kind === '휴가')), '준비 없이 시작한 병가에 빈칸이 더 많아야 함');
  if (engine.altFacts) for (const a of myAbs) { act.absence(a.id); const f = engine.altFacts(store.ctx(), 'auto'), g = engine.altFacts(store.ctx(), 'fit');
    ok(f.drafts > 0 && g.drafts === 0 && f.busiest.pct <= g.busiest.pct, `${a.id}: 자동화 우선은 초안을 맡겨 가장 큰 부담이 늘지 않아야 함 (${g.busiest.pct}%에서 ${f.busiest.pct}%)`); }
  fresh();
  return out.join(' | ');
});

await test('11.7', '모든 업무 카드 목록에 배경의 카드가 한 번씩 들어 있고, 담당과 프로젝트가 맞다', () => {
  fresh();
  const list = cardsView.allCards();
  none(dup(list.map((c) => c.id)), '두 번 나온 카드'); eq(list.length, P.workCards.length + templatesOf(P.absences).length, '카드 수');
  none(myCardIds.filter((id) => list.filter((c) => c.id === id).length !== 1), '한 번씩 나오지 않은 배경 카드');
  for (const w of MORE.workCards) { const c = list.find((x) => x.id === w.id); eq([c.who, c.p, c.full, c.due, !!c.cover], [w.who, w.p, false, w.due, !!w.backup], w.id); ok(c.raw.steps.length >= 3 && c.why && c.short, `${w.id} 노하우`); }
  for (const { a, t } of templatesOf(myAbs)) { const c = list.find((x) => x.id === t.id); eq([c.who, c.p, c.full, c.abs.id], [a.owner, t.project, true, a.id], t.id); }
  ok(myAbs.every((a) => list.filter((c) => c.who === a.owner).every((c) => c.full)), '자리를 비우는 사람의 카드는 인수인계 카드뿐이어야 함');
  const by = (s) => MORE.workCards.filter((w) => cardsView.stateOf(list.find((c) => c.id === w.id)) === s).length;
  ok(by('ok') >= 3 && by('check') >= 1 && by('gap') >= 3 && by('gap') <= MORE.workCards.length / 2, `배경의 평소 카드에 세 가지 상태가 섞여 있어야 함 (이어짐 ${by('ok')}, 확인 필요 ${by('check')}, 빈자리 ${by('gap')})`);
  return `카드 ${list.length}장. 배경의 평소 카드: 이어짐 ${by('ok')}, 확인 필요 ${by('check')}, 빈자리 ${by('gap')}`;
});

// 화면을 모두 그려 본다. 글이 비거나 그리다 멈추면 어느 화면인지 남긴다. 빈 값이 글로 새어 나온 것(undefined, NaN)도 함께 본다.
function renderAll(who) {
  const errs = [], leaks = []; let n = 0;
  const run = (name, fn) => { try { const h = fn(); n++; if (typeof h !== 'string' || h.replace(/<[^>]*>/g, '').trim().length < 2) errs.push(`${who} ${name}: 빈 화면`); else if (/undefined|NaN|\[object /.test(h)) leaks.push(`${who} ${name}`); } catch (e) { errs.push(`${who} ${name}: ${String(e?.message || e).slice(0, 120)}`); } };
  try { act.persona(who); } catch (e) { return { errs: [`${who} 계정으로 바꾸기: ${String(e?.message || e).slice(0, 120)}`], leaks, n }; }
  for (const pane of ['stems', 'graph']) { home.setPane?.(pane); run(`콕핏 ${pane}`, () => home.homeView()); } home.setPane?.('stems');
  run('인수인계 현황', () => home.statusView()); run('내 업무', () => mine.myView());
  for (const g of ['project', 'person', 'kind']) { cardsView.setGroup?.(g); run(`업무 카드 ${g}`, () => cardsView.cardsView()); } cardsView.setGroup?.('project');
  for (const a of P.absences) {
    act.absence(a.id);
    for (const tab of TABS) { act.tab(tab); run(`인수인계 ${a.id} ${tab}`, () => handover.handoverView()); }
    for (const c of store.live().cards) { act.panel({ type: 'card', id: c.id }); run(`받을 사람 후보 ${c.id}`, () => routing.panelHTML()); } act.panel(null);
    for (const m of ['rules', 'feed', 'files']) for (const s of m === 'rules' ? ['all', 'card', 'person'] : ['all']) { leave.setMode?.(m); leave.setScope?.(s); run(`자동 처리 ${a.id} ${m} ${s}`, () => leave.leaveView()); }
    leave.setMode?.('rules'); leave.setScope?.('all'); run(`처리 결과 ${a.id}`, () => leave.afterView());
    report.setDoc?.('handover'); report.actions?.['doc-who']?.({ dataset: { id: a.id } }); run(`인수인계 문서 ${a.id}`, () => report.reportView());
  }
  report.setDoc?.('weekly'); run('주간 보고서', () => report.reportView());
  for (const c of cardsView.allCards()) run(`카드 ${c.id}`, () => cardsView.cardPanelHTML(c.id));
  for (const id of Object.keys(P.people)) run(`사람 ${id}`, () => cardsView.personPanelHTML(id));
  const first = store.visibleAbsences()[0]; if (first) act.absence(first.id); act.tab('collect');
  return { errs, leaks, n };
}
await test('11.8', '처음 상태에서 시연 계정마다 모든 화면이 그려진다 (콕핏, 현황, 내 업무, 업무 카드, 변동마다 네 단계, 자동 처리, 처리 결과, 보고서)', () => {
  ok(accounts.length >= 1, '시연 계정이 있어야 함'); fresh();
  const runs = accounts.map(renderAll);
  none(runs.flatMap((r) => r.errs), '그려지지 않은 화면'); none(runs.flatMap((r) => r.leaks), '빈 값이 글로 새어 나온 화면');
  act.persona(accounts.includes(PM) ? PM : accounts[0]);
  const seen = home.homeView() + home.statusView() + cardsView.cardsView();
  none(myPeople.filter((id) => !P.people[id].external && !seen.includes(P.people[id].name)).map((id) => P.people[id].name), '콕핏, 현황, 업무 카드 어디에도 보이지 않는 배경 사람');
  ok(['병가', '출장', '휴가'].every((k) => home.statusView().includes(k)), '인수인계 현황에 짧은 변동 셋이 보여야 함');
  return accounts.map((id, i) => `${P.people[id]?.name || id} ${runs[i].n}개`).join(', ');
});
await test('11.9', '모든 변동의 카드를 만들고, 질문에 답하고, 받을 사람을 확정한 뒤에도 모든 화면이 그려진다', () => {
  fresh();
  for (const a of P.absences) { act.absence(a.id); if (!store.live().collected) act.collect(); }
  const one = accounts.map(renderAll);
  none(one.flatMap((r) => r.errs), '카드를 만든 뒤 그려지지 않은 화면'); none(one.flatMap((r) => r.leaks), '카드를 만든 뒤 빈 값이 새어 나온 화면');
  let answered = 0;
  for (const x of P.absences) { act.absence(x.id); act.reviewAll(); let qs, guard = 0; while ((qs = store.openQuestions()).length && guard++ < 60) { act.answer(qs[0], store.defaultAnswer(qs[0]), qs[0].options[0]?.label); answered++; }
    eq(store.openQuestions().length, 0, `${x.id} 답한 뒤 남은 질문`); ok(!store.plan().auto.infeasible, `${x.id} 답한 뒤에도 나눌 수 있어야 함`); act.confirmPlan();
    for (const c of store.live().cards) act.respond(c.id, 'accepted'); }
  const two = accounts.map(renderAll);
  none(two.flatMap((r) => r.errs), '확정한 뒤 그려지지 않은 화면'); none(two.flatMap((r) => r.leaks), '확정한 뒤 빈 값이 새어 나온 화면');
  const list = cardsView.allCards(); ok(myTemplates.every((t) => list.find((k) => k.id === t.id)?.cover), '확정한 뒤에는 배경의 인수인계 카드에 모두 받는 쪽이 있어야 함');
  fresh();
  return `질문 ${answered}개에 답하고 변동 ${P.absences.length}건을 확정, 화면 ${[...one, ...two].reduce((a, r) => a + r.n, 0)}개`;
});

// 답의 모양이 약속과 같은지: 종류, 글, 줄 여덟 개 이하, 열 수 있는 것, 군더더기 글자 없음 (tests/copilot.test.js 와 같은 잣대)
const KINDS = ['now', 'person', 'project', 'away', 'cover', 'gap', 'schedule', 'clash', 'spare', 'todo', 'knowledge', 'help', 'unknown'];
const said = (r) => [r.text, ...r.rows.map((x) => x.text)].join(' | ');
function shape(r, q) {
  ok(r && KINDS.includes(r.kind) && typeof r.text === 'string' && r.text.length > 0, `${q}: 종류와 글`);
  ok(Array.isArray(r.rows) && r.rows.length <= 8 && r.rows.every((x) => typeof x.text === 'string' && x.text && (!x.tone || ['danger', 'warn'].includes(x.tone))), `${q}: 줄`);
  ok(Array.isArray(r.refs) && r.refs.every((x) => ['card', 'person', 'project', 'day'].includes(x.t) && x.id && x.label), `${q}: 열 수 있는 것`);
  ok(r.refs.every((x) => x.t !== 'card' || cardsView.allCards().some((c) => c.id === x.id)) && r.refs.every((x) => x.t !== 'person' || P.people[x.id]) && r.refs.every((x) => x.t !== 'project' || P.projects.some((p) => p.id === x.id)), `${q}: 없는 것을 가리킴`);
  ok(Array.isArray(r.src) && r.src.every((x) => ['card', 'cal', 'abs', 'board', 'doc'].includes(x)) && Array.isArray(r.suggest) && r.suggest.length <= 4, `${q}: 출처와 이어 물을 것`);
  ok(!GLYPH.test(said(r)) && !/undefined|null|NaN|\[object/.test(said(r)), `${q}: 군더더기 글자나 빈 값 (${said(r)})`);
  ok(!r.error, `${q}: 계산 오류 ${r.error}`);
}
await test('11.10', '물어보기: 처음에 보여 주는 질문과, 배경의 사람과 프로젝트를 짚은 질문에 모양이 맞는 답이 나온다', () => {
  fresh();
  const first = [];
  for (const me of accounts) { act.persona(me); const qs = copilot.starters(me); ok(qs.length >= 3, `${me} 처음 질문`);
    for (const q of qs) { const r = copilot.reply(q, { me }); shape(r, q); ok(!['unknown', 'help'].includes(r.kind), `${me} “${q}”에 답이 있어야 함 (${r.text})`); first.push(r.kind); } }
  const me = accounts.includes(PM) ? PM : accounts[0]; act.persona(me);
  const named = [
    ['박민준 님이 비면 뭐가 멈춰요?', { person: 'minjun' }, ['병가']], ['고객 포털 개편 어떻게 되고 있어요?', { project: 'portal' }, ['50%', '고객 검수']], ['파트너 API 일정 알려 주세요', { project: 'pulse' }, ['파트너 통합 시험']],
    ['서윤지 님 언제 돌아와요?', { person: 'yunji' }, ['출장', '12월 3일(목)']], ['한지호 님 카드는 누가 받아요?', { person: 'jiho' }, ['휴가']], ['김유나 님 업무 알려 주세요', { person: 'yuna' }, ['UX서비스디자인팀 팀장', '고객 포털 개편']],
    ['강지석 님 지금 뭐 해요?', { person: 'jiseok' }, ['업무혁신 컨설턴트']], ['안유진 님 업무 알려 주세요', { person: 'yujin' }, ['정보보호팀 팀장']], ['오하나 님 업무 알려 주세요', { person: 'hana' }, ['클라우드플랫폼팀 팀장', '파트너 API']],
  ];
  const kinds = named.map(([q, want, words]) => { const r = copilot.reply(q, { me }); shape(r, q);
    ok(!['unknown', 'help'].includes(r.kind), `“${q}”에 답이 있어야 함 (${r.text})`);
    for (const [k, v] of Object.entries(want)) ok(r.focus?.[k] === v || r.refs.some((x) => x.t === k && x.id === v), `“${q}”: ${k} ${v} 를 가리켜야 함 (${JSON.stringify(r.focus)})`);
    for (const w of words) ok(said(r).includes(w), `“${q}”: ‘${w}’${engine.pp(w, '이/가')} 답에 있어야 함 (${said(r)})`);
    return r.kind; });
  const away = copilot.reply('누가 자리를 비워요?', { me }); shape(away, '누가 자리를 비워요?'); ok(away.kind === 'away' && ['minjun', 'yunji', 'jiho'].every((id) => away.rows.some((x) => x.who === id) || away.refs.some((x) => x.t === 'person' && x.id === id)), `앞으로 두 주의 부재에 짧은 변동 셋이 보여야 함 (${said(away)})`);
  const gap = copilot.reply('받을 사람이 없는 카드 알려 주세요', { me }); shape(gap, '빈자리'); ok(gap.kind === 'gap' && gap.rows.length > 0, '빈자리 카드');
  return `처음 질문 ${first.join(' ')} | 짚은 질문 ${kinds.join(' ')}`;
});

await test('11.11', '업무 그래프: 프로젝트별 묶음에 모든 점이 자리를 잡고, 배경의 사람과 카드가 들어 있다', () => {
  fresh();
  const list = cardsView.allCards(), g = graph.grouped(list, cardsView.stateOf), pos = graph.arrange(g, new Map());
  none(g.nodes.filter((n) => { const p = pos.get(n.id); return !p || !Number.isFinite(p.x) || !Number.isFinite(p.y); }).map((n) => n.id), '자리를 잡지 못한 점');
  none(dup(g.nodes.map((n) => n.id)), '두 번 나온 점'); none(g.edges.filter((e) => !g.by.has(e.a) || !g.by.has(e.b)).map((e) => `${e.a}-${e.b}`), '끝이 없는 선');
  none(myCardIds.filter((id) => !g.by.has(`c:${id}`)), '그래프에 없는 배경 카드'); none(myPeople.filter((id) => !g.nodes.some((n) => n.t === 'person' && n.key === id)), '그래프에 없는 배경 사람');
  ok(['portal', 'pulse'].every((id) => g.nodes.some((n) => n.t === 'project' && n.key === id)), '배경 프로젝트의 묶음');
  ok(MORE.absences.every((a) => g.nodes.some((n) => n.t === 'person' && n.key === a.owner && n.away)), '자리를 비우는 사람에게 변동이 붙어 있어야 함');
  const b = graph.bounds(g, pos); ok(Number.isFinite(b.w) && Number.isFinite(b.h) && b.w > 0 && b.h > 0, '그래프의 크기');
  const w = graph.world(list, cardsView.stateOf, { file: true }); none(w.edges.filter((e) => !w.nodes.some((n) => n.id === e.a) || !w.nodes.some((n) => n.id === e.b)).map((e) => `${e.a}-${e.b}`), '넘기는 그래프의 끝이 없는 선');
  ok(graph.toText(w, TODAY).includes('고객 포털 개편') && JSON.stringify(graph.toJSON(w, TODAY)).includes('ab-minjun'), '넘기는 그래프에 배경 프로젝트와 변동이 들어 있어야 함');
  return `점 ${g.nodes.length}개 (프로젝트 ${g.nodes.filter((n) => n.t === 'project').length}, 사람 ${g.nodes.filter((n) => n.t === 'person').length}, 카드 ${g.nodes.filter((n) => n.t === 'card').length}), 선 ${g.edges.length}개`;
});

await test('11.12', '배경의 글: 군더더기 글자와 빈 값이 없고, 요일이 맞고, 처음의 이야기(story)를 가리키는 사람과 프로젝트가 남아 있지 않다', () => {
  const text = JSON.stringify(MORE), DOW = ['일', '월', '화', '수', '목', '금', '토'];
  ok(!GLYPH.test(text), '가운뎃점, 줄표, 화살표 글자'); ok(!/undefined|NaN|\[object/.test(text), '빈 값');
  const wrong = [...text.matchAll(/(\d{1,2})월 (\d{1,2})일\(([일월화수목금토])\)/g)].filter(([, m, d, w]) => DOW[new Date(2026, m - 1, d).getDay()] !== w).map((x) => x[0]);
  none([...new Set(wrong)], '요일이 틀린 날짜');
  none([...text.matchAll(/(Atlas|Orbit|Pulse|Aurora|Bridge|Harbor|Studio|Desk)/g)].map((x) => x[0]), '가상 회사 자료의 프로젝트 암호명');
  // 처음의 이야기에만 있는 것: 사람의 이름, 프로젝트의 이름과 별칭, 사람과 프로젝트의 번호. doyun 은 이 세계에서 이도윤이라서 번호는 같아도 된다
  const names = [...Object.values(story.people).map((p) => p.name), ...story.projects.filter((p) => p.id !== 'CM').flatMap((p) => [p.name, ...p.aliases.filter((a) => a.length >= 3 && a !== '파트너')]), '한지우', '모바일 앱', '온보딩 허브'];
  none([...new Set(names)].filter((n) => text.includes(n)), '처음의 이야기를 가리키는 글');
  const storyIds = [...Object.keys(story.people).filter((id) => id !== 'doyun'), ...story.projects.filter((p) => p.id !== 'CM').map((p) => p.id), ...story.workCards.map((w) => w.id), ...templatesOf(story.absences).map(({ t }) => t.id), ...Object.keys(story.messages)];
  const refs = new Set([...MORE.work.flatMap((w) => [w.who, w.p]), ...MORE.calendar.flatMap((e) => [e.who, e.p]), ...MORE.members, ...MORE.partners, ...Object.keys(MORE.spare), ...MORE.projects.flatMap((p) => [p.delegate, p.board]),
    ...MORE.workCards.flatMap((w) => [w.who, w.p, w.backup]), ...Object.values(MORE.workDetail).flatMap((d) => [...srcOf(d), ...peopleOf(d)]),
    ...MORE.absences.flatMap((a) => [a.owner, a.pm, a.primary, ...Object.keys(a.candidates), ...a.unavailable.map((u) => u.id), ...a.events.flatMap((e) => [e.change.person, e.change.card]), ...a.sources.flatMap((s) => s.items), ...a.templates.flatMap((t) => [t.project, ...srcOf(t), ...peopleOf(t)])]),
    ...MORE.facts.flatMap((x) => [x.s, x.o]), ...MORE.timeline.flatMap((e) => [e.card, e.by, ...(e.src || [])])].filter(Boolean));
  none(storyIds.filter((id) => refs.has(id)), '처음의 이야기의 번호를 가리키는 곳');
  return `글자 ${text.length.toLocaleString('ko-KR')}자, 가리키는 번호 ${refs.size}개 가운데 처음의 이야기의 것 0개`;
});

await test('11.13', '짧은 변동 셋과 파트너 API의 약속: 종류가 서로 다르고, PM은 박성훈 님이고, 배수민 님의 카드와 일정이 12월 4일과 11일에 걸려 있다', () => {
  eq(MORE.absences.map((a) => [a.id, a.kind, a.term, !!a.sudden, a.pm]), [['ab-minjun', '병가', 'short', true, PM], ['ab-yunji', '출장', 'short', false, PM], ['ab-jiho', '휴가', 'short', false, PM]], '변동');
  ok(MORE.absences.every((a) => a.start >= '2026-11-30' && a.end <= '2026-12-08' && Object.keys(a.candidates).length >= 2 && Object.keys(a.candidates).length <= 3 && a.events.length >= 1 && a.events.length <= 2), '기간은 11월 30일에서 12월 8일 사이, 후보 두세 명, 조건 변화 한두 개');
  const inTeam = (id) => MORE.work.some((w) => w.who === id && ['portal', 'pulse'].includes(w.p));
  none(MORE.absences.filter((a) => ['soomin', 'taeoh', 'sunghun', 'haram'].includes(a.owner) || !inTeam(a.owner)).map((a) => a.id), '자리를 비우면 안 되는 사람');
  // 배수민, 문태오, 유하람은 핵심 이야기의 대안 계산이 그 시간을 센다. 다른 변동의 후보나 대무자로 쓰지 않는다
  none(MORE.absences.flatMap((a) => Object.keys(a.candidates).concat(a.primary)).concat(MORE.workCards.map((w) => w.backup)).filter((id) => ['soomin', 'taeoh', 'haram'].includes(id)), '후보나 대무자로 쓰면 안 되는 사람');
  none(MORE.work.concat(MORE.calendar).filter((x) => x.who === 'taeoh' || x.who === 'haram').map((x) => x.who), '배경 프로젝트에 넣으면 안 되는 사람');
  const pulse = MORE.projects.find((p) => p.id === 'pulse'), mine_ = MORE.workCards.filter((w) => w.who === 'soomin');
  eq([pulse.name, pulse.short, pulse.delegate, pulse.events.map((e) => [e.day, e.label, !!e.key])], ['바른물류 파트너 API 연계 개선', '파트너 API', 'soomin', [['2026-12-04', '파트너 통합 시험', false], ['2026-12-11', '연계 개선 배포', true]]], '파트너 API');
  eq([mine_.length, mine_.every((w) => w.p === 'pulse'), mine_.some((w) => w.due === '2026-12-04'), mine_.some((w) => w.due === '2026-12-11')], [4, true, true, true], '배수민 님의 평소 카드');
  ok(['2026-12-03', '2026-12-04'].every((d) => MORE.calendar.some((e) => e.who === 'soomin' && e.p === 'pulse' && e.day === d && e.time)), '배수민 님의 12월 3일과 4일 통합 시험');
  ok(MORE.work.filter((w) => w.p === 'pulse').map((w) => w.who).sort().join() === ['chaeeun', 'doyun', 'hana', 'seohyun', 'seongmin', 'soomin', 'sunghun', 'yujin'].sort().join(), '파트너 API의 사람');
  ok(MORE.work.some((w) => w.who === PM && w.p === 'portal') && MORE.work.some((w) => w.who === PM && w.p === 'pulse'), '두 프로젝트의 PM');
  // 그 사이에 일어난 일
  const kinds = MORE.timeline.map((e) => e.kind);
  ok(MORE.timeline.length >= 6 && MORE.timeline.length <= 8 && MORE.timeline.every((e) => e.at >= '2026-11-30T00:00' && e.at <= '2026-12-04T23:59' && myTemplates.some((t) => t.id === e.card)), '일어난 일은 여섯에서 여덟, 11월 30일에서 12월 4일 사이, 배경의 인수인계 카드에');
  ok(['answered', 'handed', 'executed', 'decided'].every((k) => kinds.includes(k)) && kinds.every((k) => ['answered', 'handed', 'executed', 'decided'].includes(k)), `일어난 일의 종류가 섞여 있어야 함 (${kinds.join(' ')})`);
  ok(MORE.timeline.every((e, i, a) => !i || a[i - 1].at <= e.at) && MORE.absences.every((a) => MORE.timeline.some((e) => a.templates.some((t) => t.id === e.card) && e.at.slice(0, 10) >= a.start && e.at.slice(0, 10) <= a.end)), '시간 순서이고 변동마다 그 사이에 일어난 일이 있어야 함');
  ok(MORE.timeline.every((e) => { const a = MORE.absences.find((x) => x.templates.some((t) => t.id === e.card)); return e.at.slice(0, 10) >= a.start && e.at.slice(0, 10) <= a.end && e.by !== a.owner; }), '일은 그 사람이 자리를 비운 동안에, 다른 사람이나 에이전트가 처리');
  return `변동 ${MORE.absences.map((a) => `${P.people[a.owner]?.name || a.owner} ${a.kind} ${a.start.slice(5)}~${a.end.slice(5)}`).join(', ')} | 일어난 일 ${kinds.join(' ')}`;
});

// ---------------------------------------------------------------- 손으로 살필 때
function showPlan() {
  fresh();
  return P.absences.map((a) => {
    act.absence(a.id); if (!store.live().collected) act.collect();
    const c = store.ctx(), cmp = engine.compare ? engine.compare(c, 'keep') : null, qs = store.openQuestions();
    return { id: a.id, who: P.people[a.owner]?.name, kind: a.kind, delay: engine.delay(a, store.live(), TODAY)?.text || '', questions: qs.map((q) => q.id),
      cards: c.cards.map((x) => ({ id: x.id, hours: x.hours, draft: x.draft ?? null, due: x._due, level: engine.importance(x, c).label, rel: Object.fromEntries(Object.entries(x._rel).map(([k, v]) => [k, `${v.v} ${v.why}`])) })),
      best: cmp?.best, why: cmp?.why, alts: cmp?.alts.map((x) => ({ id: x.id, routes: x.routes, high: x.high, strange: x.strange, unauth: x.unauth, drafts: x.drafts, score: x.score, busiest: x.busiest && `${x.busiest.id} ${x.busiest.hours}/${x.busiest.cap}`, sameAs: x.sameAs })) };
  });
}
if (show) {
  let out;
  try {
    const me = Q.get('me') || accounts[0];
    out = show === 'plan' ? showPlan()
      : show === 'cards' ? (fresh(), cardsView.allCards().map((c) => `${c.id} ${c.p} ${P.people[c.who]?.name} [${cardsView.stateOf(c)}] 빈칸 ${c.gaps} ${c.due || '상시'} ${c.cover ? c.cover.to : '-'} ${c.title}`))
        : (fresh(me), Q.getAll('q').map((q) => { const r = copilot.reply(q, { me }); return { q, kind: r.kind, text: r.text, rows: r.rows.map((x) => `${x.tone ? `[${x.tone}] ` : ''}${x.text}${x.value ? ` (${x.value})` : ''}`), focus: r.focus, error: r.error }; }));
  } catch (e) { out = { error: String(e?.stack || e) }; }
  document.title = 'SHOW'; document.getElementById('out').textContent = JSON.stringify(out, null, 1);
} else {
  const pass = results.filter((r) => r.ok).length;
  document.title = `${pass === results.length ? 'PASS' : 'FAIL'} ${pass}/${results.length}`;
  document.getElementById('out').textContent = JSON.stringify(results, null, 1);
}
