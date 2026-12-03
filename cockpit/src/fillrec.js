// 빈자리(받을 사람이 없는 카드)를 누가 이어받으면 좋을지 고르는 규칙. 화면도 저장소도 모르는 순수 함수다.
// 점수나 가중치를 만들지 않는다. 센 값을 정해 둔 순서로 견주고, 왜 그 순서가 됐는지 센 값 그대로 문장으로 돌려준다.
// 견주는 순서: 그날 자리에 있는가, 받고도 남는 시간이 모자라지 않는가, 정하는 사람 자신이 아닌가,
// 그 일에 가까운가(카드에 적힌 사람, 같은 담당자의 다른 카드를 이미 받음, 같은 문서, 같은 시스템, 같은 종류의 카드), 받고 난 뒤 남는 시간.
import { people, work, absences, spare } from './data.js';
import { nameOf, fmtShort, pp } from './engine.js';

const hoursOf = (c) => c?.raw?.hours ?? c?.hours ?? 2;
const num = (n) => String(Math.round(n * 10) / 10);
const names = (c, k) => (c?.raw?.[k] || []).map((x) => (typeof x === 'string' ? x : x?.name)).filter(Boolean);
const shared = (a, b) => a.filter((x) => b.includes(x)).length;
const is = (kind) => `${kind}${pp(kind, '이에요/예요')}`;

// 가까운 정도를 견주는 차례. 앞의 것이 같을 때만 뒤의 것을 본다. [센 값의 이름, 뒤졌을 때 적는 말]
const NEAR = [
  ['contact', () => '이 카드에 적힌 사람이 아니에요'],
  ['covers', (d, card) => `${nameOf(card.who)}의 다른 카드를 ${d}장 덜 받아요`],
  ['files', (d) => `같은 문서가 ${d}개 적어요`],
  ['systems', (d) => `같은 시스템이 ${d}개 적어요`],
  ['kind', (d) => `같은 종류의 카드가 ${d}장 적어요`],
  ['after', (d) => `남는 시간이 ${num(d)}시간 적어요`],
];
const keyOf = (x, self) => [x.facts.here ? 1 : 0, x.facts.fits ? 1 : 0, x.id === self ? 0 : 1, ...NEAR.map(([k]) => x.facts[k])];

// 업무 적합성: 그 카드와 실제로 겹치는 곳을 센 문장. 가장 가까운 것부터
function fitFacts(f, card) {
  return [
    f.contact && '이 카드에 함께 일하는 사람으로 적혀 있어요',
    f.covers && `${nameOf(card.who)}의 다른 카드 ${f.covers}장을 이미 받기로 했어요`,
    f.files && `같은 문서 ${f.files}개를 써요`,
    f.systems && `같은 시스템 ${f.systems}개를 써요`,
    f.kind && `같은 종류의 카드 ${f.kind}장을 맡고 있어요`,
  ].filter(Boolean);
}
const spareFact = (f) => `주 ${num(f.spare)}시간 여유 가운데 ${num(f.taken + f.hours)}시간을 써요${f.taken ? `, 이미 받기로 한 ${num(f.taken)}시간 포함` : ''}`;
const hereFact = (f, card, leave) => (card.due ? `${fmtShort(card.due)}에 자리에 있어요` : leave ? '담당자가 자리를 비우는 동안 자리에 있어요' : '');
const awayFact = (f, card) => (card.due && f.off.start <= card.due && card.due <= f.off.end ? `그날 ${is(f.off.kind)}` : `담당자가 자리를 비우는 동안 ${is(f.off.kind)}`);

// card: 업무 카드 한 장 (views/cards.js 의 allCards 가 만든 모양). cards: 지금의 모든 카드. 이미 받기로 한 시간을 여기서 센다 (이번에 정한 것도 들어 있다).
// today: 오늘. self: 정하는 사람. 자기 자신은 다른 사람이 아무도 안 될 때만 추천한다.
// 돌려주는 것: pick 추천한 사람(없으면 null), others 나머지 후보, none 추천하지 못한 까닭.
// 후보마다: ok 고를 수 있는가(그날 자리에 있고 시간이 모자라지 않음), facts 센 값, reasons 까닭 두세 줄, worse 추천한 사람보다 못한 점 한 줄.
export function recommend(card, { today = '', cards = [], self = '' } = {}) {
  const hours = hoursOf(card), due = card.due || '';
  const leave = absences.find((a) => a.owner === card.who && a.end >= today) || null; // 담당자가 자리를 비우는 기간이 있으면 그동안에도 자리에 있어야 한다
  const files = names(card, 'files'), systems = names(card, 'systems');
  // 후보: 같은 프로젝트에서 일하는 사내 사람. 담당자 자신, 회사 밖 사람, 더 받을 시간이 없는 사람은 뺀다
  const ids = [...new Set(work.filter((w) => w.p === card.p).map((w) => w.who))].filter((id) => id !== card.who && people[id] && !people[id].external && spare[id] > 0);
  const list = ids.map((id) => {
    const mine = cards.filter((c) => c.who === id), getting = cards.filter((c) => c.id !== card.id && c.cover?.to === id);
    const off = absences.find((a) => a.owner === id && ((due && a.start <= due && due <= a.end) || (leave && a.start <= leave.end && leave.start <= a.end))) || null;
    const taken = getting.reduce((n, c) => n + hoursOf(c), 0), after = spare[id] - taken - hours;
    const facts = { here: !off, off, spare: spare[id], taken, hours, after, fits: after >= 0,
      contact: (card.raw?.contacts || []).some((x) => x.id === id) ? 1 : 0,
      covers: getting.filter((c) => c.who === card.who).length,
      files: shared(files, [...new Set(mine.flatMap((c) => names(c, 'files')))]),
      systems: shared(systems, [...new Set(mine.flatMap((c) => names(c, 'systems')))]),
      kind: mine.filter((c) => c.p === card.p && c.kind === card.kind).length,
      task: work.find((w) => w.who === id && w.p === card.p)?.task || '' };
    const fit = fitFacts(facts, card), here = hereFact(facts, card, leave);
    // 까닭은 두세 줄: 업무 적합성, 남는 시간, 그날 자리에 있는지. 날짜를 따질 것이 없으면 적합성을 한 줄 더 적는다
    const reasons = [...(fit.length ? fit.slice(0, here ? 1 : 2) : [facts.task ? `같은 프로젝트에서 ${facts.task}${pp(facts.task, '을/를')} 맡아요` : '같은 프로젝트에서 일해요']), spareFact(facts), here].filter(Boolean);
    return { id, ok: facts.here && facts.fits, facts, reasons, worse: '' };
  });
  // 앞의 값이 같을 때만 뒤의 값을 본다. 끝까지 같으면 프로젝트에 적힌 차례 그대로다
  list.sort((a, b) => { const x = keyOf(a, self), y = keyOf(b, self); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return y[i] - x[i]; return 0; });
  const pick = list[0]?.ok ? list[0] : null;
  for (const x of list) {
    if (x === pick) continue;
    if (!x.facts.here) x.worse = awayFact(x.facts, card);
    else if (!x.facts.fits) x.worse = `받으면 주 ${num(-x.facts.after)}시간이 모자라요`;
    else if (pick && x.id === self) x.worse = '정하는 사람 자신이라 뒤에 뒀어요';
    else if (pick) { const k = NEAR.find(([n]) => pick.facts[n] !== x.facts[n]); x.worse = k ? k[1](Math.abs(pick.facts[k[0]] - x.facts[k[0]]), card) : '추천한 사람과 센 값이 같아요'; }
  }
  const none = pick ? '' : !list.length ? '같은 프로젝트에 받을 수 있는 사람이 없어요' : list.some((x) => x.facts.here) ? '받을 시간이 있는 사람이 없어요' : '그날 자리에 있는 사람이 없어요';
  return { card: card.id, hours, due, pick, others: list.filter((x) => x !== pick), list, none };
}
