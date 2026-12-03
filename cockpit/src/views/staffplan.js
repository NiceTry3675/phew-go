// 장기 변동(퇴사, 이동)의 대안 비교: 카드마다 어떻게 할지(자동화, 인계, 종료, 보관)와 누가 받을지(인력 대안)를 한 장에서 견준다.
// 계산은 staffing.js, 상태는 store.js 에 있다. 여기는 그 값을 그리기만 한다.
import { people, projects } from '../data.js';
import { AIMS, MODES, CUSTOMER, skillPace, whyOf, planLabel } from '../staffing.js';
import { LOAD_LIMIT, nameOf, fmtDay, fmtShort, spanText, pp } from '../engine.js';
import { esc, icon, meter, badge, avatar, who, info, changeTag } from '../ui.js';

export { planLabel };
const MODE_IDS = ['auto', 'hand', 'end', 'keep'];
const shortOf = (id) => projects.find((x) => x.id === id)?.short || id;
const COUNT = { 2: '둘', 3: '셋', 4: '넷', 5: '다섯' };
export const countWord = (n) => COUNT[n] || `${n}개`;

// 스킬이 어디까지 옮겨졌는지: 카드에 적힌 순서, 판단 기준, 예외 처리 가운데 답이 적힌 것. 남은 것은 지금 속도로 언제 끝나는지 센다.
// gone: 보는 날에 그 사람이 이미 떠났다. 그때는 속도를 세지 않고, 남은 스킬은 받은 사람이 겪으면서 채운다고 적는다.
export function skillHTML(a, cards, today, gone = false) {
  const s = skillPace(a, cards, today);
  if (!s.total) return '';
  const left = s.open.length, tail = gone ? '<small>떠난 뒤예요. 받은 사람이 겪은 일을 스킬에 더해 가요</small>' : s.days ? `<small>지금 속도로 ${fmtDay(s.date)}${s.late ? `, 마지막 근무일보다 평일 ${s.late}일 늦어요` : ''}</small>` : '';
  return `<span>스킬 <b>${s.total}개 가운데 ${s.done}개</b> 옮김</span>${left ? `<span>${s.exceptions ? `예외 처리 <b>${s.exceptions}개</b>` : `<b>${left}개</b>`} 남음${tail}</span>` : ''}`;
}
// 이 변동이 건드리는 것: 누가 언제부터, 넘어가는 카드, 스킬
export function longImpactHTML(a, p, gone = false) {
  return `<p class="impact" aria-label="이 변동"><span class="chg">${changeTag(a)}</span><span><b>${esc(nameOf(a.owner))}</b> ${esc(spanText(a))}</span>${skillHTML(a, p.ctx.cards, p.ctx.today, gone)}</p>`;
}

// 업무 판단: 카드마다 사실 넷(되풀이, 판단할 곳, 고객 영향, 최근 사용)과 규칙으로 낸 제안, PM이 정한 처리, 받는 쪽.
// 처리는 고른 인력 대안에 따라 달라질 수 있다 (표본 검수로 바꿀 수 있는 일은 받는 사람이 도메인을 알면 사람이 직접 본다).
// 가르친 스킬이 없는 카드는 자동화로 둘 수 없어 그 단추를 꺼 둔다. 종료를 권하지 않고 PM의 확인을 구하는 카드는 그렇게 적는다.
export function triageHTML(p, edit) {
  const alt = p.alt;
  return `<section class="tri" aria-label="업무 판단"><h2 class="q-text">카드마다 어떻게 할지 정해요 ${info('triage')}</h2>
    <div class="cmp-scroll"><table class="tbl stack tri-table"><thead><tr><th>카드</th><th>제안</th><th>처리</th><th>받는 쪽</th></tr></thead><tbody>${p.ctx.cards.map((c) => {
    const t = alt.tri[c.id], m = alt.modes[c.id], f = t.facts, no = Number(c.no) || 0;
    const facts = [f.runs != null ? `30일에 ${f.runs}번` : '', `판단할 곳 ${f.judge}곳`, CUSTOMER[f.customer], f.used != null ? `90일에 ${f.used}번 엶` : ''].filter(Boolean);
    const off = (k) => k === 'auto' && !c.skill; // 가르친 스킬이 없으면 자동화할 수 없다
    const pick = edit ? `<div class="seg tri-seg" role="group" aria-label="${esc(c.title)}의 처리" style="--i:${MODE_IDS.indexOf(m)};--n:${MODE_IDS.length}">${MODE_IDS.map((k) => `<button aria-pressed="${m === k}" data-act="triage" data-card="${c.id}" data-mode="${k}"${k === t.mode ? ' data-ai' : ''}${off(k) ? ' disabled' : ''} title="${esc(off(k) ? '스킬을 먼저 가르쳐야 자동화할 수 있어요' : `${MODES[k].hint}${k === t.mode ? ', 제안' : ''}`)}">${MODES[k].name}</button>`).join('')}</div>` : badge(MODES[m].name, m === 'hand' ? '' : m === 'auto' ? 'accent' : '', true);
    return `<tr${m !== t.mode ? ' data-changed' : ''}><th scope="row"><button class="link tbl-title" data-act="open-card" data-card="${c.id}">${no ? `<span class="tri-no">${no}</span>` : ''}${esc(c.title)}</button><span class="tbl-sub">${facts.map((x) => `<span>${esc(x)}</span>`).join('')}</span></th>
      <td data-l="제안"><b class="tri-ai">${MODES[t.mode].name}</b>${t.check ? badge('확인 필요', 'warn', true) : ''}<small>${esc(t.why.join(', '))}</small></td>
      <td data-l="처리">${pick}${m !== t.mode ? `<small class="tri-note">제안과 다르게 정했어요</small>` : ''}</td>
      <td data-l="받는 쪽">${who(p.routes[c.id])}</td></tr>`; }).join('')}</tbody></table></div></section>`;
}

const pill = (good, text) => `<span class="trade-pill" data-good="${good}">${icon(good ? 'trending-up' : 'trending-down')}${esc(text)}</span>`;
const tradePills = (t, max = 2) => `${t.gains.slice(0, max).map((x) => pill(true, x)).join('')}${t.losses.slice(0, max).map((x) => pill(false, x)).join('')}` || '<span class="faint">센 값이 같아요</span>';

// 표 아래: 추천이 바뀌는 때, 다른 대안을 고르면 얻는 것과 내주는 것, 규칙으로 만든 대안.
// 순서대로만 견주면 한 줄로는 왜 이것인지 다 말할 수 없어서, 값이 얼마나 달라지면 뒤집히는지와 무엇을 맞바꾸는지를 함께 적는다.
function notesHTML(cmp, flip, edit) {
  const label = (id) => planLabel(cmp.alts.find((x) => x.id === id) || cmp.made.find((x) => x.id === id));
  const flipBox = flip.list.length ? `<section class="cmp-note"><h3>추천이 바뀌는 때 ${info('flip')}</h3><ul>${flip.list.map((f) => `<li>${esc(f.text)}</li>`).join('')}</ul></section>` : '';
  const tradeBox = cmp.trade.length ? `<section class="cmp-note"><h3>다른 대안을 고르면</h3><ul>${cmp.trade.map((t) => `<li><b>${esc(label(t.id))}</b><span class="trade-pills">${tradePills(t)}</span></li>`).join('')}</ul></section>` : '';
  const more = cmp.made.filter((m) => !m.shown);
  const madeBox = more.length ? `<section class="cmp-note cmp-made"><h3>규칙으로 만든 대안 ${info('made')}</h3><ul>${more.map((m) => `<li><b>${esc(planLabel(m))}</b><span class="trade-pills">${tradePills(m.versus)}</span>${edit ? `<button class="btn" data-size="sm" data-act="plan-add" data-id="${m.id}">표에 넣어 견주기</button>` : ''}</li>`).join('')}</ul></section>` : '';
  const rest = tradeBox || madeBox ? `<details class="more cmp-more"><summary>다른 대안과 견주기${more.length ? `, 만든 대안 ${more.length}개` : ''}</summary><div class="cmp-notes">${tradeBox}${madeBox}</div></details>` : '';
  return flipBox || rest ? `${flipBox ? `<div class="cmp-notes">${flipBox}</div>` : ''}${rest}` : '';
}

// 인력 대안 비교. 줄마다 세어서 나온 값이다. 조건을 지키지 못한 대안은 고를 수 없다.
// mid: 조건 스위치. 대안 표 바로 위에 놓아, 켜고 끌 때 표가 바뀌는 것이 함께 보이게 한다. ask: 먼저 볼 것을 바꾸기 전에 묻는 말.
export function plansHTML(p, cmp, a, edit, mid = '', flip = { list: [] }, ask = '') {
  const cols = cmp.alts, st = a.staffing, sel = (x) => x.id === p.objective;
  const top = `<div class="cmp-top"><h2 class="q-text">${cmp.none ? '받을 사람이 필요 없어요' : `누가 받을지 대안 ${countWord(cols.length)}을 같은 조건에서 견줬어요`} ${info('staffing')}</h2>
      <div class="cmp-pri"><span>먼저 볼 것</span><div class="seg" role="group" aria-label="먼저 볼 것" style="--i:${AIMS.findIndex((o) => o.id === cmp.aim)};--n:${AIMS.length}">${AIMS.map((o) => `<button aria-pressed="${cmp.aim === o.id}" data-act="priority" data-id="${o.id}" title="${esc(o.hint)}"${edit ? '' : ' disabled'}>${esc(o.name)}</button>`).join('')}</div></div></div>${ask}`;
  if (cmp.none) return `<section class="cmp" aria-label="대안 비교">${top}${mid}<p class="cmp-why" aria-live="polite"><b>인계할 카드가 없어요.</b> 카드를 모두 자동화하거나 끝내기로 해서, 사람을 새로 들이거나 옮기지 않아도 돼요.</p></section>`;
  const td = (x, k, html, tone = '') => `<td data-sel="${sel(x)}"${cmp.tops[k]?.includes(x.id) ? ' data-top' : ''}${tone ? ` data-tone="${tone}"` : ''}>${html}</td>`;
  const row = (label, k, f, tone) => `<tr><th scope="row">${label}</th>${cols.map((x) => td(x, k, f(x), tone ? tone(x) : '')).join('')}</tr>`;
  const nums = (x, m) => p.ctx.cards.filter((c) => x.modes[c.id] === m).map((c) => (c.no ? `${Number(c.no)}번` : c.short || c.title)).join(', ');
  const work = (x) => MODE_IDS.filter((m) => x.counts[m]).map((m) => `<span class="plan-line">${MODES[m].name} <b>${x.counts[m]}장</b><small>${esc(nums(x, m))}</small></span>`).join('');
  const staff = (x) => `<span class="cmp-who">${x.who.map((id) => `<span>${avatar(id)}${esc(people[id].name)}</span>`).join('')}</span><small class="plan-sub">${x.hires ? `추가 인력 ${x.hires}명` : '추가 인력 없음'}${x.reviewer ? `, ${esc(people[x.reviewer.who].name)} 님이 주 1회 리뷰` : ''}</small>`;
  const settle = (x) => { const d = Object.values(x.days).sort((u, v) => (v.total ?? 9999) - (u.total ?? 9999))[0]; if (!d) return '넘길 카드가 없어요'; if (x.settle == null) return '받을 시간이 없어요<small class="plan-sub">하던 일이 가용 시간을 다 채워요</small>';
    const parts = d.together ? [d.join ? `투입까지 ${d.join}일` : '', `리뷰를 받으며 교육 ${d.course}일과 익히기 ${d.study}일을 함께`] : [d.join ? `투입까지 ${d.join}일` : '', d.course ? `도메인 교육 ${d.course}일` : '', `익히는 데 ${d.study}일`];
    return `<span title="${esc(parts.filter(Boolean).join(', '))}">평일 <b>${x.settle}일</b> 뒤</span><small class="plan-sub">${fmtDay(x.date)}</small>`; };
  const cross = (x) => (x.cross.events.length ? `${esc(shortOf(x.cross.project))} 일정 <b>${x.cross.events.length}건</b>이 평일 ${x.cross.days}일 밀려요<small class="plan-sub">${esc(x.cross.events.map((e) => `${e.label} ${fmtShort(e.day)}`).join(', '))}</small>`
    : x.borrow ? `일정은 그대로<small class="plan-sub">${esc(shortOf(x.borrow.project))}에서 ${esc(people[x.borrow.who].name)} 님의 남는 시간 주 ${x.borrow.spare}시간 가운데 ${x.borrow.hours}시간을 ${x.borrow.weeks}주 동안 써요${x.borrow.locked ? '. 일정을 바꿀 수 없는 프로젝트라 남는 시간 안에서만 써요' : ''}</small>` : '영향 없음');
  const cust = (x) => [x.alone.length ? `도메인이 처음인 사람이 혼자 <b>${x.alone.length}장</b>` : '', x.reviewed.length ? `도메인이 처음인 사람이 리뷰를 받으며 <b>${x.reviewed.length}장</b>` : '', x.autoCust.length ? `에이전트가 <b>${x.autoCust.length}장</b>` : ''].filter(Boolean).join(', ') || '도메인을 아는 사람이 봐요';
  const load = (x) => (x.busiest ? `${esc(people[x.busiest.id].name)} <b>${esc(x.busiest.hours)} / ${esc(x.busiest.cap)}시간</b>${meter(x.busiest.cap > 0 ? x.busiest.hours / x.busiest.cap : 1, x.busiest.pct > LOAD_LIMIT ? 'danger' : '')}` : '없음');
  const best = cmp.alts.find((x) => x.id === cmp.best);
  const offParts = cmp.offPrefer ? [cmp.offPrefer.alone ? `도메인이 처음인 사람이 고객 영향 카드 ${cmp.offPrefer.alone}장을 혼자 맡아요` : '', cmp.offPrefer.auto ? `에이전트가 고객 영향 카드 ${cmp.offPrefer.auto}장을 맡아요` : ''].filter(Boolean) : [];
  const off = cmp.offPrefer ? `<span class="cmp-off" title="${esc(offParts.join('. '))}">${icon('triangle-alert')}적어 둔 선호(${esc((st.prefer || []).join(', '))})와는 어긋나요</span>` : '';
  return `<section class="cmp" aria-label="대안 비교">${top}
    <p class="plan-given"><span>목적 <b>${esc(st.goal || '')}</b></span>${(st.prefer || []).length ? `<span>선호 <b>${esc(st.prefer.join(', '))}</b></span>` : ''}<span>제약 <b>추가 인력 최대 ${st.maxHires}명, 고객 마감 ${fmtDay(st.deadline)}</b></span>${cmp.forced ? `<span class="plan-forced">${icon('zap')}조건이 먼저 볼 것을 바꿨어요</span>` : ''}</p>
    ${mid}
    <div class="cmp-scroll"><table class="cmp-table plan-table" data-cols="${cols.length}"><thead><tr><td></td>${cols.map((x) => `<th scope="col" data-sel="${sel(x)}"${x.broken.length ? ' data-out' : ''}${x.made ? ' data-made' : ''}><span class="plan-tag">${esc(x.tag)}</span><b>${esc(x.name)}</b><small>${esc(x.made ? `${people[x.reviewer.who].name} 님을 옮기지 않고 리뷰만 받아요` : x.note || x.cross.note || (x.who.length > 1 ? '지금 팀이 나눠 받아요' : ''))}</small>
        <span class="cmp-tags">${x.id === cmp.best && !x.broken.length ? badge('추천', 'accent') : ''}${sel(x) ? badge('고른 대안', 'success') : ''}${x.made ? badge('규칙으로 만든 대안', '', true) : ''}${x.broken.length ? badge('조건 위반', 'danger', true) : ''}</span>${x.made && x.added && edit ? `<button class="link plan-drop" data-act="plan-drop" data-id="${x.id}">표에서 빼기</button>` : ''}</th>`).join('')}</tr></thead>
      <tbody>${row('업무 처리', '', work)}
        ${row('받는 사람', '', staff)}
        ${row('자리 잡는 날', 'days', settle, (x) => (x.settle == null ? 'danger' : ''))}
        ${row('다른 프로젝트', 'cross', cross, (x) => (x.cross.events.length ? 'warn' : ''))}
        ${row('고객 영향이 있는 카드', 'alone', cust, (x) => (x.alone.length ? 'warn' : ''))}
        ${row('가장 큰 부담', 'load', load, (x) => (x.busiest?.pct > LOAD_LIMIT ? 'danger' : ''))}
        ${row('지키지 못한 조건', '', (x) => x.broken.map((b) => esc(b.text)).join(', ') || '없음', (x) => (x.broken.length ? 'danger' : ''))}
        <tr class="cmp-pick"><td></td>${cols.map((x) => `<td data-sel="${sel(x)}">${sel(x) ? `<span class="cmp-on">${icon('check')}위 표에 놓였어요</span>` : x.broken.length ? '<span class="faint">고를 수 없어요</span>' : edit ? `<button class="btn" data-size="sm" data-act="objective" data-id="${x.id}">이 대안 고르기</button>` : ''}</td>`).join('')}</tr></tbody></table></div>
    <p class="cmp-why" aria-live="polite"><b>추천은 ${esc(planLabel(best))}${pp(planLabel(best), '이에요/예요')}.</b> ${esc(whyOf(cmp))}
      ${edit && !p.followed && p.objective !== cmp.best ? `<button class="link" data-act="objective" data-id="">추천 따르기</button>` : ''}${off}</p>
    ${notesHTML(cmp, flip, edit)}</section>`;
}
