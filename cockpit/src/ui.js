// 화면 도우미: 문자열 템플릿, 아이콘, 얼굴, 핵심 변수 감싸기, 팝오버, 알림.
import { people, projects, messages, faces } from './data.js';
import { SPECIAL, nameOf, fmtDay, fmtShort, bizDays } from './engine.js';
import { AI, nowOf } from './aiinfo.js';
import { ai } from './adapter.js';
import { filePreview } from './filepreview.js';
export { filePreview } from './filepreview.js';

export const $ = (q, el = document) => el.querySelector(q);
export const $$ = (q, el = document) => [...el.querySelectorAll(q)];
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const icon = (name, size = 16) => `<i data-lucide="${name}" class="i"${size === 20 ? ' data-size="20"' : ''} aria-hidden="true"></i>`;
export const paint = (root = document) => globalThis.lucide?.createIcons({ attrs: { 'stroke-width': 1.5 }, root });
export const reduced = () => document.documentElement.dataset.motion === 'less' || matchMedia('(prefers-reduced-motion: reduce)').matches;
// 로고: 팀 디자인의 쉼표 타일과 워드마크 (docs/design/code/Logo.jsx 와 같은 경로와 비율). 쉼표는 이름 속 쉼표이자 '쉼'이다.
const COMMA = 'M16.4 5.6A7 7 0 0 1 23.4 12.6C23.4 20.3 19.2 24.97 12.43 27.07L10.8 24.03C13.83 22.63 15.47 21.23 16.05 19.59A7 7 0 0 1 16.4 5.6Z';
export const logo = (s = 24, tone = 'light') => `<svg class="logo" data-tone="${tone}" width="${s}" height="${s}" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect class="logo-tile" width="32" height="32" rx="8"/><path class="logo-comma" d="${COMMA}"/></svg>`;
export const wordmark = (tone = 'light') => `<span class="wordmark" data-tone="${tone}" aria-hidden="true">Phew<svg viewBox="9.4 5.6 14 21.47" focusable="false"><path d="${COMMA}"/></svg> Go!</span>`;

// ---------------------------------------------------------------- 핵심 변수
// 카드와 원문에서 날짜, 수치, 사람, 파일을 찾아 감싼다. 감싼 값은 계산에 쓰이는 변수다 (engine.variables).
const NAMES = Object.values(people).filter((p) => p.title).map((p) => p.name).join('|');
const VAR = new RegExp([
  '(\\d{1,2}월\\s?\\d{1,2}일(?:\\([월화수목금토일]\\))?|\\d{1,2}\\/\\d{1,2}(?:\\([월화수목금토일]\\))?)', // 날짜
  '((?:[\\w가-힣]+ ){0,2}[\\w가-힣]+\\.(?:xlsx|docx|pdf|pptx|csv|hwp))', // 파일
  '(#[A-Z]-\\d+|\\d+(?:\\.\\d+)?\\s?(?:%|시간|건|개|장|명|번|회|점)(?![가-힣]))', // 수치
  `((?:${NAMES})(?: 님)?)`, // 사람
].join('|'), 'g');
const TYPE = ['date', 'file', 'amount', 'person'];
export const TYPE_LABEL = { date: '날짜', file: '파일', amount: '수치', person: '사람' };
export function markup(text) {
  return esc(text).replace(VAR, (m, ...g) => `<span class="v" data-t="${TYPE[g.findIndex((x) => x !== undefined)]}">${m}</span>`);
}
export const vtoken = (text, type) => `<span class="v" data-t="${type}">${esc(text)}</span>`;

// ---------------------------------------------------------------- 얼굴
// 사진 대신 선으로 그린 얼굴을 쓴다. 생김새는 data.js 의 faces 에서 온다 (머리 모양, 눈, 입, 안경).
const HAIR = {
  short: ['', '<path class="face-hair" d="M8.5 16c-.6-6 2.7-10 7.5-10s8.1 4 7.5 10c-.9-2.6-2.2-4.2-3.9-4.8-2.4 1.2-5.4 1.6-8.2 1.4-1.4.8-2.3 1.9-2.9 3.4z"/>'],
  crop: ['', '<path class="face-hair" d="M8.8 14.8c0-5 3-8.4 7.2-8.4s7.2 3.4 7.2 8.4c-1.6-2.4-4-3.6-7.2-3.6s-5.6 1.2-7.2 3.6z"/>'],
  part: ['', '<path class="face-hair" d="M8.6 16.4c-1-6.4 2.4-10.4 7.6-10.4 4.8 0 8 3.6 7.2 9.6-.8-2.2-2-3.6-3.6-4.2-3 2.4-7.4 2.6-11.2 5z"/>'],
  swoop: ['', '<path class="face-hair" d="M8.4 16.6c-1.2-6.8 2.8-10.8 8-10.8 4.4 0 7.6 3 7.4 8.4-2-2.8-4.8-3.8-8-3.2-2.8.6-5.2 2.4-7.4 5.6z"/>'],
  bob: ['<path class="face-hair" d="M6.6 26V15.4C6.6 9.4 10.4 5.6 16 5.6s9.4 3.8 9.4 9.8V26h-3.2V15H9.8v11z"/>', '<path class="face-hair" d="M9 15.6c0-4.8 3-7.6 7-7.6s7 2.8 7 7.6c-2.6-.2-4.8-1.2-6.4-3-1.8 1.8-4.6 2.8-7.6 3z"/>'],
  long: ['<path class="face-hair" d="M5.8 32V15.4C5.8 9 10 5.2 16 5.2S26.2 9 26.2 15.4V32h-4V15H9.8v17z"/>', '<path class="face-hair" d="M9 15.8c.2-5 3-7.8 7-7.8s6.8 2.8 7 7.8c-2.8-.6-5.2-2.6-7-5.4-1.8 2.8-4.2 4.8-7 5.4z"/>'],
  bun: ['<circle class="face-hair" cx="16" cy="5" r="3.2"/>', '<path class="face-hair" d="M8.8 15.8c-.4-5.6 2.8-9.2 7.2-9.2s7.6 3.6 7.2 9.2c-1.6-2.8-4-4.2-7.2-4.2s-5.6 1.4-7.2 4.2z"/>'],
  curly: ['', '<g class="face-hair"><circle cx="10.4" cy="11" r="3.2"/><circle cx="14" cy="8" r="3.4"/><circle cx="18.4" cy="8" r="3.4"/><circle cx="21.8" cy="11" r="3.2"/><circle cx="9" cy="14.4" r="2.2"/><circle cx="23" cy="14.4" r="2.2"/></g>'],
};
const EYES = {
  dot: '<circle class="face-dot" cx="13.1" cy="17.4" r="1"/><circle class="face-dot" cx="18.9" cy="17.4" r="1"/>',
  arc: '<path class="face-line" d="M11.9 17.9q1.2-1.6 2.4 0M17.7 17.9q1.2-1.6 2.4 0"/>',
};
const MOUTH = {
  smile: '<path class="face-line" d="M13.7 21.3q2.3 1.9 4.6 0"/>',
  flat: '<path class="face-line" d="M14.2 21.8h3.6"/>',
  grin: '<path class="face-dot" d="M13.4 20.9h5.2q-2.6 3.4-5.2 0z"/>',
  round: '<circle class="face-line" cx="16" cy="21.8" r="1"/>',
};
const GLASSES = '<circle class="face-line" cx="12.9" cy="17.4" r="2.7"/><circle class="face-line" cx="19.1" cy="17.4" r="2.7"/><path class="face-line" d="M15.6 17.1h.8"/>';
export function face(id) {
  const f = faces[id] || { hair: 'short', eyes: 'dot', mouth: 'flat' }, [back, front] = HAIR[f.hair] || HAIR.short;
  return `<svg class="face" viewBox="0 0 32 32" aria-hidden="true">${back}<path class="face-skin" d="M4.5 34c0-5.2 4.6-7.8 11.5-7.8S27.500 28.800 27.500 34z"/><path class="face-skin" d="M13.4 23v4.200h5.200V23"/><path class="face-skin" d="M9 16.6c0-5 3-8.2 7-8.2s7 3.200 7 8.200c0 5.400-3 8.800-7 8.800s-7-3.400-7-8.800z"/>${front}${EYES[f.eyes] || EYES.dot}${f.glasses ? GLASSES : ''}${MOUTH[f.mouth] || MOUTH.flat}</svg>`;
}

// ---------------------------------------------------------------- 작은 부품
export function avatar(id, size = 24) {
  const sz = size === 24 ? '' : ` data-size="${size}"`;
  if (SPECIAL[id]) return `<span class="avatar" data-kind="${id === 'agent' ? 'agent' : 'self'}"${sz}>${icon({ agent: 'bot', end: 'circle-slash', keep: 'archive' }[id] || 'check')}</span>`;
  if (!people[id]) return `<span class="avatar"${sz} aria-hidden="true">?</span>`;
  return `<span class="avatar" data-face${people[id].external ? ' data-ext' : ''}${sz} aria-hidden="true">${face(id)}</span>`;
}
export const who = (id, sub = '') => `<span class="who">${avatar(id)}<span>${esc(nameOf(id))}${sub ? ` <span class="faint">${esc(sub)}</span>` : ''}</span></span>`;
export const ptag = (pid) => { const p = projects.find((x) => x.id === pid); return `<span class="ptag" data-p="${esc(pid)}">${esc(p?.short || pid)}</span>`; };
export const level = (imp) => `<span class="imp" data-level="${imp.level}" title="${esc(imp.factors.join(', '))}">중요도 ${imp.label}</span>`;
export const meter = (v, tone = '') => `<span class="meter"${tone ? ` data-tone="${tone}"` : ''} aria-hidden="true"><i style="--v:${Math.max(0, Math.min(1, v))}"></i></span>`;
// 인력 변동의 이름표: 무슨 변동인지(휴가, 출장, 병가, 교육, 이동, 퇴사), 긴 변동인지, 준비 없이 생겼는지
export const changeTag = (a) => `${badge(a.kind, a.term === 'long' ? 'accent' : '', true)}${a.term === 'long' ? badge('장기', '', true) : ''}${a.sudden ? badge('준비 없이 시작', 'danger', true) : ''}`;
export const badge = (text, tone = '', plain = false) => `<span class="badge"${tone ? ` data-tone="${tone}"` : ''}${plain ? ' data-plain' : ''}>${esc(text)}</span>`;
export const CH = { board: ['square-kanban', '보드'], doc: ['file-text', '문서'], cal: ['calendar-days', '캘린더'], chat: ['message-square', '슬랙'], mail: ['mail', '메일'], local: ['monitor', '내 PC'], me: ['file-up', '넣은 자료'], git: ['git-branch', '깃'], issue: ['circle-dot', '이슈'], note: ['notebook-pen', '회의록'] };
export function src(ids = [], by = '', checked = false) {
  const chips = ids.filter((id) => messages[id]).map((id) => { const m = messages[id], [ic, label] = CH[m.ch] || ['file-text', '자료'], at = m.ch === 'me' ? '' : ` ${m.at.replace(/ 수정$/, '')}`;
    return `<button class="src" data-act="src" data-id="${esc(id)}" aria-label="근거 원문 보기: ${esc(label)}${esc(at)}${checked ? ', 원문과 대조함' : ''}"${checked ? ' title="원문에 같은 값이 있어요"' : ''}>${icon(ic)}${esc(label)}${esc(at)}${checked ? icon('check') : ''}</button>`; }).join('');
  if (chips) return chips;
  return by === 'me' ? `<span class="src" aria-label="근거: 직접 입력">${icon('pencil-line')}직접 입력</span>` : '';
}
// 기한까지 남은 날은 평일로 센다. 카드의 겉과 연 카드가 같은 말을 쓴다.
export const dayLeft = (iso, today) => {
  const a = String(iso).slice(0, 10), b = String(today).slice(0, 10), n = bizDays(b, a);
  return a === b ? '오늘' : a < b ? `평일 ${Math.max(1, -n)}일 지남` : `평일 ${Math.max(1, n)}일 남음`;
};
export const due = (iso, today) => `<b>${markup(fmtDay(iso))}</b><span class="due-left"${bizDays(String(today).slice(0, 10), String(iso).slice(0, 10)) <= 2 ? ' data-soon="true"' : ''}>${dayLeft(iso, today)}</span>`;
// 변동의 기간. 돌아오지 않는 변동(이동, 퇴사)은 떠나는 날만 적는다. 달을 빼거나 물결표로 줄이지 않는다.
export const period = (a) => (a.term === 'long' ? `${fmtShort(a.start)}부터` : `${fmtShort(a.start)}부터 ${fmtShort(a.end)}까지`);
// 글 속의 날짜가 줄 끝에서 갈라지지 않게 묶는다
export const nb = (text) => esc(text).replace(/\d{1,2}월\s?\d{1,2}일(?:\([월화수목금토일]\))?(?:까지|부터)?/g, '<span class="nw">$&</span>');
// 아주 작은 (i): 이 자리에 어떤 AI 기능이 이어져 있는지 보여 준다
export const info = (key) => `<button type="button" class="info" data-act="info" data-k="${key}" aria-label="이어진 AI 기능: ${esc(AI[key].name)}">${icon('info')}</button>`;

// ---------------------------------------------------------------- 알림 (확인 창 대신 실행 취소)
let toastTimer;
export function toast(text, action) {
  const el = $('#toast'); if (!el) return;
  el.innerHTML = `<span>${esc(text)}</span>${action ? `<button data-act="${action.act}">${esc(action.label)}</button>` : ''}`;
  el.dataset.open = 'true'; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.dataset.open = 'false'; }, action ? 6000 : 3200);
  $('#live').textContent = text;
}

// ---------------------------------------------------------------- 팝오버 (부른 곳에서 나온다)
let popFrom = null;
export function openPop(trigger, html, cls = '') {
  const el = $('#pop'); el.className = `pop ${cls}`; el.inert = false; el.innerHTML = html; paint(el);
  const r = trigger.getBoundingClientRect(); el.style.visibility = 'hidden'; el.dataset.open = 'true';
  const w = el.offsetWidth, h = el.offsetHeight, below = r.bottom + 8 + h < innerHeight || r.top < h + 16;
  const left = Math.max(8, Math.min(innerWidth - w - 8, r.left)), top = Math.max(8, Math.min(innerHeight - h - 8, below ? r.bottom + 8 : r.top - h - 8));
  Object.assign(el.style, { left: `${left}px`, top: `${top}px`, transformOrigin: `${Math.max(0, r.left - left + 12)}px ${below ? 'top' : 'bottom'}`, visibility: '' });
  popFrom = trigger; el.querySelector('button, [tabindex]')?.focus({ preventScroll: true });
}
export function closePop(restore = false) { const el = $('#pop'); if (!el || el.dataset.open !== 'true') return false; el.dataset.open = 'false'; el.inert = true; if (restore) popFrom?.focus?.({ preventScroll: true }); popFrom = null; return true; }
export const popOpen = () => $('#pop')?.dataset.open === 'true';
export function sourcePop(trigger, id) {
  const m = messages[id]; if (!m) return;
  let body = esc(m.text);
  for (const k of m.marks || []) body = body.replace(esc(k), `<span class="v" data-t="mark">${esc(k)}</span>`);
  const [ic, label] = CH[m.ch] || ['file-text', '자료'];
  // 자료 종류와 위치, 제목, 쓴 사람과 때, 해당 부분. 이 화면의 자료는 예시라서 바깥 서비스의 주소를 지어내 붙이지 않는다.
  openPop(trigger, `<p class="pop-meta">${icon(ic)} ${esc(label)}${m.where && m.where !== label ? `, ${esc(m.where)}` : ''}</p>${m.title ? `<p class="info-name src-title">${esc(m.title)}</p>` : ''}
    <p class="pop-meta">${esc(m.from)}, ${esc(m.at)}</p><blockquote>${body}</blockquote>${(m.files || []).map((f) => `<details class="more"><summary>${esc(f.path)} (${f.lines}줄)</summary>${filePreview(f)}</details>`).join('')}<p class="pop-meta pop-foot">색으로 감싼 부분을 카드의 값으로 읽었어요. 예시 자료라 원문 주소는 없어요.</p>`, 'src-pop');
}
export function infoPop(trigger, key) {
  const a = AI[key]; if (!a) return;
  openPop(trigger, `<p class="pop-meta">이어진 AI 기능</p><p class="info-name">${esc(a.name)}</p><p class="info-tech">${esc(a.tech)}</p><p class="info-what">${esc(a.what)}</p>
    <p class="info-now">${badge(...nowOf(key, ai.mode === 'remote', ai.model).slice(1))}</p><button class="link" data-act="go" data-view="settings" data-tab="evidence">측정 결과 보기</button>`, 'info-pop');
}
