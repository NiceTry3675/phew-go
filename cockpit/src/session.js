// 로그인 상태는 서버가 기준이다. 서버에 묻고, 로그인과 로그아웃도 서버에 맡긴다.
// mode: server 는 serve.py 가 로그인을 확인한다. local 은 서버 없이 파일만 열린 경우로, 화면만 여는 시연 로그인이다.
// links: 주소로 화면을 바로 열어도 되는가 (서버를 --demo 로 켰거나 서버가 없을 때만).
// demo: 시연 계정으로 들어올 수 있는가 (바깥 주소로 열 때는 서버가 막는다).
export const session = { mode: 'local', user: null, providers: [], links: true, demo: true };

export async function initSession() {
  try {
    const r = await fetch('/api/auth/me', { signal: AbortSignal.timeout(1500) });
    if (r.ok) {
      const s = await r.json();
      Object.assign(session, { mode: 'server', user: typeof s.user === 'string' ? s.user : null, providers: Array.isArray(s.providers) ? s.providers : [], links: !!s.links, demo: s.demo !== false });
    }
  } catch { /* 서버가 없으면 local 로 남는다 */ }
  return session;
}
export const strict = () => session.mode === 'server' && !session.links;

// 맞으면 { ok: true, user }, 아니면 { ok: false, why }. why: bad 틀림, wait 너무 여러 번 틀림, down 서버에 닿지 않음
export async function signIn(user, password) {
  try {
    const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user, password }), signal: AbortSignal.timeout(8000) });
    if (r.ok) { const s = await r.json(); session.user = s.user; return { ok: true, user: s.user }; }
    return { ok: false, why: r.status === 429 ? 'wait' : r.status === 401 ? 'bad' : 'down' };
  } catch { return { ok: false, why: 'down' }; }
}
export async function signOut() {
  session.user = null;
  if (session.mode !== 'server') return;
  try { await fetch('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(4000) }); } catch { /* 서버가 꺼졌으면 세션도 이미 없다 */ }
}
