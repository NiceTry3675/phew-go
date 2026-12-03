import { esc, icon } from '../ui.js';
import { act, onSeat } from '../store.js';
let files = [], current = null, pending = false, error = '', seq = 0;
onSeat(() => { seq++; files = []; current = null; pending = false; error = ''; });
export function repositoryHTML() {
  const groups = [...new Set(files.map((p) => p.slice(0, p.lastIndexOf('/'))))];
  return `<details class="more repo"${files.length ? ' open' : ''}><summary>실제 저장소 파일과 미리보기</summary><div class="more-body"><p class="muted">이 서버에 배포된 소스와 앱 스킬을 읽어요.</p><button class="btn" data-act="repo-load"${pending ? ' disabled' : ''}>${icon('folder-open')}${pending ? '불러오는 중' : '파일 목록 불러오기'}</button>
    ${error ? `<p role="alert">${esc(error)}</p>` : ''}
    ${files.length ? `<div class="repo-layout"><ul class="repo-tree">${groups.map((g) => `<li><details open><summary>${esc(g)}</summary>${files.filter((p) => p.startsWith(`${g}/`) && !p.slice(g.length + 1).includes('/')).map((p) => `<button class="link" data-act="repo-open" data-path="${esc(p)}" aria-pressed="${current?.path === p}">${esc(p.slice(g.length + 1))}</button>`).join('')}</details></li>`).join('')}</ul><div class="repo-preview"><h3 class="sec-title">${esc(current?.path || '파일을 골라 주세요')}</h3>${current ? `<small>${current.lines}줄</small><pre>${esc(current.text)}</pre>` : ''}</div></div>` : ''}</div></details>`;
}
async function read(path) {
  if (pending) return;
  const mine = ++seq; pending = true; error = ''; act.refresh();
  try {
    const r = await fetch(`/api/repository${path ? `?path=${encodeURIComponent(path)}` : ''}`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error('파일을 읽지 못했어요. 로그인 상태와 연결을 확인해 주세요.');
    const b = await r.json(); if (mine !== seq) return;
    if (path) current = b; else files = b.files;
  } catch (e) { if (mine === seq) error = e.message; }
  if (mine === seq) { pending = false; act.refresh(); }
}
export const actions = { 'repo-load': () => read(), 'repo-open': (el) => read(el.dataset.path) };
