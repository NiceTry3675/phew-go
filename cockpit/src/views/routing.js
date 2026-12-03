// 받을 사람: 넘어가는 카드를 누가 받을지 대안 셋을 같은 조건에서 견주고(제약이 있는 최적화), 하나를 추천한다. PM이나 담당자가 대안을 고르고, 보드에서 옮기고, 확정한다.
import { people, projects, work } from '../data.js';
import { state, ab, live, plan, compared, flipped, isOwner, act, preDay, clock, onSeat } from '../store.js';
import { OBJECTIVES, PRIORITIES, SPECIAL, LOAD_LIMIT, importance, candidatesFor, relLabel, nameOf, planFacts, drafted, pp, spanText, fmtShort, fmtDay } from '../engine.js';
import { parseCondition, single } from '../adapter.js';
import { esc, icon, meter, badge, who, toast, avatar, info, changeTag } from '../ui.js';
import { cardHTML, kcardHTML, hbadge } from './card.js';
import { MODES, AIMS, tally, skillFacts } from '../staffing.js';
import { strict } from '../session.js';
import { triageHTML, plansHTML, longImpactHTML, planLabel, countWord } from './staffplan.js';

const drafts = { cond: '' };
let justConfirmed = false, drag = null, swallowClick = false;
let pending = null; // 먼저 볼 것을 바꾸기 전에 묻고 있는 것: { abs, to, conds }
let sub = 'plans'; // 장기 변동의 대안 비교에서 보고 있는 걸음: cards(카드 처리) 또는 plans(받을 사람)
export const setRouteSub = (v) => { sub = v === 'plans' ? 'plans' : 'cards'; };
const refresh = () => act.refresh();
onSeat(() => { pending = null; drafts.cond = ''; sub = 'plans'; }); // 계정이 바뀌면 묻던 것과 쓰던 조건, 보던 걸음을 지운다
const moved = (a, b) => Object.keys(b).filter((id) => a[id] !== b[id]).length;

// 대안 비교: 같은 카드와 같은 조건에서 대안 셋을 나란히 놓는다. 줄마다 세어서 나온 값이고, 가장 좋은 값에는 표시가 붙는다.
// 추천은 '먼저 볼 것'의 순서로 견줘 고른 것이고, 고른 대안은 지금 아래 보드에 놓인 것이다.
// 대안의 이름. 장기 변동은 인력 대안(플랜)의 이름이다.
const nameOfAlt = (id) => { const c = live().collected ? compared() : null; return c?.long ? planLabel(c.alts.find((a) => a.id === id)) : OBJECTIVES.find((o) => o.id === id)?.name || ''; };
function whyText(cmp) {
  const b = cmp.alts.find((a) => a.id === cmp.best);
  return { same: '세 대안의 배정이 같아요. 지금 조건에서는 나눌 방법이 이것뿐이에요.', rule: '가용 시간과 권한을 모두 지키는 대안이에요.',
    strange: `기한이 가까운데 그 일을 잘 모르는 사람에게 가는 카드가 ${b.strange.length}장으로 가장 적어요.`, high: `그 일을 잘 아는 사람에게 가는 카드가 ${b.high}장으로 가장 많아요.`,
    score: '같은 수의 카드가 잘 아는 사람에게 가지만, 받는 사람이 그 일과 더 가까워요.', load: `가장 바쁜 사람의 부담이 ${b.busiest?.pct ?? 0}%로 가장 낮아요.`, agent: `에이전트가 맡는 카드가 ${b.agent + b.drafts}장으로 가장 많아요.` }[cmp.why] || '';
}
// 이 변동이 건드리는 것: 넘어가는 카드, 그 사이에 걸린 기한, 그 사람이 일하는 프로젝트의 일정. 모두 카드와 일정에서 센 값이다.
function impactHTML(a, p) {
  return `<p class="impact" aria-label="이 변동"><span class="chg">${changeTag(a)}</span><span><b>${esc(nameOf(a.owner))}</b> ${esc(spanText(a))}</span></p>`;
}
function cmpHTML(p, cmp) {
  const cols = cmp.alts, sel = (a) => a.id === p.objective && !p.custom;
  const td = (a, k, html, tone = '') => `<td data-sel="${sel(a)}"${cmp.tops[k]?.includes(a.id) ? ' data-top' : ''}${tone ? ` data-tone="${tone}"` : ''}>${a.infeasible ? '<span class="faint">나눌 방법 없음</span>' : html}</td>`;
  const row = (label, k, f, tone) => `<tr><th scope="row">${label}</th>${cols.map((a) => td(a, k, a.infeasible ? '' : f(a), a.infeasible || !tone ? '' : tone(a))).join('')}</tr>`;
  const to = (a) => { const by = {}; for (const id of Object.values(a.routes)) by[id] = (by[id] || 0) + 1;
    return `<span class="cmp-who">${[...Object.keys(p.ctx.cand), 'agent', 'pre'].filter((id) => by[id]).map((id) => `<span>${avatar(id)}${esc(people[id]?.name || SPECIAL[id].name)} <b>${by[id]}</b></span>`).join('')}</span>`; };
  const rule = (a) => [a.relaxed ? `가용 시간을 넘겨요 (한도 ${a.relaxed}%)` : '', a.unauth.length ? `권한 없는 사람에게 ${a.unauth.length}장` : ''].filter(Boolean).join(', ') || '없음';
  return `<section class="cmp" aria-label="대안 비교">${impactHTML(ab(), p)}
    <div class="cmp-top"><h2 class="q-text">대안 셋을 같은 조건에서 견줬어요 ${info('assign')}</h2>
      <div class="cmp-pri"><span>먼저 볼 것</span><div class="seg" role="group" aria-label="먼저 볼 것" style="--i:${PRIORITIES.findIndex((o) => o.id === cmp.priority)};--n:${PRIORITIES.length}">${PRIORITIES.map((o) => `<button aria-pressed="${cmp.priority === o.id}" data-act="priority" data-id="${o.id}" title="${esc(o.hint)}">${esc(o.name)}</button>`).join('')}</div></div></div>
    <div class="cmp-scroll"><table class="cmp-table"><thead><tr><td></td>${cols.map((a) => `<th scope="col" data-sel="${sel(a)}"><b>${esc(a.name)}</b><small>${a.sameAs ? `초안을 맡길 카드가 없어 ${esc(nameOfAlt(a.sameAs))}${pp(nameOfAlt(a.sameAs), '과/와')} 같아요` : esc(a.hint)}</small>
        <span class="cmp-tags">${a.id === cmp.best ? badge('추천', 'accent') : ''}${sel(a) ? badge('고른 대안', 'success') : ''}</span></th>`).join('')}</tr></thead>
      <tbody>${row('받는 쪽', '', to)}
        ${row('그 일을 잘 아는 사람에게', 'high', (a) => `${a.people}장 중 <b>${a.high}장</b>`)}
        ${row('가장 큰 부담', 'load', (a) => (a.busiest ? `${esc(people[a.busiest.id].name)} <b>${esc(a.busiest.hours)} / ${esc(a.busiest.cap)}시간</b>${meter(a.busiest.hours / a.busiest.cap, a.busiest.pct > LOAD_LIMIT ? 'danger' : '')}` : '없음'), (a) => (a.busiest?.pct > LOAD_LIMIT ? 'danger' : ''))}
        ${row('급한데 낯선 사람에게', 'strange', (a) => `<b>${a.strange.length}장</b>`, (a) => (a.strange.length ? 'warn' : ''))}
        ${row('에이전트가 맡는 일', 'agent', (a) => `실행 <b>${a.agent}장</b>${a.drafts ? `, 초안 <b>${a.drafts}장</b>` : ''}`)}
        ${row('지키지 못한 조건', '', rule, (a) => (a.relaxed || a.unauth.length ? 'danger' : ''))}
        <tr class="cmp-pick"><td></td>${cols.map((a) => `<td data-sel="${sel(a)}">${a.infeasible ? '' : sel(a) ? `<span class="cmp-on">${icon('check')}아래 보드에 놓였어요</span>` : `<button class="btn" data-size="sm" data-act="objective" data-id="${a.id}">이 대안 고르기</button>`}</td>`).join('')}</tr></tbody></table></div>
    <p class="cmp-why" aria-live="polite"><b>추천은 ${esc(nameOfAlt(cmp.best))}${pp(nameOfAlt(cmp.best), '이에요/예요')}.</b> ${esc(whyText(cmp))}${cols[0].searched ? ` 가능한 배정 ${cols[0].searched.toLocaleString('ko-KR')}가지를 모두 견줬어요.` : ''}${p.custom ? ' 지금은 카드를 직접 옮긴 배치예요.' : ''}
      ${p.custom ? `<button class="link" data-act="reset-custom">추천으로 되돌리기</button>` : !p.followed && p.objective !== cmp.best ? `<button class="link" data-act="objective" data-id="">추천 따르기</button>` : ''}</p></section>`;
}

function boardHTML(p, l, edit) {
  const c = p.ctx, routes = p.routes, cols = [...Object.keys(c.cand), 'agent', 'pre'];
  const byImp = (a, b) => importance(b, c).points - importance(a, c).points;
  return `<div class="board" data-edit="${edit}">${cols.map((id) => {
    const cards = c.cards.filter((x) => routes[x.id] === id).sort(byImp), L = p.loads[id], pre = id === 'pre' ? cards.reduce((a, x) => a + x.hours, 0) : 0;
    const over = L && L.pct > LOAD_LIMIT;
    const load = L ? `<span class="col-load" title="하던 일 ${esc(L.base)}시간에 받은 카드 ${esc(L.add)}시간">${meter(L.hours / L.cap, over ? 'danger' : '')}<span${over ? ' class="fv" data-state="empty"' : ''}>${esc(L.hours)} / ${esc(L.cap)}시간</span></span>`
      : `<span class="col-load"><span>${id === 'pre' ? `${pre} / ${c.preBudget}시간` : esc(SPECIAL[id].sub)}</span></span>`;
    return `<section class="col" data-to="${id}" aria-label="${esc(nameOf(id))}">
      <header class="col-head">${who(id)}${load}</header>
      <div class="col-body">${cards.map((x) => kcardHTML(x, { ctx: c, to: id, suggested: !l.confirmed && !p.custom, hstate: l.handoff[x.id]?.state, draft: !!c.cand[id] && drafted(x, p.objective) })).join('') || `<p class="col-empty">${edit ? '여기로 옮기기' : '없음'}</p>`}</div></section>`;
  }).join('')}</div>`;
}

function condHTML(l) {
  return `<div class="cond"><ul class="cond-list">${l.conditions.map((c) => `<li><button class="switch" role="switch" aria-checked="${!!c.on}" aria-label="${esc(c.text)}" data-act="condition" data-id="${esc(c.id)}"></button><div><span>${esc(c.text)}</span><small>${esc(c.src)}</small></div></li>`).join('')}
      ${l.condUnknown.map((u, i) => `<li>${badge('이해하지 못함', 'warning', true)}<div><span>“${esc(u)}”</span></div><button class="icon-btn" data-act="drop-unknown" data-i="${i}" aria-label="지우기">${icon('x')}</button></li>`).join('')}</ul>
    <form class="pref-form" data-submit="cond"><input class="input" data-draft="cond" aria-label="새 조건" placeholder="새 조건을 문장으로. 예: ${esc(nameOf(Object.keys(ab().candidates)[0]))} 12/2에 외근이에요" value="${esc(drafts.cond)}"><button class="btn" type="submit">반영</button></form></div>`;
}

// 카드 한 장을 어떻게 처리하는지: 사람이 직접, 에이전트가 초안을 쓰고 사람이 확인, 에이전트가 실행, 떠나기 전에 끝냄
const modeOf = (card, to, objective, reviewer = null) => (people[to] && reviewer ? `사람이 직접, ${nameOf(reviewer)}이 주 1회 리뷰` : to === 'agent' ? (card.sample ? '에이전트가 실행, 사람은 표본 확인' : '에이전트가 실행') : to === 'end' ? '종료' : to === 'keep' ? '보관, 이력과 스킬은 남김' : to === 'pre' ? '떠나기 전에 끝냄' : drafted(card, objective) ? '에이전트 초안, 사람 확인' : '사람이 직접');
// 정한 기록: 누가 언제, 대안 셋 가운데 무엇을 골랐고 추천은 무엇이었는지, 어떤 조건을 반영했는지
const logHTML = (l) => (l.decisions?.length ? `<section class="declog" aria-label="정한 기록"><h3 class="sec-title sub">정한 기록</h3><ul class="notes">${l.decisions.map((d) => `<li><b>${esc(d.at)}</b><span>${esc(d.by)}${pp(d.by, '이/가')} ${esc(d.title)}${d.alt ? `. 대안 ${countWord(d.count || 3)} 가운데 ${esc(d.custom ? '직접 옮긴 배치' : d.alt)}, 추천은 ${esc(d.recommended)}, 먼저 본 것은 ${esc(d.priority)}` : ''}${d.off ? `: ${esc((d.conditions || []).join(', '))}. ${esc(d.why || '')}` : `${d.conditions?.length ? `. 반영한 조건: ${esc(d.conditions.join(', '))}` : ''}${d.why ? `. 추천한 까닭: ${esc(d.why)}` : ''}${d.changed?.length ? `. 제안과 다르게 정한 것: ${esc(d.changed.join(', '))}` : ''}`}</span></li>`).join('')}</ul></section>` : '');
// 누가 누구에게: 요청, 수락과 거절, PM의 승인과 반려
function flowHTML(p, l, own) {
  return `<table class="tbl stack handoff"><thead><tr><th>카드</th><th>받는 사람</th><th>처리 방식</th><th>상태</th><th></th></tr></thead><tbody>${p.ctx.cards.map((card) => {
    const h = l.handoff[card.id]; if (!h) return '';
    const demo = !own && !strict() && h.state === 'requested' ? `<span class="demo">시연용<button class="btn" data-size="sm" data-act="respond" data-card="${card.id}" data-st="accepted">수락</button><button class="btn" data-size="sm" data-variant="ghost" data-act="respond" data-card="${card.id}" data-st="declined">거절</button></span>` : '';
    const pm = !own && h.state === 'accepted' ? `<button class="btn" data-size="sm" data-variant="primary" data-act="pm" data-card="${card.id}" data-st="approved">승인</button><button class="btn" data-size="sm" data-act="pm" data-card="${card.id}" data-st="rejected">반려</button>` : '';
    const redo = ['declined', 'rejected'].includes(h.state) ? `<button class="btn" data-size="sm" data-act="open-card" data-card="${card.id}">다른 사람 고르기</button>` : '';
    return `<tr><td><button class="link tbl-title" data-act="open-card" data-card="${card.id}">${Number(card.no) ? `<span class="tri-no">${Number(card.no)}</span>` : ''}${esc(card.title)}</button></td><td data-l="받는 사람">${who(h.to)}</td><td data-l="처리 방식">${esc(modeOf(card, h.to, l.confirmed?.objective, l.confirmed?.reviewer))}</td><td data-l="상태">${hbadge(h.state)}</td><td class="tbl-act">${pm}${demo}${redo}</td></tr>`;
  }).join('')}</tbody></table>`;
}

export function routeStep() {
  const l = live(), own = isOwner();
  if (!l.collected) return `<div class="empty"><p>아직 카드가 없어요.</p>${own ? `<button class="btn" data-act="tab" data-tab="collect">자료 넣기</button>` : ''}</div>`;
  const p = plan();
  if (l.confirmed) { const d = l.confirmed;
    return `<div class="rt"><div class="rt-head"><div class="rec"><p class="rec-line"><span class="done-mark"${justConfirmed ? ' data-fresh' : ''}>${icon('check')}</span><b>${own ? '요청을 보냈어요' : '대안을 확정했어요'}</b></p>
        <p class="muted">${d.long ? `고른 대안은 ${esc(d.name)}${d.recName ? `, 추천은 ${esc(d.recName)}${pp(d.recName, '이었어요/였어요')}` : `${pp(d.name, '이에요/예요')}`}. 자리 잡는 날은 ${fmtDay(d.date)}, 평일 ${d.settle}일 뒤예요. ${esc(tally(Object.values(d.modes || {}).reduce((n, m) => ({ ...n, [m]: (n[m] || 0) + 1 }), {})))}. ${(() => { const s = skillFacts(l.cards); return s.total ? `스킬은 ${s.total}개 가운데 ${s.done}개를 옮겼어요` : ''; })()}`
          : `고른 대안은 ${esc(d.custom ? '직접 옮긴 배치' : nameOfAlt(d.objective))}${d.recommended ? `, 추천은 ${esc(nameOfAlt(d.recommended))}` : ''}${pp(d.recommended ? nameOfAlt(d.recommended) : d.custom ? '배치' : nameOfAlt(d.objective), '이었어요/였어요')}`}</p></div><button class="btn" data-variant="ghost" data-act="undo">되돌리기</button></div>
    ${flowHTML(p, l, own)}${logHTML(l)}</div>`; }
  if (p.long) { // 장기 변동: 카드마다의 처리와 인력 대안을 견준다. 정하는 사람은 PM이다
    const cmp = compared(), edit = !own, bad = !cmp.none && p.alt.broken.length > 0, gone = clock().day > (ab().lastDay || ab().start);
    // 먼저 볼 것을 바꾸면 요청받은 조건이 꺼질 때: 바꾸기 전에 묻는다
    const ask = edit && pending?.abs === state.absenceId ? `<p class="cmp-ask" role="alertdialog" aria-label="조건을 끌지 묻기">${icon('triangle-alert')}<span><b>${esc(AIMS.find((o) => o.id === pending.to)?.name || '')}</b>${pp(AIMS.find((o) => o.id === pending.to)?.name || '', '으로/로')} 바꾸면 이 조건이 꺼져요: ${esc(pending.conds.join(', '))}</span><button class="btn" data-size="sm" data-act="priority-yes">조건 끄고 바꾸기</button><button class="btn" data-size="sm" data-variant="ghost" data-act="priority-no">그대로 두기</button></p>` : '';
    // 두 걸음으로 나눠 걸음마다 한 창에 들어오게 한다: 카드 처리(자동화, 인계, 종료, 보관), 받을 사람(인력 대안). 두 걸음 모두 그려 두고 지금 걸음만 보인다
    const onCards = sub === 'cards', best = cmp.alts.find((x) => x.id === cmp.best), diff = p.ctx.cards.filter((c) => p.alt.modes[c.id] !== p.alt.tri[c.id].mode).length;
    const tabs = `<div class="seg rt-sub" role="group" aria-label="정할 것" style="--i:${onCards ? 1 : 0};--n:2"><button aria-pressed="${!onCards}" data-act="rt-sub" data-sub="plans"><b>1</b>받을 사람<small>${cmp.none ? '필요 없음' : `추천 ${esc(best.tag || best.name)}`}</small></button><button aria-pressed="${onCards}" data-act="rt-sub" data-sub="cards"><b>2</b>카드 처리<small>${esc(tally(p.alt.counts))}</small></button></div>`;
    const foot = onCards
      ? `<div class="rt-head rt-foot"><div class="rec"><p class="rec-line"><b>${esc(tally(p.alt.counts))}</b></p><p class="muted">${diff ? `제안과 다르게 정한 카드가 ${diff}장 있어요` : '제안대로예요. 카드마다 바꿀 수 있어요'}</p></div>
        <button class="btn" data-variant="primary" data-size="lg" data-act="rt-sub" data-sub="plans">${cmp.none ? '다음' : '받을 사람 견주기'}${icon('arrow-right')}</button></div>`
      : `<div class="rt-head rt-foot"><div class="rec"><p class="rec-line"><b>${cmp.none ? '받을 사람 없이 처리만 정해요' : esc(planLabel(p.alt))}</b></p>
          <p class="muted">${bad ? '이 대안은 조건을 지키지 못해요. 다른 대안을 고르거나 조건을 바꿔 주세요' : own ? '어떻게 넘길지는 PM이 정해요' : '확정하면 받는 사람에게 요청이 가요'}</p></div>
        ${own ? '' : `<button class="btn" data-variant="primary" data-size="lg" data-act="confirm-plan"${bad ? ' aria-disabled="true"' : ''}>${cmp.none ? '이대로 확정하기' : '이 대안으로 확정하기'}${icon('arrow-right')}</button>`}</div>`;
    return `<div class="rt rt-long"><div class="rt-top">${longImpactHTML(ab(), p, gone)}${tabs}</div>
      <div class="rt-pane"${onCards ? '' : ' hidden'}>${triageHTML(p, edit)}</div>
      <div class="rt-pane"${onCards ? ' hidden' : ''}>${plansHTML(p, cmp, ab(), edit, edit ? `<details class="more plan-conds" open><summary>조건이 바뀌면 다시 견줘요 ${info('detect')}</summary><div class="more-body">${condHTML(l)}</div></details>` : '', flipped(), ask)}${logHTML(l)}</div>
      ${foot}</div>`;
  }
  const cmp = compared(), over = planFacts(p.routes, p.ctx).over, none = p.auto.infeasible;
  return `<div class="rt">${cmpHTML(p, cmp)}
    <details class="more" open><summary>조건을 바꾸면 다시 견줘요 ${info('detect')}</summary><div class="more-body">${condHTML(l)}</div></details>
    <div class="rt-head"><div class="rec"><p class="rec-line"><b>${p.custom ? '직접 옮긴 배치' : esc(nameOfAlt(p.objective))}</b></p>
        <p class="muted">${none ? '가용 시간 안에서 나눌 방법이 없어요. 조건을 바꾸거나 카드를 직접 옮겨 주세요' : '카드를 끌어 옮기면 그 배치로 바뀌어요'}</p></div>
      <button class="btn" data-variant="primary" data-size="lg" data-act="confirm-plan"${over || none ? ' aria-disabled="true"' : ''}>${own ? '이 대안으로 요청 보내기' : '이 대안으로 확정하기'}${icon('arrow-right')}</button></div>
    ${over ? `<p class="field-error" role="alert">가용 시간을 넘긴 사람이 있어요. 카드를 다른 곳으로 옮겨 주세요.</p>` : ''}
    ${boardHTML(p, l, true)}</div>`;
}

// 카드 상세 패널: 받을 사람 후보 + 카드 전체
export function panelHTML() {
  const sp = state.panel; if (!sp) return '';
  const l = live(), raw = l.cards.find((x) => x.id === sp.id); if (!raw) return '';
  const p = plan(), c = p.ctx, card = c.cards.find((x) => x.id === sp.id), to = p.routes[card.id], best = p.auto.routes?.[card.id];
  const showCand = state.tab === 'route' || !!l.confirmed, cand = showCand && !p.long ? candidatesFor(card, c, p.routes) : null; // 장기 변동은 받는 사람을 대안이 정한다
  return `<div class="panel-head"><h2>카드</h2><button class="icon-btn" data-act="close-panel" aria-label="닫기">${icon('x')}</button></div>
    <div class="panel-body">
      ${cand ? `<section class="cands"><h3 class="sec-title sub">받을 사람 후보 ${info('relate')}</h3>
        <p class="cand-mode">처리 방식 <b>${esc(modeOf(card, to, p.objective))}</b></p>
        <ul>${cand.list.map((x) => `<li data-cur="${x.id === to}">${avatar(x.id)}<div class="cand-body"><span class="cand-name"><b>${esc(nameOf(x.id))}</b>${x.id === best ? badge('추천', 'accent') : ''}${x.id === to && x.id !== best ? badge('지금', '') : ''}${x.over ? badge('시간 넘침', 'danger') : ''}${x.auth === false ? badge('권한 없음', 'warning') : ''}</span>
          ${x.rel != null ? `<span class="cand-fit">${meter(x.rel / 100)}<span>관련도 ${relLabel(x.rel)}, 받으면 ${esc(x.hours)}</span></span>` : ''}<small>${esc(x.why)}${x.auth === false ? `, ${esc(x.need)} 권한이 없어요` : ''}</small></div>
          ${x.id === to ? '' : `<button class="btn" data-size="sm" data-act="move-to" data-card="${card.id}" data-to="${x.id}">여기로</button>`}</li>`).join('')}
          ${cand.unavailable.map((u) => `<li data-out="true">${avatar(u.id)}<div class="cand-body"><span class="cand-name"><b>${esc(u.name)}</b></span><small>${esc(u.why)}</small></div></li>`).join('')}</ul></section>` : ''}
      ${cardHTML(raw, { ctx: c, today: c.today, to: showCand ? to : null, owner: isOwner(), hstate: l.handoff[card.id]?.state })}
    </div>`;
}

export function afterRender() { justConfirmed = false; }

// 조건이나 먼저 볼 것이 바뀐 뒤: 추천이 바뀌었으면 그것을, 아니면 받을 사람이 달라진 카드의 수를 알린다
// before: 바꾸기 전의 배정, rec: 그때의 추천과 그 이름 (조건이 바뀌면 대안이 새로 생기거나 사라질 수 있어 이름을 미리 받아 둔다)
const mark = () => { const p = plan(); return { routes: p.auto.routes || {}, rec: p.recommended, name: nameOfAlt(p.recommended), made: p.long ? p.cmp.alts.filter((a) => a.made).length : 0, out: p.long ? p.cmp.alts.filter((a) => a.broken.length).length : 0 }; };
const say = (was) => { const p = plan(), k = moved(was.routes, p.auto.routes || {}), now = nameOfAlt(p.recommended);
  const made = p.long && p.cmp.alts.filter((a) => a.made).length > was.made, out = p.long && p.cmp.alts.filter((a) => a.broken.length).length > was.out;
  toast(was.rec !== p.recommended ? `${out ? '조건을 지키지 못한 대안이 빠졌어요. ' : ''}${made ? '대안을 하나 새로 만들었어요. ' : ''}추천이 ${was.name}에서 ${now}${pp(now, '으로/로')} 바뀌었어요` : k ? `다시 견줬어요. 카드 ${k}장의 받는 쪽이 달라졌어요` : '다시 견줬어요. 받는 쪽은 그대로예요'); };
export const actions = {
  objective(el) { act.objective(el.dataset.id); },
  // 먼저 볼 것을 바꾼다. 요청받은 조건이 꺼지게 되면 바로 바꾸지 않고 먼저 묻는다
  priority(el) { const was = mark(), r = act.priority(el.dataset.id); if (r?.blocked?.length) { pending = { abs: state.absenceId, to: el.dataset.id, conds: r.blocked.map((c) => c.text) }; refresh(); return; } pending = null; say(was); },
  'priority-yes'() { if (!pending) return; const was = mark(), to = pending.to, n = pending.conds.length; pending = null; act.priority(to, true); say(was); toast(`조건 ${n}개를 끄고 바꿨어요. 정한 기록에 남겼어요`, { act: 'undo', label: '되돌리기' }); },
  'priority-no'() { pending = null; refresh(); },
  'rt-sub'(el) { setRouteSub(el.dataset.sub); refresh(); document.querySelector('main')?.scrollTo({ top: 0 }); },
  'plan-add'(el) { const was = mark(); act.planAdd(el.dataset.id); say(was); },
  'plan-drop'(el) { const was = mark(); act.planDrop(el.dataset.id); say(was); },
  'reset-custom'() { act.resetCustom(); },
  condition(el) { const was = mark(); act.condition(el.dataset.id); say(was); },
  // PM이 카드 한 장의 처리를 바꾼다. 제안을 다시 누르면 제안으로 돌아간다. 바꾼 뒤에 자리 잡는 날과 받는 사람이 달라졌는지 알린다
  triage(el) {
    const p0 = plan(), id = el.dataset.card, mode = el.dataset.mode, card = p0.ctx.cards.find((c) => c.id === id); if (!p0.long || !card || p0.alt.modes[id] === mode) return;
    if (act.triage(id, mode === p0.alt.tri[id].mode ? '' : mode) === false) { toast('가르친 스킬이 없는 카드예요. 스킬을 먼저 가르쳐야 자동화할 수 있어요'); return; }
    const p1 = plan(), same = p1.alt.settle === p0.alt.settle && p1.alt.who.join() === p0.alt.who.join() && p1.recommended === p0.recommended;
    toast(`${card.no ? `${card.no}번 카드` : '카드'}를 ${MODES[mode].name}${pp(MODES[mode].name, '으로/로')} 바꿨어요. ${same ? '자리 잡는 날과 받는 사람은 그대로예요' : p1.recommended !== p0.recommended ? `추천이 ${nameOfAlt(p1.recommended)}${pp(nameOfAlt(p1.recommended), '으로/로')} 바뀌었어요` : `자리 잡는 날이 평일 ${p1.alt.settle}일 뒤로 바뀌었어요`}`, { act: 'undo', label: '되돌리기' });
  },
  'drop-unknown'(el) { act.dropUnknown(+el.dataset.i); },
  'confirm-plan'(el) { if (el.getAttribute('aria-disabled') === 'true') return; justConfirmed = true; const long = plan().long; act.confirmPlan(); toast(long ? '대안을 확정했어요. 받는 사람에게 요청을 보내고, 카드마다 처리를 적었어요' : '받는 사람에게 요청을 보냈어요. 업무 카드에 받는 쪽이 적혔어요', { act: 'undo', label: '되돌리기' }); },
  respond(el) { act.respond(el.dataset.card, el.dataset.st); },
  pm(el) { act.pmDecide(el.dataset.card, el.dataset.st); toast(el.dataset.st === 'approved' ? '승인했어요' : '반려했어요', { act: 'undo', label: '되돌리기' }); },
  'move-to'(el) {
    const to = el.dataset.to;
    if (live().confirmed) act.reroute(el.dataset.card, to); else act.move(el.dataset.card, to);
    toast(`${people[to] ? `${nameOf(to)}에게` : `‘${nameOf(to)}’ 칸으로`} 옮겼어요`, { act: 'undo', label: '되돌리기' });
  },
};
const conding = single(); // 조건은 한 번에 하나만 읽는다
export const submits = {
  // 읽는 동안 또 넣어도 요청은 한 번이다. 그 사이 다른 사람의 부재로 옮겼으면 늦게 온 답은 쓰지 않는다.
  async cond() {
    const t = drafts.cond.trim(); if (!t || conding.busy) return;
    const abs = state.absenceId, was = mark();
    const got = await conding.run(() => parseCondition(t, plan().ctx, preDay), () => abs === state.absenceId);
    if (got.skipped || got.stale) return;
    if (got.failed || !got.value) { toast('조건을 읽지 못했어요. 다시 넣어 주세요'); return; }
    const r = got.value; drafts.cond = ''; act.addCondition(t, r);
    if (r.unknown) toast('이해하지 못한 조건이라 계산에 넣지 않았어요'); else say(was);
  },
};
export const inputs = { draft(el) { if (el.dataset.draft in drafts) drafts[el.dataset.draft] = el.value; } };

// 끌어서 옮기기. 같은 일을 카드 패널의 '여기로' 버튼으로도 할 수 있다.
export function initDrag() {
  addEventListener('pointerdown', (e) => {
    const k = e.target.closest?.('.board[data-edit="true"] .kcard'); if (!k || e.button || live().confirmed) return;
    drag = { k, id: k.dataset.card, x: e.clientX, y: e.clientY, on: false, from: k.closest('.col').dataset.to };
  });
  addEventListener('pointermove', (e) => {
    if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on && Math.hypot(dx, dy) < 6) return;
    drag.on = true; drag.k.dataset.dragging = 'true'; drag.k.style.translate = `${dx}px ${dy}px`; drag.k.style.pointerEvents = 'none';
    const col = document.elementFromPoint(e.clientX, e.clientY)?.closest('.col');
    document.querySelectorAll('.col[data-over]').forEach((x) => x !== col && x.removeAttribute('data-over')); col?.setAttribute('data-over', 'true'); drag.to = col?.dataset.to || null;
  });
  addEventListener('pointerup', () => {
    if (!drag) return; const g = drag; drag = null;
    document.querySelectorAll('.col[data-over]').forEach((x) => x.removeAttribute('data-over'));
    if (!g.on) return; swallowClick = true; setTimeout(() => { swallowClick = false; }, 0);
    if (g.to && g.to !== g.from) { act.move(g.id, g.to); toast(`${people[g.to] ? `${nameOf(g.to)}에게` : `‘${nameOf(g.to)}’ 칸으로`} 옮겼어요`, { act: 'undo', label: '되돌리기' }); }
    else { g.k.removeAttribute('data-dragging'); g.k.style.translate = ''; g.k.style.pointerEvents = ''; }
  });
}
export const dragging = () => swallowClick;
