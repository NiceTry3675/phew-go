// 내 업무: 사원이 들어오면 보는 첫 화면. 오늘 할 일, 내 업무 카드, 넘겨받는 카드, 내 부재 준비를 한 장에 모은다.
// PM의 콕핏이 프로젝트를 내려다본다면, 이 화면은 내 자리에서 본다.
import { people, work, absences, calendar, projects } from '../data.js';
import { state, live, clock, openQuestions, canMake, act } from '../store.js';
import { cardFacts as triFacts } from '../staffing.js';
import { STEPS, progress, nameOf, fmtDay, fmtShort, bizDays, addBiz } from '../engine.js';
import { esc, icon, ptag, avatar, info, period, toast } from '../ui.js';
import { allCards, doing, effectiveOwner, cardTile, openAsks } from './cards.js';
import { sixState } from './card.js';
import { askBar, answerHTML } from './chat.js';

const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const date = (iso) => new Date(iso + 'T00:00:00');

// 오늘부터 평일 닷새: 날마다 내 일정과 내 카드의 마감. 자리를 비우는 날이 이어지면 한 칸으로 묶고 그 변동의 기간을 적는다.
function week(me, today, list) {
  const days = Array.from({ length: 5 }, (_, i) => addBiz(today, i === 0 ? 0 : i)).map((d, i) => (i === 0 ? today : d)), cells = [];
  days.forEach((d, i) => { const t = doing(me, d, list), last = cells.at(-1); if (t.away && last?.t.away === t.away) last.n++; else cells.push({ d, i, t, n: 1 }); });
  return `<ol class="wk" aria-label="오늘부터 평일 닷새">${cells.map(({ d, i, t, n }) => {
    if (t.away) return `<li class="wk-day" data-away${i === 0 ? ' data-today' : ''} style="--d:${i};--span:${n}"><p class="wk-head"><b>${esc(period(t.away))}</b></p><p class="wk-away">${esc(t.away.kind)}</p></li>`;
    const x = date(d), due = list.filter((c) => effectiveOwner(c, d) === me && c.due === d);
    const items = [...t.events.map((e) => `<li data-kind="event">${e.time ? `<small>${esc(e.time)}</small>` : ''}${esc(e.label)}</li>`), ...due.map((c) => `<li data-kind="due"><button class="link-plain" data-act="wcard" data-id="${c.id}">${esc(c.short || c.title)}</button><small>마감</small></li>`)];
    return `<li class="wk-day"${i === 0 ? ' data-today' : ''} style="--d:${i}"><p class="wk-head"><b>${x.getMonth() + 1}월 ${x.getDate()}일</b><small>${DOW[x.getDay()]}${i === 0 ? ', 오늘' : ''}</small></p>
      <ul>${items.join('') || '<li class="faint">잡힌 일이 없어요</li>'}</ul></li>`; }).join('')}</ol>`;
}

// 요청이 온 카드: 받을지 내가 답한다. 답한 뒤에는 어디까지 왔는지 한 줄로 남는다.
const REPLY = { accepted: '수락했어요. PM의 승인을 기다려요', approved: '승인됐어요', declined: '거절했어요. PM이 다른 사람을 찾아요', rejected: 'PM이 다른 사람에게 다시 맡겨요' };
function replyHTML(got) {
  const rows = got.filter((c) => c.cover.state && c.cover.state !== 'auto');
  if (!rows.length) return '';
  const wait = rows.filter((c) => c.cover.state === 'requested').length;
  // 강조색 단추는 하나만: 여러 장이면 모두 수락이, 한 장이면 그 줄의 수락이 주 단추다
  return `${wait > 1 ? `<p class="reply-all"><span>${wait}장이 내 답을 기다려요</span><button class="btn" data-size="sm" data-variant="primary" data-act="reply-all">모두 수락</button></p>` : ''}<ul class="reply-list" aria-label="넘겨받을지 답하기">${rows.map((c) => `<li${c.cover.state === 'requested' ? ' data-wait' : ''}>${avatar(c.who)}<span class="reply-t"><b>${esc(c.title)}</b><small>${esc(nameOf(c.who))}에게서${c.due ? `, 기한 ${fmtShort(c.due)}` : c.cycle ? `, ${esc(c.cycle)}` : ''}</small></span>
    ${c.cover.state === 'requested' ? `<span class="reply-act"><button class="btn" data-size="sm"${wait === 1 ? ' data-variant="primary"' : ''} data-act="reply" data-abs="${esc(c.abs.id)}" data-card="${esc(c.id)}" data-st="accepted">수락</button><button class="btn" data-size="sm" data-variant="ghost" data-act="reply" data-abs="${esc(c.abs.id)}" data-card="${esc(c.id)}" data-st="declined">거절</button></span>` : `<span class="reply-done">${esc(REPLY[c.cover.state] || '')}</span>`}</li>`).join('')}</ul>`;
}
export const actions = {
  reply(el) { if (act.reply(el.dataset.abs, el.dataset.card, el.dataset.st)) toast(el.dataset.st === 'accepted' ? '수락했어요. PM이 승인하면 내 카드가 돼요' : '거절했어요. PM에게 알렸어요'); },
  'reply-all'() { const me = state.persona; let n = 0; for (const c of allCards().filter((x) => x.full && x.cover?.to === me && x.cover.state === 'requested')) if (act.reply(c.abs.id, c.id, 'accepted')) n++; if (n) toast(`${n}장을 수락했어요. PM이 승인하면 내 카드가 돼요`); },
};
export function myView() {
  const me = state.persona, today = clock().day, list = allCards(), mine = list.filter((c) => c.who === me);
  // 넘겨받는 카드. 이 도메인이 처음인 사람에게는 고객에게 영향이 있고 판단할 곳이 많은 카드부터 놓는다 (먼저 익힐 것)
  const fresh = absences.some((x) => x.candidates?.[me]?.newcomer), weight = (c) => (c.raw.customer || 0) * 10 + triFacts(c.raw).judge;
  const got = list.filter((c) => c.full && c.cover?.to === me).sort((a, b) => (fresh ? weight(b) - weight(a) : 0));
  const a = absences.find((x) => x.owner === me), l = a && live(a.id), pr = a && progress(l), jobs = work.filter((w) => w.who === me);
  const reqs = openAsks(list).filter((r) => r.to === me);
  const todo = mine.filter((c) => !c.checked || c.gaps).length, left = a && l.collected && !l.confirmed ? openQuestions(a.id).length : 0;
  // 자리를 비우기 전에 넘길 준비가 남아 있으면 그것이 이 화면에서 가장 먼저 할 일이다. 머리의 주 단추로 올리고, 그동안 업무 카드 만들기는 보조 단추로 둔다.
  const next = a && !pr.finished ? { act: pr.at >= 3 ? 'make-on' : pr.at === 0 ? 'make' : 'make-on', label: pr.at === 0 ? '넘길 준비 시작하기' : `${STEPS[pr.at].label} 이어서 하기` } : null;
  const head = `${next ? `<button class="btn" data-variant="primary" data-size="lg" data-act="${next.act}">${esc(next.label)}${icon('arrow-right')}</button>` : ''}${canMake() && next?.act !== 'make' ? `<button class="btn"${next ? '' : ' data-variant="primary"'} data-size="lg" data-act="make">${icon('square-pen')}업무 카드 만들기</button>` : ''}`;
  const pipe = a ? `<span class="pipe" role="img" aria-label="넘길 준비 다섯 단계 가운데 ${Math.min(pr.at, STEPS.length)}단계를 마쳤어요">${STEPS.map((s, i) => `<i data-s="${pr.done[i] ? 'done' : i === pr.at ? 'now' : 'next'}" title="${s.label}"></i>`).join('')}</span>` : '';
  const events = calendar.filter((e) => e.who === me && e.day >= today).length;
  // 숫자가 0인 칸은 두지 않는다. 빈 것이 있는 것과 같은 무게로 보이지 않게 한다.
  const tiles = [
    mine.length ? `<li><span class="stat-n"><b>${mine.length}</b>장</span><span class="stat-l">내 업무 카드 ${info('extract')}</span><span class="stat-x">${todo ? `<span class="stat-note">확인할 카드 ${todo}장${left ? `, 답할 질문 ${left}개` : ''}</span>` : '<span class="stat-note">모두 확인했어요</span>'}</span></li>` : '',
    got.length ? `<li><span class="stat-n"><b>${got.length}</b>장</span><span class="stat-l">넘겨받는 카드</span><span class="stat-x">${[...new Set(got.map((c) => c.who))].map((id) => avatar(id)).join('')}</span></li>` : '',
    a ? `<li class="mine-away"><span class="stat-n"><b>${Math.max(0, bizDays(today, a.start))}</b>일</span><span class="stat-l">${esc(a.kind)}까지 남은 평일, ${fmtDay(a.start)}부터</span>
      <span class="stat-x">${pipe}${pr.finished ? `<button class="link" data-act="prep">넘긴 것 보기</button>` : `<span class="stat-note">${pr.at + 1}단계 ${STEPS[pr.at].label}</span>`}</span></li>`
      : events ? `<li><span class="stat-n"><b>${events}</b>건</span><span class="stat-l">앞으로 잡힌 일정</span></li>` : '',
  ].filter(Boolean);
  return `<header class="page-head"><div><h1 class="h-lg">내 업무</h1><p class="muted">${jobs.map((w) => `${esc(projects.find((p) => p.id === w.p)?.short || '')} ${esc(w.task)}`).join(', ') || esc(people[me].role)}</p></div>
    <div class="page-actions">${head}</div></header>
  ${askBar()}${answerHTML()}
  ${tiles.length ? `<ul class="stats" style="--n:${tiles.length}">${tiles.join('')}</ul>` : ''}
  ${reqs.length ? `<section class="mine-sec"><h2 class="sec-title">채워 달라는 요청 <span class="faint">${reqs.length}건</span></h2><ul class="req-list">${reqs.map((r) => `<li><button class="req" data-act="wcard" data-id="${esc(r.card)}">${avatar(r.from)}<span class="req-t"><b>${esc(r.c.title)}</b><small>${esc(nameOf(r.from))}이 ${fmtShort(r.at)}에 요청${r.why ? `. ${esc(r.why)}` : ''}</small></span><span class="req-need">${sixState(r.c.raw).filter((w) => w.s === 'need').map((w) => `<i>${w.label}</i>`).join('')}</span>${icon('chevron-right')}</button></li>`).join('')}</ul></section>` : ''}
  ${(() => { const wk = week(me, today, list); return wk.includes('data-kind=') || wk.includes('data-away') ? `<section class="mine-sec"><h2 class="sec-title">오늘과 이번 주</h2>${wk}</section>` : ''; })()}
  ${got.length ? `<section class="mine-sec"><h2 class="sec-title">넘겨받는 카드 <span class="faint">${got.length}장</span></h2>${fresh ? `<p class="muted mine-note">이 도메인이 처음이라, 고객에게 영향이 있고 판단할 곳이 많은 카드부터 놓았어요</p>` : ''}${replyHTML(got)}<ul class="deck">${got.map((c, i) => cardTile(c, i, { from: true })).join('')}</ul></section>` : ''}
  <section class="mine-sec"><h2 class="sec-title">내 업무 카드 <span class="faint">${mine.length}장</span></h2>
    ${mine.length ? projects.filter((p) => mine.some((c) => c.p === p.id)).map((p) => `<div class="deck-grp"><p class="deck-h">${ptag(p.id)}<small>${esc(work.find((w) => w.who === me && w.p === p.id)?.task || '')}</small></p><ul class="deck">${mine.filter((c) => c.p === p.id).map((c, i) => cardTile(c, i, { owner: false, ptag: false })).join('')}</ul></div>`).join('')
    : canMake() ? `<div class="empty"><p>아직 모은 카드가 없어요.</p><button class="btn" data-act="make">${icon('square-pen')}업무 카드 만들기</button></div>` : `<div class="empty"><p>아직 내 업무 카드가 없어요. 넘겨받는 카드부터 봐요.</p></div>`}</section>`;
}
