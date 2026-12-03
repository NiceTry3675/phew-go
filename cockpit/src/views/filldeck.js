// 빈자리 채우기: 받을 사람이 없는 팀 카드를 한 장씩 넘기며 누가 이어받을지 정한다 (PM의 업무 카드 화면).
// 맨 위 카드에 추천한 사람과 까닭이 센 값으로 보인다. 오른쪽으로 넘기면 추천대로 맡기고, 왼쪽으로 넘기면 나중으로 미룬다. 다른 사람을 직접 고를 수도 있다.
// 저장하는 것은 받을 사람과 까닭뿐이다 (store 의 setCover). 이 화면이 들고 있는 것(차례, 미룬 카드, 방금 정한 것)은 계정이 바뀌거나 화면을 떠나면 지운다.
import { people, work } from '../data.js';
import { state, act, clock, onSeat, subscribe, amPm } from '../store.js';
import { nameOf, fmtShort, pp } from '../engine.js';
import { strict } from '../session.js';
import { $, esc, icon, avatar, ptag, info, vtoken, dayLeft, reduced, popOpen } from '../ui.js';
import { recommend } from '../fillrec.js';
import { allCards } from './cards.js';

// deck: 열려 있는 동안의 차례. ids 는 열 때의 빈자리(기한이 가까운 것부터), later 는 나중으로 미룬 카드, last 는 방금 정한 것(되돌리기용)
let deck = null, drag = null, busy = false, rise = false, refocus = '', linked = false;
const drop = () => { deck = null; drag = null; busy = false; rise = false; };
onSeat(drop); // 계정이 바뀌면 앞 사람이 넘기던 것을 지운다
subscribe(() => { if (deck && (state.view !== 'cards' || !amPm())) drop(); }); // 업무 카드 화면을 떠나면 닫는다

const byDue = (a, b) => (a.due || '9').localeCompare(b.due || '9') || a.title.localeCompare(b.title);
// 여기서 채울 수 있는 빈자리: 받을 사람이 없는 팀 카드. 자리를 비우는 사람의 카드는 인수인계에서 받을 사람을 정한다
export const fillable = (list = allCards()) => list.filter((c) => !c.full && !c.cover).sort(byDue);
export const deckOpen = () => !!deck && amPm();
const rest = (list) => { const gap = new Set(fillable(list).map((c) => c.id)); return deck.ids.filter((id) => gap.has(id) && !deck.later.has(id)).map((id) => list.find((c) => c.id === id)); };
// 추천은 지금의 카드 전체에서 다시 센다. 방금 정한 카드의 시간도 그 사람이 이미 받기로 한 시간에 들어간다
export const recFor = (c, list = allCards()) => recommend(c, { today: clock().day, cards: list, self: state.persona });
const begin = () => { const ids = fillable().map((c) => c.id); if (!ids.length || !amPm()) return false; deck = { ids, later: new Set(), last: null }; return true; };
// 화면 캡처용: 주소에 fill=1 이 있으면 더미를 연 채로 그린다. main.js 의 주소 재현과 같이 로그인을 서버가 지키는 동안에는 듣지 않는다
// 다른 화면(로그인 뒤의 첫 화면)에서 빈자리 채우기로 바로 올 때 연다
export function openDeck() { if (begin()) { state.panel = null; refocus = 'deck'; return true; } return false; }
export function fromLink() { if (linked) return; linked = true; try { if (!strict() && new URLSearchParams(location.search).get('fill') && begin()) refocus = 'deck'; } catch { /* 주소를 읽지 못하면 닫힌 채로 둔다 */ } }

// ---------------------------------------------------------------- 그리기
const roleOf = (c) => work.find((w) => w.who === c.who && w.p === c.p)?.task || people[c.who]?.role || '';
const hoursOf = (c) => c.raw?.hours ?? c.hours ?? 2;
// 카드의 앞: 프로젝트, 기한, 드는 시간, 제목, 담당자, 한 줄 요약
function faceHTML(c, today) {
  return `<div class="fd-face"><p class="fd-top">${ptag(c.p)}<span class="fd-when">${c.due ? `${vtoken(fmtShort(c.due), 'date')}<small>${dayLeft(c.due, today)}</small>` : '<b>상시</b>'}</span><span class="fd-hours" title="이 카드에 드는 시간이에요 (추정)">${icon('clock')}${hoursOf(c)}시간</span></p>
    <h2 class="fd-title">${esc(c.title)}</h2>
    <p class="fd-owner">${avatar(c.who)}<b>${esc(nameOf(c.who))}</b><small>${esc(roleOf(c))}</small></p>
    <p class="fd-sum">${esc(c.summary || c.why || '')}</p></div>`;
}
// 추천한 사람과 까닭. 조건을 채운 사람이 없으면 억지로 고르지 않고 까닭을 적는다
function recHTML(r) {
  if (!r.pick) return `<div class="fd-rec" data-none><p class="fd-label">추천 ${info('fillrec')}</p><p class="fd-none" id="fd-none">${icon('user-x')}${esc(r.none)}</p></div>`;
  const p = r.pick;
  return `<div class="fd-rec"><p class="fd-label">추천 ${info('fillrec')}</p>
    <p class="fd-who">${avatar(p.id, 32)}<b>${esc(nameOf(p.id))}</b><small>${esc(p.facts.task || people[p.id].role)}</small></p>
    <ul class="fd-why" aria-label="추천한 까닭">${p.reasons.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>`;
}
// 다른 후보는 추천한 사람보다 못한 점 한 줄과 함께 보인다. 그날 자리에 없거나 시간이 모자라는 사람은 고를 수 없다
function othersHTML(r) {
  if (!r.others.length) return '';
  return `<div class="fd-others"><p class="fd-label">다른 사람 고르기</p><ul class="fd-rows">${r.others.map((x) => `<li${x.ok ? '' : ' data-off'}>${avatar(x.id)}<span class="fd-row-t"><b>${esc(nameOf(x.id))}</b><small>${esc(x.worse)}</small></span>${x.ok ? `<button class="btn" data-size="sm" data-act="fill-pick" data-to="${esc(x.id)}" aria-label="${esc(`${nameOf(x.id)}에게 맡기기`)}">이 사람으로</button>` : ''}</li>`).join('')}</ul></div>`;
}
export function deckHTML(list = allCards()) {
  const today = clock().day, left = rest(list), top = left[0], total = deck.ids.length, open = fillable(list).length, l = deck.last;
  const last = l ? `<p class="fd-last" role="status">${icon('check')}<span><b>${esc(l.title)}</b>: ${esc(nameOf(l.to))}${pp(nameOf(l.to), '이/가')} 받기로 했어요</span><button class="link" data-act="fill-undo">되돌리기</button></p>` : '<p class="fd-last" aria-hidden="true"></p>';
  const head = (side) => `<header class="page-head"><div><h1 class="h-lg">빈자리 채우기</h1><p class="muted">받을 사람이 없는 카드를 한 장씩 넘기며 정해요</p></div><div class="page-actions">${side}</div></header>`;
  const wrap = (body) => `<section class="fd" role="dialog" aria-modal="true" aria-label="빈자리 채우기">${body}</section>`;
  if (!top) { // 더 넘길 카드가 없다: 모두 채웠거나, 미룬 카드만 남았다
    const put = open ? `<p class="fd-end-t">빈자리 ${open}장은 나중에 하기로 했어요</p>` : `<p class="fd-end-t">${icon('circle-check')}빈자리를 모두 채웠어요</p>`;
    return wrap(`${head('')}${last}<div class="fd-end">${put}<div class="fd-end-act">${open ? `<button class="btn" data-act="fill-again">남은 ${open}장 다시 보기</button>` : ''}<button class="btn" data-variant="primary" data-act="fill-close" data-autofocus>카드로 돌아가기</button></div></div>`);
  }
  const r = recFor(top, list), n = total - left.length + 1;
  const peeks = left.slice(1, 3).map((c, i) => `<article class="fd-card" data-peek="${i + 1}" aria-hidden="true">${faceHTML(c, today)}</article>`).reverse().join('');
  return wrap(`${head(`<span class="fd-prog" aria-label="${total}장 가운데 ${n}번째">${n} / ${total}</span><button class="btn" data-act="fill-close">카드로 돌아가기</button>`)}${last}
    <div class="fd-stack">${peeks}<article class="fd-card" data-top data-id="${esc(top.id)}"${rise ? ' data-rise' : ''} aria-label="${esc(`${top.title}, ${nameOf(top.who)}`)}"><div class="fd-main">${faceHTML(top, today)}${recHTML(r)}</div>${othersHTML(r)}</article></div>
    <div class="fd-ctl"><button class="btn" data-size="lg" data-act="fill-later">${icon('arrow-left')}나중에</button><button class="btn" data-variant="primary" data-size="lg" data-act="fill-take" data-autofocus${r.pick ? '' : ` disabled aria-describedby="fd-none" title="${esc(r.none)}"`}>추천대로 맡기기${icon('arrow-right')}</button></div>
    <p class="fd-hint">카드를 옆으로 끌거나 화살표 글쇠로 넘겨요</p>`);
}
// 업무 카드 머리에 놓는 단추. 채울 수 있는 빈자리가 있을 때만 PM에게 보인다
export const fillButton = (list = allCards()) => { const n = amPm() ? fillable(list).length : 0; return n ? `<button class="btn" data-variant="primary" data-act="fill-open">${icon('users')}빈자리 ${n}장 채우기</button>` : ''; };

// ---------------------------------------------------------------- 동작
const topCard = () => (deck ? rest(allCards())[0] || null : null);
// 맨 위 카드가 옆으로 날아간 뒤에 일을 한다. 움직임을 줄였으면 날리지 않고 바로 바꾼다
function fly(dir, done) {
  const el = $('.fd-card[data-top]');
  if (!el || reduced()) { done(); return; }
  let fired = false; const end = () => { if (fired) return; fired = true; busy = false; done(); };
  busy = true; el.removeAttribute('data-dragging'); el.removeAttribute('data-rise'); el.dataset.fly = dir; el.style.transform = `translateX(${dir === 'take' ? 120 : -120}%) rotate(${dir === 'take' ? 12 : -12}deg)`;
  el.addEventListener('transitionend', (e) => { if (e.target === el && e.propertyName === 'transform') end(); }); setTimeout(end, 280); // 다시 그려져 전환이 끊겨도 일은 끝낸다
}
// to 가 없으면 추천한 사람, 있으면 직접 고른 사람에게 맡긴다. 고를 수 없는 사람이면 아무것도 하지 않는다
function take(to = '') {
  const c = topCard(); if (!c || busy) return false;
  const r = recFor(c), who = to ? r.list.find((x) => x.id === to && x.ok) : r.pick; if (!who) return false;
  fly('take', () => {
    if (!deck) return; const prev = deck.last;
    deck.last = { id: c.id, to: who.id, title: c.short || c.title }; rise = true;
    if (!act.setCover(c.id, who.id, `${to ? '직접 고름' : '추천대로'}: ${who.reasons.join(', ')}`)) { deck.last = prev; rise = false; act.refresh(); }
  });
  return true;
}
function later() { const c = topCard(); if (!c || busy) return false; fly('later', () => { if (!deck) return; deck.later.add(c.id); rise = true; act.refresh(); }); return true; }
function close() { if (!deck) return; drop(); refocus = 'grid'; act.refresh(); }
// 함수 선언으로 둔다: cards.js 와 서로 들여오므로, 어느 쪽이 먼저 읽혀도 부를 수 있어야 한다
export function deckActions() { return {
  'fill-open'() { if (!begin()) return; state.panel = null; refocus = 'deck'; act.refresh(); },
  'fill-close'() { close(); },
  'fill-take'() { take(); },
  'fill-pick'(el) { take(el.dataset.to); },
  'fill-later'() { later(); },
  // 방금 정한 것을 되돌린다. 그 카드가 다시 맨 위로 온다
  'fill-undo'() { const l = deck?.last; if (!l) return; deck.last = null; deck.later.delete(l.id); rise = true; if (!act.clearCover(l.id)) act.refresh(); },
  'fill-again'() { if (!deck) return; const last = deck.last; if (begin()) deck.last = last; refocus = 'deck'; act.refresh(); },
}; }
// 다시 그린 뒤: 열거나 닫았을 때, 넘겨서 초점이 사라졌을 때 초점을 제자리에 둔다
export function afterRender() {
  rise = false;
  if (!deck) { if (refocus === 'grid') { refocus = ''; ($('[data-act="fill-open"]') || $('#main'))?.focus({ preventScroll: true }); } return; }
  const root = $('.fd'), a = document.activeElement; if (!root) return;
  if (refocus === 'deck' || !a || a === document.body || a.id === 'main') ($('[data-autofocus]:not(:disabled)', root) || $('[data-act="fill-later"]', root) || $('[data-act="fill-close"]', root))?.focus({ preventScroll: true });
  refocus = '';
}

// ---------------------------------------------------------------- 끌기와 글쇠
// 맨 위 카드를 옆으로 끌면 따라오며 조금 기운다. 카드 폭의 삼분의 일을 넘겨 놓으면 그쪽으로 넘어가고, 아니면 제자리로 돌아온다. 끄는 동안에는 transform 만 바꾼다
function down(e) {
  if (!deck || busy || e.button) return; const el = e.target.closest?.('.fd-card[data-top]');
  if (!el || e.target.closest('button, a, input, .fd-rows')) return; // 단추와 후보 목록에서는 끌지 않는다
  drag = { el, x: e.clientX, w: el.offsetWidth || 1, on: false };
}
function move(e) {
  if (!drag) return; if (!drag.el.isConnected) { drag = null; return; }
  const dx = e.clientX - drag.x; if (!drag.on && Math.abs(dx) < 6) return;
  drag.on = true; drag.el.dataset.dragging = 'true'; drag.el.style.transform = `translateX(${dx}px) rotate(${Math.max(-8, Math.min(8, dx / 40))}deg)`;
  const dir = Math.abs(dx) > drag.w / 3 ? (dx > 0 ? 'take' : 'later') : '', root = drag.el.closest('.fd');
  if (root && (root.dataset.dir || '') !== dir) root.dataset.dir = dir; // 놓으면 어느 쪽으로 넘어가는지 아래 단추에 표시한다
}
function up() {
  if (!drag) return; const g = drag; drag = null; if (!g.on || !g.el.isConnected) return;
  const root = g.el.closest('.fd'), dir = root?.dataset.dir || ''; if (root) root.dataset.dir = '';
  g.el.removeAttribute('data-dragging');
  if (!((dir === 'take' && take()) || (dir === 'later' && later()))) g.el.style.transform = ''; // 넘기지 못하면 제자리로 돌아온다
}
// 더미가 열려 있는 동안 Tab 은 더미 안에서 돈다. 옆에 연 패널과 팝오버에서는 가두지 않는다
function trap(e) {
  const root = $('.fd'); if (!root || popOpen() || e.target.closest?.('#askp, #panel, #pop')) return;
  const els = [...root.querySelectorAll('button:not(:disabled), a[href]')].filter((x) => x.offsetParent !== null); if (!els.length) return;
  const a = document.activeElement, first = els[0], last = els.at(-1);
  if (!root.contains(a)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
  else if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
}
function key(e) {
  if (!deck || state.view !== 'cards' || $('#palette')?.open || e.target.closest?.('#askp')) return;
  if (e.key === 'Escape') { if (!popOpen() && !state.panel) { e.preventDefault(); close(); } return; } // 떠 있는 것이 있으면 그것부터 닫힌다 (main.js)
  if (e.key === 'Tab') { trap(e); return; }
  if (e.ctrlKey || e.metaKey || e.altKey || popOpen() || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName || '') || e.target.isContentEditable) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); take(); } else if (e.key === 'ArrowLeft') { e.preventDefault(); later(); }
}
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', down); document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  document.addEventListener('keydown', key);
}
