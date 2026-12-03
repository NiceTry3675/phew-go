// 평가 화면 3: 화면을 그리는 함수(콕핏, 업무 카드)를 300번씩 불러 떨어진 div 에 넣어 본다. 보는 날을 번갈아 바꾼다.
// 화면 모듈은 지금도 고쳐지고 있어서 이 화면만 따로 둔다. 여기가 열리지 않아도 다른 측정은 남는다.
// 함수는 이름으로 꺼내지 않고 모듈째 들여온다. 함수 이름이 바뀌었으면 그 화면만 재지 못했다고 적는다.
import { act } from '../../src/store.js';
import { setFocus } from '../../src/focus.js';
import * as home from '../../src/views/home.js';
import * as cards from '../../src/views/cards.js';
import { section, finish, spread, once } from './lib.js';

act.persona('jiwoo'); act.reset();
const DAYS = ['2026-11-27', '2026-12-03'], ROUNDS = 300;
function soak(name, view) {
  const box = document.createElement('div'), ms = [];
  let errors = 0, firstError = '', chars = 0;
  if (typeof view !== 'function') return { view: name, rounds: ROUNDS, done: 0, errors: 0, firstError: '화면을 그리는 함수를 찾지 못했습니다', ms: spread(ms), htmlChars: 0, nodes: 0 };
  for (let i = 0; i < ROUNDS; i++) {
    setFocus({ day: DAYS[i % 2] });
    try { const [d] = once(() => { const html = view(); chars = html.length; box.innerHTML = html; }); ms.push(d); }
    catch (e) { errors++; firstError ||= String(e?.message || e).slice(0, 200); if (errors >= 3 && !ms.length) break; } // 처음부터 그려지지 않으면 그만둔다
  }
  return { view: name, rounds: ROUNDS, done: ms.length, errors, firstError, ms: spread(ms), htmlChars: chars, nodes: box.querySelectorAll('*').length };
}
finish({ soak: section(() => ({ days: DAYS, views: [soak('home', home.homeView), soak('cards', cards.cardsView)] })) });
