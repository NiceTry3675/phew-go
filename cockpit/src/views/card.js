// 인수인계 카드. 앞면은 육하원칙(무엇을, 왜, 언제, 누가, 어디서, 어떻게), 펼친 브리프는 상황, 배경, 평가, 제안 네 묶음이다.
// 정해진 틀로 넘기면 빠뜨리는 것이 줄어든다는 연구(I-PASS, SBAR)를 따랐다. 근거는 근거와 측정 화면에 있다.
import { people, work } from '../data.js';
import { act, onSeat } from '../store.js';
import { importance, variables, relLabel, nameOf, slackOf, sixW, filled, FIELD, SPECIAL } from '../engine.js';
import { grounded } from '../knowledge.js';
import { esc, icon, markup, vtoken, ptag, level, src, due, who, badge, info, toast } from '../ui.js';

const md = (iso) => { const x = new Date(iso + 'T00:00:00'); return `${x.getMonth() + 1}월 ${x.getDate()}일`; };
const evidenceCount = (c) => new Set(['due', 'next', 'done', 'approver', 'rule', 'testDay'].flatMap((k) => c[k]?.src || []).concat(c.files.flatMap((x) => x.src || []), (c.contacts || []).flatMap((x) => x.src || []), c.inputs || [])).size;
// 업무의 종류. 카드의 겉, 연 카드, 묶어 보기가 같은 이름을 쓴다: [이름, 아이콘, 설명]
export const KINDS = { deadline: ['마감이 있는 일', 'flag', '날짜가 정해진 일'], inbox: ['문의와 응대', 'messages-square', '물어 오면 답하고 챙기는 일'], skill: ['되풀이하는 일', 'repeat', '순서가 정해져 있어 에이전트가 배우는 일'] };
export const kindOf = (card) => (card.kind === 'skill' ? 'skill' : card.due?.v ? 'deadline' : 'inbox');
// 받는 사람을 부르는 말은 둘뿐이다: 수락하기 전에는 받을 사람, 수락한 뒤에는 받은 사람
export const recvWord = (hstate) => (['accepted', 'approved'].includes(hstate) ? '받은 사람' : '받을 사람');
const HSTATE = { requested: ['응답 기다리는 중', ''], accepted: ['수락함', 'success'], declined: ['거절함', 'danger'], approved: ['승인됨', 'success'], rejected: ['반려됨', 'danger'], auto: ['에이전트가 처리', 'accent'], mine: ['내가 처리', ''], ended: ['종료', ''], kept: ['보관', ''] };
export const hbadge = (st) => (HSTATE[st] ? badge(HSTATE[st][0], HSTATE[st][1]) : '');

// 칸의 정보 상태. 채워짐(초록): 정보가 있다. 빈칸(빨강): 채워야 한다. 확인 전(노랑): AI가 넣었고 사람이 아직 확인하지 않았다.
// 초록은 정보가 있다는 뜻이지 사실을 검증했다는 뜻이 아니다. 중요도와는 따로 센다.
const GUESS = { what: ['done'], when: ['due'], who: ['approver'], how: ['next', 'rule'] };
export const sixState = (card) => sixW(card).map((w) => ({ ...w, s: !w.ok ? 'need' : (GUESS[w.key] || []).some((k) => card[k]?.v && card[k].by === 'guess') ? 'check' : 'ok' }));
export const S_LABEL = { ok: '채워짐', need: '빈칸', check: '확인 전' };
export const S_ICON = { ok: 'circle-check', need: 'circle-alert', check: 'circle-help' };
// 육하원칙 점검: 여섯 칸의 상태를 한 줄로
export function sixHTML(card) {
  const six = sixState(card), by = (s) => six.filter((x) => x.s === s).map((x) => x.label);
  return `<span class="six" role="img" aria-label="육하원칙 여섯 칸 가운데 ${by('ok').length}칸이 채워졌어요${by('need').length ? `. 빈칸: ${by('need').join(', ')}` : ''}${by('check').length ? `. 확인 전: ${by('check').join(', ')}` : ''}">${six.map((x) => `<i data-s="${x.s}" title="${S_LABEL[x.s]}">${x.label}</i>`).join('')}</span>`;
}
// 빈칸마다 무엇이 왜 비었는지. 파일은 이름과 까닭을 함께 적는다 (내 PC에만 있음, 위치 모름)
export function blankNotes(card) {
  const need = (k) => card.required.includes(k) && !filled(card, k), out = [];
  if (need('done')) out.push(FIELD.done);
  if (!card.why) out.push(FIELD.why);
  if (need('due')) out.push(FIELD.due);
  for (const x of (card.conflicts || []).filter((c) => !c.resolved)) out.push(`${x.label}, 자료마다 달라요`);
  if (need('approver')) out.push(FIELD.approver);
  const files = (card.files || []).filter((x) => (x.local && !x.kept) || !x.where);
  for (const x of files) out.push(`${x.name}, ${x.local && !x.kept ? '내 PC에만 있어요' : '위치를 아직 몰라요'}`);
  if (!files.length && need('files')) out.push(FIELD.files);
  if (need('next')) out.push(FIELD.next);
  if (need('rule')) out.push(FIELD.rule);
  const open = (card.faq || []).filter((x) => !x.a).length; if (open) out.push(`답이 없는 물음 ${open}개`);
  return out;
}

// 칸 하나를 직접 채우거나 고치는 입력. 무엇을 넣는 칸인지 이름표와 예시를 붙인다.
const HINT = { done: '끝났다고 볼 수 있는 모습', why: '늦어지면 생기는 일', next: '받은 사람이 가장 먼저 할 일', rule: '판단이 필요할 때의 기준', approver: '승인하는 사람' };
let editing = null; // 지금 고치고 있는 칸 (카드 번호:칸)
onSeat(() => { editing = null; });
function fieldForm(card, key, value = '', label0 = '') {
  const label = label0 || FIELD[key] || key, id = `f-${card.id}-${key}`;
  const control = key === 'due' ? `<input class="input" id="${id}" name="v" type="date" value="${esc(value)}">`
    : `<input class="input" id="${id}" name="v" value="${esc(value)}" placeholder="${esc(HINT[key] || '')}"${key === 'approver' ? ' list="people-list"' : ''}>`;
  return `<form class="fv-form" data-submit="field" data-card="${card.id}" data-key="${key}"><label for="${id}">${esc(label)}</label>${control}<button class="btn" data-size="sm" type="submit">넣기</button>${value ? `<button class="btn" data-size="sm" data-variant="ghost" type="button" data-act="edit-cancel">그만두기</button>` : ''}</form>`;
}
// 항목 값 하나. 비어 있으면 그 자리에서 바로 넣을 수 있고, AI가 추정한 값은 '확인 전'으로 둔다.
const empty = (card, o, key) => (o.owner && (key || o.team) ? fieldForm(card, key || 'files') : `<span class="fv" data-state="empty">빈칸</span>${o.owner ? ` <button class="link xs" data-act="ask-card" data-card="${card.id}">답하러 가기</button>` : ''}`);
const editField = (card, key, o) => (o.owner ? ` <button class="src fv-edit" type="button" data-act="edit-field" data-card="${card.id}" data-key="${key}" aria-label="${esc(FIELD[key] || key)} 직접 입력">직접 입력</button>` : '');
function fv(card, key, o) {
  const f = card[key], fresh = o.fresh?.card === card.id && o.fresh.field === key ? ' data-fill' : '';
  if (o.owner && editing === `${card.id}:${key}`) return fieldForm(card, key, f?.v || '');
  if (!f?.v) return empty(card, o, key);
  const text = key === 'due' ? due(card._due || f.v, o.today) : markup(f.v);
  const g = f.src?.length ? grounded(f.v, f.src) : null;
  if (f.by === 'guess') return `<span class="fv" data-state="ai"${fresh}>${text}</span> ${badge('확인 전', 'warning', true)}${o.owner ? ` <button class="link xs" data-act="confirm-field" data-card="${card.id}" data-key="${key}">맞아요</button>` : ''}${editField(card, key, o)}`;
  const evidence = o.owner && f.by === 'me' && !f.src?.length ? '' : src(f.src, f.by, g?.state === 'ok');
  return `<span class="fv"${fresh}>${text}</span> ${evidence}${editField(card, key, o)}`;
}

export function cardHTML(card, o) {
  const c = o.ctx.cards.find((x) => x.id === card.id) || card;
  const imp = importance(c, o.ctx), to = o.to, rel = to && c._rel?.[to], need = (k) => card.required.includes(k);
  const whyFresh = o.fresh?.card === card.id && o.fresh.field === 'why' ? ' data-fill' : '';
  const owner = o.ctx.ab?.owner, role = owner ? work.find((w) => w.who === owner && w.p === card.project)?.task || people[owner].role : '';
  const withWho = (card.contacts || []).map((x) => `${nameOf(x.id)}${x.role ? ` (${x.role})` : ''}`);
  const st = Object.fromEntries(sixState(card).map((w) => [w.key, w.s]));
  const dt = (k, label) => `<dt><span class="w-mark" data-s="${st[k]}" title="${S_LABEL[st[k]]}">${icon(S_ICON[st[k]])}<span class="sr-only">${S_LABEL[st[k]]}, </span></span>${label}</dt>`;
  const fileRow = (x) => `<span>${icon('file-text')}${vtoken(x.name, 'file')}<small${x.where && !(x.local && !x.moved) ? '' : ' class="fv" data-state="empty"'}>${esc(x.local && !x.moved ? '내 PC에만 있어요' : x.where || '위치를 아직 몰라요')}</small></span>`;
  const front = `
    <div class="mcard-front">
      <div class="mcard-top">${ptag(card.project)}<span>${KINDS[o.kind || kindOf(card)][0]}</span></div>
      <h3 class="mcard-title">${esc(card.title)}</h3>
      <dl class="mcard-info">${owner ? `<div><dt>담당</dt><dd>${esc(nameOf(owner))}</dd></div><div><dt>직무</dt><dd>${esc(role)}</dd></div>` : ''}<div><dt>주기</dt><dd>${esc(card.cycle || (card.due?.v ? '한 번' : '상시'))}</dd></div><div><dt>걸리는 시간</dt><dd>${card.hours}시간</dd></div></dl>
      <dl class="mcard-key">
        <div data-s="${st.what}">${dt('what', '무엇을')}<dd>${need('done') || c.done?.v ? fv(c, 'done', o) : '<span class="fv">맡은 동안 끊기지 않게</span>'}</dd></div>
        <div data-s="${st.why}">${dt('why', '왜')}<dd>${o.owner && editing === `${card.id}:why` ? fieldForm(card, 'why', card.why) : card.why ? `<span class="fv mcard-why"${whyFresh}>${markup(card.why)}</span>${editField(card, 'why', o)}` : empty(card, o, 'why')}</dd></div>
        <div data-s="${st.when}">${dt('when', '언제')}<dd>${need('due') || card.due?.v ? fv(c, 'due', o) : `<span class="fv">${o.team ? esc(card.cycle || '상시') : '자리를 비운 동안 내내'}</span>`}</dd></div>
        <div data-s="${st.who}">${dt('who', '누가')}<dd>${to ? `<span class="mcard-to">${SPECIAL[to] ? (o.team && to === 'agent' ? '초안은 ' : '') : `${recvWord(o.hstate)} `}<b>${esc(nameOf(to))}</b>${o.soft ? '<small>추천, 확정 전</small>' : ''}${rel ? `<small>관련도 ${relLabel(rel.v * 100)}</small>` : ''}</span>` : ''}<span class="mcard-to">${c.approver?.v || !need('approver') || !o.owner ? '승인 ' : ''}${need('approver') || c.approver?.v ? fv(c, 'approver', o) : '<span class="fv">필요 없음</span>'}</span>${withWho.length ? `<span class="mcard-with">함께 ${esc(withWho.join(', '))}</span>` : ''}</dd></div>
        <div data-s="${st.where}">${dt('where', '어디서')}<dd class="mcard-files">${card.files.length ? card.files.map(fileRow).join('') : card.systems?.length ? '' : need('files') ? empty(card, o) : '<span class="fv">정해진 자료 없음</span>'}${o.team && o.owner && card.files.length && need('files') && !filled(card, 'files') ? fieldForm(card, 'files') : ''}${(card.systems || []).map((x) => `<small>${icon('monitor')} ${esc(x)}</small>`).join('')}</dd></div>
        <div data-s="${st.how}">${dt('how', '어떻게')}<dd>${o.team && o.owner ? (card.faq || []).filter((x) => !x.a).map((x) => fieldForm(card, `faq:${x.id}`, '', `물음에 답하기: ${x.q}`)).join('') : ''}${fv(c, 'next', o)}${need('rule') ? `<span class="mcard-to">${c.rule?.v || !o.owner ? '판단 기준 ' : ''}${fv(c, 'rule', o)}</span>` : ''}${card.steps?.length ? `<ol class="mcard-steps">${card.steps.map((x) => `<li>${markup(x)}</li>`).join('')}</ol>` : ''}</dd></div>
      </dl><datalist id="people-list">${Object.values(people).filter((x) => !x.external).map((x) => `<option value="${esc(x.name)} 님"></option>`).join('')}</datalist><dl hidden>
      </dl>
    </div>
    <div class="mcard-foot">${level(imp)}${o.hstate ? hbadge(o.hstate) : ''}</div>`;
  if (o.mode === 'front') return `<article class="mcard" data-card="${card.id}">${front}</article>`;

  const vars = variables(c, o.ctx);
  const files = card.files.map((x) => `<li>${icon('file-text')}<div>${vtoken(x.name, 'file')}<br><small${x.where ? '' : ' class="fv" data-state="empty"'}>${esc(x.where || '위치를 아직 몰라요')}${x.moved ? ' (방금 옮겼어요)' : ''}</small>${x.local && !x.moved ? `<br><small class="fv" data-state="empty">내 PC에만 있어요</small>` : ''} ${src(x.src, x.by)}</div></li>`).join('');
  const systems = (card.systems || []).map((x) => `<li>${icon('monitor')}<div>${markup(x)}</div></li>`).join('');
  const contacts = (card.contacts || []).map((x) => `<li>${who(x.id)}<div><small>${esc(x.role || '')}${x.note ? `, ${esc(x.note)}` : ''}</small> ${src(x.src)}</div></li>`).join('');
  const faq = (card.faq || []).map((x) => `<li>${icon(x.a ? 'check' : 'circle-help')}<div>“${esc(x.q)}” <small>${esc(nameOf(x.asker))}</small><br>${x.a ? `<small>${markup(x.a)}</small> ${x.found ? src(x.src) : ''}` : '<small class="fv" data-state="empty">아직 답이 없어요</small>'}</div></li>`).join('');
  const fold = (title, sub, body, open) => `<details class="brief-fold"${open ? ' open' : ''}><summary><b>${title}</b><span>${sub}</span></summary><div class="brief-body">${body}</div></details>`;
  const sec = (h, body) => `<section class="brief-sec"><h4>${h}</h4>${body}</section>`;
  // 카드의 겉에서 뺀 수(근거, 조심할 것, 순서, 묻고 답하기)는 접힌 줄의 머리에 적는다
  const nSrc = o.src ?? evidenceCount(card), nCaut = card.cautions?.length || 0, nStep = card.steps?.length || 0, nFaq = (card.faq || []).filter((x) => x.a).length;
  // 상황: 지금 어디까지 왔나, 계산에 쓰이는 값
  const S = sec('지금', `<p>${markup(card.summary)}</p>`)
    + sec('핵심 변수', `<table class="vars"><tbody>${vars.map((v) => `<tr><th scope="row">${esc(v.name)}</th><td>${vtoken(v.value, v.type)}${v.note ? ` <small>${esc(v.note)}</small>` : ''}</td><td class="vars-used">${esc(v.used.join(', '))}</td></tr>`).join('')}</tbody></table>`);
  // 배경: 얽힌 사람, 자료가 있는 곳, 근거 원문
  const B = (contacts ? sec('얽힌 사람', `<ul>${contacts}</ul>`) : '')
    + sec('자료가 있는 곳', files || systems ? `<ul>${files}${systems}</ul>` : '<p class="fv" data-state="empty">문서 위치를 아직 몰라요</p>')
    + sec(`근거 원문 ${nSrc}건 ${info('ground')}`, `<p class="brief-note">값 옆의 표시를 누르면 원문을 볼 수 있어요. 체크가 붙은 값은 원문과 대조했어요.</p>`);
  // 평가: 얼마나 중요한가, 무엇을 조심해야 하나
  const gapA = (card.conflicts || []).some((x) => !x.resolved);
  const A = sec(`중요도 ${imp.label}`, `<p>${imp.factors.length ? esc(imp.factors.join(', ')) : '급한 조건이 없어요'}</p>`)
    + (card.cautions?.length ? sec('조심할 것', `<ul>${card.cautions.map((x) => `<li>${icon('triangle-alert')}<div>${markup(x)}</div></li>`).join('')}</ul>`) : '')
    + ((card.conflicts || []).some((x) => !x.resolved) ? sec('자료마다 다른 값', `<ul>${card.conflicts.filter((x) => !x.resolved).map((x) => `<li>${icon('calendar-days')}<div>${esc(x.label)} <span class="fv" data-state="empty">어느 쪽이 맞는지 아직 몰라요</span> ${src([x.a.src, x.b.src])}</div></li>`).join('')}</ul>`) : '');
  // 제안: 이렇게 하면 된다, 이렇게 물으면 이렇게 답한다
  const gapR = (card.faq || []).some((x) => !x.a);
  const R = (card.steps?.length ? sec(`하는 순서${card.skill ? ` <span class="faint">스킬 ‘${esc(card.skill.name)}’, 예행연습 ${esc(card.skill.rehearsal)}, 권한 ${esc(card.skill.grade)}</span>` : ''}`, `<ol>${card.steps.map((s) => `<li><div>${markup(s)}</div></li>`).join('')}</ol>`) : sec('하는 순서', '<p class="brief-note">정해진 순서가 없어요. 화면으로 가르치면 여기에 채워져요.</p>'))
    + (faq ? sec('이렇게 물으면', `<ul>${faq}</ul>`) : '');
  const brief = `<div class="mcard-brief">${fold('상황', '지금 어디까지', S, false)}${fold('배경', `근거 ${nSrc}건`, B, false)}${fold('평가', nCaut ? `조심할 것 ${nCaut}` : '중요도와 까닭', A, gapA)}${fold('제안', [nStep ? `순서 ${nStep}` : '', nFaq ? `묻고 답하기 ${nFaq}` : ''].filter(Boolean).join(', ') || '하는 순서와 답', R, gapR)}</div>`;
  return `<article class="mcard" data-card="${card.id}">${front}${brief}</article>`;
}

// 보드와 목록에 쓰는 작은 카드
export function kcardHTML(card, o) {
  const c = o.ctx.cards.find((x) => x.id === card.id) || card, imp = importance(c, o.ctx), s = slackOf(c, o.ctx), rel = o.to && c._rel?.[o.to];
  // 왜 여기인가: 사람은 관련도와 가장 큰 이유 하나, 에이전트는 스킬, 출발 전은 기한
  const why = rel ? `관련도 ${relLabel(rel.v * 100)}${rel.top ? `, ${rel.top}` : ''}` : o.to === 'agent' && card.skill ? `가르친 스킬 ‘${card.skill.name}’` : o.to === 'pre' ? '기한이 가까워 떠나기 전에 끝내요' : '';
  return `<button class="kcard" data-act="open-card" data-card="${card.id}" data-suggested="${!!o.suggested}" style="view-transition-name:k-${card.id}" aria-label="${esc(card.title)}, 중요도 ${imp.label}${o.suggested ? ', 추천이고 아직 확정 전' : ''}">
    <span class="kcard-meta">${ptag(card.project)}</span>
    <span class="kcard-title">${esc(card.title)}</span>
    ${why ? `<span class="kcard-why">${esc(why)}</span>` : ''}${o.draft ? `<span class="kcard-mode">${icon('bot')}에이전트가 초안, 사람이 확인</span>` : ''}
    <span class="kcard-meta">${c._due ? `<span${s != null && s <= 1 ? ' class="fv" data-state="empty"' : ''}>${md(c._due)}까지</span>` : '<span>상시</span>'}${level(imp)}${o.hstate ? hbadge(o.hstate) : ''}</span>
  </button>`;
}

// 칸을 그 자리에서 직접 넣고 고친다
export const actions = {
  'edit-field'(el) { editing = `${el.dataset.card}:${el.dataset.key}`; act.refresh(); },
  'edit-cancel'() { editing = null; act.refresh(); },
};
export const submits = {
  field(form) {
    const v = form.elements.v.value.trim(); if (!v) return;
    editing = null;
    if (act.setField(form.dataset.card, form.dataset.key, v)) toast('카드에 넣었어요', { act: 'undo', label: '되돌리기' });
  },
};
