// 그래프 보기: 줄기와 같은 업무 카드를 프로젝트별 묶음으로 본다. 프로젝트가 가운데, 그 프로젝트에서 일하는 사람이 둘레, 카드가 그 바깥이다.
// 점은 셋(프로젝트, 사람, 업무 카드), 선은 둘(일함, 맡음)뿐이다. 받을 사람, 기한, 부재, 일정은 점에 올리면 그 옆에 글로 나온다.
// 프로젝트를 끌면 묶음이 통째로, 사람을 끌면 그 사람의 카드가 함께 움직인다. 올리면 이어진 것만 남고, 누르면 그 카드나 사람이 열린다.
import { people, work } from '../data.js';
import { esc, icon, avatar, openPop, toast } from '../ui.js';
import { world, grouped, near, carried, arrange, bounds, fanOf, RADIUS, NODE, toJSON, toText } from '../graph.js';
import { state } from '../store.js';
import { focus } from '../focus.js';
import { stateOf, STATE } from './cards.js';

const pos = new Map(); // 점의 자리. 다시 그려도 남아서, 끌어 놓은 자리가 유지된다
let G = null, view = null, sig = '', drag = null, day0 = '', exportAs = 'text', cards0 = [];
let pristine = true, paneWH = ''; // 점을 끌어 옮기지 않았는가, 지난번에 맞춘 칸의 크기
const KMIN = 0.2, KMAX = 2.4, FAR = 0.6, NEAR = 1.2, PAD = 12; // 배율의 끝, 멀리와 가까이의 경계, 그래프 칸의 가장자리 여백

// 묻는 칸의 답이나 고른 사람, 프로젝트가 가리키는 점(hits)과 그와 함께 밝힐 점(lit)
function litSet() {
  const hits = new Set(), lit = new Set(), inst = (key) => G.nodes.filter((n) => n.t === 'person' && n.key === key).map((n) => n.id);
  for (const id of focus.cards) if (G.by.has(`c:${id}`)) { hits.add(`c:${id}`); for (const x of near(G, `c:${id}`)) lit.add(x); }
  for (const k of focus.people) for (const id of inst(k)) { hits.add(id); lit.add(id); lit.add(`p:${G.by.get(id).p}`); }
  if (focus.person) for (const id of inst(focus.person)) { hits.add(id); for (const x of near(G, id)) lit.add(x); }
  if (focus.project && G.by.has(`p:${focus.project}`)) { hits.add(`p:${focus.project}`); for (const x of near(G, `p:${focus.project}`)) lit.add(x); }
  return { hits, lit: lit.size ? lit : null };
}

// 이름표가 놓일 쪽 (up, down, left, right). 카드는 사람의 바깥쪽에 부채꼴로 달리므로, 사람의 이름표는 묶음의 가운데 쪽에 두어 자기 카드와 겹치지 않게 한다.
// 카드의 이름표는 반대로 사람에게서 뻗어 나간 쪽에 두어 그 사람의 얼굴을 덮지 않게 한다.
function sideOf(n) {
  const p = pos.get(n.id), from = n.t === 'project' ? null : pos.get(n.t === 'person' ? `p:${n.p}` : `u:${n.who}@${n.p}`);
  if (!p || !from) return '';
  const dx = p.x - from.x, dy = p.y - from.y;
  if (n.t === 'card') return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
  // 사람: 가운데 쪽의 위나 아래가 먼저다. 옆에 있는 사람이 카드를 여러 장 맡아 부채꼴이 그쪽까지 벌어져 있으면 가운데 쪽의 옆에 둔다.
  const th = Math.atan2(dy, dx), m = n.cards || 0, spread = ((m - 1) / 2) * fanOf(m), to = dy > 0 ? -Math.PI / 2 : Math.PI / 2;
  const clear = Math.abs(Math.atan2(Math.sin(to - th), Math.cos(to - th))) - Math.max(0, spread); // 이름표 쪽과 가장 가까운 카드 사이의 각
  return !m || clear > 0.9 ? (dy > 0 ? 'up' : 'down') : dx > 0 ? 'left' : 'right';
}
// legend: 표시 읽는 법. 그래프 안의 왼쪽 위에 놓아 화면을 내리지 않아도 보이게 한다.
export function graphHTML(list, day, legend = '') {
  day0 = day;
  const membership = new Set(work.filter((w) => w.who === state.persona).map((w) => w.p));
  G = grouped(list, stateOf);
  if (G.nodes.some((n) => n.t === 'project' && membership.has(n.p))) {
    G.nodes = G.nodes.filter((n) => membership.has(n.p));
    G.by = new Map(G.nodes.map((n) => [n.id, n]));
    G.edges = G.edges.filter((e) => G.by.has(e.a) && G.by.has(e.b));
    list = list.filter((c) => membership.has(c.p));
  }
  cards0 = list;
  const now = G.nodes.map((n) => n.id).join('|');
  if (now !== sig) { sig = now; arrange(G, pos); view = null; pristine = true; } else arrange(G, new Map()); // 묶음의 크기(halo)는 다시 그릴 때마다 채운다. 칸의 크기에 맞춘 자리는 화면에 놓인 뒤에 잡는다 (graphAfter)
  const { hits, lit } = litSet();
  const dimmed = (n) => (lit && !lit.has(n.id)) || (focus.risk && n.t === 'card' && n.state !== 'gap');
  const node = (n) => {
    const p = pos.get(n.id), hit = hits.has(n.id), side = sideOf(n);
    const what = n.t === 'card' ? `data-act="wcard" data-id="${esc(n.key)}"` : n.t === 'person' ? `data-act="open-person" data-id="${esc(n.key)}"` : `data-act="see-project" data-id="${esc(n.key)}"`;
    const body = n.t === 'person' ? avatar(n.key, 32) : n.t === 'card' ? `<i class="fruit-dot" data-state="${n.state}"></i>` : '';
    const label = n.t === 'card' ? `<b>${esc(n.short || n.label)}</b>` : `<b>${esc(n.label)}</b>${n.t === 'project' ? `<small>${esc(n.sub)}${n.gaps ? `<em>빈자리 ${n.gaps}장</em>` : ''}</small>` : n.away ? `<small>${esc(n.away)}</small>` : ''}`;
    const say = n.t === 'card' ? `${n.label}, ${people[n.who]?.name || ''}, ${STATE[n.state]}` : n.t === 'person' ? `${n.label}, ${n.sub}, 카드 ${n.cards}장${n.away ? `, ${n.away}` : ''}` : `${n.label}, ${n.sub}${n.gaps ? `, 빈자리 ${n.gaps}장` : ''}`;
    return `<button class="gv-node" data-n="${esc(n.id)}" data-t="${n.t}" data-p="${esc(n.p)}"${side ? ` data-side="${side}"` : ''}${n.state ? ` data-state="${n.state}"` : ''}${n.away ? ' data-away' : ''}${hit ? ' data-hit' : ''}${dimmed(n) ? ' data-dim' : ''}${n.t === 'card' ? ' data-quiet' : ''} ${what}
      style="left:${p.x.toFixed(1)}px;top:${p.y.toFixed(1)}px${n.halo ? `;--halo:${n.halo}px` : ''}${n.t === 'card' ? `;view-transition-name:g-${esc(n.key)}` : ''}" aria-label="${esc(`${NODE[n.t]}: ${say}`)}">${body}<span class="gv-label">${label}</span></button>`;
  };
  const edge = (e) => { const a = pos.get(e.a), b = pos.get(e.b);
    return `<line data-a="${esc(e.a)}" data-b="${esc(e.b)}" data-t="${e.t}" data-p="${esc(e.p)}"${lit && !(lit.has(e.a) && lit.has(e.b)) ? ' data-dim' : ''} x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}"/>`; };
  return `<div class="gv" id="gv" role="group" tabindex="0" aria-label="프로젝트별로 묶은 업무 그래프. 화살표로 움직이고 더하기와 빼기로 크기를 바꿔요">
    <div class="gv-world" id="gv-world"><svg class="gv-edges" aria-hidden="true">${G.edges.map(edge).join('')}</svg>${G.nodes.map(node).join('')}</div>
    <div class="gv-tools">${legend}<span class="gv-zoom" role="group" aria-label="크기"><button class="icon-btn" data-act="gv-zoom" data-d="1" aria-label="크게">${icon('plus')}</button><button class="icon-btn" data-act="gv-zoom" data-d="-1" aria-label="작게">${icon('minus')}</button><button class="icon-btn" data-act="gv-fit" aria-label="처음 모양으로" title="처음 모양으로 (0)">${icon('maximize-2')}</button><output class="gv-k" id="gv-k" aria-label="배율"></output></span>
      <button class="btn" data-size="sm" data-act="gv-export">${icon('bot')}AI에게 그래프 넘기기</button></div>
    <div class="gv-tip" id="gv-tip" role="status" hidden></div>
    <p class="gv-info" id="gv-info"><span>${icon('mouse-pointer-2')}휠로 확대, 끌어서 이동</span><span>${icon('move')}프로젝트를 끌면 묶음이 함께</span><span>${icon('scan-search')}두 번 누르면 그 묶음으로</span></p></div>`;
}
// 그 점이 무엇인지 글로 적는다. 화면에서 선으로 그리지 않는 것(이어받는 사람, 기한, 부재, 일정)이 여기에 나온다.
function infoText(id) {
  const n = G?.by.get(id);
  if (!n) return '<span>프로젝트를 끌면 묶음이, 사람을 끌면 그 사람의 카드가 함께 움직여요. 점에 올리면 이어진 것만 남아요.</span>';
  const row = (k, v, tone = '') => (v ? `<span${tone ? ` data-tone="${tone}"` : ''}><i>${k}</i> ${esc(v)}</span>` : '');
  if (n.t === 'project') return `<b>${esc(n.label)}</b>${row('사람', `${n.people}명`)}${row('카드', `${n.cards}장`)}${row('빈자리', n.gaps ? `${n.gaps}장` : '', 'danger')}${row('일정', n.events.join(', '))}`;
  if (n.t === 'person') return `<b>${esc(n.label)}</b>${row('직무', n.sub)}${row('맡은 카드', `${n.cards}장`)}${row('빈자리', n.gaps ? `${n.gaps}장` : '', 'danger')}${row('부재', n.away)}`;
  return `<b>${esc(n.label)}</b>${row('담당', people[n.who]?.name)}${row('기한', n.sub)}${row('상태', STATE[n.state], n.state === 'gap' ? 'danger' : '')}${row('받을 사람', n.cover)}${row('빈칸', n.blanks ? `${n.blanks}칸` : '', 'danger')}`;
}

// ---------------------------------------------------------------- 움직임 (화면을 다시 그리지 않고 점과 선만 옮긴다)
const el = () => document.getElementById('gv');
function apply(smooth = false) {
  const g = el(), w = g?.querySelector('#gv-world'); if (!w) return;
  w.toggleAttribute('data-smooth', smooth); // 단추와 글쇠, 두 번 누르기로 바꿀 때만 부드럽게 옮긴다. 끌거나 휠을 굴릴 때는 바로 따라간다
  const out = g.querySelector('#gv-k'); if (out) out.textContent = `${Math.round(view.k * 100)}%`;
  w.style.transform = `translate(${view.x.toFixed(1)}px, ${view.y.toFixed(1)}px) scale(${view.k.toFixed(3)})`; w.style.setProperty('--k', view.k.toFixed(3)); g.dataset.zoom = view.k < FAR ? 'far' : view.k > NEAR ? 'near' : 'mid';
  tidy();
}
// 그래프의 높이는 창에 남은 자리다. 위에 무엇이 놓이든 화면을 내리지 않고 그래프 전체가 보인다.
// 위쪽은 놓인 자리(offsetTop)로 잰다. 화면에 들어오는 움직임이나 스크롤 중에 재도 값이 같다.
function sizePane(g) {
  const main = g.closest('main'); let top = g.getBoundingClientRect().top, floor = window.innerHeight, foot = 24;
  if (main) {
    const m = main.getBoundingClientRect(); let y = 0, e = g; while (e && e !== main && e !== main.offsetParent) { y += e.offsetTop; e = e.offsetParent; }
    if (e) top = m.top + (e === main ? main.clientTop + y : y - main.offsetTop);
    floor = Math.min(floor, m.bottom); foot = Math.max(foot, parseFloat(getComputedStyle(main).paddingBottom) || 0); // 본문의 아래 여백까지 창 안에 들어와야 스크롤이 생기지 않는다
  }
  const h = `${Math.max(360, Math.floor(floor - top - foot))}px`;
  if (g.style.height !== h) g.style.height = h;
  frame = null;
}
// 그래프 칸의 크기와 그 위에 떠 있는 것(표시 읽는 법, 단추, 설명 줄)의 자리. 묶음과 이름표는 떠 있는 것을 피한다.
// 칸의 크기가 바뀔 때만 다시 잰다 (sizePane). 휠을 굴리는 동안에는 화면을 재지 않아야 느려지지 않는다.
let frame = null;
function frameOf(g) {
  if (frame?.g === g) return frame;
  const o = g.getBoundingClientRect(), x = o.left + g.clientLeft, y = o.top + g.clientTop;
  const walls = [...g.querySelectorAll('.gv-tools > *, .gv-info')].map((e) => { const r = e.getBoundingClientRect(); return { x0: r.left - x, y0: r.top - y, x1: r.right - x, y1: r.bottom - y }; }).filter((r) => r.x1 > r.x0 && r.y1 > r.y0);
  return (frame = { g, W: g.clientWidth || 1100, H: g.clientHeight || 640, walls });
}
const boxOf = (g) => ({ w: frameOf(g).W - PAD * 2, h: frameOf(g).H - PAD * 2 });
const hitBox = (a, b, pad = 0) => a.x0 < b.x1 + pad && a.x1 > b.x0 - pad && a.y0 < b.y1 + pad && a.y1 > b.y0 - pad; // 네모와 네모
const hitDot = (r, c) => { const dx = Math.max(r.x0 - c.x, 0, c.x - r.x1), dy = Math.max(r.y0 - c.y, 0, c.y - r.y1); return dx * dx + dy * dy < c.r * c.r; }; // 네모와 동그라미
const GRID = (() => { const out = []; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) out.push([i / 8, j / 8]); return out.sort((a, b) => Math.hypot(a[0] - 0.5, a[1] - 0.5) - Math.hypot(b[0] - 0.5, b[1] - 0.5)); })(); // 가운데에서 가까운 자리부터
// 화면에 맞추기: 고른 묶음(없으면 전부)의 둘레와 그 위의 이름표가 그래프 칸에 모두 들어오는 가장 큰 배율을 찾는다.
// 표시 읽는 법, 단추, 설명 줄은 귀퉁이에만 있어서 줄째로 비워 두지 않고, 그 네모와 겹치지 않는 자리를 찾는다 (그만큼 크게 보인다).
function fit(only = null) {
  const g = el(); if (!g) return; measure(g);
  const { W, H, walls } = frameOf(g), set = only ? G.nodes.filter((n) => only.has(n.id)) : G.nodes;
  if (!set.length) { view = { k: 1, x: 0, y: 0, auto: !only }; return; }
  const b = bounds({ nodes: set }, pos), mx = b.x + b.w / 2, my = b.y + b.h / 2;
  // 그 배율에서 모두 들어오는 자리(칸의 가운데에서 벗어난 만큼)를 돌려준다. 없으면 null
  const room = (k) => {
    const dots = [], rects = []; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const n of set) {
      const p = pos.get(n.id), x = (p.x - mx) * k, y = (p.y - my) * k, P = n.t === 'project' ? n : G.by.get(`p:${n.p}`), c = pos.get(P?.id);
      if (n.t === 'project') { const [w, h] = sizes.get(n.id) || [0, 0], top = y - (n.halo + 8) * k; dots.push({ x, y, r: n.halo * k }); rects.push({ x0: x - w / 2, y0: top - h, x1: x + w / 2, y1: top }); }
      else if (!c || !P.halo || Math.hypot(p.x - c.x, p.y - c.y) + RADIUS[n.t] + 16 > P.halo) dots.push({ x, y, r: (RADIUS[n.t] + 16) * k }); // 둘레 밖으로 끌어 놓은 점
    }
    for (const d of dots) { x0 = Math.min(x0, d.x - d.r); y0 = Math.min(y0, d.y - d.r); x1 = Math.max(x1, d.x + d.r); y1 = Math.max(y1, d.y + d.r); }
    for (const r of rects) { x0 = Math.min(x0, r.x0); y0 = Math.min(y0, r.y0); x1 = Math.max(x1, r.x1); y1 = Math.max(y1, r.y1); }
    const lx = PAD - x0, hx = W - PAD - x1, ly = PAD - y0, hy = H - PAD - y1; // 칸 안에 머무는 범위
    if (lx > hx || ly > hy) return null;
    for (const [i, j] of GRID) {
      const ox = lx + (hx - lx) * i, oy = ly + (hy - ly) * j;
      if (!walls.some((o) => dots.some((d) => hitDot(o, { x: d.x + ox, y: d.y + oy, r: d.r + 8 })) || rects.some((r) => hitBox({ x0: r.x0 + ox, y0: r.y0 + oy, x1: r.x1 + ox, y1: r.y1 + oy }, o, 8)))) return { x: ox - W / 2, y: oy - H / 2 };
    }
    return null;
  };
  const most = only ? 1.8 : 1.1; let k = most, at = room(most);
  if (!at) { let lo = KMIN, hi = most; at = room(lo); for (let i = 0; i < 12 && at; i++) { const mid = (lo + hi) / 2, m = room(mid); if (m) { lo = mid; at = m; } else hi = mid; } k = lo; }
  at ||= { x: 0, y: 0 };
  view = { k, x: at.x - mx * k, y: at.y - my * k, auto: !only }; // auto: 전체를 화면에 맞춘 채다. 창 크기가 바뀌면 다시 맞춘다
}
function place() {
  const g = el(); if (!g) return;
  for (const n of g.querySelectorAll('.gv-node')) { const p = pos.get(n.dataset.n); if (p) { n.style.left = `${p.x.toFixed(1)}px`; n.style.top = `${p.y.toFixed(1)}px`; } }
  for (const l of g.querySelectorAll('.gv-edges line')) { const a = pos.get(l.dataset.a), b = pos.get(l.dataset.b); if (a && b) { l.setAttribute('x1', a.x.toFixed(1)); l.setAttribute('y1', a.y.toFixed(1)); l.setAttribute('x2', b.x.toFixed(1)); l.setAttribute('y2', b.y.toFixed(1)); } }
  tidy(); // 끌어 옮기면 이름표의 쪽도 다시 정한다
}
// 창이나 그래프 칸의 크기가 바뀌었을 때. 전체를 맞춰 보던 중이면 새 칸에 다시 맞추고, 손으로 옮기거나 확대한 화면은 그대로 둔다.
function relayout(force = false) {
  const g = el(); if (!g || !G || !view) return;
  sizePane(g);
  const wh = `${frameOf(g).W}x${frameOf(g).H}`, changed = wh !== paneWH; paneWH = wh;
  if (!changed && !force) return;
  if (view.auto) { if (pristine && changed) { arrange(G, pos, boxOf(g)); place(); } fit(); apply(); } else tidy();
}

// ---------------------------------------------------------------- 이름표 겹침 풀기
// 이름표는 확대와 상관없이 같은 크기라서 멀리서 보면 서로 겹친다. 자리가 바뀔 때마다(맞추기, 확대, 이동, 끌기, 밝히기) 화면 좌표로 다시 놓는다.
// 중요한 것부터 자리를 준다: 묶음 이름, 밝힌 사람, 자리를 비우는 사람, 나머지 사람, 밝힌 카드, 빈자리 카드, 나머지 카드, 옅어진 것.
// 좋아하는 쪽(sideOf)에 먼저 놓아 보고, 먼저 놓인 이름표나 다른 점의 얼굴, 그래프 칸의 가장자리에 걸리면 다른 쪽이나 조금 민 자리를 본다.
// 어디에도 못 놓으면 숨긴다 (data-quiet). 멀리서 볼 때는 카드의 이름표를 모두 숨기고 사람과 묶음의 이름만 둔다. 숨긴 것은 올리거나 밝히면 다시 자리를 얻는다.
// 크기는 놓인 크기(offsetWidth)로 한 번만 재고 자리는 셈으로 구한다. 화면에 들어오는 움직임이나 부드러운 확대 중에도 끝난 모양으로 풀 수 있고, 휠을 굴려도 느려지지 않는다.
const SIDE = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
// 놓아 볼 자리: [쪽의 차례, 옆으로 민 정도, 점에서 띄운 정도]. 덜 옮긴 것부터 본다. 사람과 밝힌 카드는 모두, 빈자리 카드는 조금만, 나머지 카드는 네 쪽만 본다
const TRY = (() => { const out = []; for (let s = 0; s < 4; s++) for (const l of [0, -1, 1, -2, 2]) for (let a = 0; a < 3; a++) out.push([s, l, a, s * 4 + Math.abs(l) * 3 + a * 2]); return out.sort((p, q) => p[3] - q[3]); })();
const TRY_SOME = TRY.filter(([, l, a]) => Math.abs(l) < 2 && a < 2), TRY_PLAIN = TRY.filter(([, l, a]) => !l && !a);
const sizes = new Map(), laid = new Map(); // 이름표의 크기, 지금 화면에 적용한 자리
let els = [], sized = null, sizedKey = '', fontAt = 0, due = 0, resized = 0, wired = false, watch = null;
function measure(g) {
  const key = `${g.dataset.zoom === 'near'}|${fontAt}`; // 가까이 볼 때는 부재 기간이 붙어 이름표가 커진다
  if (sized === g && sizedKey === key) return;
  if (sized !== g) laid.clear();
  sized = g; sizedKey = key; els = [...g.querySelectorAll('.gv-node')]; sizes.clear();
  for (const e of els) { const l = e.lastElementChild; sizes.set(e.dataset.n, [l.offsetWidth, l.offsetHeight]); }
}
// 사람은 묶음의 가운데 쪽부터, 카드는 사람의 바깥쪽부터 본다
function sidesOf(n, pref) {
  const p = pos.get(n.id), from = pos.get(n.t === 'person' ? `p:${n.p}` : `u:${n.who}@${n.p}`) || p, dx = p.x - from.x, dy = p.y - from.y, out = n.t === 'person' ? -1 : 1;
  const score = (s) => out * (SIDE[s][0] * dx + SIDE[s][1] * dy);
  return [pref, ...Object.keys(SIDE).filter((s) => s !== pref).sort((a, b) => score(b) - score(a))];
}
function declutter() {
  if (due) { cancelAnimationFrame(due); due = 0; }
  const g = el(); if (!g || !G || !view) return;
  measure(g);
  const { W, H, walls } = frameOf(g), k = view.k, far = k < FAR;
  const hi = g.dataset.hi ? near(G, g.dataset.hi) : null, { hits, lit } = litSet();
  const hot = (n) => (hi ? hi.has(n.id) : hits.has(n.id) || !!lit?.has(n.id) || (!!focus.risk && n.state === 'gap'));
  const dim = (n) => (hi ? !hi.has(n.id) : (!!lit && !lit.has(n.id)) || (!!focus.risk && n.t === 'card' && n.state !== 'gap'));
  const rank = (n) => (n.t === 'project' ? 0 : n.t === 'person' ? (dim(n) ? 7 : (hot(n) ? 1 : 2) + (n.away ? 0 : 0.5)) : dim(n) ? 8 : (hot(n) ? 4 : 5) + (n.state === 'gap' ? 0 : 0.5));
  // 막힌 곳: 다른 점의 몸(얼굴과 그 둘레의 테, 카드의 점)
  const body = (n) => (n.t === 'project' ? 34 : n.t === 'person' ? (n.away ? 30 : 18) : 10) + (hits.has(n.id) ? 6 : 0);
  const at = new Map(G.nodes.map((n) => { const p = pos.get(n.id); return [n.id, { id: n.id, x: W / 2 + view.x + p.x * k, y: H / 2 + view.y + p.y * k, r: body(n) * k + 1 }]; }));
  const bodies = [...at.values()], placed = [], next = new Map();
  const free = (r, bods, labs) => r.x0 >= 2 && r.y0 >= 2 && r.x1 <= W - 2 && r.y1 <= H - 2 && !walls.some((o) => hitBox(r, o, 2)) && !labs.some((o) => hitBox(r, o, 1)) && !bods.some((c) => hitDot(r, c));
  for (const n of [...G.nodes].sort((a, b) => rank(a) - rank(b))) {
    const c = at.get(n.id), [w, h] = sizes.get(n.id) || [0, 0], pref = n.t === 'project' ? '' : sideOf(n) || 'down'; let got = null;
    const gone = n.t !== 'project' && (c.x < 0 || c.y < 0 || c.x > W || c.y > H || walls.some((o) => c.x > o.x0 && c.x < o.x1 && c.y > o.y0 && c.y < o.y1)); // 점이 화면 밖이거나 단추에 가렸으면 이름표만 남기지 않는다
    if (!w || gone || (n.t === 'card' && far && !hot(n))) { /* 숨긴다 */ }
    else if (n.t === 'project') { // 묶음 이름은 둘레의 위, 위가 막혔으면 아래
      const d = (n.halo + 8) * k, bods = bodies.filter((o) => o.id !== n.id);
      for (const [side, y0] of [['', c.y - d - h], ['down', c.y + d]]) { const r = { x0: c.x - w / 2, y0, x1: c.x + w / 2, y1: y0 + h }; if (free(r, bods, placed)) { got = { ...r, side, nx: 0, ny: 0 }; break; } }
    } else {
      const d = ((n.t === 'person' ? 16 : 10) + (n.away ? 16 : hits.has(n.id) ? 8 : 4)) * k, sides = sidesOf(n, pref), reach = Math.max(w, h) + d + 24; // 얼굴의 반지름과 이름표까지의 틈 (graph.css 의 margin 과 같다)
      const bods = bodies.filter((o) => o.id !== n.id && Math.abs(o.x - c.x) < reach + o.r && Math.abs(o.y - c.y) < reach + o.r), labs = placed.filter((r) => r.x0 < c.x + reach && r.x1 > c.x - reach && r.y0 < c.y + reach && r.y1 > c.y - reach);
      for (const [s, l, a] of n.t === 'person' || hot(n) ? TRY : n.state === 'gap' ? TRY_SOME : TRY_PLAIN) {
        const side = sides[s], [ux, uy] = SIDE[side], slide = Math.round(l * (ux ? h / 2 : Math.max(8, w / 4))), nx = ux ? ux * a * 6 : slide, ny = uy ? uy * a * 6 : slide;
        const x0 = (ux ? (ux > 0 ? c.x + d : c.x - d - w) : c.x - w / 2) + nx, y0 = (uy ? (uy > 0 ? c.y + d : c.y - d - h) : c.y - h / 2) + ny, r = { x0, y0, x1: x0 + w, y1: y0 + h };
        if (free(r, bods, labs)) { got = { ...r, side, nx, ny }; break; }
      }
    }
    if (got) placed.push(got);
    next.set(n.id, got || { side: pref, nx: 0, ny: 0, quiet: true });
  }
  for (const e of els) { // 바뀐 것만 화면에 적는다
    const id = e.dataset.n, v = next.get(id); if (!v) continue;
    const key = `${v.side}|${v.nx}|${v.ny}|${!!v.quiet}`; if (laid.get(id) === key) continue; laid.set(id, key);
    if (v.side) e.dataset.side = v.side; else delete e.dataset.side;
    e.toggleAttribute('data-quiet', !!v.quiet);
    for (const [name, px] of [['--nx', v.nx], ['--ny', v.ny]]) { if (px) e.style.setProperty(name, `${px}px`); else e.style.removeProperty(name); }
  }
}
// 한 화면에 한 번만 푼다. 휠을 빠르게 굴려도 밀리지 않는다
function tidy() { if (!due) due = requestAnimationFrame(() => { due = 0; declutter(); }); }
const toWorld = (e, g) => { const r = g.getBoundingClientRect(); return { x: (e.clientX - r.left - r.width / 2 - view.x) / view.k, y: (e.clientY - r.top - r.height / 2 - view.y) / view.k }; };
function light(id) {
  const g = el(); if (!g || g.dataset.hi === id) return; g.dataset.hi = id;
  const set = id ? near(G, id) : null;
  for (const n of g.querySelectorAll('.gv-node')) n.toggleAttribute('data-on', !!set && set.has(n.dataset.n));
  for (const l of g.querySelectorAll('.gv-edges line')) l.toggleAttribute('data-on', !!set && set.has(l.dataset.a) && set.has(l.dataset.b));
  tip(id); tidy(); // 밝힌 점의 이름표가 먼저 자리를 얻는다
}
// 올리거나 초점을 준 점 바로 옆에 그 점이 무엇인지 적는다. 선으로 그리지 않는 것(이어받는 사람, 기한, 부재, 일정)이 여기에 나온다.
function tip(id) {
  const g = el(), t = g?.querySelector('#gv-tip'), n = G?.by.get(id), p = n && pos.get(id); if (!t) return;
  if (!n || !p || drag?.moved) { t.hidden = true; return; }
  t.innerHTML = infoText(id); t.hidden = false;
  const W = g.clientWidth, H = g.clientHeight, x = W / 2 + view.x + p.x * view.k, y = H / 2 + view.y + p.y * view.k, r = (n.t === 'project' ? 30 : n.t === 'person' ? 16 : 8) * view.k + 12;
  const w = t.offsetWidth, h = t.offsetHeight, below = y - r - h < 56; // 위에 자리가 없으면 아래에 둔다
  t.style.left = `${Math.max(8, Math.min(W - w - 8, x - w / 2)).toFixed(0)}px`; t.style.top = `${(below ? y + r + 20 : y - r - h).toFixed(0)}px`;
}
export function graphAfter() {
  watch?.disconnect();
  const g = el(); if (!g || !G) return;
  sizePane(g);
  const wh = `${frameOf(g).W}x${frameOf(g).H}`, changed = wh !== paneWH; paneWH = wh;
  if (!view || (view.auto && changed)) { if (pristine) { arrange(G, pos, boxOf(g)); place(); } fit(); } // 칸의 모양에 맞춰 줄을 나누고 전체가 들어오게 맞춘다
  g.dataset.still = ''; requestAnimationFrame(() => requestAnimationFrame(() => { delete g.dataset.still; })); // 처음 놓일 때는 이름표가 흐려졌다 나타나지 않게 한다
  apply(); declutter();
  // 창 크기, 옆 칸(물어보기, 메뉴)의 여닫기, 글꼴이 늦게 온 것에 맞춰 다시 맞춘다
  const again = () => { if (!resized) resized = requestAnimationFrame(() => { resized = 0; relayout(); }); };
  if (!wired) { wired = true; window.addEventListener('resize', again); const font = () => { fontAt++; relayout(true); }; document.fonts?.ready.then(font); document.fonts?.addEventListener?.('loadingdone', font); }
  if (window.ResizeObserver) { watch = new ResizeObserver(again); watch.observe(g); }
  g.addEventListener('pointerdown', (e) => {
    if (e.button || e.target.closest('.gv-tools')) return;
    const n = e.target.closest('.gv-node');
    drag = n ? { ids: carried(G, n.dataset.n), last: toWorld(e, g), sx: e.clientX, sy: e.clientY, moved: false, pid: e.pointerId } : { pan: true, sx: e.clientX, sy: e.clientY, x0: view.x, y0: view.y, moved: false, pid: e.pointerId };
  });
  g.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.moved) { if (Math.hypot(dx, dy) < 4) return; drag.moved = true; g.setPointerCapture(drag.pid); g.dataset.drag = drag.pan ? 'pan' : 'node'; tip(''); }
    if (drag.pan) { view.x = drag.x0 + dx; view.y = drag.y0 + dy; view.auto = false; apply(); return; }
    const w = toWorld(e, g), mx = w.x - drag.last.x, my = w.y - drag.last.y; drag.last = w;
    for (const id of drag.ids) { const p = pos.get(id); if (p) { p.x += mx; p.y += my; } }
    pristine = false; place();
  });
  const end = () => {
    if (drag?.moved) { const stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); }; document.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => document.removeEventListener('click', stop, { capture: true }), 0); } // 끌고 난 뒤의 누름은 열기가 아니다
    drag = null; delete g.dataset.drag;
  };
  g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
  // 휠: 마우스 휠과 두 손가락 벌리기는 가리킨 곳을 중심으로 확대하고, 터치패드의 두 손가락 쓸기는 화면을 옮긴다
  g.addEventListener('wheel', (e) => {
    e.preventDefault();
    const pinch = e.ctrlKey || e.metaKey, wheel = !pinch && e.deltaX === 0 && Math.abs(e.deltaY) >= 50;
    if (pinch || wheel) zoom(Math.exp(-e.deltaY * (pinch ? 0.01 : 0.0015)), e, g);
    else { view.x -= e.deltaX; view.y -= e.deltaY; view.auto = false; apply(); }
    tip('');
  }, { passive: false });
  // 두 번 누르기: 프로젝트나 그 묶음의 점이면 그 묶음으로, 빈 곳이면 전체로
  g.addEventListener('dblclick', (e) => {
    if (e.target.closest('.gv-tools')) return;
    const n = G.by.get(e.target.closest('.gv-node')?.dataset.n);
    fit(n ? new Set(G.nodes.filter((x) => x.p === n.p).map((x) => x.id)) : null); apply(true);
  });
  // 글쇠: 화살표로 움직이고, 더하기와 빼기로 크기를 바꾸고, 0 으로 처음 모양
  g.addEventListener('keydown', (e) => {
    if (e.target.closest('.gv-tools') || e.ctrlKey || e.metaKey || e.altKey) return;
    const move = { ArrowLeft: [48, 0], ArrowRight: [-48, 0], ArrowUp: [0, 48], ArrowDown: [0, -48] }[e.key];
    if (move) { view.x += move[0]; view.y += move[1]; view.auto = false; apply(true); e.preventDefault(); }
    else if (e.key === '+' || e.key === '=') { zoom(1.25, null, g, true); e.preventDefault(); }
    else if (e.key === '-') { zoom(0.8, null, g, true); e.preventDefault(); }
    else if (e.key === '0') { sizePane(g); fit(); apply(true); e.preventDefault(); }
  });
  // 두 손가락 벌리기 (터치 화면)
  const touch = new Map(); let span = 0;
  g.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') touch.set(e.pointerId, e); });
  g.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch' || !touch.has(e.pointerId)) return; touch.set(e.pointerId, e);
    if (touch.size !== 2) return;
    const [a, b] = [...touch.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    if (span) zoom(d / span, { clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 }, g);
    span = d; drag = null;
  });
  for (const type of ['pointerup', 'pointercancel']) g.addEventListener(type, (e) => { touch.delete(e.pointerId); span = 0; });
  const over = (e) => { if (drag?.moved) return; const n = e.target.closest?.('.gv-node'); light(n ? n.dataset.n : ''); };
  g.addEventListener('pointerover', over); g.addEventListener('focusin', over);
  g.addEventListener('pointerleave', () => light('')); g.addEventListener('focusout', (e) => { if (!g.contains(e.relatedTarget)) light(''); });
}
function zoom(f, e, g, smooth = false) {
  const k = Math.max(KMIN, Math.min(KMAX, view.k * f)), r = g.getBoundingClientRect(), cx = e ? e.clientX - r.left - r.width / 2 : 0, cy = e ? e.clientY - r.top - r.height / 2 : 0;
  view.x = cx - ((cx - view.x) / view.k) * k; view.y = cy - ((cy - view.y) / view.k) * k; view.k = k; view.auto = false; apply(smooth);
}

// 내보낼 때는 화면에서 그리지 않는 것(일정, 부재, 이어받는 관계, 자료, 기능)까지 모두 담는다
const exportText = () => { const g = world(cards0, stateOf, { file: true, feature: true }); return exportAs === 'text' ? toText(g, day0) : JSON.stringify(toJSON(g, day0), null, 2); };
let exportFrom = null;
function exportPop(trigger) {
  openPop(trigger, `<p class="pop-meta">${icon('bot')} AI에게 그래프 넘기기</p><p class="info-name">프로젝트, 사람, 업무 카드, 일정, 부재, 자료, 기능</p><p class="info-what">화면에는 프로젝트별 묶음만 보이지만, 넘길 때는 받을 사람, 일정, 부재, 자료까지 모든 점과 선을 담아요. 받은 AI는 이것만으로 누가 무엇을 맡고 어디가 비었는지 알아요.</p>
    <div class="seg" role="group" aria-label="내보낼 모양" style="--i:${exportAs === 'text' ? 0 : 1};--n:2"><button aria-pressed="${exportAs === 'text'}" data-act="gv-export-as" data-v="text">글</button><button aria-pressed="${exportAs === 'json'}" data-act="gv-export-as" data-v="json">데이터</button></div>
    <pre class="export-pre" tabindex="0">${esc(exportText())}</pre>
    <div class="row-actions"><button class="btn" data-variant="primary" data-act="gv-export-copy">${icon('copy')}복사</button><button class="btn" data-act="gv-export-save">${icon('download')}파일로 받기</button></div>`, 'export-pop');
}
export const actions = {
  'gv-zoom'(b) { const g = el(); if (g) zoom(+b.dataset.d > 0 ? 1.25 : 0.8, null, g, true); },
  // 처음 모양으로: 끌어 옮긴 자리를 되돌리고 화면에 맞춘다
  'gv-fit'() { const g = el(); if (!G || !g) return; sizePane(g); arrange(G, pos, boxOf(g)); pristine = true; place(); fit(); apply(true); },
  'gv-export'(b) { exportFrom = b; exportPop(b); },
  'gv-export-as'(b) { exportAs = b.dataset.v; if (exportFrom?.isConnected) exportPop(exportFrom); },
  async 'gv-export-copy'() { try { await navigator.clipboard.writeText(exportText()); toast('복사했어요. AI에게 붙여 넣으면 돼요'); } catch { toast('복사하지 못했어요. 글을 골라 직접 복사해 주세요'); } },
  'gv-export-save'() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportText()], { type: exportAs === 'text' ? 'text/markdown' : 'application/json' })); a.download = `phew-graph.${exportAs === 'text' ? 'md' : 'json'}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); toast('파일로 받았어요'); },
};
