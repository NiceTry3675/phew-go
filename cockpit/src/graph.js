// 업무 그래프. 두 가지 모양이 있다.
// 보는 것(grouped): 프로젝트별로 묶어 프로젝트, 사람, 업무 카드 세 가지 점과 일함, 맡음 두 가지 선만 둔다. 콕핏의 그래프 보기가 그린다.
// 넘기는 것(world): 일정, 부재, 자료, 이 화면의 기능과 이어받음, 겹침 같은 관계까지 모두 담는다. 바깥의 AI가 통째로 읽을 수 있게 글과 데이터로 내보낸다.
import { projects, people, org, work, calendar, absences } from './data.js';
import { fmtShort, fmtDay, nameOf } from './engine.js';
import { FEATURES } from './aiinfo.js';
import { period as range } from './ui.js'; // 기간을 적는 말은 화면과 같은 것을 쓴다

export const NODE = { project: '프로젝트', person: '사람', card: '업무 카드', event: '일정', absence: '부재', file: '자료', feature: '기능' };
export const EDGE = { works: '일함', owns: '맡음', in: '속함', cover: '이어받음', involves: '얽힘', uses: '자료', has: '일정', due: '같은 날', away: '자리를 비움', hits: '겹침', does: '다룸' };

// list: 화면이 모아 둔 모든 업무 카드(views/cards.js 의 allCards). stateOf: 카드의 상태를 돌려주는 함수.
// show: 그릴 종류. 자료와 기능은 많아서 고를 때만 넣는다.
export function world(list, stateOf, show = {}) {
  const nodes = new Map(), edges = [], seen = new Set();
  const add = (id, t, label, x = {}) => { if (!nodes.has(id)) nodes.set(id, { id, t, label, ...x }); return id; };
  const link = (a, b, t, label = EDGE[t], x = {}) => { const k = `${a}|${b}|${t}`; if (!nodes.has(a) || !nodes.has(b) || seen.has(k)) return; seen.add(k); edges.push({ a, b, t, label, ...x }); };
  const used = projects.filter((p) => p.events.length || list.some((c) => c.p === p.id));
  for (const p of used) add(`p:${p.id}`, 'project', p.name, { p: p.id, key: p.id, sub: p.progress != null ? `진척 ${Math.round(p.progress * 100)}%` : '' });
  for (const id of [...org.members, ...org.partners]) { const a = absences.find((x) => x.owner === id);
    if (list.some((c) => c.who === id || c.cover?.to === id) || work.some((w) => w.who === id)) add(`u:${id}`, 'person', people[id].name, { key: id, sub: people[id].role, away: a ? `${a.kind} ${range(a)}` : '' }); }
  for (const w of work) link(`u:${w.who}`, `p:${w.p}`, 'works', w.task);
  for (const c of list) if (!work.some((w) => w.who === c.who && w.p === c.p)) link(`u:${c.who}`, `p:${c.p}`, 'works', '카드를 맡음'); // 직무에 없어도 카드를 맡았으면 그 프로젝트에 이어진다
  for (const c of list) {
    const id = add(`c:${c.id}`, 'card', c.title, { key: c.id, p: c.p, who: c.who, state: stateOf(c), short: c.short || '', sub: c.due ? `${fmtShort(c.due)}까지` : '상시' });
    link(`u:${c.who}`, id, 'owns', EDGE.owns, { p: c.p }); link(id, `p:${c.p}`, 'in');
    const to = c.cover?.to;
    if (to === 'agent') { add('u:agent', 'person', '에이전트', { key: 'agent', sub: '배운 반복 업무' }); link(id, 'u:agent', 'cover', '에이전트가 함'); }
    else if (to && people[to]) link(id, `u:${to}`, 'cover', c.cover.soft ? '받을 사람(추천, 확정 전)' : ['accepted', 'approved'].includes(c.cover.state) ? '받은 사람' : '받을 사람', { soft: !!c.cover.soft });
    for (const t of c.raw?.contacts || []) if (t.id !== c.who) link(id, `u:${t.id}`, 'involves', t.role || EDGE.involves);
    if (show.file) for (const f of c.raw?.files || []) { add(`f:${f.name}`, 'file', f.name, { key: f.name, sub: f.local && !f.moved ? 'PC에만 있어요' : f.where || '위치를 아직 몰라요', blank: !f.where || (f.local && !f.moved) }); link(id, `f:${f.name}`, 'uses'); }
  }
  for (const p of used) for (const e of p.events) {
    const id = add(`e:${p.id}:${e.day}:${e.label}`, 'event', e.label, { key: e.day, p: p.id, day: e.day, main: !!e.key, sub: `${fmtShort(e.day)}${e.time ? ` ${e.time}` : ''}` });
    link(`p:${p.id}`, id, 'has');
    for (const c of list) if (c.p === p.id && c.due === e.day) link(`c:${c.id}`, id, 'due');
  }
  for (const a of absences) {
    const id = add(`a:${a.id}`, 'absence', `${people[a.owner].name} ${a.kind}`, { key: a.id, who: a.owner, sub: range(a) });
    link(id, `u:${a.owner}`, 'away');
    for (const n of nodes.values()) if (n.t === 'event' && a.start <= n.day && n.day <= a.end && work.some((w) => w.who === a.owner && w.p === n.p)) link(id, n.id, 'hits');
  }
  if (show.feature) for (const f of FEATURES) { add(`x:${f.id}`, 'feature', f.name, { key: f.id, sub: f.where }); for (const t of f.uses) { add(`t:${t}`, 'feature', NODE[t], { key: t, sub: '데이터', hub: true }); link(`x:${f.id}`, `t:${t}`, 'does'); } }
  return { nodes: [...nodes.values()], edges };
}

// ---------------------------------------------------------------- 보기용 그래프: 프로젝트별로 묶는다
// 화면에는 점 세 가지(프로젝트, 사람, 업무 카드)와 선 두 가지(일함, 맡음)만 둔다. 프로젝트가 가운데, 그 프로젝트에서 일하는 사람이 둘레에, 사람의 카드가 그 바깥에 달린다.
// 여러 프로젝트에서 일하는 사람은 프로젝트마다 한 번씩 나온다 (줄기에서 프로젝트마다 가지가 따로 있는 것과 같다).
// 일정, 부재, 이어받는 사람은 점에 올렸을 때 글로 알려 준다. AI에게 넘길 때는 위의 world() 가 그 관계까지 모두 담는다.
export function grouped(list, stateOf) {
  const nodes = [], edges = [];
  for (const p of projects) {
    const cards = list.filter((c) => c.p === p.id), ids = [...new Set([...work.filter((w) => w.p === p.id).map((w) => w.who), ...cards.map((c) => c.who)])].filter((id) => people[id]);
    if (!ids.length) continue;
    nodes.push({ id: `p:${p.id}`, t: 'project', label: p.name, key: p.id, p: p.id, people: ids.length, cards: cards.length, gaps: cards.filter((c) => stateOf(c) === 'gap').length,
      sub: `${ids.length}명, 카드 ${cards.length}장`, events: p.events.map((e) => `${fmtShort(e.day)} ${e.label}`) });
    for (const id of ids) {
      const mine = cards.filter((c) => c.who === id), a = absences.find((x) => x.owner === id), pid = `u:${id}@${p.id}`;
      nodes.push({ id: pid, t: 'person', label: people[id].name, key: id, p: p.id, sub: work.find((w) => w.who === id && w.p === p.id)?.task || people[id].role, away: a ? `${a.kind} ${range(a)}` : '',
        cards: mine.length, gaps: mine.filter((c) => stateOf(c) === 'gap').length });
      edges.push({ a: `p:${p.id}`, b: pid, t: 'works', label: EDGE.works, p: p.id });
      for (const c of mine) {
        const to = c.cover?.to, cover = !to ? '' : `${to === 'agent' ? '에이전트' : to === 'pre' ? '떠나기 전에 끝냄' : people[to]?.name || ''}${c.cover.soft ? ' (추천, 확정 전)' : ''}`;
        nodes.push({ id: `c:${c.id}`, t: 'card', label: c.title, key: c.id, p: p.id, who: id, state: stateOf(c), short: c.short || '', sub: c.due ? `${fmtShort(c.due)}까지` : '상시', cover, blanks: c.gaps || 0 });
        edges.push({ a: pid, b: `c:${c.id}`, t: 'owns', label: EDGE.owns, p: p.id });
      }
    }
  }
  return { nodes, edges, by: new Map(nodes.map((n) => [n.id, n])) };
}
// 그 점과 한 묶음으로 보는 것. 프로젝트는 그 묶음 전체, 카드는 담당자와 프로젝트, 사람은 프로젝트마다 나오는 같은 사람과 그 카드.
export function near(g, id) {
  const n = g.by.get(id), out = new Set();
  if (!n) return out;
  if (n.t === 'project') { for (const x of g.nodes) if (x.p === n.key) out.add(x.id); return out; }
  if (n.t === 'card') return new Set([id, `u:${n.who}@${n.p}`, `p:${n.p}`]);
  for (const x of g.nodes) if ((x.t === 'person' && x.key === n.key) || (x.t === 'card' && x.who === n.key)) { out.add(x.id); out.add(`p:${x.p}`); }
  return out;
}
// 끌 때 함께 움직이는 것. 프로젝트를 끌면 묶음이 통째로, 사람을 끌면 그 사람의 카드가 함께 간다.
export function carried(g, id) {
  const n = g.by.get(id);
  if (!n) return [];
  if (n.t === 'project') return g.nodes.filter((x) => x.p === n.key).map((x) => x.id);
  if (n.t === 'person') return g.nodes.filter((x) => x.id === id || (x.t === 'card' && x.who === n.key && x.p === n.p)).map((x) => x.id);
  return [id];
}

// ---------------------------------------------------------------- 자리 잡기
// 묶음을 한 줄로 놓는다. 가장 큰 묶음이 가운데, 작은 것이 양옆이라 높이를 버리지 않고 귀퉁이가 빈다 (그 귀퉁이에 표시 읽는 법과 단추가 놓인다).
// box(그래프가 쓸 수 있는 칸의 화면 크기)를 주면 그 칸에 가장 크게 들어가는 줄 수를 고른다. 넓으면 한 줄, 좁으면 두세 줄이다.
// 사람은 둘레에 고르게, 카드는 사람 바깥쪽에 부채꼴로 단다. 계산에 우연이 없어서 같은 자료와 같은 칸은 언제나 같은 모양이다.
export const RADIUS = { project: 30, person: 18, card: 9 };
const CARD_R = 56, GAP = 28, HEAD = 44, TITLE = 48; // 카드가 사람에게서 떨어진 거리(사람의 이름표와 겹치지 않을 만큼), 묶음 사이, 묶음 위의 이름표 자리, 그 이름표가 화면에서 차지하는 높이
export const fanOf = (m) => (m > 1 ? Math.min(0.62, 3.6 / (m - 1)) : 0); // 한 사람의 카드 m장이 부채꼴로 벌어지는 각 (이웃한 카드 사이)
export function arrange(g, pos, box = null) {
  pos.clear();
  const ps = g.nodes.filter((n) => n.t === 'project'), folks = new Map(ps.map((P) => [P.id, g.nodes.filter((n) => n.t === 'person' && n.p === P.key)]));
  for (const P of ps) P.halo = Math.max(104, 40 + folks.get(P.id).length * 20) + CARD_R + 30; // 가운데와 사람 사이에 사람의 이름표가 들어갈 자리를 둔다
  const big = [...ps].sort((a, b) => b.halo - a.halo);
  // n줄로 나눈다: 큰 묶음부터, 그때 가장 짧은 줄에 넣는다. 줄마다 맨 앞이 가장 큰 묶음이다
  const split = (n) => { const rows = Array.from({ length: n }, () => ({ list: [], w: -GAP })); for (const P of big) { const r = rows.reduce((a, b) => (b.w < a.w ? b : a)); r.list.push(P); r.w += P.halo * 2 + GAP; } return rows.filter((r) => r.list.length); };
  // 그 줄 나눔이 칸에 들어가는 배율. 이름표는 확대와 상관없이 같은 높이라서 줄마다 따로 뺀다
  const scale = (rows) => Math.min(box.w / Math.max(...rows.map((r) => r.w)), (box.h - rows.length * TITLE) / (rows.reduce((s, r) => s + r.list[0].halo * 2, 0) + (rows.length - 1) * GAP));
  let rows = split(1), k = 0;
  if (box && ps.length) { k = scale(rows); for (let n = 2; n <= Math.min(3, ps.length); n++) { const more = split(n), km = scale(more); if (km > k * 1.05) { rows = more; k = km; } } } // 줄을 늘려서 눈에 띄게 커질 때만 접는다
  const head = k > 0 ? TITLE / k : HEAD;
  let y = 0;
  rows.forEach((row, i) => {
    if (i) y += rows[i - 1].list[0].halo + GAP + head + row.list[0].halo;
    let x = -row.w / 2;
    for (const P of row.list.reduce((out, Q, j) => (j % 2 ? [...out, Q] : [Q, ...out]), [])) { // 큰 것이 가운데, 그다음은 오른쪽과 왼쪽에 번갈아
      const mine = folks.get(P.id), r1 = P.halo - CARD_R - 30, cx = x + P.halo, cy = y;
      x += P.halo * 2 + GAP; pos.set(P.id, { x: cx, y: cy });
      mine.forEach((u, j) => {
        const th = -Math.PI / 2 + (j / mine.length) * Math.PI * 2, ux = cx + Math.cos(th) * r1, uy = cy + Math.sin(th) * r1;
        pos.set(u.id, { x: ux, y: uy });
        const cards = g.nodes.filter((c) => c.t === 'card' && c.who === u.key && c.p === u.p), fan = fanOf(cards.length);
        cards.forEach((c, m) => { const ph = th + (m - (cards.length - 1) / 2) * fan; pos.set(c.id, { x: ux + Math.cos(ph) * CARD_R, y: uy + Math.sin(ph) * CARD_R }); });
      });
    }
  });
  for (const p of pos.values()) p.y -= y / 2; // 가운데로
  return pos;
}
export function bounds(g, pos) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const n of g.nodes) { const p = pos.get(n.id), r = n.halo || RADIUS[n.t] + 24; x0 = Math.min(x0, p.x - r); y0 = Math.min(y0, p.y - r - (n.halo ? HEAD : 0)); x1 = Math.max(x1, p.x + r); y1 = Math.max(y1, p.y + r); }
  return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
}

// ---------------------------------------------------------------- AI가 읽는 모양
// 점과 선을 그대로 내보낸다. 받은 AI는 이것만으로 누가 무엇을 맡고, 어디가 비었고, 무엇이 무엇에 걸려 있는지 안다.
export function toJSON(g, day) {
  return { schema: 'phew.graph/1', day, kinds: NODE, relations: EDGE,
    nodes: g.nodes.map(({ id, t, label, sub, state, away, blank }) => ({ id, kind: t, label, ...(sub ? { note: sub } : {}), ...(state ? { state } : {}), ...(away ? { away } : {}), ...(blank ? { blank: true } : {}) })),
    edges: g.edges.map(({ a, b, t, label }) => ({ from: a, to: b, relation: t, label })) };
}
// 같은 내용을 글로. 사람이 읽을 수도 있고, 글만 받는 AI에게 붙여 넣을 수도 있다.
export function toText(g, day) {
  const by = (t) => g.nodes.filter((n) => n.t === t), name = (id) => g.nodes.find((n) => n.id === id)?.label || id;
  const rel = (id) => g.edges.filter((e) => e.a === id || e.b === id).map((e) => `${e.label} ${name(e.a === id ? e.b : e.a)}`);
  const STATE = { ok: '이어짐', check: '확인 필요', gap: '빈자리' };
  const sec = (t, line) => (by(t).length ? [`## ${NODE[t]} ${by(t).length}`, ...by(t).map(line), ''] : []);
  return [`# 업무 그래프 (${fmtDay(day)} 기준)`, '', '점은 프로젝트, 사람, 업무 카드, 일정, 부재, 자료이고, 선은 맡음, 속함, 이어받음, 얽힘, 자료, 일정, 겹침이에요.', '',
    ...sec('project', (n) => `- ${n.label}${n.sub ? ` (${n.sub})` : ''}: ${rel(n.id).filter((x) => x.startsWith('일정')).join(', ') || '잡힌 일정 없음'}`),
    ...sec('person', (n) => `- ${n.label} (${n.sub})${n.away ? `, ${n.away}` : ''}: ${rel(n.id).filter((x) => x.startsWith('맡음')).length}장을 맡음`),
    ...sec('card', (n) => `- ${n.label} [${STATE[n.state] || ''}, ${n.sub}]: ${rel(n.id).join(', ')}`),
    ...sec('absence', (n) => `- ${n.label} (${n.sub}): ${rel(n.id).join(', ')}`),
    ...sec('file', (n) => `- ${n.label}: ${n.sub}`),
    ...sec('feature', (n) => `- ${n.label}${n.sub ? ` (${n.sub})` : ''}`)].join('\n');
}
export const nodeName = (id) => (id.startsWith('u:') ? nameOf(id.slice(2)) : id);
// 달력에 잡힌 일도 그래프의 사실이다 (챗박스가 쓴다)
export const dayFacts = (day) => calendar.filter((e) => e.day === day);
