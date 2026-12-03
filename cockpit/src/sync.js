// 업무 카드와 진행 상태를 서버에 저장하고, 다른 창에서 바뀐 것을 가져온다.
// 서버가 로그인을 지킬 때만 쓴다. 서버가 없거나 시연 주소로 열렸으면 브라우저 저장만 쓴다.
import { session, strict } from './session.js';

// error: 마지막 저장이 왜 안 됐는지. 비어 있으면 저장됐다는 뜻이다
// empty: 서버에 작업 공간이 아직 없다. 처음 올리는 것은 PM의 몫이라(server/policy.py), 그때까지 다른 사람의 것은 이 브라우저에만 둔다
export const saved = { mode: 'local', rev: 0, at: '', by: '', busy: false, error: '', empty: false };
const hhmm = (iso) => { const d = iso ? new Date(iso) : new Date(); return Number.isNaN(+d) ? '' : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const call = async (path, init) => { const r = await fetch(path, { signal: AbortSignal.timeout(6000), ...init }); return { status: r.status, body: await r.json().catch(() => null) }; };
const on = () => strict() && !!session.user;
let timer = null, wanted = null, edits = 0, listeners = new Set(), savedFns = new Set(), failFns = new Set();
export const onRemote = (fn) => listeners.add(fn);
export const onSaved = (fn) => savedFns.add(fn);
// 저장하지 못했을 때 부른다. why: stale 다른 창이 먼저 바꿈, not_yours/pm_only/receiver_only/locked 권한 없음, bad_shape/too_large 받지 않는 모양이나 크기, down 서버에 닿지 않음
export const onFailed = (fn) => failFns.add(fn);
const took = (body) => Object.assign(saved, { rev: body.rev, at: hhmm(body.at), by: body.by || '' });
const failed = (why, by = '') => { saved.error = why; for (const fn of failFns) fn(why, by); };

// 서버에 있는 것을 가져온다. 없으면 null (그때는 지금 화면의 것을 올린다)
export async function pull() {
  if (!on()) { saved.mode = 'local'; return null; }
  try {
    const { status, body } = await call('/api/workspace');
    if (status !== 200 || !body) { saved.mode = 'local'; return null; }
    Object.assign(saved, { mode: 'server', rev: body.rev || 0, at: body.at ? hhmm(body.at) : '', by: body.by || '', error: '', empty: !body.data });
    return body.data || null;
  } catch { saved.mode = 'local'; return null; }
}
// 바뀐 것을 조금 모았다가 올린다. 그 사이 다른 창이 먼저 올렸으면 그쪽 것을 받아 화면에 알린다.
export function push(data) {
  if (!on() || saved.mode !== 'server') return;
  wanted = data; edits += 1; clearTimeout(timer); timer = setTimeout(flush, 400);
}
async function flush() {
  if (saved.busy || !wanted) return;
  const data = wanted; wanted = null; saved.busy = true;
  try {
    const { status, body } = await call('/api/workspace', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rev: saved.rev, data }) });
    if (status === 200 && body) { took({ ...body, by: session.user }); saved.error = ''; saved.empty = false; }
    else if (status === 409 && body?.data) {
      // 다른 창이 먼저 바꿨다. 그쪽 것을 받고, 묵은 판 위에서 만든 저장은 버린다. 버렸다는 것을 쓰는 사람에게 알린다
      wanted = null; took(body); for (const fn of listeners) fn(body.data, body.by); failed('stale', body.by || '');
    } else if ([400, 403, 413].includes(status)) {
      // 서버가 받지 않았다 (권한 없음, 틀린 모양, 너무 큼). 다시 올려도 같으니 서버의 것으로 되돌리고 알린다
      wanted = null; const why = body?.error || String(status);
      const now = await call('/api/workspace').catch(() => null);
      if (now?.status === 200 && now.body?.data) { took(now.body); for (const fn of listeners) fn(now.body.data, ''); }
      failed(why);
    } else failed('down'); // 그 밖의 답은 서버가 잠깐 이상한 것으로 본다. 다음에 바뀔 때 다시 올린다
  } catch { failed('down'); }
  saved.busy = false;
  for (const fn of savedFns) fn();
  if (wanted) flush();
}
// 다른 창에서 바뀌었는지 몇 초마다 묻는다
export function watch(every = 3000) {
  if (!on()) return;
  setInterval(async () => {
    if (!on() || document.hidden || saved.busy || wanted || saved.mode !== 'server') return;
    const before = edits;
    try {
      const { status, body } = await call(`/api/workspace?rev=${saved.rev}`);
      // 묻는 사이에 이 창에서 고쳤으면 받지 않는다. 받으면 판 번호만 올라가서, 이어지는 저장이 묵은 글로 남의 것을 덮는다. 그 저장이 409 를 받아 정리한다
      if (edits !== before || wanted || saved.busy) return;
      if (status === 200 && body && !body.same && body.rev !== saved.rev && body.data) { took(body); for (const fn of listeners) fn(body.data, body.by); }
    } catch { /* 서버가 잠깐 닿지 않아도 화면은 그대로 둔다 */ }
  }, every);
}
