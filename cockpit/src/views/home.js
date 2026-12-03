// 콕핏: PM이 들어오면 보는 첫 화면. 카드 덕분에 프로젝트의 진척만이 아니라 누가 지금 무슨 일을 하는지, 어디가 비었는지가 보인다.
//   줄기: 프로젝트가 굵은 줄기, 가로는 날짜, 가지는 사람, 열매는 업무 카드다. 보는 날을 옮기면 그날 하는 일이 바뀐다.
//   그래프: 같은 카드를 점과 선으로 본다 (views/graphview.js). 줄기에서 그래프로 바꾸면 열매가 제자리에서 점으로 옮겨 간다.
//   묻는 칸에 물으면 답이 바로 줄기와 카드에 나타난다.
// 부재 현황: 어디까지 넘겼는지, 늦은 사람은 누구인지, 누가 받는지.
import { projects, people, org, work, absences } from '../data.js';
import { state, ab, live, visibleAbsences, isOwner, clock, act, waitingForPm, compared, amPm } from '../store.js';
import { STEPS, progress, delay, addBiz, nameOf, fmtShort, fmtDay, OBJECTIVES, pp, isLong } from '../engine.js';
import { esc, icon, who, avatar, badge, toast, info, reduced, changeTag, period, nb } from '../ui.js';
import { allCards, doing, effectiveOwner, stateOf, STATE } from './cards.js';
import { recvWord } from './card.js';
import { focus, setFocus } from '../focus.js';
import { askBar, answerHTML, clearAnswer, isFresh } from './chat.js';
import { hasPlans, skillFacts } from '../staffing.js';
import { planLabel } from './staffplan.js';
import { setRouteSub } from './routing.js';
import { dayMarks } from '../brief.js';
import { graphHTML, graphAfter } from './graphview.js';

const STEP_TAB = ['collect', 'cards', 'interview', 'route', 'route', 'route'];
const plusDay = (day, n) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
let DAYS = [];
const validDay = (day) => /^\d{4}-\d{2}-\d{2}$/.test(day || '') && Number.isFinite(Date.parse(day)) && plusDay(day, 0) === day;
// 열두 칸은 유지하되 선택한 날을 벗어나면 기간을 옮긴다. 주말 마감도 원래 날짜에 보인다.
const weekend = (day) => new Date(day + 'T12:00:00Z').getUTCDay() % 6 === 0;
const backBiz = (day) => { let d = plusDay(day, -1); while (weekend(d)) d = plusDay(d, -1); return d; };
const windowAt = (day) => { if (DAYS.includes(day)) return; DAYS = weekend(day) ? Array.from({ length: 12 }, (_, i) => plusDay(day, i - 1)) : Array.from({ length: 12 }, (_, i) => addBiz(backBiz(day), i)); };
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const date = (iso) => new Date(iso + 'T00:00:00');
const col = (day) => DAYS.indexOf(day);
let pane = 'stems'; // 줄기 또는 그래프
let fold = true; // 요약: 인력 변동이 걸린 사람만 가지로 보이고 나머지는 프로젝트마다 한 줄에 모은다 (한 화면에 네 프로젝트가 들어오게)
export const setFold = (v) => { fold = !!v; };
export const setPane = (v) => { pane = v === 'graph' ? 'graph' : 'stems'; };

const absenceOf = (id) => absences.find((a) => a.owner === id);
const span = (a) => { const s = DAYS.findIndex((d) => d >= a.start), e = DAYS.findLastIndex((d) => d <= a.end); return s < 0 || e < s ? null : [s, e]; };
const covers = (a, day) => !!a && a.start <= day && day <= a.end;

// 넘길 준비의 다섯 단계. 막대 옆에 지금 단계의 번호와 이름을 적는다 (막대만으로는 어느 단계인지 알 수 없다).
export function pipeline(l) {
  const p = progress(l);
  return `<span class="pipe" role="img" aria-label="다섯 단계 가운데 ${Math.min(p.at, STEPS.length)}단계를 마쳤어요">${STEPS.map((s, i) => `<i data-s="${p.done[i] ? 'done' : i === p.at ? 'now' : 'next'}" title="${s.label}"></i>`).join('')}</span><span class="pipe-label">${p.finished ? '넘길 준비 끝' : `${p.at + 1}단계 ${STEPS[p.at].label}`}</span>`;
}

// 글자가 다 보이려면 몇 칸이 필요한가 (한 칸을 68px로 본다)
const want = (text, extra = 0) => Math.min(3, Math.ceil((text.length * 11 + extra + 12) / 68));
// 겹치지 않게 층을 나눠 놓는다. 하루짜리 칸은 글자가 보일 만큼 오른쪽으로 넓혀 놓고, 자리가 없으면 층을 하나 더 쓴다.
function pack(items) {
  const blank = () => Array(DAYS.length).fill(false), rows = [blank()], placed = [];
  const free = (r, s, e) => { for (let i = s; i <= e; i++) if (r[i]) return false; return true; };
  for (const it of items.filter((x) => x.s >= 0 && x.e >= x.s).sort((a, b) => a.s - b.s || (b.e - b.s) - (a.e - a.s))) {
    const full = Math.min(DAYS.length - 1, Math.max(it.e, it.s + it.want - 1));
    let e = full, n = rows.findIndex((r) => free(r, it.s, full));
    if (n < 0 && rows.length < 3) { rows.push(blank()); n = rows.length - 1; }
    if (n < 0) { e = it.e; n = rows.findIndex((r) => free(r, it.s, it.e)); if (n < 0) { rows.push(blank()); n = rows.length - 1; } while (e < full && !rows[n][e + 1]) e++; }
    for (let i = it.s; i <= e; i++) rows[n][i] = true;
    placed.push({ ...it, e, lane: n });
  }
  return { placed, n: rows.length };
}
// 프로젝트 일정: 같은 날 일정은 한 마름모에 묶는다. 마름모는 한 가지 모양이다. 그날 맡은 사람이 자리를 비우면 올렸을 때의 글로 알린다.
// pos: 이웃한 일정과 이름표가 겹치면 하나는 줄기 아래에(low), 오른쪽 끝의 일정은 이름표를 왼쪽으로(end) 연다.
function mark(p, evs, hit, st, pos = {}) {
  if (col(evs[0].day) < 0) return '';
  const text = evs.map((e) => `${e.label}${e.time ? ` ${e.time}` : ''}`).join(', ');
  return `<span class="cal-ms" data-p="${p.id}"${evs.some((e) => e.key) ? ' data-key' : ''}${pos.low ? ' data-low' : ''}${pos.end ? ' data-edge="end"' : ''} style="${st}" title="${esc(`${p.name} ${fmtShort(evs[0].day)} ${text}${hit ? ', 맡은 사람이 자리를 비워요' : ''}`)}"><i></i><span>${esc(evs.map((e) => e.label).join(', '))}</span></span>`;
}

// ---------------------------------------------------------------- 줄기
// 프로젝트마다 굵은 줄기 한 줄, 그 아래 사람마다 가지 한 줄. 가지에는 그 사람의 업무 카드가 기한 날에 열매로 달린다.
// 기한이 없는 일은 맨 앞 '상시' 칸에 달린다. 줄기는 한 가지 색이고, 보는 날은 세로선이 알린다.
const viewDay = () => (validDay(focus.day) ? focus.day : clock().day);
const coverText = (c) => (c.cover?.to === 'pre' ? '떠나기 전에 끝내요' : !c.cover ? '받을 사람이 없어요' : c.cover.to === 'agent' ? '에이전트가 해요' : people[c.cover.to] ? `${recvWord(c.cover.state)} ${nameOf(c.cover.to)}${c.cover.soft ? ' (추천, 확정 전)' : ''}` : nameOf(c.cover.to));
const hit = (c) => focus.cards.includes(c.id);
// 흐리게 둘 열매: 빈자리만 볼 때, 한 사람만 볼 때, 답이 가리킨 카드가 있을 때 그 밖의 것
const dim = (c) => (focus.risk && stateOf(c) !== 'gap') || (focus.person && c.who !== focus.person && c.cover?.to !== focus.person) || (focus.cards.length > 0 && !hit(c));
// 오른쪽 끝의 세 칸에 달린 열매는 이름표와 풍선을 왼쪽으로 연다 (줄기 밖으로 잘리지 않게)
const openLeft = (c) => !!c.due && (col(c.due) >= DAYS.length - 3 || c.due > DAYS.at(-1));
const fruit = (c, now) => `<button class="st-fruit" data-act="wcard" data-id="${c.id}" data-person="${c.who}"${now ? ' data-now' : ''}${openLeft(c) ? ' data-side="left"' : ''}${state.panel?.type === 'wcard' && state.panel.id === c.id ? ' data-sel aria-current="true"' : ''}${hit(c) ? ' data-hit' : ''}${dim(c) ? ' data-dim' : ''} style="view-transition-name:g-${c.id}" aria-label="${esc(`${c.title}, ${c.due ? fmtShort(c.due) : '상시'}, ${coverText(c)}`)}">
    <i class="fruit-dot" data-state="${stateOf(c)}" aria-hidden="true"></i>${hit(c) ? `<span class="st-pin">${esc(c.short || c.title)}</span>` : `<span class="st-tip"><b>${esc(c.title)}</b><small>${c.due ? `${fmtShort(c.due)}까지` : '상시'}, ${esc(coverText(c))}</small></span>`}</button>`;
// 그날 그 사람이 이 프로젝트에서 하는 일을 한 줄로: 부재, 그날 잡힌 일정, 가장 가까운 마감, 대신 맡은 카드, 상시 업무 순서
function nowOf(id, pid, day, list) {
  const t = doing(id, day, list), inP = (c) => c.p === pid, mine = list.filter((c) => effectiveOwner(c, day) === id && inP(c));
  if (t.away) return { tone: 'away', text: `${t.away.kind}, ${fmtShort(t.away.end)}까지 자리를 비워요`, card: null };
  const ev = t.events.find((e) => e.p === pid), next = mine.filter((c) => c.due && c.due >= day).sort((a, b) => a.due.localeCompare(b.due))[0], got = t.got.find(inP), always = mine.find((c) => !c.due);
  const clash = ev?.time && t.events.filter((e) => e.time).length > 1; // 같은 날 다른 프로젝트에도 시간이 잡혀 있다
  if (ev) return { tone: clash ? 'clash' : 'event', text: `${ev.time ? `${ev.time} ` : ''}${ev.label}${clash ? ', 같은 날 다른 일정과 겹쳐요' : ''}`, card: next || null };
  if (next) return { tone: next.due === day ? 'event' : 'work', text: `${next.short || next.title}, ${next.due === day ? '오늘까지' : `${fmtShort(next.due)}까지`}`, card: next };
  if (got) return { tone: 'work', text: `${got.short || got.title} (${nameOf(got.who)}에게서)`, card: got };
  if (always) return { tone: 'idle', text: `${always.short || always.title}, 상시`, card: always };
  return { tone: 'idle', text: '이날 잡힌 일이 없어요', card: null };
}
const stCol = (day) => col(day) + 2; // 첫 칸은 상시
function branch(id, p, mine, day, list, k, open) {
  const a = absenceOf(id), cards = mine.filter((c) => c.who === id), now = nowOf(id, p.id, day, list), task = work.find((x) => x.who === id && x.p === p.id)?.task || people[id].role;
  const picked = focus.people.includes(id) || cards.some(hit);
  const off = (focus.person && focus.person !== id && !cards.some((c) => c.cover?.to === focus.person)) || ((focus.people.length || focus.cards.length) && !picked);
  const sp = a ? span(a) : null, bandHTML = sp ? `<i class="st-band" data-kind="${isLong(a) ? 'long' : a.sudden ? 'sudden' : 'short'}" style="grid-column:${sp[0] + 2} / ${sp[1] + 3}" title="${esc(`${nameOf(id)} ${a.kind} ${period(a)}`)}"><small>${esc(a.kind)}</small></i>` : '';
  let body;
  if (open) { // 펼친 줄기: 열매마다 이름표를 달고, 겹치면 층을 나눈다
    const { placed, n } = pack(cards.filter((c) => c.due && col(c.due) >= 0).map((c) => ({ s: col(c.due), e: col(c.due), want: want(c.short || c.title, 16), c })));
    body = `<div class="st-track" style="--lanes:${n}"><i class="st-line"></i>${bandHTML}<span class="st-cell" style="grid-column:1">${cards.filter((c) => !c.due).map((c) => fruit(c, now.card === c)).join('')}</span>
      ${placed.map((it) => `<button class="st-chip" data-act="wcard" data-id="${it.c.id}"${hit(it.c) ? ' data-hit' : ''}${dim(it.c) ? ' data-dim' : ''} style="grid-column:${it.s + 2} / ${it.e + 3};grid-row:${it.lane + 1};view-transition-name:g-${it.c.id}" title="${esc(`${it.c.title}, ${coverText(it.c)}`)}"><i class="fruit-dot" data-state="${stateOf(it.c)}" aria-hidden="true"></i><span>${esc(it.c.short || it.c.title)}</span></button>`).join('')}</div>`;
  } else {
    const byDay = {};
    for (const c of cards.filter((c) => !c.due || col(c.due) >= 0)) (byDay[c.due ? stCol(c.due) : 1] ||= []).push(c);
    body = `<div class="st-track"><i class="st-line"></i>${bandHTML}${Object.entries(byDay).map(([g, cs]) => `<span class="st-cell" style="grid-column:${g}">${cs.map((c) => fruit(c, now.card === c)).join('')}</span>`).join('')}</div>`;
  }
  return `<div class="st-row st-branch" data-person="${id}"${off ? ' data-dim' : ''}${picked ? ' data-hit' : ''}${a ? ' data-away' : ''} style="--k:${k}">
    <button class="st-who" data-act="open-person" data-id="${id}" aria-label="${esc(`${nameOf(id)}, ${task}${sp ? `, ${a.kind}` : ''}`)}">${avatar(id)}<b>${esc(people[id].name)}${sp ? `<em class="st-chg" data-kind="${isLong(a) ? 'long' : a.sudden ? 'sudden' : 'short'}">${esc(a.kind)}</em>` : ''}</b><small>${esc(task)}</small></button>
    <div class="st-now" data-tone="${now.tone}"><i class="st-pulse" aria-hidden="true"></i><span>${nb(now.text)}</span></div>${body}</div>`;
}
// 접어 둔 사람들의 한 줄: 얼굴 몇과 사람 수, 그 사람들의 열매를 한 선에 모아 단다. 누르면 그 프로젝트가 사람별로 펼쳐진다.
// 한 칸에 열매가 많으면 넷까지만 달고 나머지는 수로 적는다 (칸 밖으로 넘치지 않게).
function restRow(ids, p, mine, k) {
  const cards = mine.filter((c) => ids.includes(c.who)), byCol = {}, MAX = 4;
  for (const c of cards.filter((x) => !x.due || col(x.due) >= 0)) (byCol[c.due ? stCol(c.due) : 1] ||= []).push(c); // 보는 기간 밖의 카드는 줄기 머리의 '기간 밖'이 알린다
  const order = { gap: 0, check: 1 }, sorted = (cs) => [...cs].sort((a, b) => (order[stateOf(a)] ?? 2) - (order[stateOf(b)] ?? 2));
  const gaps = cards.filter((c) => stateOf(c) === 'gap').length;
  return `<div class="st-row st-branch st-rest" style="--k:${k}">
    <button class="st-who st-rest-who" data-act="see-project" data-id="${p.id}" aria-label="${esc(`${p.name}의 나머지 ${ids.length}명 펼치기`)}" title="사람별로 펼치기"><span class="st-stack" aria-hidden="true">${ids.slice(0, 3).map((id) => avatar(id, 20)).join('')}</span><b>그 밖의 ${ids.length}명</b></button>
    <div class="st-now" data-tone="idle"><span>카드 ${cards.length}장${gaps ? `, 빈자리 ${gaps}장` : ''}</span></div>
    <div class="st-track"><i class="st-line"></i>${Object.entries(byCol).map(([g, cs]) => { const s = sorted(cs); return `<span class="st-cell" style="grid-column:${g}">${s.slice(0, MAX).map((c) => fruit(c, false)).join('')}${s.length > MAX ? `<small class="st-more">+${s.length - MAX}</small>` : ''}</span>`; }).join('')}</div></div>`;
}
function stemsHTML(list, day, today) {
  const di = col(day), groups = projects.filter((p) => list.some((c) => c.p === p.id));
  let k = 0;
  const rows = groups.map((p, gi) => {
    const mine = list.filter((c) => c.p === p.id), ids = [...org.members, ...org.partners].filter((id) => mine.some((c) => c.who === id));
    const gaps = mine.filter((c) => stateOf(c) === 'gap').length, key = p.events.find((e) => e.key), on = focus.project === p.id, shut = focus.project && !on, byDay = {};
    // 요약에서 가지로 남는 사람: 보는 열이틀 안에 자리를 비우거나 떠나는 사람, 답이 가리킨 사람, 밝혀 둔 사람
    const keep = (id) => !fold || on || !!(absenceOf(id) && span(absenceOf(id))) || focus.person === id || focus.people.includes(id) || mine.some((c) => c.who === id && hit(c));
    const shown = ids.filter(keep), rest = ids.filter((id) => !keep(id));
    // 이 프로젝트의 카드가 어떤 상태로 섞여 있는지: 이어짐, 확인 필요, 빈자리의 장 수만큼 길이를 나눈 막대
    const cnt = { ok: 0, check: 0, gap: 0 }; for (const c of mine) cnt[stateOf(c)]++;
    const mixText = Object.entries(STATE).map(([s0, v]) => `${v} ${cnt[s0]}장`).join(', ');
    const mix = `<span class="st-mix" role="img" aria-label="${esc(mixText)}" title="${esc(mixText)}">${Object.keys(STATE).filter((s0) => cnt[s0]).map((s0) => `<i data-state="${s0}" style="flex-grow:${cnt[s0]}"></i>`).join('')}</span>`;
    for (const e of p.events) (byDay[e.day] ||= []).push(e);
    const outside = mine.filter((c) => c.due && col(c.due) < 0).sort((a,b) => a.due.localeCompare(b.due));
    const nextOutside = outside.find((c) => c.due > DAYS.at(-1)) || outside.at(-1);
    const hitDay = (d) => ids.some((id) => covers(absenceOf(id), d));
    return `<section class="st-group" data-p="${p.id}" data-c="${gi % 4}"${on ? ' data-open' : ''}${shut ? ' data-shut' : ''} aria-label="${esc(p.name)}">
      <div class="st-row st-trunk" style="--k:${k++}">
        <button class="st-proj" data-act="see-project" data-id="${p.id}" aria-pressed="${on}" title="${on ? '모든 줄기 보기' : `${p.name}, 이 줄기만 크게 보기`}"><b>${esc(fold && !on ? p.short || p.name : p.name)}</b><small>${p.progress != null ? `진척 ${Math.round(p.progress * 100)}%, ` : ''}카드 ${mine.length}장</small></button>
        <div class="st-now st-key">${mix}${nextOutside ? `<button class="link xs" data-act="see-day" data-day="${nextOutside.due}" title="${esc(fmtShort(nextOutside.due) + ' ' + nextOutside.title)}">기간 밖 ${outside.length}장</button>` : ''}${gaps ? `<span class="st-risk">빈자리 ${gaps}장</span>` : ''}${key ? `<span>${icon('flag')}${fmtShort(key.day)} ${esc(key.label)}</span>` : ''}</div>
        <div class="st-track"><i class="st-stem"></i><i class="st-cap" aria-hidden="true"></i>${(() => { let prev = -9, low = false; return Object.values(byDay).sort((a, b) => a[0].day.localeCompare(b[0].day)).map((evs) => { const c = col(evs[0].day); low = c - prev <= 2 ? !low : false; prev = c;
          return mark(p, evs, hitDay(evs[0].day), `grid-column:${stCol(evs[0].day)}`, { low, end: c >= DAYS.length - 2 }); }).join(''); })()}</div>
      </div>
      ${shut ? '' : shown.map((id) => branch(id, p, mine, day, list, k++, on)).join('')}${shut || !rest.length ? '' : restRow(rest, p, mine, k++)}</section>`;
  }).join('');
  // 날짜의 ! 표: 정할 것이 걸린 날 (brief.js 의 dayMarks). 가장 가까운 날 하나만 천천히 깜빡인다. 보는 날에 걸린 것은 줄기 위에 글로 적는다.
  const marks = dayMarks(DAYS), next = DAYS.find((d) => d >= today && marks[d].level === 'alert') || '', seen = marks[day]?.why || [];
  const whyLine = seen.length ? `<p class="day-why" role="status"${marks[day].level === 'alert' ? ' data-tone="alert"' : ''}><b>${fmtDay(day)}</b>${seen.map((w) => `<span data-tone="${w.tone}">${esc(w.text)}</span>`).join('')}</p>` : '';
  // 오늘 칸의 띠와 주가 바뀌는 자리의 선: 가로가 날짜라는 것과 지금이 어디인지를 한눈에 읽게 한다
  const guides = `<i class="st-nowband" aria-hidden="true"></i>${DAYS.map((d, i) => (i && date(d).getDay() === 1 ? `<i class="st-week" style="--c:${i}" aria-hidden="true"></i>` : '')).join('')}`;
  return `${whyLine}<div class="stems-scroll"><div class="stems" id="stems"${isFresh() ? ' data-fresh' : ''}${fold && !focus.project ? ' data-fold' : ''} style="--i:${di}" role="group" aria-label="프로젝트 줄기">
    <div class="st-row st-days"><div class="st-legend">${legendHTML()}</div><div class="st-now st-nowhead"><b>${fmtDay(day)}</b><small>${day === today ? '오늘 하는 일' : '이날 하는 일'}</small></div>
      <div class="st-track"><span class="st-always">상시</span>${DAYS.map((d, i) => { const x = date(d), m = marks[d], alert = m.level === 'alert', why = m.why.map((w) => w.text).join('. ');
        return `<button class="cal-day st-day" data-act="see-day" data-day="${d}"${d === today ? ' data-today' : ''}${d === day ? ' aria-current="date"' : ''}${x.getDay() === 1 ? ' data-week' : ''}${m.level ? ` data-mark="${m.level}"` : ''}${d === next ? ' data-next' : ''} style="grid-column:${i + 2}"${why ? ` title="${esc(why)}"` : ''} aria-label="${fmtDay(d)}${d === today ? ', 오늘' : ''}로 옮기기${alert ? `. 정할 것이 걸린 날: ${esc(why)}` : ''}">${alert ? '<i class="day-mark" aria-hidden="true">!</i>' : ''}<small>${i === 0 || x.getDate() === 1 ? `${x.getMonth() + 1}월` : DOW[x.getDay()]}</small><b>${x.getDate()}</b></button>`; }).join('')}</div></div>
    ${guides}${rows}<i class="st-nowline" id="st-nowline" aria-hidden="true"><i class="amb"></i></i></div></div>`;
}
// 표시 읽는 법은 넷뿐이다: 이어짐, 확인 필요, 빈자리, 그리고 부재(줄기에서도 그래프에서도 빗금).
// 화면을 내리지 않아도 보이게 줄기에서는 날짜 줄의 왼쪽 빈칸에, 그래프에서는 그래프 안의 왼쪽 위에 둔다.
export const legendHTML = () => `<ul class="legend" aria-label="표시 읽는 법">${Object.entries(STATE).map(([s0, v]) => `<li><i class="fruit-dot" data-state="${s0}"></i>${v}</li>`).join('')}<li><i class="lg-band"></i>부재</li></ul>`;

export function homeView() {
  const today = clock().day, day = viewDay(), mine = visibleAbsences().find((x) => x.owner === state.persona), list = allCards();
  windowAt(day);
  const p = mine && progress(live(mine.id)), wait = waitingForPm();
  const cta = mine && state.clock === 'pre' ? `<button class="btn" data-variant="primary" data-size="lg" data-act="make-on">${p.at === 0 ? '업무 카드 만들기' : p.finished ? '내 카드 보기' : '업무 카드 이어서 만들기'}${icon('arrow-right')}</button>`
    : wait ? `<button class="btn" data-variant="primary" data-size="lg" data-act="go" data-view="status">승인할 카드 ${wait}장${icon('arrow-right')}</button>` : '';
  const seeing = [focus.person && nameOf(focus.person), focus.project && projects.find((x) => x.id === focus.project)?.name, focus.risk && '빈자리 카드'].filter(Boolean);
  // 보는 날은 줄기의 날짜 줄이 알린다. 여기에는 하루씩 옮기는 단추와 오늘로만 둔다. 그래프는 날짜를 따라 읽는 것이 아니라서 단추를 두지 않는다.
  const nav = pane === 'graph' ? '' : `<div class="daynav" role="group" aria-label="보는 날, ${fmtDay(day)}"><input class="input" type="date" data-change="timeline-day" aria-label="보는 날짜" value="${day}">${day !== today ? `<button class="link" data-act="see-day" data-day="${today}">오늘로</button>` : ''}<button class="icon-btn" data-act="day-step" data-d="-1" aria-label="하루 앞으로" title="하루 앞으로">${icon('chevron-left')}</button><button class="icon-btn" data-act="day-step" data-d="1" aria-label="하루 뒤로" title="하루 뒤로">${icon('chevron-right')}</button></div>`;
  // 사람을 모두 펼치거나 요약으로 접는 단추. 프로젝트 하나를 크게 보고 있을 때와 그래프에서는 두지 않는다
  const folder = pane === 'graph' || focus.project ? '' : `<button class="btn" data-size="sm" data-variant="ghost" data-act="fold" aria-pressed="${!fold}" title="${fold ? '모든 사람을 가지로 펼쳐요' : '변동이 걸린 사람만 남기고 접어요'}">${icon(fold ? 'chevrons-up-down' : 'chevrons-down-up')}${fold ? '사람 모두 펼치기' : '요약으로 접기'}</button>`;
  return `<header class="page-head home-head"><div><h1 class="h-lg">콕핏</h1><p class="muted">프로젝트마다 누가 무슨 일을 하고, 어디가 비었는지 봐요</p></div>
    ${askBar()}
    <div class="page-actions">${nav}${folder}
      <div class="seg" role="group" aria-label="보는 방식" style="--i:${pane === 'stems' ? 0 : 1};--n:2"><button aria-pressed="${pane === 'stems'}" data-act="pane" data-pane="stems">${icon('git-branch')}줄기</button><button aria-pressed="${pane === 'graph'}" data-act="pane" data-pane="graph">${icon('waypoints')}그래프</button></div>${cta}</div></header>
  ${answerHTML()}

  ${seeing.length ? `<p class="seeing">${icon('scan-eye')}<span>밝혀 둔 것: <b>${esc(seeing.join(', '))}</b></span><button class="link" data-act="see-clear">모두 보기</button></p>` : ''}
  ${pane === 'graph' ? graphHTML(list, day, legendHTML()) : stemsHTML(list, day, today)}`;
}

// 인력 변동의 이름표: 무슨 변동인지, 짧은지 긴지, 준비 없이 생겼는지
const altName = (id, c) => (c?.long ? planLabel(c.alts.find((a) => a.id === id)) : OBJECTIVES.find((o) => o.id === id)?.name || '');

export function statusView() {
  // 손을 써야 하는 줄이 먼저 온다: 멈춰 있는 변동, 준비가 늦은 변동, 나머지 (같은 순위 안에서는 원래 순서)
  const rank = (a) => { const d0 = delay(a, live(a.id), clock().day); return d0?.stalled ? 0 : d0 ? 1 : 2; };
  const list = [...visibleAbsences()].sort((a, b) => rank(a) - rank(b));
  let lead = true; // 주된 단추는 화면에 하나: 맨 위의 정할 변동에만 둔다
  return `<header class="page-head"><div><h1 class="h-lg">인수인계 준비 현황 ${info('delay')}</h1></div></header>
  <table class="tbl stack"><thead><tr><th>누구</th><th>변동</th><th>어디까지 넘겼나</th><th>대안</th><th>누가 받나</th><th></th></tr></thead><tbody>${list.map((a) => {
    const l = live(a.id), d0 = delay(a, l, clock().day), mine = a.owner === state.persona, cmp = l.collected && !l.confirmed ? compared(a.id) : null;
    const hs = Object.values(l.handoff), to = [...new Set(hs.map((h) => h.to))];
    const bad = hs.filter((h) => ['declined', 'rejected'].includes(h.state)).length, wait = hs.filter((h) => h.state === 'accepted').length, ask = hs.filter((h) => h.state === 'requested').length;
    const alt = l.confirmed ? `<span>${esc(l.confirmed.long ? l.confirmed.name : l.confirmed.custom ? '직접 옮긴 배치' : altName(l.confirmed.objective))}</span><span class="tbl-sub">확정함${l.confirmed.long ? `, ${fmtShort(l.confirmed.date)}에 자리 잡아요` : ''}</span>`
      : cmp ? `<span>추천 <b>${esc(altName(cmp.best, cmp))}</b></span><span class="tbl-sub">대안 ${cmp.alts.length}가지를 견줬어요</span>` : '<span class="faint">카드를 만든 뒤에 견줘요</span>';
    const sk = hasPlans(a) && l.collected ? skillFacts(l.cards) : null; // 장기 변동은 스킬이 어디까지 옮겨졌는지도 적는다
    return `<tr><td><button class="who-btn" data-act="open-person" data-id="${a.owner}">${who(a.owner)}</button></td><td data-l="변동"><span class="chg">${changeTag(a)}</span><span class="tbl-sub nw">${esc(period(a))}</span></td>
      <td data-l="어디까지"><span class="pipe-wrap">${pipeline(l)}</span>${sk?.total ? `<span class="tbl-sub"><span>스킬 ${sk.total}개 가운데 ${sk.done}개 옮김</span>${sk.exceptions ? badge(`예외 처리 ${sk.exceptions}개 남음`, 'warning') : ''}</span>` : ''}${d0 ? `<span class="tbl-sub">${badge(d0.stalled ? `${d0.idle}일째 그대로` : '준비가 늦어요', 'warning')}${d0.late ? `<span>출발 ${d0.left}일 전</span>` : ''}</span>` : ''}</td>
      <td data-l="대안">${alt}</td>
      <td data-l="누가 받나">${to.length ? `<span class="who-set">${to.map((id) => who(id)).join('')}</span><span class="tbl-sub">${bad ? badge(`거절 ${bad}장`, 'danger') : ''}${!mine && wait ? badge(`내 승인 대기 ${wait}장`, 'warning') : ''}${ask ? `<span>응답 대기 ${ask}장</span>` : ''}</span>` : badge('받을 사람 없음', d0 ? 'danger' : '')}</td>
      <td class="tbl-act">${!mine && d0 && !l.nudged ? `<button class="btn" data-size="sm" data-act="nudge" data-id="${a.id}">${icon('message-circle')}카드 확인 부탁하기</button>` : l.nudged && !mine ? `<span class="faint xs">부탁했어요</span>` : ''}
        ${cmp && !mine ? `<button class="btn" data-size="sm"${lead ? ((lead = false), ' data-variant="primary"') : ''} data-act="open-alts" data-id="${a.id}">대안 견주기</button>` : ''}
        <button class="btn" data-size="sm" data-variant="ghost" data-act="open-absence" data-id="${a.id}">열기${icon('chevron-right')}</button></td></tr>`;
  }).join('')}</tbody></table>`;
}

// 줄기 판은 창에 남은 높이만큼만 차지하고, 넘치면 판 안에서 내린다 (날짜 줄은 위에 붙어 있다). 쪽 전체를 내리지 않아도 네 프로젝트가 보인다.
function fitStems() {
  const box = document.querySelector('main[data-view="home"] .stems-scroll'); if (!box) return;
  const room = window.innerHeight - box.getBoundingClientRect().top - 24;
  box.style.maxHeight = room >= 280 ? `${Math.floor(room)}px` : ''; // 창이 아주 낮으면 판을 가두지 않고 쪽을 내리게 둔다
}
addEventListener('resize', () => fitStems());
// 보는 날이 바뀌면 세로선이 앞의 자리에서 새 자리로 미끄러져 간다. 그래프는 점을 끌 수 있게 손잡이를 단다.
let lastI = null;
export function afterRender() {
  graphAfter(); fitStems();
  const el = document.getElementById('stems'), line = document.getElementById('st-nowline'); if (!el || !line) { lastI = null; return; }
  const i = +el.style.getPropertyValue('--i');
  if (lastI != null && lastI !== i && !reduced()) { el.style.setProperty('--i', lastI); line.getBoundingClientRect(); line.dataset.move = ''; el.style.setProperty('--i', i); }
  lastI = i;
}

// 사람에게 올리거나 초점을 주면 같은 사람을 모든 줄기에서 함께 밝힌다
export function hover(target) {
  const main = document.querySelector('main[data-view="home"]'); if (!main) return;
  const id = target?.closest?.('.st-branch [data-person], .st-branch')?.dataset.person || '';
  if ((main.dataset.hi || '') === id) return;
  main.dataset.hi = id;
  for (const r of main.querySelectorAll('.st-branch')) r.toggleAttribute('data-on', !!id && r.dataset.person === id);
}

const openAbsence = (id, tab) => { act.absence(id); const l = live(id); act.go('prep', tab || (isOwner(id) ? STEP_TAB[progress(l).at] : l.collected ? 'route' : 'collect')); };
export const changes = { 'timeline-day'(el) { if (!validDay(el.value)) return; setFocus({ ...focus, day: el.value }); act.refresh(); } };
export const actions = {
  pane(el) { pane = el.dataset.pane === 'graph' ? 'graph' : 'stems'; act.shift(); }, // 열매가 점으로, 점이 열매로 옮겨 간다
  fold() { fold = !fold; act.tab(state.tab); }, // 사람을 모두 펼치거나 요약으로 접는다
  // 보는 날, 프로젝트, 빈자리: 콕핏이 밝히는 것을 바꾼다
  'see-day'(el) { setFocus({ ...focus, day: el.dataset.day === clock().day ? '' : el.dataset.day }); act.refresh(); },
  'day-step'(el) { const dir = Number(el.dataset.d) < 0 ? -1 : 1; let day = plusDay(viewDay(), dir); while (weekend(day)) day = plusDay(day, dir); setFocus({ ...focus, day: day === clock().day ? '' : day }); act.refresh(); },
  'see-project'(el) { setFocus({ day: focus.day, project: focus.project === el.dataset.id ? '' : el.dataset.id }); act.tab(state.tab); },
  'see-risk'() { setFocus({ day: focus.day, risk: !focus.risk }); act.refresh(); },
  'see-clear'() { clearAnswer(); setFocus({ day: focus.day }); act.tab(state.tab); },
  prep() { const mine = visibleAbsences().find((x) => x.owner === state.persona); if (mine) act.absence(mine.id); act.go('prep', STEP_TAB[progress(live()).at]); },
  'open-absence'(el) { if (visibleAbsences().some((a) => a.id === el.dataset.id)) openAbsence(el.dataset.id); },
  'open-alts'(el) { if (visibleAbsences().some((a) => a.id === el.dataset.id)) { setRouteSub('plans'); openAbsence(el.dataset.id, 'route'); } }, // 그 변동의 대안 비교(받을 사람 걸음)로 바로 간다
  'open-handed'(el) { if (!visibleAbsences().some((a) => a.id === el.dataset.id)) return; openAbsence(el.dataset.id, 'route'); act.panel({ type: 'card', id: el.dataset.card }); },
  nudge(el) { act.nudge(el.dataset.id); toast(`${nameOf(ab(el.dataset.id).owner)}에게 카드를 확인해 달라고 부탁했어요`); },
};
