// 보고서: PM이 손으로 쓰던 문서를 업무 카드, 일정, 부재에서 조립한다. 지어내지 않고, 문장마다 어디서 왔는지 붙인다.
//   주간 보고서: 프로젝트마다 진척, 다음 주 일정, 자리를 비우는 사람과 받는 쪽, 그리고 PM이 정할 일.
//   인수인계 문서: 한 사람의 업무 카드를 한 장의 문서로 묶는다. 인쇄하거나 복사해서 쓴다.
import { projects, work, absences, calendar } from '../data.js';
import { live, plan, act, clock, visibleAbsences, waitingForPm, onSeat, compared } from '../store.js';
import { nameOf, fmtDay, fmtShort, sixW, pp } from '../engine.js';
import { esc, icon, ptag, avatar, info, toast } from '../ui.js';
import { allCards, cardFacts, spareFacts } from './cards.js';
import { skillFacts, hasPlans } from '../staffing.js';

let mode = 'weekly', picked = null;
export const setDoc = (v) => { mode = v === 'handover' ? 'handover' : 'weekly'; };
onSeat(() => { picked = null; });
const WEEK = ['2026-11-30', '2026-12-04']; // 다음 주 (오늘은 11월 27일 금요일)
const SRC = { board: '보드', cal: '캘린더', card: '업무 카드', abs: '부재 일정' };
const tags = (s) => s.map((x) => `<span class="rsrc">${SRC[x]}</span>`).join('');
const iga = (id) => `${nameOf(id)}${pp(nameOf(id), '이/가')}`;

// 인력 현황: 프로젝트마다 인력 변동과 그 대응이 어디까지 왔는지. 돌아오지 않는 변동(이동, 퇴사)이 있을 때만 쓴다.
// 줄마다 변동의 대안, 옮긴 스킬의 수, 다른 프로젝트 사람이 돕고 있는지를 그대로 옮긴다. 변동이 없는 프로젝트는 없다고 적는다.
export function staffing() {
  if (!absences.some((a) => a.term === 'long')) return [];
  const day = clock().day, on = (id, p) => work.some((w) => w.p === p.id && w.who === id), short = (id) => projects.find((x) => x.id === id)?.short || '';
  const helps = absences.flatMap((a) => { const d = live(a.id).confirmed; return d?.reviewer ? [{ who: d.reviewer, a }] : []; });
  return projects.filter((p) => p.events.length).map((p) => {
    const lines = [], add = (t, warn = false) => lines.push({ t, s: ['abs', 'card'], warn });
    for (const a of absences.filter((x) => x.term === 'long' && on(x.owner, p))) {
      const l = live(a.id), d = l.confirmed, s = skillFacts(l.collected ? l.cards : a.templates), last = a.lastDay || a.start;
      add(day > last ? `${iga(a.owner)} ${fmtShort(last)}까지 일하고 ${a.kind}했어요` : `${iga(a.owner)} ${fmtShort(last)}까지 일하고 ${a.kind}해요`);
      if (d?.long) add(`${d.name}${pp(d.name, '을/를')} 실행하고 있어요. ${(d.who || []).map((id) => nameOf(id)).join(', ')}${pp(nameOf((d.who || []).at(-1) || ''), '이/가')} 받고, 자리 잡는 날은 ${fmtDay(d.date)}이에요`);
      else if (l.collected && hasPlans(a)) { const c = compared(a.id), b = c.alts.find((x) => x.id === c.best); add(`대응할 대안을 아직 정하지 않았어요. 추천은 ${`${b.tag} ${b.name}`.trim()}${pp(b.name, '이에요/예요')}`, true); }
      else add('넘길 업무 카드를 아직 만들지 않았어요', true);
      if (s.total) add(`스킬은 ${s.total}개 가운데 ${s.done}개를 옮겼어요 (${s.pct}%)${s.exceptions ? `. 남은 예외 처리 스킬이 ${s.exceptions}개예요` : s.open.length ? `. ${s.open.length}개가 남았어요` : ''}`, s.open.length > 0);
    }
    const brief = absences.filter((x) => x.term !== 'long' && on(x.owner, p) && x.end >= day);
    if (brief.length) add(`돌아오는 변동은 ${brief.length}건이에요 (${brief.map((a) => `${nameOf(a.owner)} ${a.kind}`).join(', ')})`);
    for (const h of helps.filter((x) => on(x.who, p) && !on(x.a.owner, p))) add(`${iga(h.who)} ${short(work.find((w) => w.who === h.a.owner)?.p)}의 인수인계를 주 1회 리뷰로 도와요. 이 프로젝트의 일정은 그대로예요`);
    if (!lines.length) add('인력 변동이 없어요');
    return { p, lines };
  });
}

// 주간 보고서의 내용. 화면과 복사할 글이 같은 내용에서 나온다.
export function weekly() {
  const list = allCards(), facts = cardFacts(list), s = spareFacts(), away = absences.filter((a) => a.start <= WEEK[1] && a.end >= WEEK[0]);
  const by = {};
  for (const e of calendar) if (e.time && e.day >= WEEK[0] && e.day <= WEEK[1]) (by[`${e.who}|${e.day}`] ||= []).push(e);
  const clash = Object.entries(by).filter(([, v]) => v.length > 1).map(([k, v]) => ({ id: k.split('|')[0], day: k.split('|')[1], events: v }));
  const sections = projects.filter((p) => p.events.length).map((p) => {
    const ev = p.events.filter((e) => e.day >= WEEK[0] && e.day <= WEEK[1]), mine = list.filter((c) => c.p === p.id);
    const lines = [{ t: `진척은 ${Math.round(p.progress * 100)}%예요. 보드에는 ‘${p.left}’${pp(p.left, '으로/로')} 적혀 있어요`, s: ['board'] },
      { t: ev.length ? `다음 주 일정은 ${ev.map((e) => `${fmtDay(e.day)}${e.time ? ` ${e.time}` : ''} ${e.label}`).join(', ')}${pp(ev.at(-1).label, '이에요/예요')}` : '다음 주에 잡힌 일정은 없어요', s: ['cal'] }];
    for (const a of away.filter((x) => work.some((w) => w.p === p.id && w.who === x.owner))) {
      const cs = mine.filter((c) => c.who === a.owner), ok = cs.filter((c) => c.cover).length, soft = cs.some((c) => c.cover?.soft);
      const tail = !ok ? `${cs.length}장은 받는 쪽이 아직 없어요` : ok < cs.length ? `${cs.length}장 가운데 ${ok}장만 받는 쪽이 있어요` : soft ? `${cs.length}장 모두 받는 쪽이 잡혀 있어요 (추천, 확정 전)` : `${cs.length}장 모두 받는 쪽이 정해졌어요`;
      lines.push({ t: `${iga(a.owner)} ${a.term === 'long' ? `${fmtShort(a.start)}부터 자리에 없어요` : `${fmtShort(a.start)}부터 ${fmtShort(a.end)}까지 자리를 비워요`} (${a.kind}). 이 프로젝트의 업무 카드 ${tail}`, s: ['abs', 'card'], warn: ok < cs.length });
    }
    for (const c of clash.filter((x) => x.events.some((e) => e.p === p.id))) lines.push({ t: `${fmtDay(c.day)}에 ${iga(c.id)} 두 곳에 필요해요 (${c.events.map((e) => `${e.label} ${e.time}`).join(', ')})`, s: ['cal'], warn: true });
    const solo = mine.filter((c) => !c.full && !c.cover);
    if (solo.length) lines.push({ t: `받을 사람이 없는 업무는 ${solo.map((c) => `‘${c.title}’(${nameOf(c.who)})`).join(', ')}${pp(nameOf(solo.at(-1).who), '이에요/예요')}`, s: ['card'], warn: true });
    return { p, lines };
  });
  const wait = waitingForPm(), soft = list.filter((c) => c.cover?.soft).length, todo = [
    facts.none.length && { t: `받을 사람이 없는 업무 카드 ${facts.none.length}장의 받는 쪽 정하기`, s: ['card'] },
    soft && { t: `추천한 받는 쪽 ${soft}장 확정하기`, s: ['card'] },
    ...clash.map((c) => ({ t: `${fmtDay(c.day)} ${nameOf(c.id)}의 겹친 일정 풀기`, s: ['cal'] })),
    wait && { t: `받은 사람이 수락한 카드 ${wait}장 승인하기`, s: ['card'] },
  ].filter(Boolean);
  const head = `다음 주에는 프로젝트 일정이 ${sections.reduce((n, x) => n + x.p.events.filter((e) => e.day >= WEEK[0] && e.day <= WEEK[1]).length, 0)}건 있고, ${away.length}명이 자리를 비워요. 자리에 있는 사람은 ${s.here.length}명이고 남는 시간은 ${s.hours}시간이에요.`;
  return { head, sections, todo, away, staff: staffing() };
}
export const weeklyText = (r = weekly()) => [`주간 프로젝트 보고서 (${fmtShort(WEEK[0])} 주)`, '', r.head, '',
  ...(r.staff.length ? ['[인력 현황]', ...r.staff.flatMap((x) => x.lines.map((l) => `- ${x.p.short}: ${l.t}`)), ''] : []),
  ...r.sections.flatMap((x) => [`[${x.p.name}]`, ...x.lines.map((l) => `- ${l.t}`), '']), '[정할 일]', ...(r.todo.length ? r.todo.map((l) => `- ${l.t}`) : ['- 없어요'])].join('\n');

function weeklyHTML() {
  const r = weekly();
  return `<article class="doc" id="doc"><h2 class="doc-title">주간 프로젝트 보고서</h2><p class="doc-sub">${fmtDay(WEEK[0])} 주, ${fmtDay(clock().day)}에 만듦</p>
    <p class="doc-lead">${esc(r.head)}</p>
    ${r.staff.length ? `<section class="doc-staff"><h3 class="doc-h">인력 현황</h3>${r.staff.map((x) => `<div class="doc-staff-row">${ptag(x.p.id)}<ul class="doc-list">${x.lines.map((l) => `<li${l.warn ? ' data-warn' : ''}><span>${esc(l.t)}</span>${tags(l.s)}</li>`).join('')}</ul></div>`).join('')}</section>` : ''}
    ${r.sections.map((x) => `<section><h3 class="doc-h">${ptag(x.p.id)}</h3><ul class="doc-list">${x.lines.map((l) => `<li${l.warn ? ' data-warn' : ''}><span>${esc(l.t)}</span>${tags(l.s)}</li>`).join('')}</ul></section>`).join('')}
    <section><h3 class="doc-h">정할 일</h3><ul class="doc-list">${r.todo.length ? r.todo.map((l) => `<li data-warn><span>${esc(l.t)}</span>${tags(l.s)}</li>`).join('') : '<li><span>지금 정할 일은 없어요</span></li>'}</ul></section>
    <p class="fig-note">문장은 보드, 캘린더, 업무 카드, 부재 일정에서 그대로 옮겼어요. 오른쪽의 작은 글자가 그 문장이 나온 곳이에요.</p></article>`;
}

// 인수인계 문서: 카드 한 장이 표의 한 줄. 빈칸은 숨기지 않고 빈칸이라고 적는다.
export function handoverDoc(a) {
  const l = live(a.id), cards = l.collected ? l.cards : a.templates, routes = l.confirmed?.routes || (l.collected ? plan(a.id).routes : {});
  return projects.filter((p) => cards.some((c) => c.project === p.id)).map((p) => ({ p, rows: cards.filter((c) => c.project === p.id).map((c) => ({
    title: c.title, to: routes[c.id] || (c.skill ? 'agent' : null), soft: !l.confirmed, due: c.due?.v ? fmtShort(c.due.v) : '상시', next: c.next?.v || '', done: c.done?.v || '',
    where: (c.files || []).map((x) => `${x.name} (${x.where || '위치 모름'})`).join(', '), gaps: sixW(c).filter((w) => !w.ok).map((w) => w.label) })) }));
}
function handoverHTML() {
  const list = visibleAbsences(), a = list.find((x) => x.id === picked) || list[0];
  if (!a) return `<div class="empty"><p>자리를 비우는 사람이 없어요.</p></div>`;
  const doc = handoverDoc(a), l = live(a.id), n = doc.reduce((k, x) => k + x.rows.length, 0), blank = doc.reduce((k, x) => k + x.rows.filter((r) => r.gaps.length).length, 0);
  return `${list.length > 1 ? `<div class="seg doc-pick" role="group" aria-label="누구의 문서" style="--i:${list.indexOf(a)};--n:${list.length}">${list.map((x) => `<button aria-pressed="${x === a}" data-act="doc-who" data-id="${x.id}">${esc(nameOf(x.owner))}</button>`).join('')}</div>` : ''}
  <article class="doc" id="doc"><h2 class="doc-title">${esc(nameOf(a.owner))}의 인수인계 문서</h2>
    <p class="doc-sub">${esc(a.kind)} ${a.term === 'long' ? `${fmtDay(a.start)}부터, 돌아오지 않아요` : `${fmtDay(a.start)}부터 ${fmtDay(a.end)}까지, 돌아오는 날 ${fmtDay(a.back)}`}</p>
    <p class="doc-lead">업무 카드 ${n}장을 묶었어요. ${blank ? `빈칸이 남은 카드가 ${blank}장 있어요.` : '빈칸이 없어요.'} ${l.confirmed ? '받는 쪽은 확정됐어요.' : l.collected ? '받는 쪽은 추천한 것이고 아직 확정 전이에요.' : '받는 쪽은 아직 정하지 않았어요.'}</p>
    ${doc.map((x) => `<section><h3 class="doc-h">${ptag(x.p.id)}</h3><table class="tbl doc-tbl"><thead><tr><th>업무 카드</th><th>받는 쪽</th><th>기한</th><th>다음 행동과 끝나는 모습</th><th>자료가 있는 곳</th></tr></thead><tbody>${x.rows.map((r) => `<tr>
      <td><b>${esc(r.title)}</b>${r.gaps.length ? `<small class="doc-gap">빈칸: ${esc(r.gaps.join(', '))}</small>` : ''}</td><td>${r.to ? `<span class="doc-to">${avatar(r.to)}${esc(nameOf(r.to))}</span>` : '<span class="doc-gap">미정</span>'}</td><td>${esc(r.due)}</td>
      <td>${esc(r.next || '적혀 있지 않음')}${r.done ? `<small>끝나는 모습: ${esc(r.done)}</small>` : ''}</td><td>${esc(r.where || '없음')}</td></tr>`).join('')}</tbody></table></section>`).join('')}
    <section><h3 class="doc-h">연락이 오면</h3><ul class="doc-list"><li><span>정한 키워드(${esc(l.rules.keywords.join(', '))})가 들어오면 담당자를 불러요</span></li>
      <li><span>카드에 근거가 있는 질문은 에이전트가 답하고, 없으면 받은 사람에게 넘겨요</span></li><li><span>회사 밖으로 나가는 답은 사람이 확인한 뒤에 보내요</span></li></ul></section></article>`;
}
const handoverText = (a) => [`${nameOf(a.owner)}의 인수인계 문서 (${a.kind} ${fmtShort(a.start)} ~ ${fmtShort(a.end)})`, '',
  ...handoverDoc(a).flatMap((x) => [`[${x.p.name}]`, ...x.rows.map((r) => `- ${r.title} | 받는 쪽: ${r.to ? nameOf(r.to) : '미정'} | 기한: ${r.due} | 다음 행동: ${r.next || '적혀 있지 않음'}${r.gaps.length ? ` | 빈칸: ${r.gaps.join(', ')}` : ''}`), ''])].join('\n');

export function reportView() {
  const MODES = [['weekly', '주간 보고서'], ['handover', '인수인계 문서']];
  return `<header class="page-head"><div><h1 class="h-lg">보고서 ${info('report')}</h1><p class="muted">업무 카드와 일정에서 바로 만들어요. 손으로 쓰지 않아도 돼요</p></div>
    <div class="page-actions"><div class="seg" role="group" aria-label="문서 종류" style="--i:${mode === 'weekly' ? 0 : 1};--n:2">${MODES.map(([id, label]) => `<button aria-pressed="${mode === id}" data-act="doc-mode" data-m="${id}">${label}</button>`).join('')}</div>
      <button class="btn" data-act="doc-copy">${icon('copy')}글로 복사</button><button class="btn" data-act="doc-print">${icon('printer')}인쇄</button></div></header>
  ${mode === 'weekly' ? weeklyHTML() : handoverHTML()}`;
}

export const actions = {
  'doc-mode'(el) { mode = el.dataset.m; act.refresh(); },
  'doc-who'(el) { picked = el.dataset.id; act.refresh(); },
  'doc-print'() { window.print(); },
  async 'doc-copy'() {
    const list = visibleAbsences(), a = list.find((x) => x.id === picked) || list[0], text = mode === 'weekly' ? weeklyText() : a ? handoverText(a) : '';
    try { await navigator.clipboard.writeText(text); toast('글로 복사했어요'); } catch { toast('복사하지 못했어요. 문서를 직접 골라 복사해 주세요'); }
  },
};
