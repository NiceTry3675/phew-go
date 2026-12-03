// 물어보기: 콕핏과 내 업무의 묻는 칸, 그리고 화면 옆에 붙는 패널. PM에게는 프로젝트가 지금 어떻게 굴러가는지 답하고, 사원에게는 팀 카드의 질문 응답 봇이 된다.
// 답은 업무 카드, 일정, 부재에서 계산한 사실이다 (src/copilot.js). 답의 줄마다 누구의 어떤 카드인지와 그 카드의 상태가 붙고, 줄을 누르면 그 카드가 열린다.
// 답이 가리키는 날, 사람, 카드는 줄기와 그래프가 그 자리에서 밝힌다. 패널은 화면을 덮지 않고 옆에 붙어서, 묻는 동안에도 콕핏이 보인다.
import { state, act, clock, amPm, onSeat } from '../store.js';
import { people, projects, absences } from '../data.js';
import { esc, icon, avatar, logo, info, nb, toast } from '../ui.js';
import { ai, chatRemote } from '../adapter.js';
import { chatContext } from '../chat-context.js';
import { nowOf } from '../aiinfo.js';
import { focus, setFocus } from '../focus.js';
import * as engine from '../copilot.js';
import { actions as cardActions, allCards, stateOf, STATE } from './cards.js';

let open = true, fresh = false, popped = false, seq = 0, shown = null, lit = 0, navWas = false; // shown: 첫 화면에 펼쳐 둔 답. lit: 콕핏이 밝히고 있는 답
let pending = null; // 답을 기다리는 물음. 답이 바로 나오면 생기지 않는다
const thread = [], drafts = { ask: '', chat: '' };
const SRC = { card: '업무 카드', cal: '캘린더', abs: '부재 일정', board: '보드', doc: '원문 자료' };
const CHI = { board: 'square-kanban', doc: 'file-text', cal: 'calendar-days', chat: 'message-square', mail: 'mail', local: 'monitor' };
const REF = { person: 'user-round', project: 'git-branch', day: 'calendar-days' };
const EX = { 지금: 'users-round', 빈자리: 'user-round-x', 일정: 'calendar-days', '정할 일': 'list-checks', '내 일': 'square-check-big', 팀: 'users-round', 방법: 'book-open' };
const starters = () => { try { return engine.starters(state.persona); } catch { return []; } };
// 기능 설명과 같은 상태를 본다. 모델이 맡은 기능이 아니면 연결돼 있어도 규칙이라고 적는다.
const byModel = () => nowOf('copilot', ai.mode === 'remote')[0] === 'model';
// 새로 고치면 메뉴와 물어보기를 함께 보여 준다.
if (state.navAuto) { state.nav = true; state.navAuto = false; }
export const isFresh = () => fresh;
export const isOpen = () => open;
export function clearAnswer() { shown = null; lit = 0; }
// 계정이 바뀌면 이전 대화를 지우고 빈 물어보기를 연다. 패널 때문에 접어 둔 메뉴는 되돌린다.
export function forget() {
  thread.length = 0; shown = null; lit = 0; open = true; popped = false; fresh = false; pending = null; drafts.ask = ''; drafts.chat = '';
  if ((navWas || state.navAuto) && !state.nav) state.nav = true; navWas = false; state.navAuto = false;
  setFocus({ day: '' });
}
onSeat(forget);

// 처음 열었을 때 보여 줄 질문. 사람과 프로젝트 이름은 지금 자료에서 가져온다.
function examples() {
  const away = absences[0] ? people[absences[0].owner].name : '', proj = projects.find((p) => p.events.length)?.name || '';
  const how = absences.flatMap((a) => a.templates).flatMap((c) => c.faq || []).filter((x) => x.a && x.q).map((x) => x.q).slice(0, 2); // 카드에 답이 적혀 있는 질문
  return amPm() ? [
    ['지금', ['지금 누가 뭐 해요?', '누가 여유 있어요?']],
    ['빈자리', ['빈자리가 어디예요?', away ? `${away} 님이 비면 뭐가 멈춰요?` : '누가 자리를 비워요?']],
    ['일정', ['겹치는 일정이 있어요?', proj ? `${proj} 어떻게 돼 가요?` : '다음 주 일정 알려 주세요']],
    ['정할 일', ['내가 정할 일이 뭐예요?']],
  ] : [
    ['내 일', ['오늘 내가 할 일이 뭐예요?', '내 카드는 누가 받아요?']],
    ['팀', ['지금 누가 뭐 해요?', '다음 주 일정 알려 주세요']],
    ['방법', how.length ? how : ['이 일은 어떻게 하나요?']],
  ];
}
// 빈 대화에 놓는 물음 여섯 개: 묶음마다 하나씩 돌아가며 고른다
function prompts() {
  const groups = examples().map(([label, qs]) => qs.filter(Boolean).map((q) => [label, q])), out = [];
  for (let i = 0; out.length < 6 && groups.some((g) => g[i]); i++) for (const g of groups) if (g[i] && out.length < 6) out.push(g[i]);
  return out;
}

async function modelAnswer(q) {
  const history = thread.slice(0, -1).slice(-6).map((m) => ({ role: m.me ? 'user' : 'assistant', text: m.text.slice(0, 1200) }));
  const context = chatContext(q, allCards(), focus.day || clock().day, state.persona, history);
  const response = await chatRemote(context.body);
  if (!response?.answer) return { ...engine.reply(q, { me: state.persona, day: focus.day || clock().day }), by: 'rule' };
  const rows = (response.citations || []).map((c) => ({ text: c.quote, cards: context.byId.get(c.id)?.card ? [context.byId.get(c.id).card] : [], value: c.title }));
  return { kind: response.status === 'answer' ? 'model' : 'unknown', by: 'model', text: response.answer, rows, refs: [], src: ['업무 근거'], focus: rows.some((r) => r.cards.length) ? {} : null };
}

// inline: 첫 화면의 묻는 칸에서 물었다. 답을 그 자리에 펼치고 패널은 열지 않는다.
function ask(text, inline) {
  const q = String(text || '').trim(); if (!q || pending) return;
  thread.push({ me: true, text: q });
  let r;
  try { r = q.length > 2000 || ai.mode !== 'remote' ? engine.reply(q, { me: state.persona, day: focus.day || clock().day }) : modelAnswer(q); } catch { r = null; }
  fresh = true; drafts.ask = ''; drafts.chat = '';
  if (typeof r?.then === 'function') {
    // 답이 바로 나오지 않을 때만(모델을 부르는 길) 기다리는 표시를 둔다. 규칙으로 계산한 답은 그 자리에서 나오므로 기다리는 척하지 않는다.
    // 기다리는 사이에 대화를 비우거나 계정이 바뀌었으면 늦게 온 답은 버린다
    const mine = pending = { q, inline, model: byModel() };
    r.then((v) => v, () => null).then((v) => { if (pending !== mine) return; pending = null; settle(v, q, inline, true); act.refresh(); });
  } else settle(r, q, inline);
  if (!inline && !open) { openPanel(); return; }
  act.refresh();
  if (!inline) focusBox();
}
function settle(r, q, inline, late = false) {
  r ||= { kind: 'unknown', text: '답을 계산하지 못했어요. 다른 말로 물어봐 주세요.', rows: [], refs: [], focus: null, src: [], suggest: starters().slice(0, 2) };
  const m = { ...r, id: ++seq, q, late }; thread.push(m);
  if (thread.length > 40) thread.splice(0, thread.length - 40);
  // 답이 가리키는 카드와 사람을 화면이 바로 밝힌다. 한 사람이나 한 프로젝트를 묻는 답은 그쪽만 남긴다.
  if (!['help', 'unknown'].includes(r.kind)) light(m);
  fresh = true;
  if (inline) shown = m;
}
function light(m) {
  const cards = [...new Set([...(m.rows || []).flatMap((x) => x.cards || []), ...(m.refs || []).filter((x) => x.t === 'card').map((x) => x.id)])];
  const ppl = [...new Set([...(m.rows || []).map((x) => x.who).filter(Boolean), ...(m.refs || []).filter((x) => x.t === 'person').map((x) => x.id)])];
  setFocus({ ...(m.focus || {}), day: m.focus?.day || focus.day, cards, people: m.focus?.person ? [] : ppl }); lit = m.id;
}

// 답의 한 줄: 누구의 일인지, 무슨 내용인지, 그 카드가 이어지는지. 카드가 있는 줄은 누르면 그 카드가 열린다.
const cardOf = (id) => allCards().find((c) => c.id === id);
function rowHTML(r) {
  // 원문 한 건: 누르면 그 원문이 뜬다
  if (r.msg) return `<li><button class="ans-row" data-act="src" data-id="${esc(r.msg)}" aria-label="${esc(`${r.text}. 원문 보기`)}">${icon(CHI[r.ch] || 'file-text')}<span class="ans-t">${nb(r.text)}</span><span class="ans-end">${r.value ? `<span class="ans-v">${esc(r.value)}</span>` : ''}</span>${icon('chevron-right')}</button></li>`;
  const c = r.cards?.length ? cardOf(r.cards[0]) : null, st = c ? stateOf(c) : '', nm = r.who && people[r.who]?.name;
  const lead = r.who ? avatar(r.who) : r.p ? `<span class="ptag" data-p="${esc(r.p)}"></span>` : '<i class="ans-dot"></i>';
  const body = `${lead}<span class="ans-t">${nm && !r.text.includes(nm) ? `<b>${esc(nm)}</b>` : ''}${nb(r.text)}</span><span class="ans-end">${r.value ? `<span class="ans-v">${esc(r.value)}</span>` : ''}${st ? `<span class="ans-st" data-state="${st}"><i class="fruit-dot" data-state="${st}"></i>${STATE[st]}</span>` : ''}</span>`;
  return `<li${r.tone ? ` data-tone="${r.tone}"` : ''}>${c ? `<button class="ans-row" data-act="wcard" data-id="${esc(c.id)}" aria-label="${esc(`${nm ? `${nm}, ` : ''}${r.text}, ${STATE[st]}. 카드 열기`)}">${body}${icon('chevron-right')}</button>` : `<div class="ans-row">${body}</div>`}</li>`;
}
// 답 한 덩어리. where: 'here' 첫 화면에 펼친 답, 'panel' 패널 안의 답.
// 패널에서는 말풍선(답의 첫 줄), 줄 묶음, 가리키는 것, 그리고 자료와 답을 다루는 단추(복사, 다시 묻기)의 차례로 놓는다.
function answerBody(m, where) {
  const rows = (m.rows || []).map(rowHTML).join(''), src = (m.src || []).map((s) => SRC[s] || s).join(', ');
  const refs = (m.refs || []).filter((x) => x.t !== 'card').slice(0, 4).map((x) => `<button class="chip" data-act="chat-ref" data-t="${x.t}" data-id="${esc(x.id)}">${icon(REF[x.t] || 'circle')}${esc(x.label)}</button>`).join('');
  const show = where === 'panel' && m.focus && amPm() ? `<button class="chip" data-act="chat-show" data-i="${m.id}" aria-pressed="${lit === m.id}">${icon('radar')}${lit === m.id ? '콕핏에 표시 중' : '콕핏에 표시'}</button>` : '';
  const from = src ? `<span class="ans-src" title="이 답을 계산한 자료">${icon('database')}${esc(src)}</span>` : '';
  const bubble = `${m.by ? `<small class="muted">${m.by === 'model' ? '모델이 찾은 근거' : m.fallback ? '모델 응답 대신 카드 자료로 답함' : '카드와 일정으로 계산함'}</small>` : ''}<p class="ans-text">${nb(m.text)}</p>`;
  const lead = `${where === 'panel' ? `<div class="turn-content">${bubble}</div>` : bubble}${rows ? `<ul class="ans-rows">${rows}</ul>` : ''}`;
  if (where !== 'panel') return `${lead}${from || refs ? `<p class="ans-foot">${from}${refs}</p>` : ''}`;
  return `${lead}${refs || show ? `<p class="ans-foot">${refs}${show}</p>` : ''}
    <div class="turn-meta">${from}<span class="turn-acts" role="group" aria-label="이 답으로 할 일"><button class="turn-act" data-act="chat-copy" data-i="${m.id}">${icon('copy')}복사</button><button class="turn-act" data-act="chat-again" data-i="${m.id}">${icon('rotate-cw')}다시 묻기</button></span></div>`;
}
const nextHTML = (m, actName) => (m.suggest?.length ? `<div class="ans-next" role="group" aria-label="이어서 묻기">${m.suggest.slice(0, 3).map((s) => `<button class="chip" data-act="${actName}" data-q="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : '');
// 답을 기다리는 동안의 점 셋. 모델을 부르고 있으면 그 모델의 이름을 옆에 적는다
const waitHTML = (p) => `<p class="ans-wait"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="sr-only">답을 찾는 중</span>${p.model ? `<span class="ans-by">${icon('cpu')}자료를 확인하고 있어요</span>` : ''}</p>`;
// 복사할 글: 답의 첫 줄, 줄마다 사람과 내용과 상태, 계산한 자료
function plain(m) {
  const rows = (m.rows || []).map((r) => {
    const c = r.cards?.length ? cardOf(r.cards[0]) : null, nm = r.who && people[r.who]?.name;
    return `- ${nm && !r.text.includes(nm) ? `${nm} ` : ''}${r.text}${r.value ? ` (${r.value})` : ''}${c ? `, ${STATE[stateOf(c)]}` : ''}`;
  });
  const src = (m.src || []).map((s) => SRC[s] || s).join(', ');
  return [m.text, ...rows, ...(src ? [`자료: ${src}`] : [])].join('\n');
}

// 첫 화면에 놓는 묻는 칸. 한 줄이다: 물을 말의 보기는 칸에 들어갔을 때만 아래에 펼쳐지고, 옆에 패널을 열어 둔 동안에는 칸을 숨긴다 (묻는 곳이 둘로 보이지 않게).
// 보내는 단추는 주 단추(primary)가 아니다. 도는 강조 테두리는 화면마다 하나뿐인 다음 할 일에만 쓴다. 모양은 chat.css 의 .ask-send 가 정한다.
export function askBar() {
  const pm = amPm(), ex = shown ? [] : starters();
  return `<form class="ask" data-submit="ask" role="search" aria-label="${pm ? '콕핏에 묻기' : '팀 카드에 묻기'}"><span class="ask-ic">${icon('messages-square', 20)}</span>
    <input class="ask-input" name="q" data-draft="ask" autocomplete="off" placeholder="${pm ? '물어보세요' : '팀 카드에 물어보세요'}" value="${esc(drafts.ask)}">
    ${info('copilot')}<button class="ask-send" type="submit" aria-label="묻기">${icon('arrow-up')}</button>
    ${ex.length ? `<span class="ask-chips" role="group" aria-label="이렇게 물어보세요">${ex.map((s) => `<button type="button" class="chip" data-act="ask-here" data-q="${esc(s)}">${esc(s)}</button>`).join('')}</span>` : ''}</form>`;
}
// 묻는 칸 바로 아래에 펼치는 답. 같은 답을 줄기와 그래프가 밝힌다.
export function answerHTML() {
  if (pending?.inline) return `<section class="answer" data-kind="pending" data-wait aria-busy="true" aria-label="답"><header><span class="answer-q">${icon('corner-down-right')}<span>${esc(pending.q)}</span></span></header>${waitHTML(pending)}</section>`;
  const m = shown; if (!m) return '';
  return `<section class="answer" data-kind="${esc(m.kind)}"${fresh ? ' data-new' : ''} aria-live="polite" aria-label="답">
    <header><span class="answer-q">${icon('corner-down-right')}<span>${esc(m.q)}</span></span><span class="answer-acts"><button class="link xs" data-act="chat-open">이어서 묻기</button><button class="icon-btn" data-act="answer-close" aria-label="답 닫기">${icon('x')}</button></span></header>
    ${answerBody(m, 'here')}${nextHTML(m, 'ask-here')}</section>`;
}
// 위쪽 막대의 여는 단추
export const launcherHTML = () => `<button class="top-ask" data-act="chat-toggle" aria-expanded="${open}" aria-controls="askp" title="물어보기 (Ctrl /)">${icon('messages-square')}<span>물어보기</span><span class="kbd">Ctrl /</span></button>`;
// 화면 옆에 붙는 패널. 어느 화면에서나 열 수 있고, 주고받은 말이 남는다.
// 대화 창의 모양: 내 말은 오른쪽 말풍선, 답은 왼쪽에 표시(쉼표 타일)와 함께. 맨 아래에 여러 줄을 쓸 수 있는 묻는 칸이 붙어 있다.
export function panelHTML() {
  if (!open) return '';
  const pm = amPm(), lastBot = thread.findLastIndex((m) => !m.me), model = byModel(), mark = `<span class="turn-mark" aria-hidden="true">${logo(24)}</span>`;
  // 늦게 온 답 앞의 물음은 기다리는 동안 이미 나타났으므로 다시 튀어나오지 않게 표시해 둔다
  const turns = thread.map((m, i) => (m.me ? `<li class="turn-q"${thread[i + 1]?.late ? ' data-kept' : ''}><p>${esc(m.text)}</p></li>`
    : `<li class="turn-a" data-kind="${esc(m.kind)}"${i === lastBot && !pending ? ' data-last' : ''}${i === lastBot && fresh ? ' data-new' : ''}>${mark}${answerBody(m, 'panel')}${i === lastBot && !pending ? nextHTML(m, 'chat-ask') : ''}</li>`)).join('');
  const wait = pending && !pending.inline ? `<li class="turn-a turn-wait" data-kind="pending" aria-busy="true"${fresh ? ' data-new' : ''}>${mark}${waitHTML(pending)}</li>` : '';
  const empty = `<li class="askp-empty">${logo(40)}<p class="askp-hi">${esc(people[state.persona]?.name || '')} 님, 무엇이 궁금하세요?</p>
    <p class="askp-sub">${pm ? '답이 가리키는 날과 사람, 카드는 콕핏에 바로 표시돼요.' : '카드에 없는 것은 누구에게 물으면 되는지 알려 드려요.'}</p>
    <div class="askp-starters" role="group" aria-label="이렇게 물어보세요">${prompts().map(([label, s]) => `<button class="askp-ex" data-act="chat-ask" data-q="${esc(s)}">${icon(EX[label] || 'message-circle')}<span>${esc(s)}</span></button>`).join('')}</div></li>`;
  return `<aside class="askp" id="askp"${popped ? ' data-pop' : ''} aria-label="물어보기">
    <header class="askp-head"><span class="askp-title">${logo(32)}<span class="askp-id"><b>물어보기</b><span class="askp-status" data-by="${model ? 'model' : 'rule'}" title="업무 카드 ${allCards().length}장과 일정, 부재에서 계산해요">${model ? `${icon('cpu')}자료를 읽고 답해요` : '<i aria-hidden="true"></i>규칙으로 답해요'}</span></span>${info('copilot')}</span>
      <span class="askp-acts">${thread.length ? `<button class="icon-btn" data-act="chat-new" aria-label="대화 비우기" title="대화 비우기">${icon('eraser')}</button>` : ''}<button class="icon-btn" data-act="chat-toggle" aria-label="물어보기 닫기" title="닫기 (Esc)">${icon('panel-right-close')}</button></span></header>
    <ul class="askp-log" data-scroll="chat" aria-live="polite">${thread.length ? turns + wait : empty}</ul>
    <form class="askp-form" data-submit="chat"><label class="sr-only" for="chat-q">물어볼 말</label>
      <div class="askp-field"><textarea class="ask-input" id="chat-q" name="q" data-draft="chat" rows="1" autocomplete="off" enterkeyhint="send" placeholder="${pm ? '누가 무엇을 하는지, 어디가 비었는지' : '업무 방법, 담당, 일정'}">${'\n'}${esc(drafts.chat)}</textarea><button class="ask-send" type="submit" aria-label="보내기" title="보내기 (Enter)"${drafts.chat.trim() && !pending ? '' : ' disabled'}>${icon('arrow-up')}</button></div>
      <p class="askp-note">${icon('file-search')}카드와 일정에서 찾아 답해요. 근거를 함께 보여 드려요.</p></form>
  </aside>`;
}

// 묻는 칸으로 초점을 옮긴다. 보기나 이어 묻기를 눌러 물은 뒤에도 바로 이어서 쓸 수 있다
const focusBox = () => setTimeout(() => document.getElementById('chat-q')?.focus({ preventScroll: true }), 0);
// 묻는 칸은 쓴 만큼 다섯 줄까지 자란다. 브라우저가 스스로 맞추지 못할 때만 높이를 잰다
const grows = typeof CSS !== 'undefined' && !!CSS.supports?.('field-sizing', 'content');
function fit(el) { if (!el || grows) return; el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; }
// Enter 로 보내고 Shift+Enter 로 줄을 바꾼다. 한글을 조합하는 중의 Enter 는 글자를 맺는 것이라 보내지 않는다. 보내는 길은 단추와 같다 (form 의 submit)
if (typeof document !== 'undefined') document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.shiftKey || e.altKey || e.isComposing || e.keyCode === 229 || e.target?.id !== 'chat-q') return;
  e.preventDefault(); if (e.target.value.trim() && !pending) e.target.form?.requestSubmit();
});

// 화면이 좁으면 패널을 여는 동안 왼쪽 메뉴를 접어 콕핏이 보일 자리를 남긴다. 닫으면 메뉴를 되돌린다.
function openPanel() {
  open = true; popped = true; fresh = true;
  if (state.nav && window.innerWidth < 1680) { navWas = true; state.navAuto = true; act.nav(); } else act.refresh();
  focusBox();
}
function closePanel() {
  open = false; popped = false; state.navAuto = false;
  if (navWas && !state.nav) { navWas = false; act.nav(); } else { navWas = false; act.refresh(); }
  document.querySelector('.top-ask')?.focus({ preventScroll: true });
}
const toggle = () => (open ? closePanel() : openPanel());
export const actions = {
  'chat-toggle'() { toggle(); },
  'chat-open'() { if (!open) openPanel(); },
  'chat-new'() { thread.length = 0; shown = null; lit = 0; pending = null; fresh = true; setFocus({ day: focus.day }); act.refresh(); focusBox(); },
  'chat-ask'(el) { ask(el.dataset.q, false); },
  // 답을 글로 복사한다: 첫 줄과 줄마다의 사람, 내용, 상태
  async 'chat-copy'(el) {
    const m = thread.find((x) => x.id === +el.dataset.i); if (!m) return;
    try { await navigator.clipboard.writeText(plain(m)); toast('답을 복사했어요'); } catch { toast('복사하지 못했어요. 글을 골라 직접 복사해 주세요'); }
  },
  // 그 답을 받은 물음을 지금 다시 묻는다. 그 사이 카드나 보는 날이 바뀌었으면 답도 달라진다
  'chat-again'(el) { const m = thread.find((x) => x.id === +el.dataset.i); if (m) ask(m.q, false); },
  'ask-here'(el) { ask(el.dataset.q, true); },
  'answer-close'() { shown = null; lit = 0; setFocus({ day: focus.day }); act.refresh(); },
  // 답에 붙은 것을 누르면 그 사람이 열리거나 콕핏이 그 날과 프로젝트를 밝힌다
  'chat-ref'(el) {
    const { t, id } = el.dataset;
    if (t === 'card') cardActions.wcard(el); else if (t === 'person') act.panel({ type: 'person', id });
    else { setFocus(t === 'day' ? { day: id } : { project: id, day: focus.day }); lit = 0; if (state.view === 'home') act.refresh(); else act.go('home'); }
  },
  // 패널의 답을 콕핏에 다시 밝힌다. 이미 밝히고 있으면 끈다.
  'chat-show'(el) {
    const m = thread.find((x) => x.id === +el.dataset.i); if (!m?.focus) return;
    if (lit === m.id) { lit = 0; setFocus({ day: focus.day }); } else light(m);
    if (state.view === 'home') act.refresh(); else act.go('home');
  },
};
export const submits = {
  ask(form) { ask(form.elements.q.value, true); },
  chat(form) { ask(form.elements.q.value, false); },
};
export const inputs = {
  draft(el) {
    if (!(el.dataset.draft in drafts)) return; drafts[el.dataset.draft] = el.value;
    // 패널의 묻는 칸: 쓴 만큼 자라고, 비어 있으면 보내기 단추가 꺼진다
    if (el.dataset.draft === 'chat') { fit(el); const send = el.form?.querySelector('.ask-send'); if (send) send.disabled = !el.value.trim() || !!pending; }
  },
};
export function afterRender() {
  popped = false; fit(document.getElementById('chat-q'));
  if (!fresh) return; fresh = false;
  // 새 물음이 창의 위쪽에 오게 내린다. 답이 짧으면 맨 아래까지 가고, 길면 물음과 답의 첫 줄부터 보인다
  const log = document.querySelector('.askp-log'), q = log && [...log.querySelectorAll('.turn-q')].at(-1); if (!log) return;
  log.scrollTop = q ? log.scrollTop + q.getBoundingClientRect().top - log.getBoundingClientRect().top - 16 : log.scrollHeight;
}
