import { state, act, live, visibleAbsences, onSeat, amPm } from '../store.js';
import { people } from '../data.js';
import { esc, icon, toast } from '../ui.js';
import { importRecord, desktopSkill } from '../skilldraft.js';
import { runs, loadRuns, reviewRun } from '../agentruns.js';

const empty = () => ({ title: '', steps: [], decision: '', stop: '예상과 다른 화면이 나오면 멈추고 담당자에게 묻는다.', grade: '조회', open: '' });
let draft = empty(), record = null, answers = {}, catalog = [], examples = [], example = 'recorded', selected = '', card = '', tab = 'edit', busy = false, loaded = false, error = '', generation = 0;
onSeat(() => { generation++; draft = empty(); record = null; answers = {}; catalog = []; examples = []; selected = ''; card = ''; tab = 'edit'; busy = false; loaded = false; error = ''; });
const refresh = () => act.refresh();
const saved = () => catalog.find((s) => s.id === selected);
// 앱에서 시연으로 가르친 스킬은 SKILL.md 머리에 source: demonstration 이 적혀 있다
const taughtInApp = (s) => /^\s*source:\s*demonstration\s*$/m.test(s?.markdown || '');
// SKILL.md 의 Steps 절에 번호로 적힌 걸음. 카드에는 몇 걸음인지와 첫 줄들이 남는다
const stepsOf = (s) => { const body = (s?.markdown || '').split(/^## Steps\s*$/m)[1]?.split(/^## /m)[0] || ''; return (body.match(/^\d+\.\s+.+$/gm) || []).map((t) => t.replace(/^\d+\.\s+/, '').slice(0, 200)); };
const holder = (id) => (live()?.cards || []).find((c) => c.skill?.id === id);
const skillId = () => `phew-${state.persona}-${card}`.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 64);
function markdown() { try { return desktopSkill(draft, skillId()); } catch { return ''; } }
async function load() {
  const seq = generation;
  try {
    const r = await fetch('/api/skills', { signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw new Error('앱 스킬 목록을 읽지 못했어요. 로그인 상태와 서버 연결을 확인해 주세요.');
    const b = await r.json(); if (seq !== generation) return;
    catalog = b.skills || []; examples = b.examples || []; error = '';
  } catch (e) { if (seq === generation) error = e.message; }
  if (seq === generation) refresh();
}
export function afterRender() { if (state.view === 'skill' && !loaded) { loaded = true; load(); loadRuns(true); } }
function field(label, key, value, area = false) {
  const attrs = `class="${area ? 'textarea' : 'input'}" data-draft="skill-${key}"`;
  return `<label class="field"><span>${label}</span>${area ? `<textarea ${attrs} rows="${key === 'steps' ? 7 : 2}">${esc(value || '')}</textarea>` : `<input ${attrs} value="${esc(value || '')}">`}</label>`;
}
export function skillView() {
  const choices = visibleAbsences(), cards = live()?.cards || [];
  if (!cards.some((c) => c.id === card)) card = cards[0]?.id || '';
  const preview = tab === 'library' ? saved()?.markdown || '' : markdown(), current = tab === 'library' ? saved()?.id : skillId();
  const history = runs.list.filter((r) => [r.skill, r.skill_name, r.skillName].includes(current));
  return `<header class="page-head"><div><h1 class="h-lg">스킬 만들기</h1><p class="muted">앱에서 기록한 일을 다듬어 업무 카드에 붙여요</p></div><div class="seg" role="group" aria-label="스킬 화면" style="--i:${tab === 'edit' ? 0 : 1};--n:2"><button data-act="skill-tab" data-tab="edit" aria-pressed="${tab === 'edit'}">만들기</button><button data-act="skill-tab" data-tab="library" aria-pressed="${tab === 'library'}">앱 스킬 ${catalog.length}개</button></div></header>
    ${error ? `<p class="skill-error" role="alert">${esc(error)} <button class="link" data-act="skill-reload">다시 불러오기</button></p>` : ''}
    <div class="skill-layout"><section class="skill-editor">
      ${tab === 'edit' ? `<div class="skill-import"><label class="btn">${icon('folder-open')}앱 기록 불러오기<input type="file" accept=".json,application/json" multiple hidden data-change="skill-files"></label><span class="muted">record.json, answers.json</span></div>
      ${examples.length ? `<div class="skill-import"><select class="input" aria-label="기록 예시" data-change="skill-example">${examples.map((e) => `<option value="${esc(e.id)}"${example === e.id ? ' selected' : ''}>${esc(e.title)}</option>`).join('')}</select><button class="btn" data-act="skill-example">예시 불러오기</button></div>` : ''}
      <div class="skill-selects"><label class="field"><span>담당 업무</span><select class="input" data-change="skill-absence">${choices.map((a) => `<option value="${esc(a.id)}"${a.id === state.absenceId ? ' selected' : ''}>${esc(people[a.owner]?.name)} ${esc(a.kind)}</option>`).join('')}</select></label>
      <label class="field"><span>붙일 업무 카드</span><select class="input" data-change="skill-card">${cards.map((c) => `<option value="${esc(c.id)}"${c.id === card ? ' selected' : ''}>${esc(c.title)}</option>`).join('')}</select></label></div>
      ${!cards.length ? '<p class="muted">업무 카드 만들기에서 카드를 먼저 모아 주세요.</p>' : ''}
      ${field('스킬 이름', 'title', draft.title)}${field('기록한 걸음', 'steps', draft.steps.join('\n'), true)}
      <details class="more" open><summary>판단과 멈출 때</summary><div class="more-body">${field('판단할 곳', 'decision', draft.decision, true)}${field('멈추고 물을 때', 'stop', draft.stop, true)}
      <label class="field"><span>실행 권한</span><select class="input" data-change="skill-grade">${['조회', '되돌릴 수 있는 변경', '사실 확인 답장', '약속이 담긴 일'].map((g) => `<option${g === draft.grade ? ' selected' : ''}>${g}</option>`).join('')}</select></label></div></details>
      <details class="more"><summary>목적과 실행 환경</summary><div class="more-body">${field('목적', 'purpose', draft.purpose, true)}${field('매번 달라지는 입력', 'input', draft.input)}${field('허용 범위', 'allowed', draft.allowed, true)}${field('실행 환경', 'environment', draft.environment, true)}${field('시작할 앱과 주소', 'open', draft.open)}${field('끝나면 보고할 내용', 'report', draft.report, true)}</div></details>
      <div class="skill-actions"><button class="btn" data-act="launch-skill-app">${icon('monitor-play')}스킬 앱 열기</button><button class="btn" data-variant="primary" data-act="skill-save"${busy || !card || !preview ? ' disabled' : ''}>${busy ? '저장 중' : '업무 카드에 스킬 저장'}</button><button class="btn" data-act="skill-download"${preview ? '' : ' disabled'}>SKILL.md 내려받기</button></div>`
      : `<ul class="skill-catalog">${catalog.map((s) => `<li><button class="btn" data-act="skill-select" data-id="${esc(s.id)}" aria-pressed="${selected === s.id}">${icon('wand-sparkles')}<span><b>${esc(s.title)}</b><small>${taughtInApp(s) ? '앱에서 시연으로 가르친 스킬' : s.bundled ? '앱에 포함된 스킬' : '콕핏에서 저장함'}${holder(s.id) ? ` · ‘${esc(holder(s.id).title)}’ 카드에 붙어 있어요` : ''}</small></span></button></li>`).join('')}</ul>
      <div class="skill-selects"><label class="field"><span>담당 업무</span><select class="input" data-change="skill-absence">${choices.map((a) => `<option value="${esc(a.id)}"${a.id === state.absenceId ? ' selected' : ''}>${esc(people[a.owner]?.name)} ${esc(a.kind)}</option>`).join('')}</select></label>
      <label class="field"><span>붙일 업무 카드</span><select class="input" data-change="skill-card">${cards.map((c) => `<option value="${esc(c.id)}"${c.id === card ? ' selected' : ''}>${esc(c.title)}</option>`).join('')}</select></label></div>
      <div class="skill-actions"><button class="btn" data-act="launch-skill-app">${icon('monitor-play')}스킬 앱 열기</button><button class="btn" data-variant="primary" data-act="skill-attach"${saved() && card ? '' : ' disabled'}>업무 카드에 붙이기</button><button class="btn" data-act="skill-download"${preview ? '' : ' disabled'}>SKILL.md 내려받기</button></div>`}
    </section><section class="skill-preview" aria-label="스킬 미리보기"><h2 class="sec-title">스킬 초안</h2><pre id="skill-preview">${esc(preview || '앱 기록을 불러오거나 이름과 걸음을 적으면 초안이 보여요.')}</pre>
      <p class="muted">앱 메뉴의 콕핏 스킬 가져오기에서 바로 가져올 수 있어요. 파일로 옮기려면 skills/${esc(current || '스킬 이름')}/SKILL.md에 넣고 앱에서 불러오세요.</p>
      <details class="more"><summary>실행 기록 ${history.length}건</summary><div class="more-body">${history.map((r) => `<article><b>${esc(r.kind || '실행 기록')}</b><p>${esc(r.report || '')}</p><small>${esc(r.review?.decision || '검토 전')}</small>${amPm() ? `<button class="btn" data-act="skill-review" data-id="${r.id}" data-decision="manual">직접 처리</button><button class="btn" data-act="skill-review" data-id="${r.id}" data-decision="hold">보류</button>` : ''}</article>`).join('') || `<p class="muted">${runs.on ? '이 스킬의 실행 기록이 아직 없어요.' : '실행 기록은 앱이 연결된 배포 서버에서 확인해요.'}</p>`}</div></details>
    </section></div>`;
}
export const actions = {
  'skill-example'() { const sample = examples.find((e) => e.id === example) || examples[0]; if (sample) { record = sample.record; answers = sample.answers; draft = importRecord(record, answers); error = ''; refresh(); } },
  'skill-tab'(el) { tab = el.dataset.tab; if (!selected) selected = catalog[0]?.id || ''; refresh(); },
  'skill-select'(el) { selected = el.dataset.id; refresh(); },
  'skill-reload'() { load(); loadRuns(true); },
  // 앱 스킬 목록에서 고른 스킬을 업무 카드에 붙인다. 앱에 이미 있는 스킬이라 서버에 따로 저장하지 않고 카드에만 적는다
  'skill-attach'() {
    const s = saved(), target = (live()?.cards || []).find((c) => c.id === card); if (!s || !target) return;
    const ran = runs.list.filter((r) => r.skill === s.id).length, steps = stepsOf(s);
    const ok = act.attachSkill({ id: s.id, name: s.title, grade: s.grade || '조회', steps: steps.length ? steps : ['앱에서 실행'], rehearsal: ran ? `앱에서 ${ran}번 실행` : '전', taught: taughtInApp(s) ? '앱에서 시연 한 번과 되묻기' : '앱에 포함된 스킬' }, target.id);
    toast(ok ? `‘${s.title}’ 스킬을 ‘${target.title}’ 카드에 붙였어요` : '내 업무 카드에만 붙일 수 있어요');
  },
  'skill-download'() {
    const text = tab === 'library' ? saved()?.markdown : markdown(); if (!text) return;
    const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = 'SKILL.md'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  async 'skill-save'() {
    if (busy || !card || !markdown()) return;
    const seq = generation, absence = state.absenceId, cardId = card, text = markdown(), id = skillId();
    busy = true; error = ''; refresh();
    try {
      const r = await fetch('/api/skills', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10000), body: JSON.stringify({ id, title: draft.title, markdown: text, absence, card: cardId, version: catalog.find((s) => s.id === id)?.version || 0 }) });
      if (!r.ok) throw new Error(r.status === 409 ? '다른 창에서 바뀌었어요. 목록을 다시 불러온 뒤 저장해 주세요.' : '서버에 저장하지 못했어요. 로그인과 연결을 확인해 주세요.');
      const b = await r.json(); if (seq !== generation) return;
      act.attachSkill({ ...b.skill, name: draft.title, steps: draft.steps, stop: draft.stop, grade: draft.grade }, cardId, absence);
      toast('스킬을 저장하고 업무 카드에 붙였어요'); await load();
    } catch (e) { if (seq === generation) error = e.message; }
    finally { if (seq === generation) { busy = false; refresh(); } }
  },
  async 'skill-review'(el) { const ok = await reviewRun(el.dataset.id, el.dataset.decision); toast(ok ? '검토 상태를 저장했어요' : '검토 상태를 저장하지 못했어요'); refresh(); },
};
export const changes = {
  'skill-example'(el) { example = el.value; },
  'skill-absence'(el) { card = ''; act.absence(el.value); },
  'skill-card'(el) { card = el.value; refresh(); },
  'skill-grade'(el) { draft.grade = el.value; refresh(); },
  async 'skill-files'(el) {
    const seq = generation;
    try {
      let nextRecord = record, nextAnswers = answers;
      for (const file of [...el.files]) {
        if (file.size > 2 * 1024 * 1024) throw new Error('기록 파일은 2MB 이내로 골라 주세요.');
        const data = JSON.parse(await file.text());
        if (file.name === 'answers.json') { if (!data || Array.isArray(data) || typeof data !== 'object') throw new Error('answers.json 형식을 확인해 주세요.'); nextAnswers = data; }
        else nextRecord = data;
      }
      if (seq !== generation) return;
      if (nextRecord) draft = importRecord(nextRecord, nextAnswers);
      record = nextRecord; answers = nextAnswers; error = '';
    } catch (e) { if (seq === generation) error = e instanceof SyntaxError ? '올바른 JSON 파일을 골라 주세요.' : e.message; }
    if (seq === generation) refresh();
  },
};
export const inputs = { draft(el) {
  if (!el.dataset.draft.startsWith('skill-')) return;
  const key = el.dataset.draft.slice(6); draft[key] = key === 'steps' ? el.value.split('\n') : el.value;
  const pre = document.getElementById('skill-preview'); if (pre) pre.textContent = markdown() || '이름과 걸음, 멈출 때를 적어 주세요.';
  const ready = !!card && !!markdown();
  for (const b of document.querySelectorAll('[data-act="skill-save"], [data-act="skill-download"]')) b.disabled = !ready || busy;
} };
