// 인수인계 준비: 자료, 카드, 질문, 받을 사람. 한 줄로 이어지는 네 단계다.
// 자료: AI가 찾아 둔 자료(프로젝트 보드, 문서, 캘린더, 슬랙, 메일)를 한 건씩 확인하고, 파일과 글을 직접 넣는다.
// 카드: 자료가 한곳으로 모여 카드가 찍혀 나오고, AI가 만든 카드를 사람이 한 장씩 검토한다.
import { projects, messages, samples, work, people } from '../data.js';
import { repositoryHTML } from './repository.js';
import { state, ab, live, ctx, openQuestions, isOwner, act, makeCards, plan, preDay, amPm, onSeat, visibleAbsences } from '../store.js';
import { importance, nameOf, pp, fmtShort, fmtDay, filled, FIELD, parseDay } from '../engine.js';
import { ai, draftSkill, readInput, extractRemote, predictRemote, extractInput, single, clip } from '../adapter.js';
import { $, $$, esc, icon, paint, markup, vtoken, ptag, level, meter, badge, src, toast, logo, reduced, info, CH, avatar, openPop } from '../ui.js';
import { sixHTML, sixState, S_LABEL, S_ICON } from './card.js';
import { routeStep } from './routing.js';
import { filePreview } from '../filepreview.js';

export const TABS = [['collect', '자료'], ['cards', '카드'], ['interview', '질문'], ['route', '대안 비교']]; // 넷째는 넘어가는 카드를 누가 받을지 대안을 견줘 정하는 단계다
const drafts = { free: '', title: '', skill: '', note: '' };
const skipped = new Set(), reading = new Set(); // reading: 모델이 다시 읽고 있는 자료
let gen = null, genTimers = [], justDone = false, lastAdded = null, thinking = false;
const T = { stream: null, video: null, timer: null, last: null, steps: [], draft: null, answers: {}, error: '' };
const drafting = single(); // 스킬 초안은 한 번에 하나만 만든다
const TEXT_FILE = /\.(txt|md|csv|tsv|json|log|eml|html?|ya?ml)$/i;

// ---------------------------------------------------------------- 1. 자료 (AI가 찾은 것 확인하기, 직접 넣기)
const useItems = (s, l) => s.items.filter((id) => !l.excluded[id]);
function boardBody(a) { // 프로젝트 보드: 진척과 내 담당 업무. 여기서 카드의 뼈대가 나온다
  return `<ul class="board-rows">${projects.filter((p) => p.board).map((p) => { const mine = work.filter((w) => w.p === p.id && w.who === a.owner).map((w) => w.task).join(', ');
    return `<li>${ptag(p.id)}<span class="board-prog">${meter(p.progress)}<small>진척 ${Math.round(p.progress * 100)}%</small></span><span class="board-task">${esc(mine || '담당 업무 없음')}</span><small>${esc(p.left)}</small></li>`; }).join('')}</ul>`;
}
function sourceGroup(s, a, l, can) {
  const on = !!l.sourcesOn[s.id], use = useItems(s, l), needs = !s.auto && !l.seen[s.id] && on && !l.collected;
  const state_ = s.auto ? badge('자동으로 허락됨', 'success', true) : needs ? badge('확인해 주세요', 'warning', true) : on ? badge('확인함', '', true) : badge('읽지 않음', '', true);
  const rows = s.items.map((id) => { const m = messages[id], off = !!l.excluded[id];
    return `<li data-off="${off || !on}"><label><input type="checkbox" data-change="item" data-id="${id}"${off ? '' : ' checked'}${can && on ? '' : ' disabled'}><span><b>${esc(m.title)}</b><small>${esc(m.where)}, ${esc(m.from)}, ${esc(m.at)}</small></span></label>
      <button class="btn" data-size="sm" data-act="src" data-id="${id}" aria-label="${esc(m.title)} 내용 미리보기">${icon('eye')}미리보기</button>
      ${m.files?.length ? `<div class="source-files">${m.files.map((f, i) => `<button class="chip" data-act="source-file" data-id="${id}" data-file="${i}">${icon('file-code')}<span>${esc(f.path)}</span><small>${f.lines}줄</small></button>`).join('')}</div>` : ''}</li>`; }).join('');
  return `<li class="srcgrp" data-on="${on}"><details data-src="${s.id}"${state.srcOpen === s.id ? ' open' : ''}>
      <summary data-act="see-source" data-id="${s.id}"><span class="source-ic">${icon(s.icon, 20)}</span><span class="source-body"><b>${esc(s.name)}</b><span>${esc(s.scope)}</span></span>${state_}<span class="source-view">${icon('folder-open')}파일 보기</span><span class="srcgrp-n">${on ? `${use.length}건` : '끔'}</span></summary>
      <div class="srcgrp-body">${s.id === 'board' ? boardBody(a) : ''}<ul class="srcitems">${rows}</ul>${s.skipped ? `<p class="source-guard">${icon('shield-check')}${esc(s.skipped)}</p>` : ''}</div></details>
    <button class="switch" role="switch" aria-checked="${on}" aria-label="${esc(s.name)} 읽기" data-act="source" data-id="${s.id}"${can ? '' : ' disabled'}></button></li>`;
}
function inputRow(i, l) {
  const x = readInput(i), made = l.collected && l.cards.some((c) => c.id === `in_${i.id}`), busy = reading.has(i.id);
  const found = [ptag(x.project), x.due ? vtoken(fmtShort(x.due), 'date') : '', ...x.persons.map((id) => vtoken(nameOf(id), 'person')), ...x.named.map((f) => vtoken(f, 'file'))].filter(Boolean);
  return `<li class="input-row"${i.id === lastAdded ? ' data-new' : ''}>
    <span class="input-ic">${icon(i.kind === 'file' ? 'file-text' : 'clipboard-list', 20)}</span>
    <div class="input-body"><b>${esc(i.name)}</b><span class="input-found">${found.map((f, k) => `<span style="--d:${k}">${f}</span>`).join('')}</span>
      <small>${busy ? `<span class="reading">${icon('loader')}모델이 다시 읽고 있어요</span>` : x.by === 'model' ? 'AI가 읽었어요' : i.text ? `${i.text.length.toLocaleString('ko-KR')}자를 읽었어요` : '이름만 읽었어요. 내용은 서버가 읽어요'}${made ? ` <button class="link" data-act="open-card" data-card="in_${i.id}">카드 보기</button>` : ''}</small></div>
    <button class="icon-btn" data-act="input-drop" data-id="${i.id}" aria-label="${esc(i.name)} 빼기">${icon('x')}</button></li>`;
}
// 넣은 글의 이름은 첫 줄의 첫 문장이다. 글자 수로 자르지 않는다 (자르면 말줄임표가 붙은 이름이 카드 제목으로 간다).
const nameOfText = (t) => { const first = String(t).trim().split('\n')[0].replace(/^(제목|subject)\s*[:：]\s*/i, '').trim(); return first.split(/(?<=[.!?])\s+/)[0] || first; };
// 쓰는 대로 카드가 채워지는 미리 보기. 규칙으로 바로 읽어 보여 주고, 넣은 뒤에 모델이 연결돼 있으면 모델이 다시 읽는다.
const FRAMES = { todo: ['할 일', '제목: \n언제: \n왜: \n다음: \n끝나는 모습: \n누가: '], know: ['노하우', '제목: \n1. \n2. \n3. \n조심: \n물으면: \n답: '], ask: ['문의 응대', '제목: \n물으면: \n답: \n판단 기준: \n누가: \n자료: '] };
export function previewHTML(text) {
  const t = String(text || '').trim();
  if (!t) return `<div class="pv-empty"><p>쓰는 대로 여기에서 카드가 채워져요</p></div>`;
  const c = extractInput({ id: 'draft', kind: 'paste', name: nameOfText(t) || '새 카드', text: t }).card;
  const who = [c.approver.v ? markup(c.approver.v) : '', ...c.contacts.filter((p) => !c.approver.v.includes(people[p.id].name)).map((p) => vtoken(nameOf(p.id), 'person'))].filter(Boolean).join(' ');
  const cells = [['무엇을', c.done.v ? markup(c.done.v) : ''], ['왜', c.why ? markup(c.why) : ''], ['언제', c.due.v ? vtoken(fmtDay(c.due.v), 'date') : ''], ['누가', who], ['어디서', c.files.map((f) => vtoken(f.name, 'file')).join(' ')], ['어떻게', c.next.v ? markup(c.next.v) : '']];
  const n = cells.filter(([, v]) => v).length, know = [c.steps.length && `순서 ${c.steps.length}`, c.cautions.length && `조심할 것 ${c.cautions.length}`, c.faq.length && `묻고 답하기 ${c.faq.length}`, c.rule?.v && '판단 기준'].filter(Boolean);
  return `<article class="pv-card"><div class="mcard-top">${ptag(c.project)}<span>${c.due.v ? '마감이 있는 일' : '문의와 응대'}</span><span class="pv-fill">${meter(n / 6, n === 6 ? 'success' : '')}여섯 칸 가운데 ${n}칸</span></div>
    <h3 class="mcard-title">${esc(c.title)}</h3>
    <dl class="pv-six">${cells.map(([k, v]) => `<div data-ok="${!!v}"><dt>${k}</dt><dd>${v || '<span class="pv-none">빈칸</span>'}</dd></div>`).join('')}</dl>
    ${c.steps.length ? `<ol class="pv-steps">${c.steps.slice(0, 5).map((x) => `<li>${markup(x)}</li>`).join('')}</ol>` : ''}
    ${know.length ? `<p class="wcard-know">${icon('book-open')}<b>노하우</b>${know.map((x) => `<span>${x}</span>`).join('')}</p>` : ''}</article>`;
}
function composer(l) {
  return `<section class="composer" aria-label="직접 넣기">
    <form class="cmp-write" data-submit="input-text"><h2 class="q-text">카드로 만들 것을 넣어 주세요 ${info('compose')}</h2>
      <label class="sr-only" for="in-note">메일이나 메신저 글, 메모, 순서</label>
      <textarea class="textarea cmp-text" id="in-note" data-draft="note" placeholder="메일이나 메신저 글을 붙여 넣거나, 하는 순서와 판단 기준을 적어 주세요. 무엇이든 좋아요">${esc(drafts.note)}</textarea>
      <div class="cmp-tools"><span class="cmp-frames" role="group" aria-label="적는 틀">${Object.entries(FRAMES).map(([k, [label]]) => `<button class="chip" type="button" data-act="input-frame" data-k="${k}">${label}</button>`).join('')}</span>
        <button class="btn" data-variant="ghost" type="button" data-act="input-sample">예시 넣기</button><button class="btn" type="submit">${icon('plus')}자료에 더하기</button></div>
      <div class="cmp-more"><div class="drop" data-drop><span class="drop-ic">${icon('upload', 20)}</span><p><b>파일은 끌어다 놓으세요</b><small>글 파일은 내용까지, 다른 파일은 이름을 읽어요</small></p>
          <label class="btn">${icon('folder-open')}고르기<input type="file" multiple hidden data-change="input-files"></label></div>
        <button class="cmp-teach" type="button" data-act="go" data-view="skill">${icon('monitor-play', 20)}<span><b>화면으로 가르치기</b><small>되풀이하는 일은 한 번 해 보이면 스킬이 돼요</small></span></button></div>
    </form>
    <div class="cmp-preview"><p class="side-label">미리 보기</p><div id="pv" aria-live="polite">${previewHTML(drafts.note)}</div></div>
  </section>
  ${l.inputs.length ? `<ul class="inputs cmp-inputs">${l.inputs.map((i) => inputRow(i, l)).join('')}</ul>` : ''}`;
}
function collectStep(a, l, own) {
  const can = own && !l.confirmed, add = own && !l.confirmed; // 카드를 만든 뒤에도 자료를 다시 고를 수 있다. 새로 만들면 그때 반영된다
  if (!own && !l.collected) return `<div class="empty"><p>${esc(nameOf(a.owner))}${pp(nameOf(a.owner), '이/가')} 아직 시작하지 않았어요.</p></div>`;
  const waiting = a.sources.filter((s) => !s.auto && l.sourcesOn[s.id] && !l.seen[s.id]), total = a.sources.filter((s) => l.sourcesOn[s.id]).reduce((n, s) => n + useItems(s, l).length, 0);
  return `<div class="studio">
    <section class="hub-main" aria-label="AI가 찾은 자료">
      <h2 class="sec-title">AI가 찾은 자료 ${total}건, 맞는지 확인해 주세요 ${info('mask')}</h2>
      <ul class="srcgrps">${a.sources.map((s) => sourceGroup(s, a, l, can)).join('')}</ul>
    </section>
    ${repositoryHTML()}
    ${add ? composer(l) : ''}
  </div>
  <div class="step-foot">${own
    ? `<button class="btn" data-variant="primary" data-size="lg" data-act="collect">${l.collected ? '카드 새로 만들기' : '업무 카드 만들기'}${icon('arrow-right')}</button>${l.collected
      ? `<button class="btn" data-variant="ghost" data-act="tab" data-tab="cards">만든 카드 ${l.cards.length}장 보기</button>${l.confirmed ? '<span class="muted">새로 만들면 보낸 요청은 거둬요</span>' : ''}`
      : waiting.length ? badge(`${waiting.map((s) => s.name).join(', ')}${pp(waiting.at(-1).name, '을/를')} 확인해 주세요`, 'warning') : ''}`
    : `<button class="btn" data-variant="primary" data-size="lg" data-act="tab" data-tab="cards">카드 ${l.cards.length}장 보기${icon('arrow-right')}</button>`}</div>`;
}
// 모델이 연결돼 있으면 넣은 자료를 모델이 다시 읽는다. 먼저 규칙으로 읽은 결과를 바로 보여 주고, 모델의 답이 오면 바꾼다.
async function reread(item) {
  if (ai.mode !== 'remote' || !item.text || reading.has(item.id)) return;
  const abs = state.absenceId; reading.add(item.id); act.refresh();
  let m = null; try { m = await extractRemote(item, preDay); } catch { m = null; }
  reading.delete(item.id);
  if (m && m.title) { act.enrichInput(item.id, m, abs); toast(`모델이 ‘${item.name}’${pp(item.name, '을/를')} 다시 읽었어요`); } else act.refresh();
}
async function readFiles(files) {
  const list = [...files].slice(0, 8); if (!list.length || !isOwner() || live().confirmed) return;
  const added = [];
  let cut = 0;
  for (const f of list) { const c = TEXT_FILE.test(f.name) || f.type.startsWith('text/') ? clip(await f.text()) : clip(''); if (c.cut) cut++; added.push(act.addInput('file', f.name, c.text)); }
  lastAdded = added.at(-1).id; act.refresh(); said(list.length); if (cut) tellCut(cut); added.forEach(reread);
}
function addText(text) {
  const t = text.trim(); if (!t) return;
  const c = clip(t), item = act.addInput('paste', nameOfText(t), c.text);
  lastAdded = item.id; act.refresh(); said(1); if (c.cut) tellCut(1, c); reread(item);
}
// 길어서 앞부분만 읽은 자료가 있으면 알린다. 읽지 않은 뒷부분의 내용은 카드에 들어가지 않는다.
const tellCut = (n, c) => setTimeout(() => toast(c ? `글이 길어 앞의 ${c.text.length.toLocaleString('ko-KR')}자만 읽었어요 (전체 ${c.total.toLocaleString('ko-KR')}자)` : `자료 ${n}건은 길어서 앞의 2만 자만 읽었어요`), 1600);
const said = (k) => toast(live().collected ? `카드 ${k}장을 더했어요` : `자료 ${k}건을 넣었어요`, live().collected ? { act: 'undo', label: '되돌리기' } : null);
// 화면 어디에 놓거나 붙여 넣어도 받는다
export const setDraft = (text) => { drafts.note = text; };
export const dropFiles = (files) => (state.view === 'prep' && state.tab === 'collect' ? readFiles(files) : null);
export function paste(e) {
  if (state.view !== 'prep' || state.tab !== 'collect' || /INPUT|TEXTAREA/.test(e.target.tagName) || !isOwner() || live().confirmed) return;
  if (e.clipboardData.files.length) { e.preventDefault(); readFiles(e.clipboardData.files); return; }
  const t = e.clipboardData.getData('text/plain'); if (t.trim()) { e.preventDefault(); addText(t); }
}

// ---------------------------------------------------------------- 2. 카드가 찍혀 나오는 순간
// 왼쪽 자료에서 핵심 값이 선을 타고 가운데로 모이고, 가운데에서 눌러 찍은 카드가 오른쪽의 빈 자리를 하나씩 채운다.
// 다 찍으면 원문과 대조한 표시가 붙고, 카드는 제자리에서 검토 화면의 카드로 이어진다.
const evidenceOf = (c) => [...new Set([...(c.inputs || []), ...['due', 'next', 'done', 'approver'].flatMap((k) => c[k]?.src || []), ...c.files.flatMap((x) => x.src || []), ...(c.contacts || []).flatMap((x) => x.src || [])])].filter((id) => messages[id]);
const vtName = (id) => `pc-${String(id).replace(/[^\w-]/g, '')}`;
const pressBody = (c) => `<div class="press-card">${ptag(c.project)}<b>${esc(c.title)}</b><span class="press-vals">${c.due?.v ? vtoken(fmtShort(c.due.v), 'date') : ''}${c.files[0] ? vtoken(c.files[0].name, 'file') : ''}${c.skill ? badge('에이전트가 할 일', 'accent', true) : ''}</span><i class="press-ok">${icon('check')}</i></div>`;
const pressSlot = (c, i, on) => `<li class="press-slot" data-card="${c.id}"${on ? ' data-on' : ''} style="--d:${i}${on ? `; view-transition-name: ${vtName(c.id)}` : ''}">${on ? pressBody(c) : ''}</li>`;
const TOKEN = { cal: 'date', doc: 'file', local: 'file', me: 'file', board: 'amount', chat: 'person', mail: 'person', git: 'amount', issue: 'file', note: 'person' };
function genHTML() {
  const l = live(), a = ab(), srcs = [...a.sources.filter((s) => l.sourcesOn[s.id]).map((s) => ({ id: s.id, icon: s.icon, name: s.name, n: useItems(s, l).length })), ...(l.inputs.length ? [{ id: 'me', icon: 'file-up', name: '넣은 자료', n: l.inputs.length }] : [])];
  return `<div class="press" id="gen" aria-live="polite">
    <ul class="press-src">${srcs.map((s, i) => `<li data-src="${s.id}" style="--d:${i}">${icon(s.icon, 20)}<span>${esc(s.name)}</span><b>${s.n}건</b></li>`).join('')}</ul>
    <svg class="press-wires" id="gen-wires" aria-hidden="true"></svg>
    <div class="press-core"><div class="press-tile" id="gen-tile" style="--p:${gen.shown / gen.cards.length}"><i class="press-ring"></i>${logo(48)}</div>
      <div class="press-meta"><p class="press-status" id="gen-status">${esc(gen.say)}</p><p class="press-count"><b id="gen-n">${gen.shown}</b> / ${gen.cards.length}장</p>
        <button class="btn" data-variant="ghost" data-size="sm" data-act="gen-skip">건너뛰기</button></div></div>
    <ol class="press-out" id="gen-stack" aria-label="만들어진 카드">${gen.cards.map((c, i) => pressSlot(c, i, i < gen.shown)).join('')}</ol>
    <div class="press-fly" id="gen-fly" aria-hidden="true"></div></div>`;
}
// 들어오는 움직임이 끝나기 전에도 제자리를 알 수 있게, 변형을 뺀 배치 좌표로 잰다
const place = (el, stage) => { let x = 0, y = 0; for (let n = el; n && n !== stage; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } return { x, y, w: el.offsetWidth, h: el.offsetHeight }; };
// 선: 자료마다 한 줄씩 가운데 타일의 왼쪽으로 모이고, 타일의 오른쪽에서 한 줄이 카드 자리로 나간다
function drawWires() {
  const stage = $('#gen'), svg = $('#gen-wires'), tile = $('#gen-tile'), stack = $('#gen-stack'); if (!stage || !svg || !tile || !stack) return {};
  const t = place(tile, stage), s = place(stack, stage), out = {};
  const ty = t.y + t.h / 2, tl = t.x - 8, tr = t.x + t.w + 8, ox = s.x - 8;
  svg.setAttribute('viewBox', `0 0 ${stage.offsetWidth} ${stage.offsetHeight}`);
  const lines = $$('.press-src li').map((li, i) => { const r = place(li, stage), x = r.x + r.w, y = r.y + r.h / 2, span = tl - x;
    const p = { from: [x, y], c1: [x + span * 0.5, y], c2: [tl - span * 0.6, ty], to: [tl, ty] }; out[li.dataset.src] = p;
    const d = `M${x} ${y} C${p.c1[0]} ${p.c1[1]} ${p.c2[0]} ${p.c2[1]} ${tl} ${ty}`;
    return `<path class="wire" style="--d:${i}" pathLength="1" d="${d}"/><path class="pulse" data-src="${li.dataset.src}" pathLength="1" d="${d}"/>`; });
  const dOut = `M${tr} ${ty} H${ox}`;
  svg.innerHTML = `${lines.join('')}<path class="wire" style="--d:${lines.length}" pathLength="1" d="${dOut}"/><path class="pulse" data-src="out" pathLength="1" d="${dOut}"/>`;
  return out;
}
const bez = (p, t) => { const u = 1 - t; return [0, 1].map((i) => u * u * u * p.from[i] + 3 * u * u * t * p.c1[i] + 3 * u * t * t * p.c2[i] + t * t * t * p.to[i]); };
// 선 위로 빛 한 토막이 흐른다
const pulse = (name, delay = 0) => $(`#gen-wires .pulse[data-src="${name}"]`)?.animate([{ strokeDashoffset: 0.2, opacity: 1 }, { strokeDashoffset: -1, opacity: 1 }], { duration: name === 'out' ? 240 : 400, delay, easing: 'cubic-bezier(0.4, 0, 0.6, 1)' });
// 값 하나가 자료에서 가운데로 날아간다
function fly(path, text, type, delay) {
  const layer = $('#gen-fly'); if (!layer || !path || !text) return;
  const el = document.createElement('span'); el.className = 'v press-token'; el.dataset.t = type; el.textContent = text; layer.append(el);
  const frames = Array.from({ length: 13 }, (_, i) => { const t = i / 12, [x, y] = bez(path, t); return { transform: `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${1 - 0.4 * t * t})`, opacity: t < 0.12 ? t * 8 : t > 0.84 ? (1 - t) * 6 : 1 }; });
  el.animate(frames, { duration: 400, delay, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'both' }).finished.then(() => el.remove(), () => el.remove());
}
// 가운데가 한 번 눌리고, 카드가 제 자리로 날아가 앉는다
function stamp(c, i) {
  const tile = $('#gen-tile'), slot = $(`#gen-stack > li:nth-child(${i + 1})`); if (!tile || !slot) return;
  tile.animate([{ transform: 'scale(1)' }, { transform: 'scale(0.9)', offset: 0.3 }, { transform: 'scale(1.04)', offset: 0.7 }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' });
  tile.querySelector('.press-ring')?.animate([{ transform: 'scale(0.92)', opacity: 0.6 }, { transform: 'scale(1.6)', opacity: 0 }], { duration: 400, easing: 'ease-out' });
  pulse('out');
  slot.innerHTML = pressBody(c); slot.setAttribute('data-on', ''); slot.style.viewTransitionName = vtName(c.id); paint(slot);
  const card = slot.firstElementChild, a = tile.getBoundingClientRect(), b = slot.getBoundingClientRect();
  card.animate([
    { transform: `translate(${a.left + a.width / 2 - (b.left + b.width / 2)}px, ${a.top + a.height / 2 - (b.top + b.height / 2)}px) scale(0.2) rotate(-8deg)`, opacity: 0 },
    { opacity: 1, offset: 0.2 },
    { transform: 'translate(0, 0) scale(1.03) rotate(0deg)', opacity: 1, offset: 0.76 },
    { transform: 'none', opacity: 1 }], { duration: 400, easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)' });
  gen.shown = i + 1; tile.style.setProperty('--p', gen.shown / gen.cards.length);
  const n = $('#gen-n'); if (n) { n.textContent = gen.shown; n.animate([{ transform: 'translateY(6px)', opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'ease-out' }); }
}
function startGen(again = false) {
  const l = live();
  gen = { cards: makeCards(ab(), l.sourcesOn, l.inputs, l.excluded), shown: 0, say: '자료를 모으고 있어요', wires: {}, live: false, again };
  if (reduced() || !gen.cards.length) return finishGen();
  const at = (ms, fn) => genTimers.push(setTimeout(fn, ms));
  const say = (t) => { gen.say = t; const el = $('#gen-status'); if (!el || el.textContent === t) return; el.textContent = t; el.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'ease-out' }); };
  const per = Math.max(260, Math.min(560, Math.round(4200 / gen.cards.length)));
  at(80, () => { gen.wires = drawWires(); gen.live = true; $('#gen')?.setAttribute('data-live', 'true'); });
  at(640, () => say('핵심 값을 찾아 카드에 옮기고 있어요'));
  gen.cards.forEach((c, i) => {
    const t0 = 760 + i * per;
    at(t0, () => {
      const w = gen.wires, ev = evidenceOf(c).slice(0, 3), used = new Set();
      ev.forEach((id, k) => { const m = messages[id]; used.add(m.ch); fly(w[m.ch], (m.marks?.[0] || m.title || '').slice(0, 14), TOKEN[m.ch] || 'file', k * 70); });
      if (!ev.length) { const ch = w[c.from?.[0]] ? c.from[0] : Object.keys(w)[0]; used.add(ch); fly(w[ch], c.title.slice(0, 12), 'file', 0); }
      let k = 0; for (const ch of used) { pulse(ch, k++ * 70); $(`.press-src li[data-src="${ch}"]`)?.animate([{ borderColor: 'var(--accent)', boxShadow: '0 0 0 4px var(--accent-subtle)' }, { borderColor: 'var(--border)', boxShadow: '0 0 0 0 var(--accent-subtle)' }], { duration: 400, easing: 'ease-out' }); }
    });
    at(t0 + 320, () => stamp(c, i));
  });
  const end = 760 + gen.cards.length * per + 400;
  at(end, () => { say('원문과 대조하고 있어요'); $$('#gen-stack .press-slot').forEach((li, k) => setTimeout(() => li.setAttribute('data-ok', 'true'), k * 50)); });
  at(end + gen.cards.length * 50 + 560, () => { justDone = true; finishGen(); });
}
function finishGen() {
  genTimers.forEach(clearTimeout); genTimers = []; if (!gen) return; const again = gen.again; gen = null; state.tab = 'cards'; act.collect();
  if (again) toast(`카드 ${live().cards.length}장을 새로 만들었어요`, { act: 'undo', label: '되돌리기' });
  setTimeout(predict, 640); // 검토 화면으로 넘어가는 전환이 끝난 뒤에 모델에게 묻는다
}
// 모델이 연결돼 있으면, 받을 사람의 눈으로 카드가 아직 답하지 못하는 질문을 떠올리게 한다
async function predict() {
  if (ai.mode !== 'remote' || thinking) return;
  const abs = state.absenceId, a = ab(), l = live(), known = (c) => Object.fromEntries(['due', 'next', 'done', 'approver', 'rule'].filter((k) => c[k]?.v).map((k) => [FIELD[k], c[k].v]));
  const cards = l.cards.filter((c) => !c.skill).map((c) => ({ id: c.id, title: c.title, project: projects.find((p) => p.id === c.project)?.name || '', summary: c.summary, known: known(c), missing: c.required.filter((k) => !filled(c, k)).map((k) => FIELD[k]) }));
  thinking = true; act.refresh();
  let m = null; try { m = await predictRemote(nameOf(a.primary), cards, 3); } catch { m = null; }
  thinking = false;
  let n = 0;
  for (const q of m?.questions || []) { const c = l.cards.find((x) => x.id === q.card); if (c && q.q && act.addFaq(c.id, { q: q.q, why: q.why, options: (q.options || []).slice(0, 3), asker: projects.find((p) => p.id === c.project)?.delegate || a.primary }, abs)) n++; }
  if (n) toast(`모델이 받을 사람이 물을 질문 ${n}개를 더했어요`); else act.refresh();
}

// ---------------------------------------------------------------- 2. 카드 검토
const srcCount = (c) => { const by = {}; for (const id of evidenceOf(c)) by[messages[id].ch] = (by[messages[id].ch] || 0) + 1; return Object.entries(by).map(([ch, n]) => `<span>${icon(CH[ch]?.[0] || 'file-text')}${esc(CH[ch]?.[1] || '자료')} ${n}</span>`).join(''); }; // 아이콘만으로는 어느 자료인지 알 수 없어 이름을 함께 적는다
function tile(card, c, own, l, i) {
  const cc = c.cards.find((x) => x.id === card.id), imp = importance(cc, c), ok = !!l.reviewed[card.id], edit = own && !l.confirmed;
  return `<li class="tile" data-ok="${ok}" style="--d:${i}${justDone ? `; view-transition-name: ${vtName(card.id)}` : ''}"><button class="tile-main" data-act="open-card" data-card="${card.id}" aria-label="${esc(card.title)} 카드 열기">
      <span class="tile-title">${esc(card.title)}</span>
      <span class="tile-meta">${cc._due ? `<span class="v" data-t="date">${fmtShort(cc._due)}</span>` : '<span class="faint">상시</span>'}${card.skill ? badge('에이전트가 할 일', 'accent', true) : ''}${level(imp)}</span>
      ${sixHTML(card)}
      <span class="tile-src">${card.model ? '<span class="tile-in">AI가 읽은 카드</span>' : ''}${srcCount(card) || '<span>직접 더함</span>'}</span></button>
    ${edit ? `<span class="tile-acts"><button class="tile-check" role="checkbox" aria-checked="${ok}" data-act="review" data-card="${card.id}" aria-label="${esc(card.title)} 확인">${icon('check')}${ok ? '확인함' : '맞아요'}</button>
      <button class="icon-btn" data-act="remove-card" data-card="${card.id}" aria-label="${esc(card.title)} 카드 빼기">${icon('x')}</button></span>` : ''}</li>`;
}
function cardsStep(a, l, own) {
  if (gen) return genHTML();
  if (!l.collected) return needCards(own);
  const c = ctx(), k = openQuestions().length, skills = l.skills.length, done = l.cards.filter((x) => l.reviewed[x.id]).length, edit = own && !l.confirmed;
  const groups = projects.filter((p) => l.cards.some((x) => x.project === p.id));
  let i = 0;
  return `<div class="pane-wide">
    <div class="review-head"><h2 class="q-text">AI가 만든 카드 ${l.cards.length}장을 검토해 주세요 ${info('extract')}</h2>
      <span class="review-n">${meter(done / l.cards.length, done === l.cards.length ? 'success' : '')}확인 ${done} / ${l.cards.length}</span>
      ${edit && done < l.cards.length ? `<button class="btn" data-act="review-all">${icon('check-check')}모두 맞아요</button>` : ''}${thinking ? `<span class="reading">${icon('loader')}모델이 받을 사람의 질문을 떠올리고 있어요</span>` : ''}</div>
    ${groups.map((p) => { const mine = work.filter((w) => w.p === p.id && w.who === a.owner).map((w) => w.task).join(', ');
      return `<section class="review-grp" aria-label="${esc(p.name)}"><header>${ptag(p.id)}${p.progress != null ? `<span class="board-prog">${meter(p.progress)}<small>진척 ${Math.round(p.progress * 100)}%</small></span>` : ''}${mine ? `<small>내 업무: ${esc(mine)}</small>` : ''}</header>
        <ul class="tiles"${justDone && !document.startViewTransition ? ' data-fresh' : ''}>${l.cards.filter((x) => x.project === p.id).map((x) => tile(x, c, own, l, i++)).join('')}</ul></section>`; }).join('')}
    ${edit ? `<form class="add-card" data-submit="add-card"><p class="add-card-title">빠진 업무를 직접 더하기</p>
        <label class="field"><span>업무 이름</span><input class="input" data-draft="title" placeholder="예: 오픈 점검표 만들기" value="${esc(drafts.title)}"></label>
        <label class="field"><span>프로젝트</span><select class="select" id="add-project">${projects.map((p) => `<option value="${p.id}">${esc(p.short)}</option>`).join('')}</select></label>
        <label class="field"><span>기한 (없으면 비워 두세요)</span><input class="input" type="date" id="add-due"></label>
        <label class="field add-wide"><span>받은 사람이 가장 먼저 할 일</span><input class="input" id="add-next" placeholder="예: 점검표 초안을 ${esc(nameOf(ab().pm))}에게 보여 줘요"></label>
        <button class="btn" type="submit">${icon('plus')}카드 더하기</button></form>` : ''}
    ${l.removed.length ? `<p class="removed">뺀 카드 ${l.removed.map((x) => `<button class="link" data-act="restore-card" data-card="${esc(x.id)}">${esc(x.title)} 다시 넣기</button>`).join(' ')}</p>` : ''}
    <div class="step-foot">${k ? `<button class="btn" data-variant="primary" data-size="lg" data-act="tab" data-tab="interview">질문 ${k}개에 답하기${icon('arrow-right')}</button>`
        : `<button class="btn" data-variant="primary" data-size="lg" data-act="tab" data-tab="route">받을 사람 정하기${icon('arrow-right')}</button>`}
      ${edit ? `<button class="btn" data-variant="ghost" data-act="tab" data-tab="collect">${icon('plus')}자료 더 넣기</button>` : ''}
      ${own ? `<button class="btn" data-variant="ghost" data-act="go" data-view="skill">${icon('monitor-play')}화면으로 가르치기${skills ? ` <span class="faint">새 스킬 ${skills}개</span>` : ''}</button>` : ''}</div>
  </div>`;
}
const needCards = (own) => `<div class="empty"><p>아직 카드가 없어요.</p>${own ? `<button class="btn" data-act="tab" data-tab="collect">자료 확인하기</button>` : ''}</div>`;

// ---------------------------------------------------------------- 3. 질문
// 채워지는 카드: 여섯 칸이 어디까지 찼는지와 이 질문이 채우는 칸만 보여 준다. 값과 근거는 카드 전체에서 본다.
const W_OF = { done: 'what', why: 'why', due: 'when', approver: 'who', files: 'where', next: 'how', rule: 'how' };
function fillCard(card, q, l) {
  const six = sixState(card), target = q && q.card === card.id ? six.find((x) => x.label === q.w)?.key : '', fresh = l.fresh?.card === card.id ? W_OF[l.fresh.field] : '';
  const n = six.filter((x) => x.s === 'ok').length;
  return `<aside class="iv-card" aria-label="채워지는 카드"><div class="fillc">
      <p class="fillc-top">${ptag(card.project)}<span class="fillc-n">${meter(n / 6, n === 6 ? 'success' : '')}여섯 칸 가운데 ${n}칸</span></p>
      <h3 class="fillc-title">${esc(card.title)}</h3>
      <ol class="fillc-six">${six.map((x) => `<li data-s="${x.s}"${x.key === target ? ' data-target' : ''}${x.key === fresh ? ' data-fill' : ''}><span class="w-mark" data-s="${x.s}">${icon(S_ICON[x.s])}</span><b>${x.label}</b><span>${x.key === target ? '이 질문이 채워요' : S_LABEL[x.s]}</span></li>`).join('')}</ol>
      <button class="btn" data-variant="ghost" data-size="sm" data-act="open-card" data-card="${card.id}">${icon('maximize-2')}카드 전체 보기</button></div></aside>`;
}
function interviewStep(a, l, own) {
  if (!l.collected) return needCards(own);
  const all = openQuestions(), pool = all.filter((q) => !skipped.has(q.id)), q = pool[0] || all[0];
  const total = all.length + l.log.length, sel = l.cards.find((x) => x.id === (q?.card || state.sel)) || l.cards[0];
  const side = sel ? fillCard(sel, q, l) : '';
  if (!all.length) return `<div class="iv"><section class="iv-main"><span class="done-mark"${justDone ? ' data-fresh' : ''}>${icon('check')}</span><h2 class="q-text">빈칸이 없어요</h2>
      <div class="step-foot"><button class="btn" data-variant="primary" data-size="lg" data-act="tab" data-tab="route">받을 사람 정하기${icon('arrow-right')}</button></div></section>${side}</div>`;
  if (!own) return `<div class="iv"><section class="iv-main"><h2 class="q-text">${esc(nameOf(a.owner))}${pp(nameOf(a.owner), '이/가')} 답할 질문 ${all.length}개</h2><ul class="notes">${all.map((x) => `<li><span>${esc(x.text)}</span></li>`).join('')}</ul></section>${side}</div>`;
  const card = l.cards.find((x) => x.id === q.card);
  return `<div class="iv"><section class="iv-main" aria-label="질문">
      <p class="q-meta"><span class="q-count">${l.log.length + 1} / ${total}</span>${meter(l.log.length / total)}${q.model ? badge('AI가 떠올린 질문', 'accent', true) : ''}${q.unlock ? badge(`대신 답할 수 있는 질문 +${q.unlock}`, 'accent', true) : ''}${info('ask')}</p>
      <h2 class="q-text" data-q="${esc(q.id)}">${markup(q.text)}</h2>
      <p class="q-why">${esc(q.why)} ${src(q.src)}</p>
      <div class="q-opts" role="group" aria-label="답 고르기">${q.options.map((o, i) => `<button class="chip" data-act="answer" data-q="${esc(q.id)}" data-i="${i}"><span class="kbd" aria-hidden="true">${i + 1}</span><span>${markup(o.label)}</span></button>`).join('')}</div>
      ${q.free ? `<form class="q-free" data-submit="answer-free" data-q="${esc(q.id)}"><input class="input" data-draft="free" aria-label="${esc(q.free)}" placeholder="${esc(q.free)}" value="${esc(drafts.free)}"><button class="btn" type="submit">답하기</button></form>` : ''}
      <p class="q-foot"><button class="btn" data-variant="ghost" data-size="sm" data-act="skip-q" data-q="${esc(q.id)}">나중에</button></p>
    </section>${side}</div>`;
}

// ---------------------------------------------------------------- 화면으로 가르치기 (선택)
function teachStep(a, l, own) {
  const taught = [...l.cards.filter((c) => c.skill).map((c) => c.skill), ...l.skills], can = !!navigator.mediaDevices?.getDisplayMedia;
  return `<div class="pane"><h2 class="q-text">한 번 보여 주면 스킬로 배워요 ${info('teach')}</h2>
    ${T.draft ? draftHTML() : T.stream || T.steps.length ? captureHTML() : `
      <form class="teach-start" data-submit="teach-start"><input class="input" data-draft="skill" aria-label="가르칠 업무 이름" placeholder="가르칠 업무 이름" value="${esc(drafts.skill)}">
        <button class="btn" data-variant="primary" type="submit"${can && own ? '' : ' aria-disabled="true"'}>${icon('monitor-play')}화면 공유 시작</button></form>
      <label class="btn" data-variant="ghost">${icon('image-plus')}캡처 이미지 올리기<input type="file" accept="image/*" multiple hidden data-change="teach-files"></label>
      ${can ? '' : `<p class="field-error">이 브라우저에서는 화면 공유를 쓸 수 없어요. 캡처 이미지를 올려 주세요.</p>`}${T.error ? `<p class="field-error">${esc(T.error)}</p>` : ''}`}
    ${taught.length ? `<h3 class="sec-title sub">배운 스킬</h3><ul class="notes">${taught.map((s) => `<li><b>${esc(s.name)}</b><small>${s.steps?.length ?? s.steps}단계, ${esc(s.grade)}, 예행연습 ${esc(s.rehearsal || '전')}</small></li>`).join('')}</ul>` : ''}
    <div class="step-foot"><button class="btn" data-variant="ghost" data-act="tab" data-tab="${l.collected ? 'cards' : 'collect'}">${icon('arrow-left')}돌아가기</button></div></div>`;
}
function captureHTML() {
  return `<div class="cap"><div class="cap-live" id="teach-video">${T.stream ? '' : `<p class="muted">단계마다 한 줄씩 적어 주세요.</p>`}</div>
    <div class="row-actions">${T.stream ? `<button class="btn" data-act="teach-step">${icon('camera')}지금 화면 추가</button><button class="btn" data-variant="primary" data-act="teach-stop">끝내기</button>`
      : `<button class="btn" data-variant="primary" data-act="teach-draft"${drafting.busy ? ' aria-busy="true" aria-disabled="true"' : T.steps.length ? '' : ' aria-disabled="true"'}>${drafting.busy ? '초안 만드는 중' : `스킬 초안 만들기${icon('arrow-right')}`}</button><button class="btn" data-variant="ghost" data-act="teach-reset">처음부터</button>`}</div>
    <ol class="cap-steps">${T.steps.map((s, i) => `<li><img src="${s.img}" alt="${i + 1}단계 화면"><input class="input" data-step="${i}" aria-label="${i + 1}단계 설명" placeholder="${i + 1}단계에서 하는 일" value="${esc(s.caption)}"><button class="icon-btn" data-act="teach-drop" data-i="${i}" aria-label="${i + 1}단계 지우기">${icon('x')}</button></li>`).join('')}</ol></div>`;
}
function draftHTML() {
  const dft = T.draft, left = dft.asks.filter((q) => !T.answers[q.id]);
  return `<div class="draft"><h3 class="sec-title">${esc(dft.name)}</h3><ol class="draft-steps">${dft.steps.map((s) => `<li>${markup(s)}</li>`).join('')}</ol>
    <ul class="notes">${dft.stop.map((s) => `<li>${badge('멈춤 조건', 'warning', true)}<span>${esc(s)}</span></li>`).join('')}${Object.entries(T.answers).map(([, v]) => `<li>${badge('판단 기준', '', true)}<span>${esc(v)}</span></li>`).join('')}</ul>
    ${left.length ? `<h2 class="q-text">${esc(left[0].q)}</h2><div class="q-opts">${left[0].options.map((o) => `<button class="chip" data-act="teach-answer" data-id="${left[0].id}" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>`
      : `<div class="row-actions">${badge(dft.grade, 'accent', true)}<button class="btn" data-variant="primary" data-act="teach-save">스킬로 저장</button><button class="btn" data-variant="ghost" data-act="teach-reset">버리기</button></div>`}</div>`;
}
const addStep = (img) => T.steps.push({ img, caption: '' });
function grab(w = 640) {
  const v = T.video; if (!v?.videoWidth) return null;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = Math.round((v.videoHeight / v.videoWidth) * w);
  cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height); return cv;
}
function watch() { // 화면이 크게 바뀌면 단계로 잡는다
  const cv = grab(48); if (!cv) return;
  const px = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let diff = 0;
  if (T.last) { for (let i = 0; i < px.length; i += 4) diff += Math.abs(px[i] - T.last[i]); diff /= px.length / 4; }
  if (!T.last || diff > 14) { T.last = px; if (T.steps.length < 12) { addStep(grab().toDataURL('image/jpeg', 0.7)); act.teach({ n: T.steps.length }); } }
}
function stopShare() { clearInterval(T.timer); T.stream?.getTracks().forEach((t) => t.stop()); T.stream = null; T.video = null; T.last = null; }

// ---------------------------------------------------------------- 화면
function stepper(l, tabs = TABS) {
  const open = l.collected ? openQuestions().length : 0, left = l.collected ? l.cards.filter((c) => !l.reviewed[c.id]).length : 0;
  const done = { collect: l.collected, cards: l.collected && left === 0, interview: l.collected && open === 0, route: !!l.confirmed };
  const note = { interview: open ? `${open}` : '', cards: left && !l.confirmed ? `${left}` : '' };
  const cur = state.tab === 'teach' ? (l.collected ? 'cards' : 'collect') : state.tab;
  return `<ol class="steps" aria-label="단계">${tabs.map(([id, label], i) => `<li><button class="step" data-act="tab" data-tab="${id}" aria-current="${cur === id ? 'step' : 'false'}" data-state="${done[id] ? 'done' : 'todo'}"${id !== 'collect' && !l.collected ? ' disabled' : ''}>
    <span class="step-mark" aria-hidden="true">${done[id] ? icon('check') : i + 1}</span>${label}${note[id] ? `<span class="step-n">${note[id]}</span>` : ''}</button></li>`).join('')}</ol>`;
}
export function handoverView() {
  const a = ab(), l = live(), own = isOwner(), pm = amPm(), tab = gen ? 'cards' : pm && !own ? 'route' : state.tab === 'route' ? 'cards' : state.tab;
  const body = tab === 'collect' ? collectStep(a, l, own) : tab === 'interview' ? interviewStep(a, l, own) : tab === 'route' ? routeStep() : tab === 'teach' ? teachStep(a, l, own) : cardsStep(a, l, own);
  // PM은 정하는 사람이다: 자료, 카드, 질문은 맡은 사람의 일이라 PM에게는 대안을 견줘 정하는 화면만 보인다. 정할 변동이 여럿이면 위의 칩으로 옮겨 다닌다.
  // 사원에게는 업무 카드 만들기(자료, 카드, 질문)와 넘기기(받을 사람)가 따로 있다
  const send = !pm && tab === 'route';
  const others = pm ? visibleAbsences().filter((x) => x.owner !== state.persona) : [];
  const picker = others.length > 1 ? `<div class="chg-pick" role="group" aria-label="정할 인력 변동">${others.map((x) => `<button class="chg-chip" data-act="open-alts" data-id="${x.id}" aria-pressed="${x.id === a.id}"${live(x.id).confirmed ? ' data-done' : ''}>${avatar(x.owner, 20)}<span>${esc(people[x.owner].name)} ${esc(x.kind)}</span>${live(x.id).confirmed ? icon('check') : ''}</button>`).join('')}</div>` : '';
  const head = pm ? `<h1 class="h-lg">업무 카드 배치</h1>${picker}`
    : send ? `<div><h1 class="h-lg">넘기기</h1><p class="muted">맡은 업무와 처리 범위, 담당 변경을 한곳에서 관리해요. ${esc(a.kind)} ${fmtDay(a.start)}부터 ${fmtDay(a.end)}까지</p></div><button class="btn" data-variant="ghost" data-act="make">${icon('square-pen')}카드 고치러 가기</button>`
      : `<div><h1 class="h-lg">업무 카드 만들기</h1><p class="muted">자료와 설명을 모아 업무의 맥락과 처리 방법을 정리해요</p></div>${stepper(l, TABS.slice(0, 3))}`;
  return `<header class="page-head">${head}</header>
  <div class="tabpane" data-tab="${tab}">${body}</div>`;
}
// 계정이 바뀌면 쓰던 글과 찍던 장면, 화면 공유를 모두 거둔다. 찍던 카드는 저장하지 않는다.
export function forget() {
  genTimers.forEach(clearTimeout); genTimers = []; gen = null; justDone = false; lastAdded = null;
  for (const k of Object.keys(drafts)) drafts[k] = '';
  skipped.clear(); drafting.cancel(); stopShare(); T.steps = []; T.draft = null; T.answers = {}; T.error = '';
}
onSeat(forget);
export function afterRender() {
  if (T.video && $('#teach-video') && !$('#teach-video').contains(T.video)) $('#teach-video').prepend(T.video);
  justDone = false; lastAdded = null;
  // 카드를 찍는 도중에 화면을 다시 그렸으면 선을 다시 긋고 그대로 잇는다
  if (gen?.live && $('#gen-wires') && !$('#gen-wires').childElementCount) { gen.wires = drawWires(); $('#gen').setAttribute('data-live', 'again'); }
  if (live().fresh) setTimeout(() => act.clearFresh(), 400);
}

function commit(q, v, label) {
  const before = openQuestions().length; drafts.free = ''; state.sel = q.card;
  act.answer(q, v, label); if (before === 1) justDone = true;
  toast('카드에 넣었어요', { act: 'undo', label: '되돌리기' });
}
export const actions = {
  source(el) { act.source(el.dataset.id); },
  // 자료 묶음을 펼쳐 보면 확인한 것으로 친다
  'see-source'(el, e) { e.preventDefault(); const open = el.parentElement.open; state.srcOpen = open ? null : el.dataset.id; if (open) act.refresh(); else if (live().seen[el.dataset.id]) act.refresh(); else act.seeSource(el.dataset.id); },
  'source-file'(el) { const f = messages[el.dataset.id]?.files?.[Number(el.dataset.file)]; if (f) openPop(el, `<p class="info-name src-title">${esc(f.path)}</p><p class="pop-meta">${f.lines}줄, 시연 자료</p>${filePreview(f)}`, 'src-pop file-pop'); },
  // 업무 카드 만들기는 누를 때마다 자료에서 새로 만든다. 이미 만든 카드가 있으면 되돌릴 수 있게 남겨 두고 비운 뒤에 시작한다.
  collect() { if (gen || !isOwner()) return; if (live().confirmed?.long) { toast('PM이 확정한 뒤에는 카드를 새로 만들 수 없어요. 고칠 것이 있으면 카드에서 고쳐 주세요'); return; } const again = live().collected; if (again) { skipped.clear(); act.recollect('카드 새로 만들기'); } startGen(again); if (gen) act.tab('cards'); },
  'gen-skip'() { justDone = true; finishGen(); },
  recollect() { if (live().confirmed?.long) { toast('PM이 확정한 뒤에는 처음부터 다시 할 수 없어요'); return; } skipped.clear(); act.recollect(); },
  review(el) { act.review(el.dataset.card); },
  'review-all'() { act.reviewAll(); toast('카드를 모두 확인했어요'); },
  // 예시는 글 칸에 놓아 준다. 미리 보기에서 카드가 채워지는 것을 보고 넣는다
  'input-sample'() { const left = samples.filter((x) => !live().inputs.some((i) => i.text === x.text)), s = left.find((x) => x.text !== drafts.note) || left[0] || samples[0]; drafts.note = s.text; act.refresh(); setTimeout(() => $('#in-note')?.focus(), 0); },
  // 적는 틀: 이름표가 붙은 빈 줄을 놓아 준다. 채우면 그 칸으로 바로 들어간다
  'input-frame'(el) { const f = FRAMES[el.dataset.k]; if (!f) return; drafts.note = drafts.note.trim() ? `${drafts.note.trim()}\n${f[1].replace(/^제목: \n/, '')}` : f[1]; act.refresh();
    setTimeout(() => { const t = $('#in-note'); if (t) { t.focus(); const at = t.value.indexOf(': ') + 2; t.setSelectionRange(at, at); } }, 0); },
  'input-drop'(el) { const was = live().collected; act.dropInput(el.dataset.id); if (was) toast('자료와 카드를 뺐어요', { act: 'undo', label: '되돌리기' }); },
  'ask-card'(el) { skipped.clear(); state.sel = el.dataset.card; act.panel(null); act.go('prep', 'interview'); },
  answer(el) { const q = openQuestions().find((x) => x.id === el.dataset.q); if (!q) return; const o = q.options[+el.dataset.i]; commit(q, o.v, o.label); },
  'skip-q'(el) { skipped.add(el.dataset.q); if (openQuestions().every((q) => skipped.has(q.id))) skipped.clear(); act.refresh(); },
  'confirm-field'(el) { act.confirmField(el.dataset.card, el.dataset.key); },
  'remove-card'(el) { const t = live().cards.find((c) => c.id === el.dataset.card)?.title; act.panel(null); act.removeCard(el.dataset.card); toast(`‘${t}’ 카드를 뺐어요`, { act: 'undo', label: '되돌리기' }); },
  'restore-card'(el) { act.restoreCard(el.dataset.card); },
  'teach-step'() { const cv = grab(); if (cv) { addStep(cv.toDataURL('image/jpeg', 0.7)); act.teach({ n: T.steps.length }); } },
  'teach-stop'() { stopShare(); act.teach({ n: T.steps.length }); },
  'teach-drop'(el) { T.steps.splice(+el.dataset.i, 1); act.teach({ n: T.steps.length }); },
  'teach-reset'() { drafting.cancel(); stopShare(); T.steps = []; T.draft = null; T.answers = {}; drafts.skill = ''; act.teach(null); },
  // 만드는 동안 또 눌러도 요청은 한 번이다. 그 사이 처음부터 다시 했거나 보는 사람, 부재가 바뀌었으면 늦게 온 답은 쓰지 않는다.
  async 'teach-draft'(el) {
    if (el.getAttribute('aria-disabled') === 'true' || drafting.busy) return;
    const who = `${state.persona}|${state.absenceId}`, steps = [...T.steps], name = drafts.skill || '새 업무';
    const job = drafting.run(() => draftSkill(name, steps), () => who === `${state.persona}|${state.absenceId}`); act.refresh();
    const r = await job;
    if (r.skipped) return; if (r.stale) { act.refresh(); return; }
    if (r.failed || !r.value) { toast('초안을 만들지 못했어요. 다시 눌러 주세요'); act.refresh(); return; }
    T.draft = r.value; act.teach({ draft: true });
  },
  'teach-answer'(el) { T.answers[el.dataset.id] = el.dataset.v; act.teach({ a: Object.keys(T.answers).length }); },
  'teach-save'() { const d0 = T.draft; act.saveSkill({ name: d0.name, steps: d0.steps, grade: d0.grade, rehearsal: '전', rules: { ...T.answers } }); T.steps = []; T.draft = null; T.answers = {}; drafts.skill = ''; toast(`‘${d0.name}’ 스킬을 저장했어요`); },
};
export const submits = {
  'input-text'() { const t = drafts.note; drafts.note = ''; addText(t); },
  'answer-free'(form) {
    const q = openQuestions().find((x) => x.id === form.dataset.q), v = drafts.free.trim(); if (!q || !v) return;
    if (q.type === 'missing' && q.field === 'due' && !parseDay(v)) { toast('날짜를 알아보지 못했어요. 12월 3일이나 12/3처럼 적어 주세요'); return; }
    commit(q, v, v);
  },
  'add-card'(form) { const t = drafts.title.trim(); if (!t) return; drafts.title = ''; act.addCard(t, form.querySelector('#add-project').value, { due: form.querySelector('#add-due').value, next: form.querySelector('#add-next').value.trim() }); toast(`‘${t}’ 카드를 더했어요`, { act: 'undo', label: '되돌리기' }); },
  async 'teach-start'(form) {
    if (form.querySelector('[aria-disabled="true"]')) return;
    try {
      T.error = ''; T.stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 4 }, audio: false });
      T.video = Object.assign(document.createElement('video'), { srcObject: T.stream, muted: true, autoplay: true, playsInline: true }); T.video.className = 'cap-video';
      T.stream.getVideoTracks()[0].addEventListener('ended', () => { stopShare(); act.teach({ n: T.steps.length }); });
      T.steps = []; T.timer = setInterval(watch, 900); act.teach({ n: 0 });
    } catch { T.error = '화면 공유를 시작하지 못했어요.'; act.teach(null); }
  },
};
export const inputs = {
  draft(el) { if (!(el.dataset.draft in drafts)) return; drafts[el.dataset.draft] = el.value;
    if (el.dataset.draft === 'note') { const pv = $('#pv'); if (pv) { pv.innerHTML = previewHTML(el.value); paint(pv); } } }, // 미리 보기만 바꾼다 (글을 치는 칸은 건드리지 않는다)
  step(el) { const s = T.steps[+el.dataset.step]; if (s) s.caption = el.value; },
};
export const changes = {
  item(el) { state.srcOpen = messages[el.dataset.id].ch; act.excludeItem(el.dataset.id); },
  'input-files'(el) { readFiles(el.files); },
  async 'teach-files'(el) {
    for (const f of [...el.files].slice(0, 12)) addStep(await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(f); }));
    act.teach({ n: T.steps.length });
  },
};
export const keys = (e) => {
  if (state.view !== 'prep' || state.tab !== 'interview' || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return false;
  const k = Number(e.key); if (!k) return false;
  const chip = document.querySelectorAll('.q-opts .chip')[k - 1]; if (!chip) return false; chip.click(); return true;
};
