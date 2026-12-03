// 로그인, 그리고 들어오자마자 보는 첫 화면. PM에게는 인사와 먼저 볼 것(줄마다 그 일을 하는 화면으로 가는 단추 하나),
// 사원에게는 지금 손댈 것을 한 장씩 넘기는 카드 더미다. 넘길 것이 없는 사원은 PM과 같은 모양의 먼저 볼 것을 본다.
import { accounts, people, absences, projects, work, calendar, DEMO_PASS } from '../data.js';
import { state, act, live, visibleAbsences, clock, waitingForPm, openQuestions, onSeat, undo } from '../store.js';
import { nameOf, delay, progress, fmtShort, fmtDay, addBiz, pp, sixW } from '../engine.js';
import { esc, icon, logo, wordmark, avatar, info, ptag, reduced, badge, nb, dayLeft } from '../ui.js';
import { allCards, openAsks, actions as cardActions } from './cards.js';
import { session, signIn } from '../session.js';
import { weekBrief, follow } from '../brief.js';

const drafts = { user: '', pass: '' };
const WHY = { bad: '아이디나 비밀번호가 맞지 않아요.', wait: '여러 번 틀렸어요. 1분 뒤에 다시 해 주세요.', down: '서버에 닿지 않아요. 잠시 뒤에 다시 해 주세요.', social: '이 계정으로는 들어올 수 없어요.' };
let error = '', busy = false;
// 소셜 로그인에서 돌아왔는데 들어오지 못한 경우
if (new URLSearchParams(location.search).get('login') === 'failed') { error = WHY.social; history.replaceState(null, '', location.pathname); }
const COUNT = ['', '한', '두', '세', '네', '다섯'];
const n = (v) => COUNT[v] || String(v);

export function loginView() {
  return `<div class="auth"><section class="auth-card" aria-label="로그인">
    <div class="auth-brand" role="img" aria-label="Phew, Go!">${logo(32)}${wordmark()}</div>
    <h1 class="auth-title">자리가 비어도 프로젝트는 이어져요</h1>
    <form class="auth-form" data-submit="login" novalidate>
      <label class="field"><span>아이디</span><input class="input" name="user" data-draft="user" autocomplete="username" autocapitalize="none" spellcheck="false" value="${esc(drafts.user)}"${error ? ' aria-invalid="true"' : ''}></label>
      <label class="field"><span>비밀번호</span><input class="input" type="password" name="pass" data-draft="pass" autocomplete="current-password" value="${esc(drafts.pass)}"${error ? ' aria-invalid="true"' : ''}></label>
      ${error ? `<p class="field-error" role="alert">${esc(error)}</p>` : ''}
      <button class="btn" data-variant="primary" data-size="lg" type="submit"${busy ? ' aria-busy="true"' : ''}>로그인</button>
    </form>
    ${session.providers.length ? `<div class="auth-social">${session.providers.map((p) => `<a class="btn" data-variant="ghost" data-size="lg" href="/api/auth/${esc(p.id)}/start">${esc(p.label)}${pp(p.label, '으로/로')} 로그인</a>`).join('')}</div>` : ''}
    ${session.demo === false ? '' : `<div class="auth-demo"><p class="side-label">시연 계정으로 들어가기</p>
      ${accounts.filter((a) => a.id !== 'haram').map((a) => `<button class="auth-acc" data-act="demo-login" data-id="${a.id}">${avatar(a.id, 32)}<span><b>${esc(nameOf(a.id))}</b><small>${esc(a.note)}</small></span>${icon('arrow-right')}</button>`).join('')}</div>`}
    <p class="faint xs">${session.mode !== 'server' ? '서버 없이 열려 있어서 시연 계정으로만 들어가요.' : session.demo === false ? '로그인은 서버가 확인해요.' : '로그인은 서버가 확인해요. 여기 있는 것은 시연 계정이에요.'}</p>
  </section></div>`;
}

// 쉬운 요약: 앞으로 두 주 동안의 휴가, 휴가 중에 걸린 일정, 같은 날 두 곳에 필요한 사람, 늦은 인수인계, 내 차례
export function summaryLines() {
  const me = state.persona, today = clock().day, until = addBiz(today, 10), out = [];
  const away = absences.filter((a) => a.start <= until && a.end >= today), mine = absences.find((a) => a.owner === me);
  const pm = visibleAbsences().some((a) => a.owner !== me);
  if (pm) {
    out.push(away.length ? { faces: away.map((a) => a.owner), html: `앞으로 두 주 동안 <b class="num">${n(away.length)} 명</b>이 자리를 비워요` } : { ic: 'calendar-check', html: '앞으로 두 주 동안 자리를 비우는 사람이 없어요' });
    const hit = projects.flatMap((p) => [...new Set(p.events.map((e) => e.day))].filter((day) => day >= today && day <= until && absences.some((a) => a.start <= day && day <= a.end && work.some((w) => w.p === p.id && w.who === a.owner))).map((day) => ({ p, day })));
    if (hit.length) out.push({ ic: 'flag', html: `그 사이에 프로젝트 일정이 <b class="num">${n(hit.length)} 건</b> 걸려 있어요`, tags: hit.map((x) => `${ptag(x.p.id)}<span class="v" data-t="date">${fmtShort(x.day)}</span>`) });
    const by = {};
    for (const e of calendar) if (e.time && e.day >= today && e.day <= until) (by[`${e.who}|${e.day}`] ||= []).push(e);
    for (const [k, v] of Object.entries(by)) if (v.length > 1) { const [id, day] = k.split('|'); out.push({ faces: [id], tone: 'danger', html: `<b class="num">${esc(fmtDay(day))}</b>에 ${esc(nameOf(id))}이 두 곳에 필요해요`, tags: v.map((e) => `${ptag(e.p)}<span>${esc(e.label)} ${esc(e.time)}</span>`) }); }
    for (const a of visibleAbsences().filter((x) => x.owner !== me)) {
      const d0 = delay(a, live(a.id), today);
      if (d0) out.push({ faces: [a.owner], html: `${esc(nameOf(a.owner))}의 업무 카드는 ${d0.stalled ? `<b class="num">${d0.idle}일째</b> 그대로예요` : '아직 받을 사람이 정해지지 않았어요'}` });
    }
    const wait = waitingForPm();
    if (wait) out.push({ ic: 'stamp', html: `내 승인을 기다리는 카드가 <b class="num">${n(wait)} 장</b> 있어요` });
  }
  if (mine) {
    const l = live(mine.id), p = progress(l);
    // 떠날 날이 가까운데 넘길 준비가 늦었으면 가장 먼저 볼 줄이다
    out.push({ ic: 'palmtree', ...(delay(mine, l, today) ? { tone: 'danger' } : {}), html: `<span class="keep">자리를 비우는 날은 <b class="num">${esc(fmtDay(mine.start))}</b>부터예요.</span> <span class="keep">${p.finished ? '넘길 준비를 마쳤어요' : !l.collected ? '인수인계는 아직 시작 전이에요' : p.open ? `질문이 ${p.open}개 남았어요` : '받을 사람을 정하면 돼요'}</span>` });
  }
  return out;
}

// 첫 화면은 먼저 볼 것을 읽는 자리다. 볼 것이 한 건이라도 있으면 저절로 넘어가지 않고, 줄이나 여는 단추를 누를 때까지 기다린다.
// 볼 것이 없을 때만 잠깐 보이고 저절로 넘어간다. 그때도 올려 두거나 글쇠를 쓰면 멈춰서 읽을 시간을 준다.
const TICKS = 8, TICK_MS = 400;
let left = 0, timer = 0, pinned = false, paused = false, stay = false;
export const hold = () => { pinned = true; };
function tick() {
  clearTimeout(timer); timer = 0;
  const bar = document.getElementById('welcome-bar');
  if (!bar || pinned || paused || stay || !state.user || state.welcomed) return;
  left -= 1; bar.style.width = `${((TICKS - left) / TICKS) * 100}%`;
  if (left <= 0) { left = 0; act.enter(); return; }
  timer = setTimeout(tick, TICK_MS);
}
export function afterRender() {
  const w = document.querySelector('.welcome');
  if (!w || !state.user || state.welcomed) { clearTimeout(timer); timer = 0; left = 0; paused = false; born = 0; more = false; forgetDeck(); return; } // 첫 화면을 떠나면 다음 로그인을 위해 처음으로 돌린다
  bindDeck();
  if (stay) { clearTimeout(timer); timer = 0; left = 0; return; }
  if (!left) left = TICKS;
  w.addEventListener('pointerenter', () => { paused = true; w.dataset.hold = ''; });
  w.addEventListener('pointerleave', () => { paused = false; delete w.dataset.hold; if (!timer && !stay) timer = setTimeout(tick, TICK_MS); });
  w.addEventListener('keydown', (e) => { if (e.key === 'Tab') { pinned = true; w.dataset.hold = ''; } });
  if (!timer && !pinned && !paused) timer = setTimeout(tick, TICK_MS);
}

// 먼저 볼 것 (brief.js 의 weekBrief). 순서는 이미 정해져 온다: 급한 것이 먼저, 그다음은 날짜순.
// 급한 정도는 색만이 아니라 낱말로도 적는다. 넷까지 줄로 보여 주고 나머지는 한 줄로 접는다 (한 건만 남으면 접지 않는다).
const TONE = { danger: ['급함', 'danger'], warn: ['확인', 'warning'], info: ['참고', ''] };
const SHOW = 4, ENTER_MS = 1600;
let more = false; // 접어 둔 줄을 폈는지
// 첫 화면이 처음 그려진 때. 뒤에서 상태가 바뀌어 다시 그려져도 들어오는 움직임이 처음부터 되풀이되지 않게, 지난 시간만큼 앞당겨 이어 간다.
let born = 0;
function briefItem(x, i, { lead = false, rest = false, k = 0 } = {}) {
  const [word, tone] = TONE[x.tone] || TONE.info, who = x.who || [], big = lead && who.length <= 2;
  const faces = who.length ? who.slice(0, 3).map((id) => avatar(id, big ? 32 : 24)).join('') : `<span class="avatar"${lead ? ' data-size="32"' : ''} aria-hidden="true">${icon(x.kind === 'approve' ? 'stamp' : 'flag')}</span>`;
  // 줄 전체가 단추다. 오른쪽의 이름표는 그 단추가 어디로 가는지 알린다.
  return `<li class="wel-item" data-tone="${esc(x.tone)}"${lead ? ' data-lead' : ''}${rest ? ` data-rest style="--k:${k}"${more ? '' : ' hidden'}` : ` style="--d:${i}"`}><button class="wel-row" data-act="brief-go" data-id="${esc(x.id)}">
      <span class="wel-rail">${badge(word, tone)}${x.day ? `<span class="wel-day">${esc(fmtDay(x.day))}</span>` : ''}</span>
      <span class="wel-who"${who.length ? ` title="${esc(who.map((id) => nameOf(id)).join(', '))}"` : ''}>${faces}</span>
      <span class="wel-text"><b class="wel-what">${nb(x.title)}</b><span class="wel-sub">${nb(x.sub)}</span></span>
      <span class="btn wel-go"${lead && x.tone === 'danger' ? ' data-variant="primary"' : ''}${lead ? ' data-size="lg"' : ''}>${esc(x.go.label)}${icon('arrow-right')}</span></button></li>`;
}

// ---------------------------------------------------------------- 사원의 첫 화면: 지금 손댈 것을 카드 더미로 넘긴다
// 넘길 것은 셋이다: 나에게 온 인계 요청(수락), 내 변동의 남은 질문(답 고르기), 채워 달라는 요청(카드 열기). 많아야 여덟 장, 종류마다 기한이 가까운 것부터.
// 오른쪽은 그 카드의 주된 행동, 왼쪽은 나중에다. 질문의 답은 선택지를 눌러야만 적힌다: 오른쪽으로 넘기면 직접 적는 화면으로 갈 뿐, 답을 대신 고르지 않는다.
const DECK_MAX = 8, FLY_MS = 280, NOTE_MS = 6000;
const NOTE = { accepted: '수락했어요. PM이 승인하면 내 카드가 돼요', declined: '거절했어요. PM이 다른 사람을 찾아요' };
// order: 이번에 넘기는 카드의 순서. passed: 넘긴 카드와 어떻게 넘겼는지. back: 되돌려서 돌아오는 카드. h: 더미의 높이(카드가 바뀌어도 단추가 오르내리지 않게)
const deck = { me: '', order: [], passed: [], note: null, flying: false, moved: false, back: '', h: 0 };
let noteTimer = 0;
function forgetDeck() { clearTimeout(noteTimer); Object.assign(deck, { me: '', order: [], passed: [], note: null, flying: false, moved: false, back: '', h: 0 }); }
onSeat(forgetDeck); // 계정이 바뀌면 앞사람이 넘기던 것을 지운다
function deckItems(me) {
  const list = allCards(), byDue = (x, y) => (x.c.due || '9').localeCompare(y.c.due || '9');
  const reqs = absences.flatMap((a) => Object.entries(live(a.id).handoff || {}).filter(([, h]) => h.to === me && h.state === 'requested')
    .map(([id]) => ({ key: `req:${a.id}:${id}`, kind: 'accept', a, c: list.find((x) => x.full && x.abs.id === a.id && x.id === id) })).filter((x) => x.c)).sort(byDue);
  const mine = absences.find((a) => a.owner === me), l = mine && live(mine.id);
  const qs = mine && l.collected && !l.confirmed ? openQuestions(mine.id).map((q) => ({ key: `q:${q.id}`, kind: 'answer', a: mine, q, c: l.cards.find((x) => x.id === q.card) })) : [];
  const asks = openAsks(list).filter((r) => r.to === me).map((r) => ({ key: `ask:${r.card}:${r.from}`, kind: 'ask', r, c: r.c })).sort(byDue);
  return [...reqs, ...qs, ...asks].slice(0, DECK_MAX);
}
// 더미에 남은 카드. 새로 생긴 것은 뒤에 붙고, 수락이나 답을 되돌려 다시 생긴 것은 더미로 돌아온다
function deckTodo(items) {
  const has = new Set(items.map((x) => x.key));
  deck.passed = deck.passed.filter((p) => p.how === 'later' || !has.has(p.key));
  for (const x of items) if (!deck.order.includes(x.key) && deck.order.length < DECK_MAX) deck.order.push(x.key);
  return deck.order.filter((k) => has.has(k) && !deck.passed.some((p) => p.key === k)).map((k) => items.find((x) => x.key === k));
}
const deckNow = () => (state.user && !state.welcomed ? deckTodo(deckItems(state.persona)) : []);
const deckMain = (it) => (it.kind === 'accept' ? { label: '수락', primary: true } : it.kind === 'ask' ? { label: '카드 열기', primary: true } : { label: '직접 적으러 가기', primary: !it.q.options.length });
function deckCard(it, pos) {
  const c = it.c, where = pos < 3 ? pos : 'rest', main = deckMain(it);
  const body = it.kind === 'accept' ? `<p class="wel-ctop">${badge('인계 요청', 'accent', true)}${ptag(c.p)}</p>
      <h2 class="wel-ctitle">${nb(c.title)}</h2>
      <p class="wel-cwho">${avatar(c.who)}<span>${esc(nameOf(c.who))}에게서</span><span class="wel-cdue">${c.due ? `기한 <span class="nw">${esc(fmtDay(c.due))}</span>, ${esc(dayLeft(c.due, clock().day))}` : esc(c.cycle || '상시')}</span></p>
      ${c.summary || c.why ? `<p class="wel-csum">${nb(c.summary || c.why)}</p>` : ''}
      <p class="wel-cfoot"><button class="btn" data-variant="ghost" data-size="sm" data-act="deck-decline">거절</button></p>`
    : it.kind === 'ask' ? `<p class="wel-ctop">${badge('채워 달라는 요청', 'accent', true)}${ptag(c.p)}</p>
      <h2 class="wel-ctitle">${nb(c.title)}</h2>
      <p class="wel-cwho">${avatar(it.r.from)}<span>${esc(nameOf(it.r.from))}${pp(nameOf(it.r.from), '이/가')} ${it.r.at ? `<span class="nw">${esc(fmtShort(it.r.at))}</span>에 ` : ''}요청</span></p>
      ${it.r.why ? `<p class="wel-csum">${nb(it.r.why)}</p>` : ''}
      <p class="wel-cneed">빈칸: ${esc(sixW(c.raw).filter((w) => !w.ok).map((w) => w.label).join(', '))}</p>`
    : `<p class="wel-ctop">${badge('남은 질문', 'accent', true)}${c ? `<span class="wel-cof">${esc(c.title)}</span>` : ''}</p>
      <h2 class="wel-ctitle">${nb(it.q.text)}</h2>
      ${it.q.why ? `<p class="wel-csum">${nb(it.q.why)}</p>` : ''}
      ${it.q.options.length ? `<div class="wel-opts" role="group" aria-label="답 고르기">${it.q.options.map((o, i) => `<button class="wel-opt" data-act="deck-answer" data-i="${i}">${nb(o.label)}</button>`).join('')}</div>` : ''}`;
  // 맨 위 카드만 만질 수 있다. 바로 뒤의 카드는 내용이 비쳐 보이고, 그 뒤는 빈 판으로 보이며, 나머지는 높이만 맞춘다
  return `<article class="wel-card" data-pos="${where}" data-kind="${it.kind}"${pos ? ' aria-hidden="true" inert' : ''}${!pos && deck.back === it.key ? ' data-back' : ''}${pos === 2 && deck.moved ? ' data-new' : ''}>
      <span class="wel-stamp" data-side="left" aria-hidden="true">나중에</span><span class="wel-stamp" data-side="right" aria-hidden="true">${esc(main.label)}</span>${body}</article>`;
}
function deckView(hi, items, todo, enter) {
  const top = todo[0], total = deck.order.length, has = new Set(items.map((x) => x.key)), how = (k) => deck.passed.find((p) => p.key === k)?.how;
  const later = deck.passed.filter((p) => p.how === 'later' && has.has(p.key)).length, main = top && deckMain(top), n = deck.note && performance.now() - deck.note.at < NOTE_MS ? deck.note.kind : '';
  // 다 넘긴 뒤의 말: 나중에 보기로 한 것이 남아 있으면 다 정리했다고 하지 않는다
  const line = top ? `지금 정리할 것 <b>${todo.length}개</b>` : later ? '다 넘겼어요' : `<span class="done-mark"${deck.moved ? ' data-fresh' : ''}>${icon('check')}</span>다 정리했어요`;
  const dots = `<p class="wel-dots" role="img" aria-label="${top ? `${total}개 가운데 ${deck.order.indexOf(top.key) + 1}번째` : `${total}개를 모두 넘겼어요`}">${deck.order.map((k) => `<i data-s="${how(k) === 'later' ? 'later' : how(k) || !has.has(k) ? 'done' : k === top?.key ? 'now' : 'next'}"></i>`).join('')}</p>`;
  const note = n === 'later' ? '<button class="link" data-act="deck-undo">방금 것 되돌리기</button>' : n === 'answered' ? '답을 카드에 넣었어요 <button class="link" data-act="deck-unanswer">되돌리기</button>' : esc(NOTE[n] || '');
  return `<div class="auth"><section class="welcome" data-deck aria-labelledby="wel-title"${enter}>
    ${hi(line, dots)}
    <div class="wel-stack"${top ? '' : ' data-done'} style="--d:0">${top ? `<div class="wel-deck"${deck.h ? ` style="--h:${deck.h}px"` : ''}>${todo.map((x, i) => deckCard(x, i)).join('')}</div>
      <div class="wel-acts"><button class="btn" data-act="deck-later">나중에</button><button class="btn"${main.primary ? ' data-variant="primary"' : ''} data-act="deck-main">${esc(main.label)}</button></div>`
      : later ? `<p class="wel-done">나중에 보기로 한 것 ${later}개는 내 업무에 그대로 있어요</p>` : ''}
      <p class="wel-note" role="status">${note}</p></div>
    <div class="wel-foot" style="--d:1"><button class="btn" data-variant="${top ? 'ghost' : 'primary'}" data-act="enter"${top ? '' : ' data-autofocus'}>콕핏 열기${icon('arrow-right')}</button>${info('summary')}</div>
  </section></div>`;
}
// 맨 위 카드를 넘긴다. 날아가는 동안에는 다른 입력을 받지 않고, 다 날아간 뒤에 상태를 바꿔 다시 그린다. 움직임을 줄였으면 날리지 않고 바로 바꾼다
function pass(dir, commit, said = '') {
  if (deck.flying) return;
  const card = document.querySelector('.wel-card[data-pos="0"]'), go = () => { deck.flying = false; deck.moved = true; commit(); };
  if (!card || reduced()) { go(); return; }
  deck.flying = true;
  if (said) card.querySelector('.wel-stamp[data-side="right"]')?.replaceChildren(said); // 날아가는 카드에 찍히는 말
  for (const k of ['--x', '--y', '--r', '--pl', '--pr']) card.style.removeProperty(k);
  card.removeAttribute('data-drag'); card.dataset.fly = dir;
  card.parentElement.removeAttribute('data-dragging'); card.parentElement.style.removeProperty('--p'); card.parentElement.dataset.advance = '';
  setTimeout(go, FLY_MS);
}
function setNote(kind) {
  deck.note = { kind, at: performance.now() }; clearTimeout(noteTimer);
  noteTimer = setTimeout(() => { deck.note = null; document.querySelector('.wel-note')?.replaceChildren(); }, NOTE_MS); // 잠깐 보이고 사라진다
}
// 맨 위 카드를 끌어 넘긴다. 카드 너비의 3분의 1을 넘겨 놓거나 빠르게 밀면 그쪽으로 넘어가고, 아니면 제자리로 돌아온다. 카드 안의 단추는 끌기가 아니라 누르기다
function bindDeck() {
  const card = document.querySelector('.wel-card[data-pos="0"]');
  deck.back = ''; deck.moved = false;
  if (!card) return;
  const wrap = card.parentElement, vars = ['--x', '--y', '--r', '--pl', '--pr'];
  deck.h = Math.max(deck.h, card.offsetHeight);
  if (reduced()) return;
  let id = null, sx = 0, sy = 0, dx = 0, t0 = 0;
  card.addEventListener('pointerdown', (e) => {
    if (deck.flying || e.button !== 0 || e.target.closest('button, a')) return;
    id = e.pointerId; sx = e.clientX; sy = e.clientY; dx = 0; t0 = e.timeStamp; card.setPointerCapture(id);
  });
  card.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    dx = e.clientX - sx;
    if (!card.hasAttribute('data-drag')) { if (Math.abs(dx) < 8) return; card.setAttribute('data-drag', ''); wrap.setAttribute('data-dragging', ''); }
    const p = Math.min(1, Math.abs(dx) / (card.offsetWidth / 3));
    card.style.setProperty('--x', `${dx}px`); card.style.setProperty('--y', `${(e.clientY - sy) * 0.15}px`); card.style.setProperty('--r', `${dx / 32}deg`);
    card.style.setProperty('--pl', dx < 0 ? p : 0); card.style.setProperty('--pr', dx > 0 ? p : 0); wrap.style.setProperty('--p', p);
  });
  const end = (e) => {
    if (e.pointerId !== id) return;
    id = null; wrap.removeAttribute('data-dragging');
    const dragged = card.hasAttribute('data-drag'), far = Math.abs(dx) > card.offsetWidth / 3, fast = Math.abs(dx) > 64 && e.timeStamp - t0 < 240;
    if (dragged && e.type === 'pointerup' && (far || fast)) { actions[dx < 0 ? 'deck-later' : 'deck-main'](); return; }
    card.removeAttribute('data-drag'); for (const k of vars) card.style.removeProperty(k); wrap.style.removeProperty('--p'); // 못 넘겼으면 탄력 있게 제자리로
  };
  card.addEventListener('pointerup', end); card.addEventListener('pointercancel', end);
}
// 끌지 않아도 되게: 왼쪽 화살표는 나중에, 오른쪽 화살표는 그 카드의 주된 행동이다
// 글쇠를 누른 채로 있어서 되풀이되는 입력(held)으로는 넘기지 않는다. 누르고 있는 사이에 여러 장이 수락되거나 답이 적히면 안 된다
let held = false;
if (typeof document !== 'undefined') {
  for (const name of ['keyup', 'pointerdown']) document.addEventListener(name, () => { held = false; }, true);
  document.addEventListener('keydown', (e) => {
    held = e.repeat;
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key) || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || state.welcomed || !document.querySelector('.wel-card[data-pos="0"]')) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable], #pop, dialog')) return;
    e.preventDefault(); if (!e.repeat) actions[e.key === 'ArrowLeft' ? 'deck-later' : 'deck-main']();
  });
}

// 인사, 먼저 볼 것, 여는 단추 순서로 한 줄로 내려 읽는다. 첫 줄이 가장 먼저 볼 것이라 가장 크다.
// 프로젝트마다의 빈자리와 진척은 여기서 뺐다: 콕핏을 열면 바로 보이고, 여기 두면 먼저 볼 것과 눈길을 다툰다.
export function welcomeView() {
  const b = weekBrief(), me = b.me, pm = b.pm, items = b.items, count = items.length, when = esc(b.span.label);
  const call = pm || people[me]?.role === 'PM' ? `${b.name} PM님` : `${b.name} 님`, words = ['안녕하세요,', ...call.split(' ').filter(Boolean)];
  const now = performance.now(); if (!born) born = now;
  const age = Math.max(0, Math.round(now - born)), enter = age < ENTER_MS ? ` data-enter style="--age:${age}ms"` : '';
  const hi = (line, extra = '') => `<header class="wel-hello">${avatar(me, 64)}<div>
      <h1 class="wel-title" id="wel-title" aria-label="안녕하세요, ${esc(call)}">${words.map((w, i) => `<span aria-hidden="true" style="--d:${i}">${esc(w)}</span>`).join(' ')}</h1>
      <p class="wel-lead">${line}</p>${extra}</div></header>`;
  // 사원: 손댈 것이 있으면 카드 더미로 시작한다. 한 번 시작한 더미는 다 넘길 때까지 이어진다
  if (deck.me !== me) { forgetDeck(); deck.me = me; } // 더미는 한 사람의 것이다
  if (!pm) { const cards = deckItems(me), todo = deckTodo(cards); if (deck.order.length) { stay = true; return deckView(hi, cards, todo, enter); } }
  const rest = count > SHOW + 1 ? items.slice(SHOW) : [], shown = rest.length ? items.slice(0, SHOW) : items, restUrgent = rest.filter((x) => x.tone === 'danger').length;
  // 세어서 말한다: 볼 것이 몇 건이고 그 가운데 급한 것이 몇 건인지
  const line = !count ? `${when} 먼저 볼 것이 없어요`
    : !b.urgent ? `${when} 먼저 볼 것이 <b>${count}건</b> 있어요`
    : b.urgent < count ? `${when} 먼저 볼 것이 <b>${count}건</b>, 그 가운데 급한 것이 <b data-tone="danger">${b.urgent}건</b>이에요`
    : count === 1 ? `${when} 먼저 볼 것이 <b>1건</b>, <b data-tone="danger">급한 일</b>이에요` : `${when} 먼저 볼 것이 <b>${count}건</b>, <b data-tone="danger">모두 급해요</b>`;
  stay = count > 0;
  return `<div class="auth"${rest.length ? ' data-fold' : ''}><section class="welcome" aria-labelledby="wel-title"${enter}>
    ${hi(line)}
    ${count ? `<ul class="wel-list" aria-label="${when} 먼저 볼 것">${shown.map((x, i) => briefItem(x, i, { lead: i === 0 })).join('')}${rest.map((x, k) => briefItem(x, SHOW + k, { rest: true, k })).join('')}
      ${rest.length ? `<li class="wel-more" style="--d:${shown.length}"><button class="wel-fold" data-act="brief-more" aria-expanded="${more}"><span data-when="closed">그 밖에 ${rest.length}건${restUrgent ? `, <b>급한 것 ${restUrgent}건</b>` : ''}</span><span data-when="open">접기</span>${icon('chevron-down')}</button></li>` : ''}</ul>` : ''}
    <div class="wel-foot" style="--d:${shown.length + (rest.length ? 1 : 0)}"><button class="btn"${shown[0]?.tone === 'danger' ? '' : ' data-variant="primary"'} data-act="enter" data-autofocus>콕핏 열기${icon('arrow-right')}</button>${info('summary')}
      ${stay ? '' : `<span class="wel-load" role="status"><span class="wel-track"><i id="welcome-bar" style="width:${((TICKS - (left || TICKS)) / TICKS) * 100}%"></i></span><span>콕핏을 여는 중이에요</span></span>`}</div>
  </section></div>`;
}

// 서버가 있으면 서버가 비밀번호를 확인하고 세션을 연다. 서버 없이 열렸을 때만 화면에서 확인한다.
async function tryLogin(user, pass) {
  error = ''; busy = true; act.refresh();
  const beat = new Promise((done) => setTimeout(done, reduced() ? 0 : 360));
  let id = null, why = 'bad';
  if (session.mode === 'server') {
    const r = await signIn(user.trim().toLowerCase(), pass);
    if (r.ok) id = accounts.find((x) => x.user === r.user)?.id || null; else why = r.why;
  }
  await beat;
  busy = false;
  if (session.mode === 'server' ? id : act.login(user, pass)) { drafts.user = ''; drafts.pass = ''; if (id) act.signedIn(id); return; }
  error = WHY[why]; act.refresh();
}
export const actions = {
  'demo-login'(el) { const a = accounts.find((x) => x.id === el.dataset.id); if (!a || busy) return; drafts.user = a.user; drafts.pass = DEMO_PASS; tryLogin(a.user, DEMO_PASS); },
  enter() { act.enter(); },
  // 먼저 볼 것의 줄을 누르면 그 일을 하는 화면으로 바로 간다 (brief.js 의 follow 가 안으로 들어간 뒤 옮긴다). 그사이 줄이 사라졌으면 안으로만 들어간다
  'brief-go'(el) { const item = weekBrief().items.find((x) => x.id === el.dataset.id); if (item) follow(item.go); else act.enter(); },
  // 접어 둔 줄을 펴고 접는다. 다시 그리지 않고 그 자리에서 바꿔서, 이미 들어와 있는 줄은 움직이지 않는다
  'brief-more'(el) {
    more = !more; el.setAttribute('aria-expanded', String(more));
    for (const li of el.closest('.wel-list')?.querySelectorAll('[data-rest]') || []) { li.hidden = !more; li.toggleAttribute('data-fresh', more); }
  },
  // 카드 더미. 왼쪽(나중에)은 아무것도 바꾸지 않고 순서만 넘긴다. 그래서 되돌릴 수 있다
  'deck-later'() { const it = deckNow()[0]; if (it) pass('left', () => { deck.passed.push({ key: it.key, how: 'later' }); setNote('later'); act.refresh(); }); },
  // 오른쪽(주된 행동): 인계 요청은 수락, 채워 달라는 요청은 그 카드 열기, 질문은 직접 적는 화면으로 가기. 넘긴 것은 먼저 적어 두고 나서 저장소를 바꾼다 (저장소가 바로 다시 그린다)
  'deck-main'() {
    const it = deckNow()[0]; if (!it || held) return;
    if (it.kind === 'accept') pass('right', () => { deck.passed.push({ key: it.key, how: 'accepted' }); setNote('accepted'); if (!act.reply(it.a.id, it.c.id, 'accepted')) act.refresh(); });
    else if (it.kind === 'ask') pass('right', () => { act.enter(); cardActions.wcard({ dataset: { id: it.c.id } }); });
    else pass('right', () => follow({ view: 'prep', tab: 'interview', absence: it.a.id }));
  },
  // 거절은 넘기기가 아니라 카드 안의 작은 단추로만 한다
  'deck-decline'() { const it = deckNow()[0]; if (it?.kind === 'accept' && !held) pass('down', () => { deck.passed.push({ key: it.key, how: 'declined' }); setNote('declined'); if (!act.reply(it.a.id, it.c.id, 'declined')) act.refresh(); }); },
  // 질문의 답은 선택지를 눌렀을 때만 적는다 (인수인계의 질문 단계와 같은 저장소 행동)
  'deck-answer'(el) {
    const it = deckNow()[0], o = it?.kind === 'answer' ? it.q.options[+el.dataset.i] : null; if (!o || held) return;
    pass('right', () => {
      const q = openQuestions(it.a.id).find((x) => x.id === it.q.id); if (!q) { act.refresh(); return; }
      document.activeElement?.blur?.(); // 다시 그린 뒤 초점이 다음 질문의 같은 자리 선택지로 돌아가지 않게 한다
      deck.passed.push({ key: it.key, how: 'answered' }); setNote('answered'); state.absenceId = it.a.id; act.answer(q, o.v, o.label);
      if (openQuestions(it.a.id).some((x) => x.id === q.id)) act.refresh();
    }, '답했어요');
  },
  'deck-undo'() { const last = deck.passed.at(-1); if (deck.flying || last?.how !== 'later') return; deck.passed.pop(); deck.back = last.key; deck.note = null; clearTimeout(noteTimer); act.refresh(); },
  'deck-unanswer'() { deck.note = null; clearTimeout(noteTimer); if (!undo()) act.refresh(); },
  'enter-prep'() { act.enter(); const a = visibleAbsences().find((x) => x.owner === state.persona); if (a) act.absence(a.id); act.go('prep', 'collect'); },
  'enter-status'() { act.enter(); act.go('status'); },
};
export const submits = {
  login() { if (busy) return; if (!drafts.user.trim() || !drafts.pass) { error = '아이디와 비밀번호를 적어 주세요.'; act.refresh(); return; } tryLogin(drafts.user, drafts.pass); },
};
export const inputs = { draft(el) { if (el.dataset.draft in drafts) drafts[el.dataset.draft] = el.value; } };
