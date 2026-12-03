// 에이전트가 실제로 실행한 기록. 데스크톱 에이전트가 스킬을 실행하고 백엔드에 보낸 것을 읽는다 (/api/agent/runs).
// 백엔드(app/)가 콕핏을 내보낼 때만 있다. 콕핏만 따로 띄웠으면(serve.py) 그 길이 없어서 아무것도 보이지 않는다.
import { session } from './session.js';

// on: 이 서버에 그 길이 있는가. list: 받은 순서대로의 기록. last: 가장 최근 기록의 번호
export const runs = { on: false, list: [], last: 0 };
let at = 0, busy = false, first = true, seat = null;
const fns = new Set();
// 기록이 바뀌면 부른다. 넘겨받는 것은 지난번에 본 뒤로 새로 온 기록이다 (처음 읽을 때와 계정이 바뀐 뒤에는 빈 목록)
export const onRuns = (fn) => fns.add(fn);

export async function loadRuns(force = false) {
  if (session.mode !== 'server' || !session.user) return;
  if (seat !== session.user) { seat = session.user; Object.assign(runs, { on: false, list: [], last: 0 }); first = true; at = 0; } // 앞 사람이 본 것을 새 것으로 알리지 않는다
  if (busy || (!force && Date.now() - at < 4000)) return;
  busy = true; at = Date.now();
  try {
    const r = await fetch('/api/agent/runs', { signal: AbortSignal.timeout(5000) });
    if (r.ok) {
      const b = await r.json(), list = Array.isArray(b.runs) ? b.runs.filter((x) => x && typeof x === 'object') : [], last = Number(b.last) || 0;
      const fresh = first ? [] : list.filter((x) => x.id > runs.last), changed = !runs.on || last !== runs.last || JSON.stringify(list) !== JSON.stringify(runs.list);
      Object.assign(runs, { on: true, list, last }); first = false;
      if (changed) for (const fn of fns) fn(fresh);
    } else if (r.status === 404) runs.on = false;
  } catch { /* 닿지 않으면 다음에 다시 묻는다 */ }
  busy = false;
}
// 화면이 보이는 동안 몇 초마다 묻는다
export function watchRuns(every = 8000) { setInterval(() => { if (!document.hidden) loadRuns(); }, every); }

export async function reviewRun(id, decision) {
  const row = runs.list.find((r) => r.id === Number(id));
  if (!row) return false;
  try {
    const r = await fetch(`/api/agent/runs/${row.id}/review`, { method: 'POST', headers: {'Content-Type':'application/json'}, signal: AbortSignal.timeout(6000), body: JSON.stringify({decision, version: row.review?.version || 0}) });
    await loadRuns(true);
    return r.ok;
  } catch { return false; }
}
