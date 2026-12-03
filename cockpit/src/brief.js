// 먼저 알아야 할 것. 로그인 뒤의 첫 화면과 콕핏의 달력이 같은 값을 쓴다.
// 모두 카드, 일정, 인력 변동에서 센 값이다. 중요도를 점수로 만들지 않고, 정해 둔 순서로만 놓는다.
import { projects, work, calendar, absences, people } from './data.js';
import { state, live, clock, visibleAbsences, waitingForPm, compared, act, openQuestions } from './store.js';
import { addBiz, bizDays, delay, progress, nameOf, fmtDay, fmtShort, isLong } from './engine.js';
import { hasPlans, skillFacts } from './staffing.js';
import { setFocus } from './focus.js';
import { allCards, openAsks, setRisky } from './views/cards.js';
import { setRouteSub } from './views/routing.js';
import { openDeck } from './views/filldeck.js';

const DOW = (iso) => new Date(`${iso}T00:00:00`).getDay();
const onProject = (id, p) => work.some((w) => w.p === p && w.who === id);
const short = (p) => projects.find((x) => x.id === p)?.short || '';
const names = (ids) => ids.map((id) => people[id]?.name || id).join(', ');
// 돌아오지 않는 변동은 마지막 근무일이, 돌아오는 변동은 자리를 비우는 첫날이 그 변동의 날이다
export const changeDay = (a) => (isLong(a) ? a.lastDay || a.start : a.start);
const planName = (a) => { const c = compared(a.id), b = c.alts.find((x) => x.id === c.best); return c.long ? `${b.tag} ${b.name}`.trim() : b.name; };

// 보는 기간: 오늘부터 이번 주 금요일까지. 목요일이나 금요일이면 다음 주 금요일까지 본다 (남은 날이 하루 이틀이면 볼 것이 없다).
export function span(today = clock().day) {
  const d = DOW(today), left = d >= 1 && d <= 5 ? 5 - d : 0, far = left <= 1;
  return { from: today, to: addBiz(today, left + (far ? 5 : 0)), label: far ? '다음 주까지' : '이번 주' };
}

// 날마다의 표시. 달력의 날짜 옆에 놓는다.
//   level 'alert' 는 정할 것이 걸린 날(! 표), 'key' 는 프로젝트의 핵심 일정이 있는 날이다.
//   ! 표는 셋뿐이다: 받을 사람을 확정하지 않은 변동이 시작되는 날, 그런 사람 없이 치르는 핵심 일정, 한 사람이 같은 때 두 곳에 필요한 날.
//   PM이 정하면 사라진다. 받을 사람이 없는 카드는 그날의 빨간 열매가 이미 알리므로 여기서 다시 세지 않는다.
//   까닭(why)은 그날을 고르거나 올렸을 때 글로 보여 준다.
export function dayMarks(days) {
  const out = Object.fromEntries(days.map((d) => [d, { level: '', why: [] }])), put = (day, tone, text) => { const x = out[day]; if (!x) return; x.why.push({ tone, text }); if (tone !== 'info') x.level = 'alert'; else if (!x.level) x.level = 'key'; };
  for (const p of projects) for (const e of p.events) {
    const gone = absences.filter((a) => a.start <= e.day && e.day <= a.end && onProject(a.owner, p.id) && !live(a.id)?.confirmed); // 넘길 곳을 확정한 변동은 대비가 된 것으로 본다
    if (e.key) put(e.day, gone.length ? 'danger' : 'info', `${p.short} ${e.label}${gone.length ? `, ${gone.map((a) => `${people[a.owner].name}(${a.kind})`).join(', ')} 없이` : ''}`);
  }
  const by = {};
  for (const e of calendar) if (e.time && out[e.day]) (by[`${e.who}|${e.day}|${e.time}`] ||= []).push(e);
  for (const [k, v] of Object.entries(by)) if (v.length > 1) { const [id, day] = k.split('|'); put(day, 'danger', `${people[id]?.name || id} 님이 ${v[0].time}에 두 곳에 필요해요 (${v.map((e) => `${short(e.p)} ${e.label}`).join(', ')})`); }
  for (const a of absences) {
    const l = live(a.id), set = !!l?.confirmed;
    put(changeDay(a), set ? 'info' : 'warn', `${people[a.owner].name} ${isLong(a) ? `마지막 근무일 (${a.kind})` : `${a.kind} 시작`}${set ? '' : ', 받을 사람 확정 전'}`);
  }
  return out;
}

// 먼저 볼 것의 목록. 순서: 급하게 정할 변동, 겹친 일정, 핵심 일정에 걸린 부재, 승인, 받을 사람이 없는 카드, 그리고 내 일.
// 항목마다 go 가 있다: 누르면 그 일을 하는 화면으로 간다 (follow 가 옮긴다).
export function weekBrief(me = state.persona) {
  const today = clock().day, w = span(today), within = (d) => !!d && d >= w.from && d <= w.to, list = allCards(), items = [];
  const pm = absences.some((a) => a.pm === me), mine = absences.find((a) => a.owner === me);
  if (pm) {
    for (const a of visibleAbsences().filter((x) => x.owner !== me)) {
      const l = live(a.id), day = changeDay(a), left = bizDays(today, a.start), soon = left <= 2;
      if (l.confirmed || !(within(day) || within(a.start))) continue;
      const sk = hasPlans(a) && l.collected ? skillFacts(l.cards) : null;
      items.push({ id: `change:${a.id}`, kind: 'change', tone: a.sudden || soon ? 'danger' : 'warn', who: [a.owner], day,
        title: `${nameOf(a.owner)} ${a.kind}, ${isLong(a) ? `${fmtShort(day)}까지 근무` : `${fmtShort(a.start)}부터`}`,
        sub: l.collected ? `넘어갈 카드 ${l.cards.length}장. 추천은 ${planName(a)}${sk?.exceptions ? `. 남은 예외 처리 스킬 ${sk.exceptions}개` : ''}` : '아직 업무 카드를 만들지 않았어요',
        go: l.collected ? { view: 'prep', tab: 'route', sub: 'plans', absence: a.id, label: '대안 견주기' } : { view: 'status', label: '현황 보기' } });
    }
    const by = {};
    for (const e of calendar) if (e.time && within(e.day)) (by[`${e.who}|${e.day}|${e.time}`] ||= []).push(e);
    for (const [k, v] of Object.entries(by)) if (v.length > 1) { const [id, day] = k.split('|');
      items.push({ id: `clash:${k}`, kind: 'clash', tone: 'danger', who: [id], day, title: `${fmtDay(day)}, ${nameOf(id)}이 두 곳에 필요해요`, sub: v.map((e) => `${short(e.p)} ${e.label} ${e.time}`).join(', '), go: { view: 'home', day, label: '그날 보기' } }); }
    for (const p of projects) for (const e of p.events.filter((x) => x.key && within(x.day))) {
      const gone = absences.filter((a) => a.start <= e.day && e.day <= a.end && onProject(a.owner, p.id));
      if (gone.length) items.push({ id: `key:${p.id}:${e.day}`, kind: 'key', tone: 'warn', who: gone.map((a) => a.owner), day: e.day, p: p.id,
        title: `${fmtDay(e.day)} ${p.short} ${e.label}`, sub: `${gone.map((a) => `${people[a.owner].name}(${a.kind})`).join(', ')} 없이 치러요`, go: { view: 'home', day: e.day, project: p.id, label: '그날 보기' } });
    }
    const wait = waitingForPm();
    if (wait) items.push({ id: 'approve', kind: 'approve', tone: 'warn', who: [], title: `내 승인을 기다리는 카드 ${wait}장`, sub: '받은 사람이 수락했어요', go: { view: 'status', label: '승인하러 가기' } });
    const gaps = list.filter((c) => !c.cover && within(c.due)).sort((a, b) => a.due.localeCompare(b.due));
    if (gaps.length) items.push({ id: 'gaps', kind: 'gap', tone: 'danger', who: [...new Set(gaps.map((c) => c.who))].slice(0, 3), day: gaps[0].due,
      title: `받을 사람이 없는 카드 ${gaps.length}장`, sub: `가장 가까운 기한은 ${fmtDay(gaps[0].due)}, ${gaps[0].short || gaps[0].title} (${names([gaps[0].who])})`, go: { view: 'cards', risk: true, fill: true, label: '빈자리 채우기' } });
  }
  if (mine) {
    const l = live(mine.id), p = progress(l), late = delay(mine, l, today), open = l.collected && !l.confirmed ? openQuestions(mine.id).length : 0, left = Math.max(0, bizDays(today, mine.start));
    items.push({ id: `mine:${mine.id}`, kind: 'mine', tone: late ? 'danger' : 'info', who: [me], day: changeDay(mine),
      title: `${mine.kind}까지 평일 ${left}일, ${isLong(mine) ? `${fmtShort(changeDay(mine))}까지 근무` : `${fmtShort(mine.start)}부터`}`,
      sub: p.finished ? '넘길 준비를 마쳤어요' : !l.collected ? '넘길 업무 카드를 아직 만들지 않았어요' : open ? `답할 질문이 ${open}개 남았어요` : l.confirmed ? '받는 사람의 답을 기다리고 있어요' : '어떻게 넘길지는 PM이 정해요',
      go: p.finished || (l.collected && !open) ? { view: 'cards', label: '업무 카드 보기' } : { view: 'prep', tab: l.collected ? 'interview' : 'collect', absence: mine.id, label: l.collected ? '질문 이어서 하기' : '업무 카드 만들기' } });
  }
  const got = list.filter((c) => c.full && c.cover?.to === me), asked = got.filter((c) => c.cover.state === 'requested');
  if (got.length) items.push({ id: 'got', kind: 'got', tone: asked.length ? 'warn' : 'info', who: [...new Set(got.map((c) => c.who))], title: `넘겨받는 카드 ${got.length}장`, sub: asked.length ? `${asked.length}장이 내 답을 기다려요` : got[0].cover.soft ? '아직 확정 전이에요 (추천)' : `${nameOf(got[0].who)}에게서 받아요`, go: { view: 'mine', label: '카드 보기' } });
  const asks = openAsks(list).filter((r) => r.to === me);
  if (asks.length) items.push({ id: 'asks', kind: 'ask', tone: 'warn', who: [...new Set(asks.map((r) => r.from))], title: `채워 달라는 요청 ${asks.length}건`, sub: `${asks[0].c.title}${asks.length > 1 ? ' 외' : ''}`, go: { view: 'mine', label: '요청 보기' } });
  const rank = { danger: 0, warn: 1, info: 2 };
  items.sort((a, b) => rank[a.tone] - rank[b.tone] || String(a.day || '9').localeCompare(String(b.day || '9')));
  return { me, name: people[me]?.name || '', pm, span: w, items, urgent: items.filter((x) => x.tone === 'danger').length };
}

// 항목의 go 를 따라 그 화면으로 간다. 첫 화면에서 눌렀으면 먼저 안으로 들어간다.
export function follow(go) {
  if (!go) return;
  if (!state.welcomed) act.enter();
  if (go.absence) act.absence(go.absence);
  if (go.day || go.project) setFocus({ day: go.day && go.day !== clock().day ? go.day : '', project: go.project || '' });
  if (go.risk) setRisky(true); // 업무 카드에서 받을 사람이 없는 카드만 본다
  if (go.tab === 'route') setRouteSub(go.sub || 'cards'); // 대안 견주기는 받을 사람 걸음으로 바로 간다
  act.go(go.view, go.tab);
  if (go.fill && openDeck()) act.refresh(); // 받을 사람이 없는 카드는 한 장씩 넘기며 정하는 더미로 바로 연다
}
