// 껍데기: 로그인과 환영 요약, 머리 영역과 내비게이션, 그리기, 이벤트 위임, 명령 팔레트.
import { people, accounts, samples } from './data.js';
import { state, subscribe, onSeat, act, live, isOwner, undo, openQuestions, defaultAnswer, waitingForPm, amPm, visibleAbsences, adopt, share, HOME, canMake } from './store.js';
import { nameOf, pp, progress } from './engine.js';
import { initAI, onAI, onSignedOut, useModel } from './adapter.js';
import { session, initSession, signOut, strict } from './session.js';
import { setFocus } from './focus.js';
import { saved, pull, watch, onRemote, onSaved, onFailed } from './sync.js';
import { onRuns, watchRuns, loadRuns } from './agentruns.js';
import { $, $$, esc, icon, paint, toast, sourcePop, infoPop, closePop, popOpen, openPop, logo, wordmark, who, avatar, reduced } from './ui.js';
import * as auth from './views/auth.js';
import * as home from './views/home.js';
import * as handover from './views/handover.js';
import * as routing from './views/routing.js';
import * as leave from './views/leave.js';
import * as aipage from './views/aipage.js';
import * as cards from './views/cards.js';
import * as report from './views/report.js';
import * as cardView from './views/card.js';
import * as settings from './views/settings.js';
import * as mine from './views/mine.js';
import * as chat from './views/chat.js';
import * as graphview from './views/graphview.js';
import * as skillmake from './views/skillmake.js';
import * as repository from './views/repository.js';

// 메뉴는 역할에 따라 갈린다. PM은 프로젝트를 운영하는 화면, 사원은 자기 업무와 카드를 다루는 화면이다.
// 사원의 '업무 카드 만들기'와 '넘기기'는 같은 흐름(자료, 카드, 질문, 받을 사람)의 앞과 뒤다.
const NAV_PM = [['운영', [['home', '콕핏', 'radar'], ['cards', '업무 카드', 'layout-grid'], ['skill', '스킬 만들기', 'wand-sparkles'], ['skillapp', '스킬 앱', 'monitor-play'], ['report', '보고서', 'file-text']]],
  ['관리', [['status', '인수인계 준비 현황', 'list-checks'], ['prep', '업무 카드 배치', 'clipboard-check'], ['leave', '자동 처리', 'bot'], ['after', '처리 결과', 'history']]]];
// 메뉴 이름은 그 화면이 하는 일이다. PM은 넘어가는 일을 살피고 정하고(관리), 사원은 자기 일을 넘긴다(인수인계). 휴가만이 아니라 교육, 이동처럼 자리를 비우는 모든 때에 쓴다.
// 사원도 콕핏을 본다. 사원의 일은 업무 카드를 보고 만들고 스킬을 가르치는 것이다. 넘길 곳을 정하는 것과 자동 처리 규칙은 PM의 화면에만 있다.
const NAV_ME = [['내 일', [['home', '콕핏', 'radar'], ['mine', '내 업무', 'house'], ['cards', '업무 카드', 'layout-grid'], ['make', '업무 카드 만들기', 'square-pen'], ['skill', '스킬 만들기', 'wand-sparkles'], ['skillapp', '스킬 앱', 'monitor-play']]]];
// 자기 변동이 없는 사원(넘겨받는 사람)에게는 업무 카드 만들기가 없다
const navOf = () => (amPm() ? NAV_PM : canMake() ? NAV_ME : NAV_ME.map(([group, items]) => [group, items.filter(([id]) => id !== 'make')]));
const navItems = () => navOf().flatMap(([, items]) => items);
const MAKE_TAB = ['collect', 'cards', 'interview', 'cards', 'cards', 'cards']; // 이어서 할 때 돌아갈 단계. 업무 카드 만들기는 자료, 카드, 질문까지다
const current = (id) => (amPm() ? state.view === id : id === 'make' ? state.view === 'prep' : state.view === id);
// home 은 누구에게나 콕핏이다. 사원의 내 업무는 mine 이다
const VIEWS = { home: home.homeView, mine: mine.myView, skill: skillmake.skillView, cards: cards.cardsView, prep: handover.handoverView, status: home.statusView, leave: leave.leaveView, after: leave.afterView, report: report.reportView,
  settings: settings.settingsView, ai: () => { settings.setTab('evidence'); return settings.settingsView(); } };
const modules = [auth, home, mine, handover, routing, leave, aipage, cards, report, cardView, settings, chat, graphview, skillmake, repository];
const PAGE = ['init', 'nav', 'login', 'enter', 'reset']; // 화면이 통째로 바뀌는 때 (들어오는 움직임을 준다)
let entering = '';

// 화면 제목 앞에 메뉴와 같은 아이콘을 둔다. 어느 화면인지 메뉴와 제목이 같은 그림과 이름으로 말한다
const titled = (html) => { const it = navItems().find(([id]) => current(id)); return it ? html.replace('<h1 class="h-lg">', `<h1 class="h-lg"><span class="page-ic" aria-hidden="true">${icon(it[2], 20)}</span>`) : html; };
const saveText = () => (saved.error ? '저장 안 됨' : saved.at ? `${saved.at} 저장됨` : '서버에 저장');
function shell() {
  if (!state.user) return auth.loginView();
  if (!state.welcomed) return auth.welcomeView();
  const l = live(), left = l.collected && isOwner() && !l.confirmed ? openQuestions().length : 0;
  const count = amPm() ? { prep: left, status: waitingForPm() } : { make: left, home: cards.openAsks().filter((a) => a.to === state.persona).length };
  return `<div class="frame" data-nav="${state.nav ? 'open' : 'closed'}" data-ask="${chat.isOpen() ? 'open' : 'closed'}">
    <header class="topbar">
      <div class="topbar-brand"><a class="brand" href="#" data-act="go" data-view="home" aria-label="Phew, Go! 전체 프로젝트">${logo(24, 'dark')}${wordmark('dark')}</a></div>
      <div class="topbar-main">
        <button class="top-find" data-act="palette">${icon('search')}<span>찾기</span><span class="kbd">Ctrl K</span></button>
        <span class="top-right">
          ${chat.launcherHTML()}
          ${saved.mode === 'server' ? `<span class="save-chip" title="업무 카드는 서버에 저장돼서 다른 창에서도 같은 카드가 보여요">${icon('cloud')}<span id="save-at">${saveText()}</span></span>` : ''}
          <button class="icon-btn on-navy" data-act="go" data-view="settings" data-tab="basic" aria-label="설정" title="설정"${state.view === 'settings' || state.view === 'ai' ? ' aria-current="page"' : ''}>${icon('settings')}</button>
          <button class="me" data-act="persona-menu" aria-haspopup="menu" aria-label="계정: ${esc(nameOf(state.persona))}">${avatar(state.persona)}<span>${esc(people[state.persona].name)}</span>${icon('chevron-down')}</button>
        </span>
      </div>
    </header>
    <div class="shell">
      <aside class="side" aria-label="주 메뉴">
        <nav class="nav" data-role="${amPm() ? 'pm' : 'member'}">${navOf().map(([group, items]) => `<p class="nav-group hide-closed">${group}</p>${items.map(([id, text, ic]) => `<button class="nav-item" data-act="${id === 'skillapp' ? 'launch-skill-app' : id === 'prep' || id === 'make' ? id : 'go'}" data-view="${id}" aria-current="${current(id) ? 'page' : 'false'}" title="${text}">${icon(ic, 20)}<span>${text}</span>${count[id] ? `<span class="nav-count hide-closed">${count[id]}<span class="sr-only">개 확인 필요</span></span>` : ''}</button>`).join('')}`).join('')}</nav>
        <div class="side-foot"><p class="faint xs hide-closed">사람, 일정, 문서는 모두 예시예요.</p>
          <button class="icon-btn" data-act="nav" aria-label="메뉴 ${state.nav ? '접기' : '펴기'}">${icon(state.nav ? 'panel-left-close' : 'panel-left-open', 20)}</button></div>
      </aside>
      <main id="main" tabindex="-1" data-view="${state.view}" data-role="${amPm() ? 'pm' : 'member'}" data-scroll="main"${entering ? ` data-enter="${entering}"` : ''}>${titled((VIEWS[state.view] || VIEWS.home)())}</main>
      ${chat.panelHTML()}
    </div>
  </div>
  <aside class="panel" id="panel" role="dialog" tabindex="-1" data-open="${!!state.panel}" aria-label="${state.panel?.type === 'person' ? '사람' : '카드 상세'}"${state.panel ? '' : ' inert'}><div data-scroll="panel" class="panel-scroll">${state.panel ? (state.panel.type === 'person' ? cards.personPanelHTML(state.panel.id) : state.panel.type === 'wcard' ? cards.cardPanelHTML(state.panel.id) : routing.panelHTML()) : ''}</div></aside>`;
}

// 다시 그려도 초점과 스크롤 위치를 지킨다
const selectorOf = (el) => (el && el !== document.body && el.closest('#app') ? el.tagName.toLowerCase() + Object.entries(el.dataset).map(([k, v]) => `[data-${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}="${CSS.escape(v)}"]`).join('') : null);
function render(reason) {
  const app = $('#app'), active = document.activeElement, sel = Object.keys(active?.dataset || {}).length ? selectorOf(active) : null;
  const openingPanel = !!state.panel && !$('#panel[data-open="true"]');
  if (openingPanel && sel) panelFrom = sel;
  const inAsk = !!active?.closest?.('#askp'); // 물어보기 패널에서 화면을 바꿨으면 초점은 패널에 남는다
  const caret = active?.selectionStart, scroll = $$('[data-scroll]').map((e) => [e.dataset.scroll, e.scrollTop]), page = PAGE.includes(reason);
  entering = page ? 'page' : reason === 'tab' ? 'tab' : '';
  const draw = () => {
    app.innerHTML = shell(); paint(app);
    document.documentElement.dataset.theme = state.theme === 'system' ? '' : state.theme;
    document.documentElement.dataset.motion = state.motion === 'less' ? 'less' : '';
    if (!page) for (const [k, v] of scroll) { const e = $(`[data-scroll="${k}"]`); if (e) e.scrollTop = v; }
    const f = (!page || inAsk) && sel && $(sel);
    if (f) { f.focus({ preventScroll: true }); if (caret != null && f.setSelectionRange && !['range', 'file', 'checkbox'].includes(f.type)) try { f.setSelectionRange(caret, caret); } catch { /* 숫자 입력 등 */ } }
    else if (page) { const m = $('#main'); if (m) m.scrollTop = 0; ($('[data-autofocus]') || (reason === 'nav' ? (inAsk ? $('#chat-q') : m) : null))?.focus({ preventScroll: true }); } // 화면이 바뀌면 초점은 본문으로 간다
    for (const m of modules) m.afterRender?.();
    panelMode();
    if (openingPanel) $('#panel [data-act="close-panel"]')?.focus({ preventScroll: true });
  };
  const canMove = document.startViewTransition && !reduced() && !document.documentElement.classList.contains('kbd-mode');
  const moving = (['plan', 'undo'].includes(reason) && state.view === 'prep' && state.tab === 'route') || reason === 'shift'; // 카드가 새 자리로 옮겨 간다
  const swap = ['login', 'enter'].includes(reason); // 로그인, 환영, 본 화면 사이는 화면 전체가 부드럽게 바뀐다
  const morph = reason === 'collect' && !!$('#gen-stack [data-on]'); // 찍은 카드가 검토 화면의 카드로 이어진다
  if (canMove && (moving || swap || morph)) {
    if (swap) document.documentElement.dataset.vt = 'page'; else if (morph) document.documentElement.dataset.vt = 'cards';
    // 창이 가려져 있으면 전환은 건너뛰고 화면만 바뀐다. 그때 나오는 거절은 오류가 아니다
    const moved = document.startViewTransition(draw), done = () => { delete document.documentElement.dataset.vt; };
    moved.finished.then(done, done); moved.ready.catch(() => {}); moved.updateCallbackDone?.catch(() => {});
  } else draw();
}

// 카드 패널을 닫으면 초점을 패널을 연 곳으로 돌려준다
let panelFrom = null;
function panelMode() {
  const panel = $('#panel'), modal = !!state.panel && matchMedia('(max-width: 700px)').matches;
  if (panel) panel.setAttribute('aria-modal', String(modal));
  // 좁은 화면에서는 상세가 본문을 가리므로 배경의 조작과 초점 이동을 막는다.
  for (const el of [...($('#app')?.children || [])]) if (el !== panel) el.inert = modal;
}
window.addEventListener('resize', panelMode);
function closePanel() { act.panel(null); const el = panelFrom && $(panelFrom); panelFrom = null; el?.focus({ preventScroll: true }); }

const core = {
  'launch-skill-app'() { if (window.phewDesktop) window.phewDesktop.openAgent(); else location.href = 'phewgo://skills'; },
  go(el) { closePop(); if (el.dataset.view === 'skillapp') { if (window.phewDesktop) window.phewDesktop.openAgent(); else location.href = 'phewgo://skills'; return; } if (el.dataset.view === 'settings') { settings.setTab(el.dataset.tab || 'basic'); act.go('settings'); return; } act.go(el.dataset.view, el.dataset.tab); },
  // 사원: 업무 카드 만들기는 언제나 자료부터 새로 시작한다. 하던 단계로 돌아가는 길은 내 업무의 '이어서 하기'다. 넘기기는 받을 사람 단계로 간다
  make() { closePop(); const a = visibleAbsences().find((x) => x.owner === state.persona); if (a) act.absence(a.id); act.go('prep', 'collect'); },
  'make-on'() { closePop(); const a = visibleAbsences().find((x) => x.owner === state.persona); if (a) act.absence(a.id); act.go('prep', MAKE_TAB[progress(live()).at] || 'collect'); },
  prep() { closePop(); if (amPm()) { home.actions.prep(); return; } const a = visibleAbsences().find((x) => x.owner === state.persona); if (a) act.absence(a.id); act.go('prep', 'cards'); },
  tab(el) { act.tab(el.dataset.tab); },
  absence(el) { act.absence(el.dataset.id); },
  nav() { act.nav(); },
  'open-card'(el) { panelFrom = selectorOf(el); act.panel({ type: 'card', id: el.dataset.card }); $('#panel [data-act="close-panel"]')?.focus({ preventScroll: true }); },
  'close-panel'() { closePanel(); },
  'open-person'(el) { panelFrom = selectorOf(el); act.panel({ type: 'person', id: el.dataset.id }); $('#panel [data-act="close-panel"]')?.focus({ preventScroll: true }); },
  undo() { const label = undo(); toast(label ? `‘${label}’${pp(label, '을/를')} 되돌렸어요` : '되돌릴 것이 없어요'); },
  src(el) { clearTimeout(srcTimer); srcPinned = true; srcFrom = el; sourcePop(el, el.dataset.id); },
  info(el) { infoPop(el, el.dataset.k); },
  // 로그인을 서버가 지키는 동안에는 계정을 바꾸려면 로그아웃하고 다시 들어온다. 바로 바꾸기는 시연 주소(--demo)에서만 보인다
  'persona-menu'(el) {
    openPop(el, `${strict() ? '' : `<p class="menu-label">계정 바꾸기</p>${accounts.map((a) => `<button role="menuitemradio" aria-checked="${state.persona === a.id}" data-act="persona" data-id="${a.id}">${who(a.id)}<small>${esc(people[a.id].role)}</small></button>`).join('')}
      <hr class="menu-rule">`}<button role="menuitem" data-act="reset">${icon('rotate-ccw')}시연을 처음 상태로</button><button role="menuitem" data-act="logout">${icon('log-out')}로그아웃</button>`, 'menu');
  },
  persona(el) { closePop(); if (strict()) return; act.persona(el.dataset.id); toast(`${nameOf(el.dataset.id)}의 화면이에요`); },
  logout() { closePop(); signOut().then(() => act.logout()); },
  palette() { openPalette(); },
  reset() { closePop(); act.reset(); toast('시연을 처음 상태로 돌렸어요'); },
};
const find = (kind, name) => { for (const m of [{ actions: core }, ...modules]) if (m[kind]?.[name]) return m[kind][name]; return null; };

document.addEventListener('click', (e) => {
  if (routing.dragging()) { e.preventDefault(); return; }
  const el = e.target.closest('[data-act]');
  if (popOpen() && !e.target.closest('#pop') && !['src', 'persona-menu', 'info'].includes(el?.dataset.act)) closePop();
  if (!el || el.disabled) return;
  if (el.tagName === 'A') e.preventDefault();
  find('actions', el.dataset.act)?.(el, e);
});
document.addEventListener('submit', (e) => { const f = e.target.closest('form[data-submit]'); if (!f) return; e.preventDefault(); find('submits', f.dataset.submit)?.(f); });
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.draft) for (const m of modules) m.inputs?.draft?.(el);
  if (el.dataset.step) handover.inputs.step(el);
});
document.addEventListener('change', (e) => { const el = e.target; if (el.dataset.change) find('changes', el.dataset.change)?.(el); });
document.addEventListener('keydown', (e) => {
  if (['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) document.documentElement.classList.add('kbd-mode');
  if (!state.user || !state.welcomed) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key === '/') { e.preventDefault(); chat.actions['chat-toggle'](); return; }
  if (e.key === 'Tab' && state.panel && $('#panel')?.getAttribute('aria-modal') === 'true' && !popOpen()) {
    const panel = $('#panel'), list = [...panel.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]')].filter((x) => x.getClientRects().length);
    const first = list[0] || panel, last = list.at(-1) || panel;
    if (!panel.contains(e.target) || (e.shiftKey ? e.target === first : e.target === last)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
  }
  if (e.key === 'Escape') { srcMute = true; setTimeout(() => { srcMute = false; }, 0); srcFrom = null; if (closePop(true)) return; if (state.panel) { closePanel(); return; } if (chat.isOpen() && e.target.closest?.('#askp')) chat.actions['chat-toggle'](); return; }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[role="button"][tabindex]')) { e.preventDefault(); e.target.click(); return; }
  if (!e.ctrlKey && !e.metaKey && !e.altKey && !$('#palette').open) handover.keys(e);
});
document.addEventListener('pointerdown', () => document.documentElement.classList.remove('kbd-mode'));
// 근거 표시: 올리거나 글쇠로 초점을 주면 원문이 뜨고, 벗어나면 닫힌다. 누르면 그대로 남는다. Esc 로 닫으면 초점은 그 표시로 돌아온다.
let srcFrom = null, srcTimer = 0, srcPinned = false, srcMute = false;
const srcChip = (t) => t?.closest?.('button.src[data-act="src"]');
const srcShow = (s) => { clearTimeout(srcTimer); if (srcFrom === s && popOpen()) return; srcTimer = setTimeout(() => { if (!s.isConnected) return; srcFrom = s; srcPinned = false; sourcePop(s, s.dataset.id); }, 160); };
const srcHide = () => { clearTimeout(srcTimer); if (!srcFrom || srcPinned) return; srcTimer = setTimeout(() => { if ($('#pop:hover') || (srcFrom?.isConnected && srcFrom.matches(':hover, :focus-visible'))) return; closePop(); srcFrom = null; }, 220); };
document.addEventListener('pointerover', (e) => { const s = srcChip(e.target); if (s && e.pointerType !== 'touch') srcShow(s); });
document.addEventListener('pointerout', (e) => { if (srcChip(e.target) || e.target.closest?.('#pop')) srcHide(); });
document.addEventListener('focusin', (e) => { const s = srcChip(e.target); if (s && !srcMute && document.documentElement.classList.contains('kbd-mode')) srcShow(s); });
document.addEventListener('focusout', (e) => { if (srcChip(e.target)) srcHide(); });
// 캘린더: 사람 줄에 올리거나 초점을 주면 같은 사람을 모든 프로젝트에서 밝힌다
document.addEventListener('pointerover', (e) => home.hover(e.target));
document.addEventListener('focusin', (e) => home.hover(e.target));
// 자료 넣기: 화면 어디에 파일을 놓아도, 붙여 넣어도 받는다
const overDrop = (e) => state.view === 'prep' && state.tab === 'collect' && [...(e.dataTransfer?.types || [])].includes('Files');
document.addEventListener('dragover', (e) => { if (!overDrop(e)) return; e.preventDefault(); $('.drop')?.setAttribute('data-over', 'true'); });
document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) $('.drop')?.removeAttribute('data-over'); });
document.addEventListener('drop', (e) => { if (!overDrop(e)) return; e.preventDefault(); $('.drop')?.removeAttribute('data-over'); handover.dropFiles(e.dataTransfer.files); });
document.addEventListener('paste', (e) => handover.paste(e));

// ---------------------------------------------------------------- 명령 팔레트
function commands() {
  return [
    ...navItems().map(([id, label]) => ({ label: `${label}${pp(label, '으로/로')} 가기`, hint: '이동', run: () => (core[id] ? core[id]() : act.go(id)) })),
    { label: '설정으로 가기', hint: '이동', run: () => { settings.setTab('basic'); act.go('settings'); } },
    { label: '근거와 측정 보기', hint: '이동', run: () => { settings.setTab('evidence'); act.go('settings'); } },
    ...(strict() ? [] : accounts.map((a) => ({ label: `${nameOf(a.id)}의 화면으로 보기`, hint: '계정', run: () => act.persona(a.id) }))),
    { label: '방금 한 일 되돌리기', hint: '동작', run: () => core.undo() },
    { label: '화면 밝기 바꾸기', hint: '설정', run: () => { const order = ['system', 'light', 'dark']; act.theme(order[(order.indexOf(state.theme) + 1) % 3]); } },
    { label: '시연을 처음 상태로 돌리기', hint: '시연', run: () => core.reset() },
    { label: '로그아웃', hint: '계정', run: () => core.logout() },
  ];
}
let pal = { list: [], i: 0 };
function drawPalette(q = '') {
  pal.list = commands().filter((c) => c.label.replace(/\s/g, '').includes(q.replace(/\s/g, ''))); pal.i = Math.min(pal.i, Math.max(0, pal.list.length - 1));
  $('#palette ul').innerHTML = pal.list.map((c, i) => `<li><button data-i="${i}" aria-selected="${i === pal.i}">${esc(c.label)}<small>${esc(c.hint)}</small></button></li>`).join('') || `<li><button disabled>찾는 명령이 없어요</button></li>`;
}
function openPalette() {
  const dlg = $('#palette'); if (dlg.open) return;
  dlg.innerHTML = `<input type="text" aria-label="찾기와 명령" placeholder="어디로 갈까요, 무엇을 할까요"><ul></ul>`; pal.i = 0; drawPalette(); dlg.showModal();
  const input = dlg.querySelector('input');
  const run = (i) => { const c = pal.list[i]; dlg.close(); c?.run(); };
  input.addEventListener('input', () => { pal.i = 0; drawPalette(input.value); });
  dlg.onkeydown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); pal.i = (pal.i + (e.key === 'ArrowDown' ? 1 : -1) + pal.list.length) % (pal.list.length || 1); drawPalette(input.value); }
    if (e.key === 'Enter') { e.preventDefault(); run(pal.i); }
  };
  dlg.onclick = (e) => { const b = e.target.closest('button[data-i]'); if (b) run(+b.dataset.i); else if (e.target === dlg) dlg.close(); };
}

// 주소로 화면 상태를 재현한다 (검사와 화면 캡처용). 예: ?step=answered&view=prep&tab=route&theme=dark
// 주소에 값이 있으면 로그인과 환영 화면을 건너뛴다. 그 화면을 보려면 screen=login 또는 screen=welcome.
// 서버를 --demo 로 켰거나 서버 없이 열었을 때만 듣는다.
function fromURL() {
  const q = new URLSearchParams(location.search); if (![...q.keys()].length) return;
  if (strict()) return; // 로그인을 서버가 지키는 동안에는 주소로 화면이나 상태를 바꾸지 않는다. 링크 하나로 함께 쓰는 작업 공간이 바뀌면 안 된다
  if (q.has('step')) act.reset();
  if (q.get('screen') === 'login') { act.logout(); if (q.get('theme')) act.theme(q.get('theme')); return; }
  act.persona(strict() ? state.user : q.get('persona') || state.user || HOME);
  if (q.get('absence')) act.absence(q.get('absence'));
  const step = ['collected', 'reviewed', 'answered', 'confirmed'].indexOf(q.get('step'));
  for (const k of (q.get('input') || '').split(',').filter(Boolean)) { const s = samples[+k]; if (s && !live().inputs.some((i) => i.text === s.text)) act.addInput('paste', s.text.split('\n')[0].replace(/^제목\s*[:：]\s*/, ''), s.text); }
  if (step >= 0 && !live().collected) act.collect();
  if (step >= 1) act.reviewAll();
  if (step >= 2) { let qs, guard = 0; while ((qs = openQuestions()).length && guard++ < 60) act.answer(qs[0], defaultAnswer(qs[0]), qs[0].options[0]?.label); }
  for (const id of (q.get('on') || '').split(',').filter(Boolean)) act.condition(id);
  if (q.get('priority')) act.priority(q.get('priority')); // 먼저 볼 것 (keep, even, auto)
  if (q.get('objective')) act.objective(q.get('objective'));
  if (step >= 3) act.confirmPlan();
  if (q.get('clock')) act.clock(q.get('clock'));
  if (q.get('theme')) act.theme(q.get('theme'));
  home.setPane(q.get('pane') || 'stems'); // 주소로 여는 화면(검사, 캡처)은 줄기가 기본이다. 로그인해서 들어오면 그래프가 먼저다
  if (q.get('sub')) routing.setRouteSub(q.get('sub')); // 대안 비교의 걸음: cards 또는 plans
  if (q.get('fold')) home.setFold(q.get('fold') !== '0');
  if (q.get('project')) cards.setProject(q.get('project'));
  if (q.get('risk')) cards.setRisky(true);
  if (q.get('group')) cards.setGroup(q.get('group'));
  if (q.get('day') || q.get('focus') || q.get('see')) setFocus({ day: q.get('day') || '', project: q.get('focus') || '', risk: q.get('see') === 'risk', person: q.get('see') && q.get('see') !== 'risk' ? q.get('see') : '' });
  if (q.get('doc')) report.setDoc(q.get('doc'));
  if (q.get('set')) settings.setTab(q.get('set'));
  if (q.get('scope')) leave.setScope(q.get('scope'));
  if (q.get('show')) leave.setMode(q.get('show'));
  if (q.get('open')) state.srcOpen = q.get('open');
  if (q.get('view')) act.go(q.get('view') === 'cockpit' ? 'home' : q.get('view') === 'home' && !amPm() ? 'mine' : q.get('view'), q.get('tab') || undefined);
  if (q.get('card')) act.panel({ type: 'card', id: q.get('card') });
  if (q.get('person')) act.panel({ type: 'person', id: q.get('person') });
  if (q.get('askfill')) for (const id of q.get('askfill').split(',')) { const c = cards.allCards().find((x) => x.id === id); if (c && c.who !== HOME) state.team.asks.push({ id: `q-${id}`, card: id, from: HOME, to: c.who, at: '2026-11-27' }); } // 채워 달라고 요청해 둔 장면
  if (q.get('wcard')) act.panel({ type: 'wcard', id: q.get('wcard') });
  if (q.get('screen') === 'welcome') { auth.hold(); act.welcome(); } // 캡처할 때는 환영 화면이 저절로 넘어가지 않게 붙잡는다
  if (q.get('draft')) handover.setDraft(samples[+q.get('draft')]?.text || '');
  if (q.get('gen')) setTimeout(() => handover.actions.collect(), 200); // 카드 찍는 장면을 캡처할 때
  if (q.get('askp')) setTimeout(() => chat.actions['chat-open'](), 200); // 물어보기 패널을 연 장면
  if (q.get('ask')) setTimeout(() => chat.actions[q.get('dock') ? 'chat-ask' : 'ask-here']({ dataset: { q: q.get('ask') } }), 300); // 물은 장면
}

// 로그인 상태는 서버가 기준이다. 서버에 세션이 없으면 저장해 둔 화면이 있어도 로그인부터 받는다.
function syncSession() {
  if (session.mode !== 'server') return;
  const a = accounts.find((x) => x.user === session.user);
  if (a) { if (state.user !== a.id) act.signedIn(a.id); } else if (state.user && strict()) act.logout();
}

// 업무 카드는 서버에 저장한다. 들어올 때 서버의 것을 받고, 서버가 비어 있으면 지금 것을 올린다. 그 뒤로는 다른 창에서 바뀐 것을 몇 초마다 받는다.
let watching = false;
async function startSync() {
  if (!strict() || !session.user) return;
  const data = await pull();
  if (data) adopt(data); else if (saved.mode === 'server' && amPm()) share(); // 처음 올리는 것은 PM만 한다. 다른 사람은 PM이 올릴 때까지 이 브라우저에만 둔다
  if (saved.mode === 'server' && !watching) { watching = true; watch(); }
}

routing.initDrag();
await initSession();
syncSession();
await startSync();
fromURL();
onSeat(() => { closePop(); setFocus({ day: '' }); }); // 계정이 바뀌면 떠 있던 것을 닫고, 밝혀 둔 날과 사람을 끈다. 화면마다 들고 있던 것은 그 화면이 스스로 지운다
subscribe((reason) => { if (reason === 'enter') home.setPane('graph'); });
subscribe(render);
subscribe((reason) => { if (reason === 'login' && state.user) startSync().then(() => render('refresh')); });
onRemote((data, by) => { if (adopt(data) && by && by !== session.user) toast(`${nameOf(by)}${pp(nameOf(by), '이/가')} 업무 카드를 바꿨어요`); });
onSaved(() => { const el = document.getElementById('save-at'); if (el) el.textContent = saveText(); });
// 에이전트가 실제로 실행한 기록이 새로 오면 다시 그린다. PM 에게 넘긴 건은 어느 화면에 있든 알린다
onRuns((fresh) => {
  const handed = fresh.filter((r) => r.kind === 'handoff').length;
  if (handed && amPm()) toast(`에이전트가 요청 ${handed}건을 넘겼어요. 자동 처리의 들어온 일에서 볼 수 있어요`);
  if (state.user) render('refresh');
});
watchRuns();
subscribe((reason) => { if (reason === 'login' && state.user) loadRuns(true); });
// 저장하지 못했으면 까닭을 알린다. 알리지 않으면 고친 것이 사라져도 화면에는 저장됨으로 남는다
onFailed((why, by) => {
  if (why === 'stale') toast(`${by && by !== session.user ? `${nameOf(by)}${pp(nameOf(by), '이/가')}` : '다른 창이'} 먼저 바꿔서 방금 고친 것은 저장되지 않았어요. 다시 해 주세요`);
  else if (['not_yours', 'pm_only', 'receiver_only', 'locked'].includes(why)) toast('바꿀 수 있는 권한이 없어 저장하지 않았어요. 서버에 있는 것으로 되돌렸어요');
  else if (why === 'down') toast('서버에 닿지 않아 저장하지 못했어요. 다음에 고칠 때 다시 올려요');
  else toast('저장하지 못했어요. 서버에 있는 것으로 되돌렸어요');
});
render('init');
onSignedOut(() => { if (!strict() || !state.user) return; session.user = null; act.logout(); toast('로그인이 끝났어요. 다시 들어와 주세요'); });
// 모델 프록시가 켜져 있는지 확인하고, 상태가 바뀌면 다시 그린다
onAI(() => render('refresh'));
useModel(!state.aiOff);
initAI();
