// 업무 카드: 누가 어떤 업무를 맡는지, 그 업무가 카드로 어떻게 관리되는지, 누구에게 넘어가고 있는지 본다.
// 카드는 AI가 보드, 문서, 메신저, 메일에서 평소에 모아 둔다. 그때그때 할 일만이 아니라 그 사람의 노하우(순서, 판단 기준, 조심할 것, 묻고 답하기)를 담은 매뉴얼이다.
// 카드 한 장은 상황, 배경, 평가, 제안 네 칸의 핵심 낱말이 먼저 보인다. 프로젝트별, 사원별, 업무별로 묶어 본다.
import { projects, people, org, work, absences, workCards, workDetail, spare, calendar } from '../data.js';
import { state, live, plan, act, clock, visibleAbsences, subscribe, onSeat, preDay, amPm } from '../store.js';
import { STEPS, progress, sixW, nameOf, fmtShort, fmtDay, bizDays, buildCtx, importance, relLabel, isLong, pp } from '../engine.js';
import { esc, icon, ptag, avatar, meter, info, vtoken, markup, openPop, toast, dayLeft, period } from '../ui.js';
import { hbadge, cardHTML, sixState, blankNotes, recvWord, KINDS } from './card.js';
import { skillDoc, skillData } from '../skillpack.js';
import { deckOpen, deckHTML, deckActions, fillButton, fromLink } from './filldeck.js';

export { afterRender } from './filldeck.js'; // 빈자리 채우기를 열고 닫을 때 초점을 옮긴다 (main.js 가 다시 그린 뒤에 부른다)

export { KINDS };
let group = 'project', only = '', find = ''; // 묶는 방식, 한 가지 상태만 보기(빈자리, 확인 필요), 찾는 말
export const setGroup = (v) => { group = ['project', 'person', 'kind'].includes(v) ? v : 'project'; };
export const setProject = () => {}; // 예전 주소(project=)를 받아도 깨지지 않게 둔다
export const setRisky = (v) => { only = v ? 'gap' : ''; };
onSeat(() => { find = ''; only = ''; lastAsk = ''; }); // 계정이 바뀌면 찾던 말과 거르던 것을 지운다
const STALE = 10; // 평일 열흘 넘게 그대로면 오래된 카드로 본다
const srcCount = (c) => new Set(['due', 'next', 'done', 'approver', 'rule'].flatMap((k) => c[k]?.src || []).concat((c.files || []).flatMap((x) => x.src || []), (c.contacts || []).flatMap((x) => x.src || []), c.inputs || [])).size;
const tplCtx = (a) => buildCtx(a, { cards: a.templates, conditions: [], today: preDay, wishes: [] });

// 모든 업무 카드를 한 모양으로 모은다. 자리를 비우는 사람의 카드에는 받을 사람과 진행 상태를, 나머지에는 평소에 정해 둔 받을 사람을 붙인다.
// 한 번 그릴 때 여러 곳에서 부르므로, 상태가 바뀔 때까지는 모아 둔 것을 다시 쓴다.
let memo = null;
subscribe(() => { memo = null; });
export function allCards() {
  if (memo) return memo;
  const today = clock().day, out = [];
  for (const a of absences) {
    const l = live(a.id), pl = l.collected ? plan(a.id) : null, c0 = pl ? pl.ctx : tplCtx(a), cards = l.collected ? l.cards : a.templates, routes = l.confirmed?.routes || pl?.routes || {};
    for (const c of cards) {
      const to = routes[c.id] || (c.skill ? 'agent' : null), pre = to === 'pre', x = c0.cards.find((k) => k.id === c.id), imp = x ? importance(x, c0) : null; // pre: 떠나기 전에 직접 끝내는 카드
      out.push({ id: c.id, p: c.project, who: a.owner, title: c.title, short: c.short || '', due: c.due?.v || '', abs: a, full: true, checked: !!l.reviewed[c.id] || !!l.confirmed, gaps: sixW(c).filter((w) => !w.ok).length, src: srcCount(c),
        summary: c.summary, cycle: c.cycle || '', hours: c.hours, kind: c.kind === 'skill' ? 'skill' : c.due?.v ? 'deadline' : 'inbox', why: c.why || '', next: c.next?.v || '', level: imp ? { id: imp.level, label: imp.label } : null,
        know: { steps: Array.isArray(c.steps) ? c.steps.length : 0, cautions: Array.isArray(c.cautions) ? c.cautions.length : 0, faq: (c.faq || []).filter((f) => f.a).length, files: c.files?.length || 0 }, skill: c.skill || null, raw: c, pre,
        cover: to ? { to, soft: !l.confirmed && to !== 'agent', state: l.handoff[c.id]?.state } : null });
    }
  }
  // 팀 카드의 받을 사람: 에이전트가 맡는 반복 업무, PM이 빈자리 채우기에서 정한 사람(picked, 누가 왜 정했는지 함께), 평소에 정해 둔 대무자 순으로 본다
  for (const w of workCards) { const raw = teamCard(w), imp = importance({ ...raw, _due: raw.due?.v || '' }, { today }), pick = state.team?.covers?.[w.id];
    out.push({ ...w, short: raw.short, due: raw.due?.v || '', full: false, gaps: sixW(raw).filter((x) => !x.ok).length, src: Math.max(w.src || 0, srcCount(raw)), stale: bizDays(w.updated, today) > STALE, kind: w.auto ? 'skill' : raw.due?.v ? 'deadline' : 'inbox', why: raw.why, next: raw.next?.v || '', level: { id: imp.level, label: imp.label },
      know: { steps: raw.steps.length, cautions: raw.cautions.length, faq: raw.faq.filter((x) => x.a).length, files: raw.files.length }, skill: null, raw, pre: false, cover: w.auto ? { to: 'agent' } : pick && people[pick.to] ? { to: pick.to, backup: true, picked: true, by: pick.by, why: pick.why || '' } : w.backup ? { to: w.backup, backup: true } : null }); }
  return (memo = out);
}
// 자리를 비우지 않는 사람의 카드도 같은 여섯 칸을 갖는다. 자료에서 읽은 내용(workDetail) 위에 담당자가 직접 채운 칸을 얹는다.
const blank = () => ({ v: '', src: [], by: 'ai' });
function teamCard(w) {
  const d = workDetail[w.id] || {}, fills = state.team?.fills?.[w.id] || {};
  const c = { id: w.id, project: w.p, kind: d.kind || (w.auto ? 'skill' : w.due ? 'deadline' : 'inbox'), from: ['board'], title: w.title, short: d.short || '', summary: w.summary, cycle: w.cycle, why: d.why || '',
    due: d.due ? { ...d.due } : { v: w.due || '', src: [], by: 'ai' }, next: d.next ? { ...d.next } : blank(), done: d.done ? { ...d.done } : blank(), approver: d.approver ? { ...d.approver } : blank(), ...(d.rule ? { rule: { ...d.rule } } : {}),
    files: (d.files || []).map((x) => ({ ...x })), systems: d.systems || [], contacts: d.contacts || [], steps: d.steps || [], cautions: d.cautions || [], faq: d.faq || [],
    required: d.required || ['why', 'next', 'done', ...(w.due ? ['due'] : [])], hours: d.hours ?? w.hours ?? 2, external: !!d.external, approval: 'none', tags: d.tags || [] };
  for (const [k, f] of Object.entries(fills)) {
    if (f.ok) { if (c[k]?.v) c[k] = { ...c[k], by: 'me' }; continue; }
    if (k.startsWith('faq:')) { c.faq = c.faq.map((x) => (x.id === k.slice(4) ? { ...x, a: f.v, src: [], found: false } : x)); continue; } // 답이 없던 물음에 담당자가 답했다
    if (k === 'why') c.why = f.v;
    else if (k === 'files') c.files = c.files.length ? c.files.map((x) => (!x.where || (x.local && !x.kept) ? { ...x, where: f.v, local: false, kept: true, by: 'me' } : x)) : [{ name: '자료', where: f.v, src: [], by: 'me' }];
    else c[k] = { v: f.v, src: [], by: 'me' };
  }
  return c;
}
// 아직 열려 있는 요청: 그 카드에 빈칸이 남아 있는 동안만 요청으로 친다. 다 채워지면 저절로 닫힌다.
// 채워 달라는 까닭: 그 사람이 곧 자리를 비우거나, 기한이 가깝거나. 요청과 함께 간다
const whyAsk = (c) => { const a = absences.find((x) => x.owner === c.who && x.end >= clock().day);
  return a ? `${isLong(a) ? `${fmtShort(a.lastDay || a.start)}까지 근무하셔서` : `${fmtShort(a.start)}부터 자리를 비우셔서`} 그 전에 필요해요` : c.due ? `기한이 ${fmtShort(c.due)}이라 그 전에 필요해요` : '이어받을 사람이 이 칸을 보고 일해요'; };
export const openAsks = (list = allCards()) => (state.team?.asks || []).map((a) => ({ ...a, c: list.find((c) => c.id === a.card) })).filter((a) => a.c && a.c.gaps > 0 && a.c.who === a.to);
// PM이 먼저 봐야 할 것: 받을 사람이 없는 카드, 다시 확인할 카드
export const cardFacts = (list = allCards()) => ({ total: list.length, none: list.filter((c) => stateOf(c) === 'gap'), todo: list.filter((c) => stateOf(c) === 'check') });
// 다음 주에 자리에 있는 사람과 더 받을 수 있는 시간
export function spareFacts() {
  const week = ['2026-11-30', '2026-12-04'], off = absences.filter((a) => a.start <= week[1] && a.end >= week[0]);
  const whole = off.filter((a) => a.start <= week[0] && a.end >= week[1]).map((a) => a.owner), ids = Object.keys(spare);
  return { here: ids.filter((id) => !whole.includes(id)), away: off.map((a) => a.owner), hours: ids.filter((id) => !whole.includes(id)).reduce((n, id) => n + spare[id], 0) };
}
// 그날 그 사람이 하는 일: 자리를 비웠는지, 그날 잡힌 일정, 가까운 마감, 상시로 맡은 일, 대신 맡고 있는 카드
export function doing(id, day, list = allCards()) {
  const away = absences.find((a) => a.owner === id && a.start <= day && day <= a.end) || null, mine = list.filter((c) => effectiveOwner(c, day) === id);
  return { away, events: calendar.filter((e) => e.who === id && e.day === day),
    next: mine.filter((c) => c.due && c.due >= day).sort((x, y) => x.due.localeCompare(y.due)).slice(0, 2), always: mine.filter((c) => !c.due),
    got: list.filter((c) => c.full && c.who !== id && effectiveOwner(c, day) === id) };
}

// ---------------------------------------------------------------- 카드 한 장
// 열매, 카드, 그래프의 점이 같은 세 가지 상태를 쓴다. 이어짐: 확인했고 받을 사람이 있다. 확인 필요: 빈칸이 있거나 아직 확정 전이다. 빈자리: 받을 사람이 없다.
export const stateOf = (c) => (!c.cover || ['declined', 'rejected'].includes(c.cover.state) ? 'gap'
  : !c.checked || c.gaps || c.stale || c.cover.soft || ['requested', 'accepted'].includes(c.cover.state) ? 'check' : 'ok');
// 원 담당자는 이력으로 남기고, 승인된 이전만 적용 기간의 실제 담당으로 센다.
export const effectiveOwner = (c, day) => c.full && c.cover?.state === 'approved' && people[c.cover.to]
  && c.abs.start <= day && (c.abs.term === 'long' || day <= c.abs.end) ? c.cover.to : c.who;
export const STATE = { ok: '이어짐', check: '확인 필요', gap: '빈자리' };
export const STATE_HINT = { ok: '필요한 확인과 배정이 끝났어요', check: '빈칸이 있거나 아직 확정 전이에요', gap: '받을 사람이 없거나 배정을 다시 정해야 해요' };
const roleOf = (c) => work.find((w) => w.who === c.who && w.p === c.p)?.task || people[c.who].role;
const hay = (c) => `${c.title} ${people[c.who].name} ${roleOf(c)} ${c.summary || ''} ${projects.find((p) => p.id === c.p)?.name || ''}`.toLowerCase();
const byDue = (a, b) => (a.due || '9').localeCompare(b.due || '9') || a.title.localeCompare(b.title);
// 받을 사람. 수락하기 전에는 받을 사람, 수락한 뒤에는 받은 사람이라고 부르고, 추천일 뿐이면 추천이라고 적는다.
export function coverHTML(c) {
  if (c.cover?.to === 'pre') return `<span class="wcard-cover">${icon('check')}<span>떠나기 전에 끝내요</span></span>`;
  if (!c.cover) return `<span class="wcard-cover" data-none>${icon('user-x')}받을 사람 없음</span>`;
  const { to } = c.cover;
  if (to === 'agent') return `<span class="wcard-cover">${avatar(to)}<span>에이전트가 해요</span>${c.cover.state ? hbadge(c.cover.state) : ''}</span>`;
  // PM이 빈자리 채우기에서 정한 사람이면 그렇게 적고, 누가 왜 정했는지는 올리면 나온다
  const by = c.cover.picked ? ` title="${esc(`${nameOf(c.cover.by)}${pp(nameOf(c.cover.by), '이/가')} 정했어요${c.cover.why ? `. ${c.cover.why}` : ''}`)}"` : '';
  return `<span class="wcard-cover"${c.cover.soft ? ' data-soft' : ''}${by}>${people[to] ? `<small>${recvWord(c.cover.state)}</small>` : ''}${avatar(to)}<span>${esc(nameOf(to))}</span>${c.cover.state ? hbadge(c.cover.state) : c.cover.soft ? '<small>추천</small>' : c.cover.picked ? '<small>PM이 정함</small>' : ''}</span>`;
}
// 빈칸과 오래된 카드의 표시. 빈칸은 수가 아니라 어느 칸인지 적는다. 카드의 겉과 사람 화면의 줄이 같은 표시를 쓴다.
const blanksOf = (c) => sixW(c.raw).filter((w) => !w.ok).map((w) => w.label);
const flagsHTML = (c) => `${c.gaps ? `<span class="wcard-flag" data-need>빈칸: ${blanksOf(c).join(', ')}</span>` : ''}${c.stale ? '<span class="wcard-flag" title="평일 열흘 넘게 그대로예요">오래됨</span>' : ''}`;
// 카드의 겉은 네 줄이다: 상황(언제, 며칠 남았나), 배경(왜), 평가(중요도, 빈칸), 제안(다음 행동, 받을 사람). 줄마다 이름이 왼쪽에 있다.
// 근거와 노하우의 수는 카드를 열면 나온다. 프로젝트별로 묶은 자리에서는 프로젝트 이름을 다시 적지 않는다.
export function cardTile(c, i = 0, o = {}) {
  const today = clock().day, st = stateOf(c), why = c.why || c.summary || '';
  const when = c.due ? `${vtoken(fmtShort(c.due), 'date')}<small>${dayLeft(c.due, today)}</small>` : `<b>상시</b>${c.cycle && c.cycle !== '상시' ? `<small>${esc(c.cycle.replace(/^상시, /, ''))}</small>` : ''}`;
  const flags = `${c.level ? `<span class="sb-imp" data-level="${c.level.id}">중요도 ${c.level.label}</span>` : ''}${flagsHTML(c)}${o.asked ? '<span class="wcard-flag" data-soft>채워 달라고 함</span>' : ''}`;
  // 받을 사람이 없는 카드는 위의 상태가 빈자리라고 알리므로 여기서 다시 적지 않는다
  const to = o.from ? `<span class="wcard-cover">${avatar(c.who)}<span>${esc(nameOf(c.who))}에게서</span>${c.cover?.state ? hbadge(c.cover.state) : c.cover?.soft ? '<small>추천</small>' : ''}</span>` : c.cover ? coverHTML(c) : '';
  const row = (label, body, k) => (body ? `<span class="sb-cell" data-k="${k}"><em>${label}</em><span class="sb-body">${body}</span></span>` : ''); // data-k: 간단히 보기가 줄을 고르는 이름표
  return `<li class="wcard" data-state="${st}" data-kind="${c.kind}" data-p="${c.p}" data-hay="${esc(hay(c))}" style="--d:${Math.min(i, 12)};view-transition-name:wc-${c.id}"><button class="wcard-main" data-act="wcard" data-id="${c.id}" aria-label="${esc(`${c.title}, ${nameOf(c.who)}, ${STATE[st]}`)}">
    <span class="wcard-top">${o.ptag === false ? '' : ptag(c.p)}<span class="wcard-kind">${KINDS[c.kind][0]}</span><span class="wcard-state" data-state="${st}" title="${STATE_HINT[st]}"><i class="fruit-dot" data-state="${st}"></i>${STATE[st]}</span></span>
    <span class="wcard-title">${esc(c.title)}</span>
    ${o.owner === false ? '' : `<span class="wcard-owner">${avatar(c.who)}<b>${esc(people[c.who].name)}</b><small>${esc(roleOf(c))}</small></span>`}
    <span class="sb">${row('상황', when, 'when')}${row('배경', why ? `<span class="sb-text">${markup(why)}</span>` : '', 'why')}${row('평가', flags || '<span class="sb-ok">확인했어요</span>', 'eval')}${row('제안', `${c.next ? `<span class="sb-text">${markup(c.next)}</span>` : ''}${to}`, 'next')}</span></button></li>`;
}

// ---------------------------------------------------------------- 묶어 보기
const awayOf = (id) => absences.find((x) => x.owner === id);
function personHead(id, n) {
  const a = awayOf(id), l = a && live(a.id), pr = a && progress(l), jobs = work.filter((w) => w.who === id);
  return `<button class="wb-who" data-act="open-person" data-id="${id}">${avatar(id, 32)}<span class="wb-name"><b>${esc(people[id].name)}</b><small>${esc(jobs.map((w) => w.task).join(', ') || people[id].role)}</small></span></button>
    ${a ? `<span class="wb-away">${esc(a.kind)} ${esc(period(a))}</span><span class="wb-stage">${pr.finished ? '넘길 준비 끝' : `${STEPS[pr.at].label} 차례`}</span>` : spare[id] != null ? `<span class="wb-spare">다음 주 ${spare[id]}시간 여유</span>` : ''}<span class="wb-n">카드 ${n}장</span>`;
}
function groups(list) {
  const none = (cs) => cs.filter((c) => !c.cover).length, tail = (cs) => `<span class="wb-n">카드 ${cs.length}장${none(cs) ? `<b>빈자리 ${none(cs)}장</b>` : ''}</span>`;
  if (group === 'person') return [...org.members, ...org.partners].filter((id) => list.some((c) => c.who === id)).map((id) => { const cs = list.filter((c) => c.who === id).sort(byDue); return { key: id, head: personHead(id, cs.length), cards: cs, o: { owner: false } }; });
  if (group === 'kind') return Object.entries(KINDS).map(([k, [label, ic, note]]) => { const cs = list.filter((c) => c.kind === k).sort(byDue); return { key: k, head: `<span class="wb-title">${icon(ic)}<b>${label}</b></span><span class="wb-key">${note}</span>${tail(cs)}`, cards: cs, o: {} }; }).filter((g) => g.cards.length);
  return projects.map((p) => { const cs = list.filter((c) => c.p === p.id).sort((a, b) => org.members.indexOf(a.who) - org.members.indexOf(b.who) || byDue(a, b)), key = p.events.find((e) => e.key);
    return { key: p.id, head: `<span class="wb-title">${ptag(p.id)}</span>${p.progress != null ? `<span class="board-prog">${meter(p.progress)}<small>진척 ${Math.round(p.progress * 100)}%</small></span>` : ''}${key ? `<span class="wb-key">${icon('flag')}${fmtShort(key.day)} ${esc(key.label)}</span>` : ''}${tail(cs)}`, cards: cs, o: { ptag: false } }; }).filter((g) => g.cards.length);
}

export function cardsView() {
  fromLink(); if (deckOpen()) return deckHTML(allCards()); // 빈자리 채우기를 열면 카드 더미가 이 자리를 대신한다
  const all = allCards(), words = find.trim().toLowerCase().split(/\s+/).filter(Boolean), count = (s) => all.filter((c) => stateOf(c) === s).length;
  const shown = all.filter((c) => (!only || stateOf(c) === only) && words.every((w) => hay(c).includes(w))), gs = groups(shown);
  const tabs = [['project', '프로젝트별'], ['person', '사원별'], ['kind', '업무별']], asked = new Set(openAsks(all).map((a) => a.card));
  // 먼저 볼 카드만 거르는 단추 둘: 빈자리, 확인 필요. 카드의 상태 이름을 그대로 쓴다.
  const pick = (s) => (count(s) ? `<button class="chip" data-act="wb-only" data-s="${s}" aria-pressed="${only === s}" title="${STATE_HINT[s]}"><i class="fruit-dot" data-state="${s}"></i>${STATE[s]} ${count(s)}장</button>` : '');
  return `<header class="page-head"><div><h1 class="h-lg">업무 카드 ${info('extract')}</h1><p class="muted">${amPm() ? 'AI가 보드, 문서, 메신저에서 모은 업무와 노하우예요' : '팀의 업무와 노하우가 카드로 모여 있어요'}</p></div>
    <div class="page-actions"><label class="wb-find">${icon('search')}<span class="sr-only">카드 찾기</span><input class="input" data-draft="cardfind" placeholder="카드, 사람, 프로젝트 찾기" value="${esc(find)}"></label>
      <span class="wb-only" role="group" aria-label="한 가지 상태만 보기">${pick('gap')}${pick('check')}</span>${fillButton(all)}
      <div class="seg" role="group" aria-label="묶는 방식" style="--i:${tabs.findIndex((t) => t[0] === group)};--n:3">${tabs.map(([id, label]) => `<button aria-pressed="${group === id}" data-act="wb-group" data-g="${id}">${label}</button>`).join('')}</div>
    </div></header>
  <div class="wb" data-group="${group}">${gs.map((g) => `<section class="wb-proj" data-g="${g.key}"><header>${g.head}</header><ul class="deck">${g.cards.map((c, i) => cardTile(c, i, { ...g.o, asked: asked.has(c.id) })).join('')}</ul></section>`).join('')
    || `<div class="empty"><p>${words.length ? '찾는 카드가 없어요.' : only ? `${STATE[only]} 카드가 없어요.` : '카드가 없어요.'}</p></div>`}</div>
  <ul class="legend" aria-label="표시 읽는 법">${Object.entries(STATE).map(([k, v]) => `<li><i class="fruit-dot" data-state="${k}"></i>${v}<small>${STATE_HINT[k]}</small></li>`).join('')}</ul>`;
}

// ---------------------------------------------------------------- 카드 상세 (옆에서 열린다)
// 카드 본문, PM에게는 관련도, 그리고 이 카드가 지나온 길
function relHTML(c, c0) {
  const x = c0.cards.find((k) => k.id === c.id); if (!x?._rel) return '';
  const rows = Object.keys(c0.cand).map((id) => ({ id, v: x._rel[id].v, why: x._rel[id].why || x._rel[id].top || '' })).sort((a, b) => b.v - a.v);
  const near = allCards().filter((k) => k.id !== c.id && k.p === c.p && (k.who === c.who || (c.raw.contacts || []).some((t) => t.id === k.who))).slice(0, 4);
  const lv = (v) => (v >= 0.7 ? 'high' : v >= 0.4 ? 'mid' : 'low');
  return `<section class="rel"><h3 class="sec-title sub">관련도 ${info('relate')}</h3>
    <ul class="rel-list">${rows.map((r) => `<li${c.cover?.to === r.id ? ' data-cur' : ''}>${avatar(r.id)}<div><span class="rel-top"><b>${esc(nameOf(r.id))}</b><span class="imp" data-level="${lv(r.v)}">${relLabel(r.v * 100)}</span></span><small>${esc(r.why)}</small></div></li>`).join('')}</ul>
    ${near.length ? `<p class="rel-h">이어진 카드</p><ul class="prows">${near.map((k) => `<li><button class="prow" data-act="wcard" data-id="${k.id}"><span class="prow-title">${esc(k.title)}</span><span class="prow-meta"><span>${esc(nameOf(k.who))}</span>${k.due ? vtoken(fmtShort(k.due), 'date') : '<span>상시</span>'}</span></button></li>`).join('')}</ul>` : ''}</section>`;
}
function pathHTML(c) {
  const six = sixW(c.raw), okN = six.filter((w) => w.ok).length;
  const to = c.cover?.to === 'pre' ? '떠나기 전에 끝냄' : !c.cover ? '받을 사람 없음' : people[c.cover.to] ? `${recvWord(c.cover.state)} ${nameOf(c.cover.to)}${c.cover.soft ? ', 추천' : c.cover.picked ? `, ${nameOf(c.cover.by)}${pp(nameOf(c.cover.by), '이/가')} 정함` : ''}` : nameOf(c.cover.to);
  const steps = [['file-search', `자료 ${c.src}건에서 모음`], ['scan-text', `육하원칙 ${six.length}칸 가운데 ${okN}칸을 채움`], [c.checked ? 'user-check' : 'user', c.checked ? '담당자가 확인함' : '담당자가 아직 확인하지 않음'],
    ...(c.full ? [] : [['clock', `${fmtShort(c.updated)}에 마지막으로 바뀜`]]), [c.cover ? (c.full ? 'send' : 'users') : 'circle-dashed', to], ...(c.cover?.picked && c.cover.why ? [['info', c.cover.why]] : [])]; // 빈자리 채우기에서 정했으면 까닭도 남긴다
  return `<section><h3 class="sec-title sub">이 카드가 지나온 길 ${info('ground')}</h3><ol class="cpath">${steps.map(([ic, t]) => `<li>${icon(ic)}<span>${esc(t)}</span></li>`).join('')}</ol></section>`;
}
// 빈칸을 채워 달라는 요청. 빈칸이 있을 때만 나온다. 어느 칸이 왜 비었는지(파일 이름과 까닭까지) 적는다.
// 담당자에게는 누가 요청했는지, 다른 사람에게는 요청하는 단추가 보인다.
function askHTML(c) {
  const need = sixState(c.raw).filter((w) => w.s === 'need').map((w) => w.label); if (!need.length) return '';
  const asks = openAsks().filter((a) => a.card === c.id), sent = asks.find((a) => a.from === state.persona), why = blankNotes(c.raw).map((t) => `<small>${esc(t)}</small>`).join('');
  if (c.who === state.persona) return asks.length ? `<div class="ask-box" data-in>${avatar(asks[0].from)}<p><span><b>${esc(nameOf(asks[0].from))}${asks.length > 1 ? ` 외 ${asks.length - 1}명` : ''}</b>이 채워 달라고 했어요</span><small>빈칸: ${esc(need.join(', '))}. ${c.full ? '질문에 답하면 채워져요.' : '빨간 칸에 바로 적으면 돼요.'}</small></p>${c.full ? `<button class="btn" data-size="sm" data-variant="primary" data-act="ask-card" data-card="${c.id}">답하러 가기</button>` : ''}</div>` : '';
  return sent ? `<div class="ask-box" data-sent>${icon('send')}<p><span><b>${esc(nameOf(c.who))}</b>에게 채워 달라고 했어요</span><small>${fmtShort(sent.at)}에 요청. 빈칸: ${esc(need.join(', '))}${sent.why ? `. ${esc(sent.why)}` : ''}</small></p><button class="link xs" data-act="unask" data-id="${c.id}">요청 거두기</button></div>`
    : `<div class="ask-box">${icon('circle-alert')}<p><b>빈칸: ${esc(need.join(', '))}</b>${why}</p><button class="btn" data-size="sm" data-variant="primary" data-act="ask-fill" data-id="${c.id}">${icon('send')}채워 달라고 하기</button></div>`;
}
function receiveHTML(c) {
  if (!c.full || c.cover?.to !== state.persona || c.cover?.soft || c.cover.state !== 'requested') return '';
  return `<section class="ask-box" aria-label="업무 요청 응답"><p><b>이 업무를 맡을 수 있나요?</b><small>수락하면 PM의 승인을 기다려요.</small></p><div class="row-actions"><button class="btn" data-variant="primary" data-act="receive-card" data-id="${c.id}" data-st="accepted">수락</button><button class="btn" data-act="receive-card" data-id="${c.id}" data-st="declined">거절</button></div></section>`;
}
const metaOf = (c) => ({ who: c.who, role: roleOf(c), to: c.cover?.to, soft: !!c.cover?.soft, absence: c.abs || null, pm: c.abs?.pm });
export function cardPanelHTML(id) {
  const c = allCards().find((x) => x.id === id); if (!c) return '';
  const head = `<div class="panel-head"><h2>업무 카드</h2><button class="btn" data-size="sm" data-act="card-export" data-id="${c.id}">${icon('bot')}AI에게 넘기기</button><button class="icon-btn" data-act="close-panel" aria-label="닫기">${icon('x')}</button></div>`;
  if (!c.full) { // 팀 카드: 같은 육하원칙. 담당자는 빨간 칸을 그 자리에서 채우고, 다른 사람은 채워 달라고 요청한다
    const today = clock().day, c0 = { ab: { owner: c.who }, today, cards: [{ ...c.raw, _due: c.raw.due?.v || '' }], cand: {} };
    return `${head}<div class="panel-body">${askHTML(c)}${cardHTML(c.raw, { ctx: c0, today, to: c.cover?.to || null, owner: c.who === state.persona, team: true, fresh: state.teamFresh, kind: c.kind, src: c.src })}${pathHTML(c)}</div>`; }
  const a = c.abs, l = live(a.id), c0 = l.collected ? plan(a.id).ctx : tplCtx(a), edit = a.owner === state.persona && l.collected && !l.confirmed;
  return `${head}<div class="panel-body">${receiveHTML(c)}${askHTML(c)}${cardHTML(c.raw, { ctx: c0, today: clock().day, to: c.cover?.to || null, soft: !!c.cover?.soft, owner: edit, fresh: l.fresh, hstate: l.handoff[c.id]?.state, kind: c.kind, src: c.src })}${amPm() ? relHTML(c, c0) : ''}${pathHTML(c)}</div>`;
}

// ---------------------------------------------------------------- AI에게 넘기기: 카드를 스킬 문서와 데이터로
let exportAs = 'doc', exportFrom = null, lastAsk = '';
const exportText = (c) => (exportAs === 'doc' ? skillDoc(c.raw || c, metaOf(c)) : JSON.stringify(skillData(c.raw || c, metaOf(c)), null, 2));
function exportPop(el, c) {
  openPop(el, `<p class="pop-meta">${icon('bot')} AI에게 넘기기, ${exportAs === 'doc' ? '에이전트가 읽는 스킬 문서' : '프로그램이 읽는 데이터'}</p><p class="info-name">${esc(c.title)}</p><p class="info-what">받은 사람이 자기 AI에게 이 글을 주면 카드에 적힌 순서와 기준대로 이어서 해요. 비어 있는 칸은 비어 있다고 적혀요.</p>
    <div class="seg" role="group" aria-label="내보낼 모양" style="--i:${exportAs === 'doc' ? 0 : 1};--n:2"><button aria-pressed="${exportAs === 'doc'}" data-act="export-as" data-v="doc" data-id="${c.id}">스킬 문서</button><button aria-pressed="${exportAs === 'json'}" data-act="export-as" data-v="json" data-id="${c.id}">데이터</button></div>
    <pre class="export-pre" tabindex="0">${esc(exportText(c))}</pre>
    <div class="row-actions"><button class="btn" data-variant="primary" data-act="export-copy" data-id="${c.id}">${icon('copy')}복사</button><button class="btn" data-act="export-save" data-id="${c.id}">${icon('download')}파일로 받기</button></div>`, 'export-pop');
}
const byId = (id) => allCards().find((x) => x.id === id);
export const actions = {
  ...deckActions(), // 빈자리 채우기 (filldeck.js)
  'receive-card'(el) {
    const c = byId(el.dataset.id), st = el.dataset.st;
    if (!c?.full || c.cover?.to !== state.persona || c.cover.state !== 'requested' || !['accepted', 'declined'].includes(st)) return;
    state.absenceId = c.abs.id;
    act.respond(c.id, st);
    toast(st === 'accepted' ? '수락했어요. PM이 승인하면 담당 업무에 반영돼요' : '거절했어요. PM이 배정을 다시 확인해요');
  },
  'wb-group'(el) { group = el.dataset.g; act.shift(); },
  'wb-only'(el) { only = only === el.dataset.s ? '' : el.dataset.s; act.shift(); }, // 다시 누르면 모두 보기
  // 카드를 누르면 옆에서 상세가 열린다. 자리를 비우는 사람의 카드는 그 사람의 인수인계 상태를 따라간다
  wcard(el) { const c = byId(el.dataset.id); if (!c) return; if (c.full) state.absenceId = c.abs.id; act.panel({ type: 'wcard', id: c.id }); },
  // 빈칸을 채워 달라고 담당자에게 요청한다
  'ask-fill'(el) { const c = byId(el.dataset.id); lastAsk = c?.id || ''; if (c && act.askFill(c.id, c.who, whyAsk(c))) toast(`${nameOf(c.who)}에게 빈칸을 채워 달라고 했어요`, { act: 'unask', label: '거두기', id: c.id }); },
  unask(el) { const id = el?.dataset?.id || lastAsk; if (id) act.unask(id); },
  'card-export'(el) { const c = byId(el.dataset.id); if (c) { exportFrom = el; exportPop(el, c); } },
  'export-as'(el) { exportAs = el.dataset.v; const c = byId(el.dataset.id); if (c && exportFrom?.isConnected) exportPop(exportFrom, c); },
  async 'export-copy'(el) { const c = byId(el.dataset.id); if (!c) return; try { await navigator.clipboard.writeText(exportText(c)); toast('복사했어요. 내 AI에게 붙여 넣으면 돼요'); } catch { toast('복사하지 못했어요. 글을 골라 직접 복사해 주세요'); } },
  'export-save'(el) {
    const c = byId(el.dataset.id); if (!c) return;
    const blob = new Blob([exportText(c)], { type: exportAs === 'doc' ? 'text/markdown' : 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `phew-${c.id}.${exportAs === 'doc' ? 'md' : 'json'}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); toast('파일로 받았어요');
  },
};
// 검색해 다시 그릴 때 입력 초점과 커서는 main.render가 보존한다.
export const inputs = { draft(el) { if (el.dataset.draft === 'cardfind') { find = el.value; act.refresh(); } } };

// ---------------------------------------------------------------- 사람 한 명
// 직무, 다음 주의 여유나 부재, 인수인계가 어디까지 왔는지, 넘겨받는 카드, 맡은 업무 카드를 한 장에 모은다.
const row = (c, from = false) => `<li><button class="prow" data-act="wcard" data-id="${c.id}"><span class="prow-title"><i class="fruit-dot" data-state="${stateOf(c)}"></i>${esc(c.title)}</span>
    <span class="prow-meta">${c.due ? vtoken(fmtShort(c.due), 'date') : '<span>상시</span>'}${flagsHTML(c)}</span>
    ${from ? `<span class="wcard-cover">${avatar(c.who)}<span>${esc(nameOf(c.who))}에게서</span>${c.cover.state ? hbadge(c.cover.state) : `<small>${c.cover.soft ? '추천' : ''}</small>`}</span>` : coverHTML(c)}</button></li>`;
export function personPanelHTML(id) {
  const p0 = people[id]; if (!p0) return '';
  const list = allCards(), mine = list.filter((c) => c.who === id), a = awayOf(id), l = a && live(a.id), pr = a && progress(l), can = a && visibleAbsences().includes(a);
  const jobs = work.filter((w) => w.who === id), getting = list.filter((c) => c.full && c.cover?.to === id);
  const to = {}; for (const c of mine) if (c.full && c.cover) (to[c.cover.to] ||= { n: 0, soft: c.cover.soft }).n++;
  const none = mine.filter((c) => !c.cover).length;
  const now = a ? `<div class="pp-box" data-away><p class="pp-line"><b>${esc(a.kind)}</b>${a.term === 'long' ? `${fmtDay(a.start)}부터, 돌아오지 않아요` : `${fmtDay(a.start)}부터 ${fmtDay(a.end)}까지, 돌아오는 날 ${fmtDay(a.back)}`}</p>
        <p class="pp-line"><b>넘길 준비</b><span class="pipe" role="img" aria-label="다섯 단계 가운데 ${Math.min(pr.at, STEPS.length)}단계를 마쳤어요">${STEPS.map((s, i) => `<i data-s="${pr.done[i] ? 'done' : i === pr.at ? 'now' : 'next'}" title="${s.label}"></i>`).join('')}</span>${pr.finished ? '끝났어요' : `${STEPS[pr.at].label} 차례`}</p>
        <p class="pp-line"><b>받을 사람</b>${Object.entries(to).map(([k, v]) => `<span class="wcard-cover"${v.soft ? ' data-soft' : ''}>${avatar(k)}<span>${esc(nameOf(k))} ${v.n}장</span></span>`).join('')}${none ? `<span class="wcard-flag" data-need>없음 ${none}장</span>` : Object.keys(to).length ? '' : '<span class="faint">넘길 카드가 없어요</span>'}</p>
        ${can ? `<button class="btn" data-size="sm" data-act="open-absence" data-id="${a.id}">인수인계 살펴보기${icon('arrow-right')}</button>` : ''}</div>`
    : `<div class="pp-box"><p class="pp-line"><b>다음 주</b>${spare[id] != null ? `${spare[id]}시간 여유가 있어요` : '회사 밖 사람이에요'}</p>
        ${getting.length ? `<p class="pp-line"><b>넘겨받는 카드</b>${getting.length}장, ${[...new Set(getting.map((c) => nameOf(c.who)))].join(', ')}에게서</p>` : ''}</div>`;
  return `<div class="panel-head"><h2>사람</h2><button class="icon-btn" data-act="close-panel" aria-label="닫기">${icon('x')}</button></div>
    <div class="panel-body">
      <div class="pp-id">${avatar(id, 48)}<div><p class="h-lg">${esc(nameOf(id))}</p><p class="muted">${esc(p0.role)}</p></div></div>
      <section><h3 class="pp-h">직무</h3><ul class="pp-jobs">${jobs.length ? jobs.map((w) => `<li>${ptag(w.p)}<span>${esc(w.task)}</span></li>`).join('') : `<li><span class="faint">프로젝트에 묶여 있지 않아요</span></li>`}</ul></section>
      <section><h3 class="pp-h">지금</h3>${now}</section>
      ${getting.length ? `<section><h3 class="pp-h">넘겨받는 카드 ${getting.length}장</h3><ul class="prows">${getting.map((c) => row(c, true)).join('')}</ul></section>` : ''}
      <section><h3 class="pp-h">맡은 업무 카드 ${mine.length}장 ${info('extract')}</h3>
        ${mine.length ? projects.filter((p) => mine.some((c) => c.p === p.id)).map((p) => `<div class="pp-grp"><p class="pp-proj">${ptag(p.id)}</p><ul class="prows">${mine.filter((c) => c.p === p.id).map((c) => row(c)).join('')}</ul></div>`).join('') : '<p class="faint">아직 모은 카드가 없어요</p>'}</section>
    </div>`;
}
