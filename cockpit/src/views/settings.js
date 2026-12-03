// 설정: 오른쪽 위 톱니에서 연다. 기본 설정(모델, 화면, 저장, 시연, 계정)과 근거와 측정 두 장이다.
// 근거와 측정은 PM이 날마다 보는 화면이 아니라서 메뉴에서 여기로 옮겼다.
import { people } from '../data.js';
import { state, act, amPm } from '../store.js';
import { nameOf, pp } from '../engine.js';
import { ai, useModel, saveAI } from '../adapter.js';
import { session, strict } from '../session.js';
import { saved } from '../sync.js';
import { esc, icon, avatar, badge, toast } from '../ui.js';
import { evidenceHTML } from './aipage.js';

let tab = 'basic';
export const setTab = (v) => { tab = v === 'evidence' ? 'evidence' : 'basic'; };
const WHY = { no_key: '서버에 키가 없어요', key_in_project: '키 파일이 이 폴더 안에 있어 쓰지 않아요', no_server: '서버 없이 열려 있어요', down: '모델이 답하지 않아요' };
const seg = (label, name, now, items) => `<div class="seg" role="group" aria-label="${label}" style="--i:${Math.max(0, items.findIndex(([v]) => v === now))};--n:${items.length}">${items.map(([v, text]) => `<button aria-pressed="${v === now}" data-act="set" data-k="${name}" data-v="${v}">${text}</button>`).join('')}</div>`;
const row = (name, note, control) => `<div class="set-row"><div><b>${name}</b>${note ? `<small>${note}</small>` : ''}</div><div class="set-ctl">${control}</div></div>`;

function basic() {
  const on = ai.ready && !ai.off, me = people[state.persona];
  const pm = amPm() || !strict(); // 서버가 로그인을 지킬 때 모델 설정은 PM만 바꾼다
  const model = ai.models.length > 1 && pm ? `<select class="select" data-change="set-model" aria-label="모델">${ai.models.map((m) => `<option value="${esc(m)}"${m === ai.model ? ' selected' : ''}>${esc(m)}</option>`).join('')}</select>`
    : `<span class="set-val">${esc(ai.model || '정해지지 않음')}</span>`;
  return `<div class="set">
    <section><h2 class="set-h">AI</h2>
      ${row('모델 쓰기', ai.ready ? '끄면 규칙 기반 대역만으로 돌아요' : `${esc(WHY[ai.reason] || '모델이 연결되지 않았어요')}. 지금은 규칙 기반 대역으로 돌아요`,
    `${badge(on ? '모델이 맡고 있어요' : '규칙 기반 대역', on ? 'accent' : '', true)}<button class="switch" role="switch" aria-checked="${on}" aria-label="모델 쓰기" data-act="set" data-k="model-on" data-v="${on ? 'off' : 'on'}"${ai.ready ? '' : ' disabled'}></button>`)}
      ${row('모델', ai.models.length > 1 ? '서버에 정해 둔 모델 가운데 골라요' : '고를 수 있는 모델은 서버를 켤 때 정해요', model)}
      ${row('추론 강도', pm ? '높일수록 느리고 꼼꼼해요' : 'PM이 정해요', pm ? seg('추론 강도', 'effort', ai.effort, [['low', '낮음'], ['medium', '보통'], ['high', '높음'], ['xhigh', '매우 높음'], ['max', '최대']]) : `<span class="set-val">${esc({ low: '낮음', medium: '보통', high: '높음', xhigh: '매우 높음', max: '최대' }[ai.effort] || ai.effort || '')}</span>`)}
    </section>
    <section><h2 class="set-h">화면</h2>
      ${row('밝기', '', seg('밝기', 'theme', state.theme, [['system', '기기 설정'], ['light', '밝게'], ['dark', '어둡게']]))}
      ${row('움직임', '줄이면 깜빡임과 전환이 멈춰요', seg('움직임', 'motion', state.motion || 'system', [['system', '기기 설정'], ['less', '줄이기']]))}
    </section>
    <section><h2 class="set-h">저장</h2>
      ${row('업무 카드', saved.mode === 'server' ? '서버에 저장돼서 다른 창에서도 같은 카드가 보여요' : '이 브라우저에만 저장돼요',
    `<span class="set-val">${saved.mode === 'server' ? `${saved.at ? `${esc(saved.at)}에 저장됨` : '저장할 것이 아직 없어요'}${saved.by ? `, ${esc(nameOf(saved.by))}` : ''}` : '브라우저 저장'}</span>`)}
      ${row('시연', '카드와 진행 상태를 처음으로 돌려요', `<button class="btn" data-act="reset">${icon('rotate-ccw')}처음 상태로</button>`)}
    </section>
    <section><h2 class="set-h">계정</h2>
      ${row(`<span class="set-me">${avatar(state.persona, 32)}${esc(nameOf(state.persona))}</span>`, esc(me.role), `<span class="set-val">${session.mode === 'server' ? (strict() ? '서버가 로그인을 지켜요' : '시연 주소로 열려 있어요') : '서버 없이 열려 있어요'}</span><button class="btn" data-act="logout">${icon('log-out')}로그아웃</button>`)}
    </section></div>`;
}

export function settingsView() {
  return `<header class="page-head"><div><h1 class="h-lg">설정</h1></div>
    <div class="page-actions"><div class="seg" role="tablist" aria-label="설정" style="--i:${tab === 'basic' ? 0 : 1};--n:2"><button role="tab" aria-selected="${tab === 'basic'}" data-act="set-tab" data-tab="basic">기본 설정</button><button role="tab" aria-selected="${tab === 'evidence'}" data-act="set-tab" data-tab="evidence">근거와 측정</button></div></div></header>
  <div class="tabpane">${tab === 'basic' ? basic() : evidenceHTML()}</div>`;
}

export const actions = {
  'set-tab'(el) { setTab(el.dataset.tab); act.tab(state.tab); },
  async set(el) {
    const { k, v } = el.dataset;
    if (k === 'theme') act.theme(v);
    if (k === 'motion') act.motion(v);
    if (k === 'model-on') { act.aiOff(v === 'off'); useModel(v === 'on'); toast(v === 'on' ? `${ai.model}${pp(ai.model, '이/가')} 맡아요` : '규칙 기반 대역으로 돌아요'); }
    if (k === 'effort') { const ok = await saveAI({ effort: v }); if (ok) act.refresh(); else toast('추론 강도를 바꾸지 못했어요. 서버가 받지 않았어요'); }
  },
};
export const changes = {
  async 'set-model'(el) { const ok = await saveAI({ model: el.value }); toast(ok ? `모델을 ${ai.model}${pp(ai.model, '으로/로')} 바꿨어요` : '모델을 바꾸지 못했어요. 서버가 받지 않았어요'); act.refresh(); },
};
