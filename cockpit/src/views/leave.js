// 휴가 중: 규칙(전체, 카드별, 사람별), 들어온 일, 파일 열람 기록. 한 화면에서 세 가지를 바꿔 본다.
// 휴가 후: 카드마다 누가 어떻게 처리했는지.
// 들어온 일은 미리 넣어 둔 시나리오다. 직접 넣어 보는 연락만 실제로 근거를 찾아 처리한다 (모델이 연결돼 있으면 모델이 근거를 고른다).
import { timeline, decisions, people, projects, org, RULE_ACTIONS, CLOCKS } from '../data.js';
import { ab, live, ctx, isOwner, isPm, amPm, act, plan } from '../store.js';
import { hasPlans } from '../staffing.js';
import { nameOf, fmtDay, pp } from '../engine.js';
import { ask, evidenceFor } from '../knowledge.js';
import { ai, answerRemote } from '../adapter.js';
import { esc, icon, badge, who, ptag, markup, src, toast, info } from '../ui.js';
import { runs, loadRuns, reviewRun } from '../agentruns.js';

const drafts = { kw: '', msg: '' };
let inbox = [], mode = 'rules', scope = 'all', from = 'harin', busy = false, trying = false; // inbox: 시연 중에 새로 넣은 연락. trying: 보내 보기 칸을 펼쳤는가
const picked = new Set(); // 카드별 규칙에서 따로 정하려고 고른 카드 (전체 규칙과 같은 동안에도 줄을 남긴다)
const KIND = { answered: ['대신 답함', 'success'], executed: ['실행함', 'success'], received: ['접수만 함', 'accent'], handed: ['받은 사람에게 넘김', 'warning'], decided: ['받은 사람이 정함', ''], conflict: ['방법 견주기', 'warning'], called: ['담당자를 부름', 'danger'], held: ['복귀 후로 미룸', ''] };
// 화면을 보는 사람에 맞춘 말: 휴가자 본인에게는 ‘나’, PM에게는 ‘휴가자’
const me = () => (isOwner() ? '나를' : '담당자를');
const kindOf = (e) => (e.kind === 'called' ? [`${me()} 부름`, 'danger'] : e.kind === 'decided' && e.by === ab().pm ? ['PM이 정함', 'accent'] : KIND[e.kind]);
const ALERT = [['off', '부르지 않기', '긴급도 알리지 않아요'], ['evening', '저녁에 한 번', '정한 키워드와 긴급만 저녁 요약으로 알려요'], ['open', '바로 알리기', '정한 키워드와 긴급은 바로 알려요']];
const SCOPE = [['all', '전체'], ['card', '카드별'], ['person', '사람별']];
const MODES = [['rules', '설정'], ['feed', '들어온 일'], ['files', '파일 열람']];
export const setScope = (v) => { scope = SCOPE.some((s) => s[0] === v) ? v : 'all'; };
export const setMode = (v) => { trying = v === 'try'; mode = trying ? 'feed' : MODES.some((m) => m[0] === v) ? v : 'rules'; }; // show=try 는 보내 보기 칸을 펼친 장면 (화면 캡처용)
const NOW = `${CLOCKS[1].day}T${CLOCKS[1].time}`; // 들어온 일은 휴가 사흘째 오후를 기준으로 보여 준다
const md = (iso) => { const x = new Date(iso.slice(0, 10) + 'T00:00:00'); return `${x.getMonth() + 1}월 ${x.getDate()}일`; };
const when = (e) => (e.fresh ? '방금' : `${md(e.at)} ${e.at.slice(11)}`);
// 고른 변동의 카드에 걸린 일만 본다. 변동이 여럿이라, 한 사람의 화면에 다른 사람의 일이 섞이면 안 된다.
const mineIds = () => new Set([...ab().templates, ...live().cards].map((c) => c.id));
const seen = () => { const ids = mineIds(); return timeline.filter((e) => e.at <= NOW && ids.has(e.card)).sort((a, b) => b.at.localeCompare(a.at)); };
// 보내 보기의 예시: 이 변동의 카드에 답이 적혀 있는 질문 하나
const example = () => [...live().cards, ...ab().templates].flatMap((c) => c.faq || []).find((x) => x.a && x.q)?.q || '이 일은 언제까지인가요?';
const accessBadge = (a) => badge(a.ok ? '열람 허용' : '열람 거절', a.ok ? 'success' : 'danger');
const senders = (owner) => [...org.members, ...org.partners].filter((id) => id !== owner);

// 규칙 하나를 고르는 칸. 회사 밖 사람에게는 에이전트가 바로 답하지 않는다.
const pick = (kind, id, value, own, ext = false) => `<select class="select rule-pick" data-change="rule-${kind}" data-id="${id}" aria-label="연락이 오면"${own ? '' : ' disabled'}>${RULE_ACTIONS.filter((a) => !(ext && a.id === 'auto')).map((a) => `<option value="${a.id}"${a.id === value ? ' selected' : ''}>${esc(a.label)}</option>`).join('')}</select>`;

function allRules(l, own) {
  const r = l.rules;
  return `<div class="rules">
    <section><h2 class="sec-title">이럴 때만 ${me()} 불러요</h2>
      <div class="kw">${r.keywords.map((k) => `<span class="chip" aria-pressed="true">${esc(k)}${own ? `<button class="icon-btn" data-act="kw-drop" data-k="${esc(k)}" aria-label="${esc(k)} 지우기">${icon('x')}</button>` : ''}</span>`).join('')}
        ${own ? `<form class="kw-form" data-submit="kw"><input class="input" data-draft="kw" aria-label="키워드 더하기" placeholder="키워드 더하기" value="${esc(drafts.kw)}"><button class="btn" type="submit" data-size="sm">${icon('plus')}더하기</button></form>` : ''}</div>
      <div class="seg" role="radiogroup" aria-label="알림 방식" style="--i:${ALERT.findIndex((m) => m[0] === r.mode)};--n:3">${ALERT.map((m) => `<button role="radio" aria-checked="${r.mode === m[0]}" aria-selected="${r.mode === m[0]}" data-act="mode" data-m="${m[0]}"${own ? '' : ' disabled'}>${m[1]}</button>`).join('')}</div>
      <p class="muted">${esc(ALERT.find((m) => m[0] === r.mode)[2])}</p></section>
    <section><h2 class="sec-title">에이전트에게 맡긴 일 ${info('answer')}</h2>
      <ul class="cond-list">${r.auto.map((a) => `<li><button class="switch" role="switch" aria-checked="${!!a.on}" aria-label="${esc(a.label)}" data-act="auto" data-id="${esc(a.id)}"${own && !a.locked ? '' : ' disabled'}></button>
        <div title="${esc(a.detail)}"><span>${esc(a.label)}</span><small>${esc(a.grade)}</small></div></li>`).join('')}</ul></section>
  </div>`;
}
// 카드별 규칙: 전체 규칙과 다르게 정한 카드만 줄로 보여 준다. 나머지는 아래의 고르는 칸에서 골라 더한다 (같은 값의 줄이 열 개씩 늘어서지 않게).
function cardRules(l, own) {
  if (!l.cards.length) return `<div class="empty"><p>카드를 만들면 카드마다 규칙을 정할 수 있어요.</p>${own ? `<button class="btn" data-act="go" data-view="prep" data-tab="collect">인수인계 준비하기</button>` : ''}</div>`;
  const routes = l.confirmed?.routes || plan().routes, soft = !l.confirmed, by = l.rules.byCard || {};
  const shown = l.cards.filter((c) => (by[c.id] && by[c.id] !== 'auto') || picked.has(c.id)), rest = l.cards.filter((c) => !shown.includes(c));
  return `${shown.length ? `<table class="tbl stack"><thead><tr><th>카드</th><th>받을 사람${soft ? ' (추천)' : ''}</th><th>이 카드에 연락이 오면</th></tr></thead><tbody>${shown.map((c) => `<tr>
    <td><span class="tbl-title">${esc(c.title)}</span><span class="tbl-sub">${ptag(c.project)}</span></td><td data-l="받을 사람">${routes[c.id] ? who(routes[c.id]) : '<span class="faint">없음</span>'}</td>
    <td data-l="연락이 오면">${pick('card', c.id, by[c.id] || 'auto', own)}</td></tr>`).join('')}</tbody></table>` : ''}
    <p class="rule-add">${own && rest.length ? `<select class="select rule-pick" data-change="rule-add" aria-label="따로 정할 카드"><option value="">따로 정할 카드 고르기</option>${rest.map((c) => `<option value="${c.id}">${esc(c.title)}</option>`).join('')}</select>` : ''}
      <span class="muted">${rest.length ? `${shown.length ? '나머지 ' : '카드 '}${rest.length}장은 전체 규칙을 따라요` : '모든 카드에 규칙을 따로 정했어요'}</span></p>`;
}
function personRules(l, own) {
  return `<table class="tbl stack"><thead><tr><th>누가</th><th>어떤 사람</th><th>이 사람이 연락하면</th></tr></thead><tbody>${senders(ab().owner).map((id) => { const ext = !!people[id].external;
    return `<tr><td>${who(id)}</td><td data-l="어떤 사람">${esc(people[id].role)}${ext ? ` ${badge('회사 밖', 'warning', true)}` : ''}</td>
      <td data-l="연락하면">${pick('person', id, l.rules.byPerson?.[id] || (ext ? 'delegate' : 'auto'), own, ext)}</td></tr>`; }).join('')}</tbody></table>`;
}

// 지금 설정이 실제로 어떻게 처리되는지는 '들어온 일'의 보내 보기가 같은 규칙으로 보여 준다. 설정을 글로 한 번 더 풀어 적지 않고 그리로 가는 길만 둔다.
const tryLink = () => `<p class="rule-try"><button class="link" data-act="leave-try">연락을 넣어 실제로 어떻게 처리되는지 보기${icon('arrow-right')}</button></p>`;

const decisionHTML = (d0) => `<div class="decision"><p class="xs faint">${esc(d0.at)}, ${esc(d0.trigger)}</p><ul>${d0.options.map((o) => `<li data-chosen="${!!o.chosen}"><span>${esc(o.name)}</span><small>${o.excluded ? `제외: ${esc(o.excluded)}` : esc(o.note)}</small>${o.chosen ? badge('고름', 'accent') : ''}</li>`).join('')}</ul>
  <p class="xs">${esc(d0.by)}이 골랐어요. ${esc(d0.reason)}</p></div>`;

// 들어온 일: 한 줄씩, 자세한 내용은 펼쳐서. 줄의 순서는 처리 결과와 같다: 때, 어떻게 처리했나(자리가 고정된 칸), 무슨 일, 누가
function feedHTML(list) {
  return `<ol class="feed">${busy ? `<li class="feed-wait">${icon('loader')}AI가 근거를 확인하고 있어요</li>` : ''}${list.map((e) => { const [label, tone] = kindOf(e);
    return `<li${e.isNew ? ' data-new' : ''}><details${e.fresh ? ' open' : ''}><summary><time>${when(e)}</time><span class="feed-kind">${badge(label, tone)}</span><span class="feed-t"><b>${esc(e.title)}</b>${e.access ? accessBadge(e.access) : ''}${e.model ? badge('AI가 판단', 'accent', true) : ''}</span>${e.by ? who(e.by) : '<span></span>'}</summary>
      <div class="feed-body"><p>${esc(e.who)}의 연락이에요. ${markup(e.detail)}</p>${e.access ? `<p>${icon(e.access.ok ? 'file-check' : 'file-x')} ${esc(e.access.file)} (${esc(e.access.where)}). ${esc(e.access.why)}</p>` : ''}${src(e.src || [])}${e.decision ? decisionHTML(decisions[e.decision]) : ''}
        ${e.trace ? `<ol class="trace-list">${e.trace.map((x) => `<li><b>${esc(x.step)}</b><span>${esc(x.result)}</span></li>`).join('')}</ol>` : ''}</div></details></li>`; }).join('')}</ol>`;
}
// 에이전트가 실제로 실행한 일. 데스크톱 에이전트가 스킬을 실행하고 백엔드에 보낸 기록이다. 그 아래의 목록은 시나리오에 넣어 둔 예시다.
const RUN_KIND = { done: ['처리함', 'success'], handoff: ['PM에게 넘김', 'warning'], failed: ['실패', 'danger'], timeout: ['시간 초과', 'danger'], cancelled: ['사람이 멈춤', ''] };
const runWhen = (iso) => { const d = new Date(iso); return Number.isNaN(+d) ? '' : `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function runsHTML() {
  loadRuns(); // 그릴 때마다 묻되 몇 초 안에는 다시 묻지 않는다. 새 기록이 오면 화면을 다시 그린다 (main.js)
  if (!runs.on) return '';
  const rows = runs.list.slice().reverse();
  return `<section class="runs" aria-label="에이전트가 실제로 실행한 일"><h2 class="sec-title">에이전트가 실제로 실행한 일 ${rows.length}건</h2>
    ${rows.length ? `<ol class="feed">${rows.map((r) => { const [label, tone] = RUN_KIND[r.kind] || RUN_KIND.failed;
      return `<li><details${r.kind === 'handoff' ? ' open' : ''}><summary><time>${esc(runWhen(r.at))}</time><b>${esc(r.title)}</b>${badge(label, tone)}${people[r.owner] ? `<span class="faint xs">${esc(nameOf(r.owner))}의 에이전트</span>` : ''}${who('agent')}</summary>
        <div class="feed-body">${r.input ? `<p>요청: ${esc(r.input)}</p>` : ''}${r.review ? `<p class="muted">PM 판단: ${r.review.decision === 'manual' ? '직접 처리하기로 함' : '추가 확인 후 결정'} (${esc(nameOf(r.review.by))})</p>` : r.kind === 'handoff' && amPm() ? `<div class="row-actions"><button class="btn" data-act="review-run" data-id="${r.id}" data-decision="manual">직접 처리</button><button class="btn" data-act="review-run" data-id="${r.id}" data-decision="hold">추가 확인</button></div>` : ''}<p class="run-report">${esc(r.report || '보고가 없어요.')}</p><p class="faint xs">${esc([r.grade, `조작 ${Number(r.steps) || 0}번`, `${Math.round((Number(r.elapsedMs) || 0) / 1000)}초`].filter(Boolean).join(', '))}</p></div></details></li>`; }).join('')}</ol>`
      : '<p class="muted">아직 없어요. 데스크톱 에이전트가 스킬을 실행하면 여기에 올라와요.</p>'}
    <h2 class="sec-title">시나리오의 예시</h2></section>`;
}
// 파일 열람 기록: 누가 무엇을 요청했고, 허용했는지, 왜 거절했는지
function accessHTML(list) {
  const rows = list.filter((e) => e.access);
  if (!rows.length) return `<div class="empty"><p>아직 파일을 찾은 사람이 없어요.</p></div>`;
  return `<table class="tbl stack"><thead><tr><th>어떤 파일</th><th>누가 요청했나</th><th>언제</th><th>결과</th><th>이유</th></tr></thead><tbody>${rows.map((e) => `<tr>
    <td><b>${esc(e.access.file)}</b><span class="tbl-sub">${esc(e.access.where)}</span></td><td data-l="요청한 사람">${esc(e.who)}</td><td data-l="언제">${when(e)}</td><td data-l="결과">${accessBadge(e.access)}</td><td data-l="이유">${esc(e.access.why)}</td></tr>`).join('')}</tbody></table>`;
}

export function leaveView() {
  // 돌아오지 않는 변동의 규칙은 PM만 고친다 (서버도 그렇게 받는다)
  const l = live(), own = hasPlans(ab()) ? isPm() : isOwner() || isPm(), list = [...inbox, ...seen()], calls = list.filter((e) => e.kind === 'called').length, files = list.filter((e) => e.access).length;
  const a = ab(), sub = mode === 'rules' ? `어떤 업무를 어디까지 맡길지 정해요. ${a.term === 'long' ? `${fmtDay(a.start)}부터 적용하고, 받은 사람이 자리 잡으면 끝나요` : `${fmtDay(a.start)}부터 ${fmtDay(a.end)}까지 적용하고, 복귀하면 끝나요`}` : `${fmtDay(CLOCKS[1].day)} ${CLOCKS[1].time} 기준, 들어온 일 ${list.length}건, ${me()} 부른 일 ${calls}건`;
  // 들어온 일은 기록부터 보인다. 직접 연락을 넣어 보는 칸은 머리의 보내 보기 단추를 눌렀을 때만 펼친다.
  const tryForm = trying ? `<form class="try-form" data-submit="inbox"><select class="select" data-change="sender" aria-label="보내는 사람">${senders(ab().owner).map((id) => `<option value="${id}"${id === from ? ' selected' : ''}>${esc(nameOf(id))}</option>`).join('')}</select>
        <input class="input" data-draft="msg" aria-label="새 연락" placeholder="이 사람이 되어 물어보세요. 예: ${esc(example())}" value="${esc(drafts.msg)}"><button class="btn" data-variant="primary" type="submit"${busy ? ' aria-busy="true"' : ''}>보내기</button></form>` : '';
  const body = mode === 'files' ? accessHTML(list)
    : mode === 'feed' ? `${tryForm}${runsHTML()}${feedHTML(list)}`
    : `<div class="seg scope" role="group" aria-label="규칙 범위" style="--i:${SCOPE.findIndex((s) => s[0] === scope)};--n:3">${SCOPE.map(([id, label]) => `<button aria-pressed="${scope === id}" data-act="rule-scope" data-s="${id}">${label}</button>`).join('')}</div>
      ${scope === 'card' ? cardRules(l, own) : scope === 'person' ? personRules(l, own) : `${allRules(l, own)}${tryLink()}`}`;
  return `<header class="page-head"><div><h1 class="h-lg">자동 처리 ${mode === 'feed' ? info('answer') : ''}</h1><p class="muted">${esc(sub)}</p></div>
    <div class="page-actions">${mode === 'feed' ? `<button class="btn" data-act="leave-try" aria-expanded="${trying}" aria-pressed="${trying}">${icon('send')}보내 보기</button>` : ''}
      <div class="seg" role="group" aria-label="보는 것" style="--i:${MODES.findIndex((m) => m[0] === mode)};--n:3">${MODES.map(([id, label]) => `<button aria-pressed="${mode === id}" data-act="leave-mode" data-m="${id}">${label}${id === 'files' ? ` ${files}건` : id === 'feed' ? ` ${list.length}건` : ''}</button>`).join('')}</div></div></header>
  ${body}`;
}

export function afterView() {
  const c = ctx(), ids = mineIds(), all = timeline.filter((e) => ids.has(e.card)), calls = all.filter((e) => e.kind === 'called').length, mine = all.filter((e) => ['answered', 'executed'].includes(e.kind) && e.by === 'agent').length;
  if (!c.cards.length) return `<header class="page-head"><div><h1 class="h-lg">처리 결과</h1></div></header><div class="empty"><p>인수인계 카드를 만들면, 돌아왔을 때 카드마다 누가 어떻게 처리했는지 여기에 모여요.</p></div>`;
  return `<header class="page-head"><div><h1 class="h-lg">처리 결과</h1>
    <p class="muted">${fmtDay(CLOCKS[2].day)}${ab().term === 'long' ? '' : ' 복귀한 날'} 기준. 연락 ${all.length}건, 에이전트 처리 ${mine}건, ${me()} 부른 일 ${calls}건, 파일 열람 ${all.filter((e) => e.access).length}건</p></div></header>
  <table class="tbl stack"><thead><tr><th>카드</th><th>누가 처리했나</th><th>무슨 일이 있었나</th></tr></thead><tbody>${c.cards.map((card) => {
    const es = all.filter((e) => e.card === card.id), by = [...new Set(es.flatMap((e) => [e.by, e.via]).filter(Boolean))];
    return `<tr><td><span class="tbl-title">${esc(card.title)}</span><span class="tbl-sub">${ptag(card.project)}</span></td>
      <td data-l="처리한 사람">${by.length ? `<span class="who-set">${by.map((id) => who(id)).join('')}</span>` : '<span class="faint">연락 없음</span>'}</td>
      <td data-l="있었던 일">${es.length ? `<ul class="outcome">${es.map((e) => `<li><small>${md(e.at)}</small><span class="feed-kind">${badge(...kindOf(e))}</span><span class="feed-t"><span>${esc(e.title)}</span>${e.access ? accessBadge(e.access) : ''}</span></li>`).join('')}</ul>` : '<span class="faint">들어온 일이 없었어요</span>'}</td></tr>`;
  }).join('')}</tbody></table>`;
}

export function afterRender() { for (const e of inbox) e.isNew = false; }

// 넘길 사람: 카드를 받은 사람, 그 프로젝트의 담당자, 대표 대리자, 다른 후보 순으로 본다. 보낸 사람 자신이나 에이전트에게 되넘기지 않는다.
function handTo(r, sender) {
  const a = ab(), card = live().cards.find((c) => c.id === (r.cites[0]?.card || r.near));
  return [r.to, card && projects.find((p) => p.id === card.project)?.delegate, a.pm, a.primary, ...Object.keys(a.candidates)].find((id) => people[id] && !people[id].external && id !== sender) || null;
}
// 연락 한 건을 처리한다. 모델이 연결돼 있으면 모델이 후보 가운데 근거를 고르고, 그 뒤의 규칙과 인용 검증은 같은 길을 탄다.
async function handle(text, sender) {
  const l = live(), opts = { cards: l.cards, rules: l.rules, routes: l.confirmed?.routes || (l.collected ? plan().routes : {}), from: sender, primary: ab().pm };
  let r = ask(text, opts), model = '';
  if (ai.mode === 'remote' && !['call', 'hold'].includes(r.route) && l.cards.length) {
    const cands = evidenceFor(text, l.cards);
    busy = true; act.refresh();
    const m = await answerRemote(text, sender, cands.map(({ n, card, field, value }) => ({ n, card, field, value })));
    busy = false;
    if (m?.decision) { const hit = m.decision === 'answer' && cands.find((x) => x.n === m.pick); r = ask(text, { ...opts, choose: hit ? { id: hit.id, answer: m.answer } : { none: true, sensitive: m.decision === 'sensitive', reason: m.reason } }); model = ai.model; }
  }
  const cite = r.cites[0], kind = { answer: 'answered', call: 'called', hold: 'held', delegate: 'handed' }[r.route];
  const file = cite?.field === 'files' ? cite.value.match(/^(.*) \((.*)\)$/) : null;
  const access = file ? { file: file[1], where: file[2], ok: r.route === 'answer', why: r.route === 'answer' ? '허락한 문서이고 조회 권한 안이에요' : r.reason }
    : r.denied ? { file: r.denied.replace(/ \(.*\)$/, ''), where: r.denied.match(/\((.*)\)$/)?.[1] || '위치 모름', ok: false, why: r.reason } : null;
  const to = r.route === 'delegate' ? handTo(r, sender) : null;
  const detail = r.route === 'answer' ? r.answer : r.route === 'call' ? `${r.reason} 때문에 한 줄 요약과 선택지를 보냈어요.` : r.route === 'hold' ? `${r.reason}.` : `${r.reason}. ${to ? `${nameOf(to)}에게 넘겼어요.` : '넘길 사람이 없어 복귀한 뒤에 볼 수 있게 남겼어요.'}${r.draft ? ` 초안: ${r.draft}` : ''}`;
  inbox.unshift({ fresh: true, isNew: true, card: cite?.card || r.near, kind, by: r.route === 'answer' ? 'agent' : to, title: text, who: nameOf(sender), access, detail, trace: r.trace, model });
  act.refresh(); toast({ answer: '카드 근거로 답했어요', call: `${me()} 부르기로 한 연락이에요`, hold: '복귀 후에 보기로 했어요', delegate: '받은 사람에게 넘겼어요' }[r.route]);
}

export const actions = {
  async 'review-run'(el) {
    if (el.disabled) return; el.disabled = true;
    const ok = await reviewRun(el.dataset.id, el.dataset.decision);
    toast(ok ? 'PM 판단을 저장했어요. 외부 업무는 자동 실행되지 않아요' : '저장하지 못했어요. 최신 기록을 확인하고 다시 시도해 주세요');
    el.disabled = false; act.refresh();
  },
  'kw-drop'(el) { act.keyword(el.dataset.k, false); },
  mode(el) { act.mode(el.dataset.m); },
  auto(el) { act.auto(el.dataset.id); },
  'leave-mode'(el) { mode = el.dataset.m; act.refresh(); },
  // 보내 보기: 들어온 일로 가서 연락을 넣는 칸을 펼친다. 들어온 일에서 다시 누르면 접는다.
  'leave-try'() { trying = mode === 'feed' ? !trying : true; mode = 'feed'; act.refresh(); if (trying) setTimeout(() => document.querySelector('.try-form .input')?.focus({ preventScroll: true }), 0); },
  'rule-scope'(el) { scope = el.dataset.s; act.refresh(); },
};
export const changes = {
  'rule-add'(el) { if (el.value) { picked.add(el.value); act.refresh(); } },
  'rule-card'(el) { act.ruleCard(el.dataset.id, el.value); toast('카드 규칙을 바꿨어요'); },
  'rule-person'(el) { act.rulePerson(el.dataset.id, el.value); toast(`${nameOf(el.dataset.id)}의 규칙을 바꿨어요`); },
  sender(el) { from = el.value; },
};
export const submits = {
  kw() { const k = drafts.kw.trim(); if (!k) return; drafts.kw = ''; act.keyword(k, true); },
  inbox() { const t = drafts.msg.trim(); if (!t || busy) return; drafts.msg = ''; handle(t, from); },
};
export const inputs = { draft(el) { if (el.dataset.draft in drafts) drafts[el.dataset.draft] = el.value; } };
