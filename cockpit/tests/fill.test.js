// 빈자리 채우기 검사. tests/fill.html?pack=team 으로 열거나 `python tests/run.py 12.` 로 돌린다.
// 받을 사람이 없는 팀 카드에 누구를 추천하는지(그날 자리에 있는지, 남는 시간, 그 일에 가까운지), PM이 정한 것이 카드에 어떻게 남는지, 카드 더미 화면을 본다.
// 시연 자료의 카드 수는 바뀔 수 있어서 장수를 못 박지 않는다. 규칙은 지어 만든 카드로도 한 번씩 건드린다.
import { absences, accounts, people, spare, work } from '../src/data.js';
import { state, act, clock, adopt } from '../src/store.js';
import * as cards from '../src/views/cards.js';
import { nameOf } from '../src/engine.js';
import { recommend } from '../src/fillrec.js';
import { fillable, recFor, deckOpen, fillButton } from '../src/views/filldeck.js';

const results = [];
const test = async (id, name, fn) => {
  try { const info = await fn(); results.push({ id, name, ok: true, info: info ?? '' }); }
  catch (e) { results.push({ id, name, ok: false, info: String(e?.message || e) }); }
};
const eq = (a, b, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} 기대 ${JSON.stringify(b)}, 실제 ${JSON.stringify(a)}`); };
const ok = (v, m) => { if (!v) throw new Error(m); };

const PM = absences[0].pm, TODAY = clock().day, BAD = /undefined|NaN|\[object/;
const fresh = () => { act.reset(); act.persona(PM); act.go('cards'); };
const team = () => cards.allCards().filter((c) => !c.full);
const gapN = () => cards.allCards().filter((c) => cards.stateOf(c) === 'gap').length;
const rec = (c, o = {}) => recommend(c, { today: TODAY, cards: cards.allCards(), self: PM, ...o });
const awayOn = (id, day) => absences.some((a) => a.owner === id && a.start <= day && day <= a.end);
const hours = (c) => c.raw?.hours ?? c.hours ?? 2;
// 추천이 붙는 첫 빈자리 (시연 자료에 적어도 한 장은 있어야 한다)
const firstGap = () => { const g = fillable().find((c) => recFor(c).pick); ok(g, '추천할 사람이 있는 빈자리가 한 장도 없다'); return g; };
// 지어 만든 카드: 프로젝트와 담당자, 기한, 드는 시간, 카드에 적힌 사람만 정한다
const fake = (p, who, o = {}) => ({ id: 'fake1', p, who, title: '검사용 카드', due: o.due || '', kind: o.due ? 'deadline' : 'inbox', full: false, cover: null, raw: { hours: o.hours ?? 1, contacts: (o.contacts || []).map((id) => ({ id })), files: [], systems: [] } });
const mates = (p, not = []) => [...new Set(work.filter((w) => w.p === p).map((w) => w.who))].filter((id) => !people[id].external && !not.includes(id));
const disabled = (html) => /data-act="fill-take"[^>]* disabled/.test(html);

await test('12.1', '그날 자리에 없는 사람은 추천하지 않는다. 카드에 적힌 사람이어도 그렇다', () => {
  fresh(); let n = 0;
  for (const c of team()) { const r = rec(c); n++; for (const x of r.list.filter((y) => y.ok)) ok(!c.due || !awayOn(x.id, c.due), `${c.id}: ${x.id} 는 ${c.due} 에 자리에 없다`); }
  // 자리를 비우는 사람을 카드에 적어 두고, 그 사람이 비우는 날을 기한으로 둔다
  const a = absences.find((x) => x.term !== 'long' && spare[x.owner] > 0 && work.some((w) => w.who === x.owner)); ok(a, '여유 시간이 있고 짧게 자리를 비우는 사람이 없다');
  const p = work.find((w) => w.who === a.owner).p, owner = mates(p, [a.owner, PM]).find((id) => !absences.some((x) => x.owner === id)); ok(owner, '담당자로 둘 사람이 없다');
  const on = rec(fake(p, owner, { due: a.start, contacts: [a.owner] })), x = on.list.find((y) => y.id === a.owner);
  ok(x && !x.ok && !x.facts.here && on.pick?.id !== a.owner, `비우는 날: ${JSON.stringify(x?.facts)}`); ok(x.worse.includes('그날') && x.worse.includes(a.kind), `못한 점: ${x.worse}`);
  const off = rec(fake(p, owner, { due: TODAY, contacts: [a.owner] })).list.find((y) => y.id === a.owner); ok(off.facts.here && off.facts.contact === 1, '자리에 있는 날에는 걸리지 않는다');
  return `팀 카드 ${n}장, ${people[a.owner].name} ${a.kind}: ${x.worse}`;
});

await test('12.2', '받고 나서 남는 시간이 0보다 작아지는 사람은 추천하지 않고, 방금 정한 카드의 시간도 이미 받기로 한 시간에 센다', () => {
  fresh();
  for (const c of team()) for (const x of rec(c).list) { eq(x.facts.after, x.facts.spare - x.facts.taken - x.facts.hours, `${c.id} ${x.id} 남는 시간`); ok(!x.ok || x.facts.after >= 0, `${c.id}: ${x.id} 는 ${x.facts.after}시간이 남는다`); ok(x.facts.spare > 0 && !people[x.id].external && x.id !== c.who, `${c.id}: 후보가 아닌 사람 ${x.id}`); }
  const g = firstGap(), who = recFor(g).pick.id, owner = mates(g.p, [who]).find((id) => !absences.some((x) => x.owner === id)), probe = () => rec(fake(g.p, owner, { hours: 1 })).list.find((x) => x.id === who);
  const before = probe().facts.taken; ok(act.setCover(g.id, who, '검사'), 'PM이 정하지 못했다');
  const after = probe().facts; eq(after.taken - before, hours(g), '첫 카드의 시간이 더해져야 함');
  // 남은 시간에 꼭 맞는 카드는 받을 수 있고, 한 시간 더 드는 카드는 받지 못한다
  const left = spare[who] - after.taken, at = (h) => rec(fake(g.p, owner, { hours: h, contacts: [who] })), mine = (r) => r.list.find((x) => x.id === who), tight = at(left + 1), exact = left > 0 ? at(left) : null;
  ok(tight.pick?.id !== who && !mine(tight).ok && mine(tight).worse.includes('모자라요'), `넘치는 카드: ${JSON.stringify(mine(tight).facts)}`);
  ok(!exact || (mine(exact).ok && mine(exact).facts.after === 0), '꼭 맞는 카드는 받을 수 있다');
  // 아무도 받을 시간이 없으면 억지로 고르지 않고 까닭을 적는다
  const none = at(1000); ok(!none.pick && none.none === '받을 시간이 있는 사람이 없어요' && none.list.every((x) => !x.ok && x.worse), `아무도 못 받는 카드: ${none.none}`);
  return `${people[who].name}: 이미 ${before}시간, ${g.id} 뒤 ${after.taken}시간, 여유 ${spare[who]}시간`;
});

await test('12.3', '까닭은 센 값으로 적은 두세 줄이고, 다른 후보에게는 못한 점이 한 줄씩 있다. 고를 수 있는 사람이 앞에 온다', () => {
  fresh(); let n = 0, picks = 0; const bad = /undefined|NaN|null|\[object/;
  for (const c of team()) {
    const r = rec(c); n++; if (r.pick) picks++;
    for (const x of r.list) { ok(x.reasons.length >= 2 && x.reasons.length <= 3 && x.reasons.every((t) => typeof t === 'string' && t.length > 3 && !bad.test(t)), `${c.id} ${x.id} 까닭: ${JSON.stringify(x.reasons)}`); ok(x.reasons.some((t) => t.includes('여유 가운데')), `${c.id} ${x.id}: 남는 시간이 까닭에 없다`); }
    for (const x of r.others) ok(typeof x.worse === 'string' && x.worse.length > 3 && !bad.test(x.worse), `${c.id} ${x.id} 못한 점: ${x.worse}`);
    ok(r.pick ? r.none === '' && r.pick.ok && r.list[0] === r.pick : r.none.length > 3, `${c.id}: 추천과 까닭이 어긋남`);
    const flags = r.list.map((x) => x.ok); ok(flags.lastIndexOf(true) < (flags.includes(false) ? flags.indexOf(false) : flags.length), `${c.id}: 고를 수 없는 사람이 앞에 있다`);
    eq(r.others.length, r.list.length - (r.pick ? 1 : 0), `${c.id} 나머지 후보`);
    // 정하는 사람 자신은 다른 사람이 될 때는 추천하지 않는다
    ok(!r.pick || r.pick.id !== PM || r.list.filter((x) => x.ok).length === 1, `${c.id}: 다른 사람이 있는데 정하는 사람을 추천했다`);
  }
  ok(picks > 0, '추천이 하나도 없다');
  return `팀 카드 ${n}장 가운데 ${picks}장에 추천`;
});

await test('12.4', 'PM이 받을 사람을 정하면 그 카드는 빈자리에서 벗어나고 빈자리 수가 하나 준다. 되돌리면 그대로 돌아온다', () => {
  fresh(); const g = firstGap(), r = recFor(g), who = r.pick.id, n = gapN(), none = cards.cardFacts().none.length, why = `추천대로: ${r.pick.reasons.join(', ')}`;
  eq(cards.stateOf(g), 'gap', '처음 상태'); ok(act.setCover(g.id, who, why), '정하지 못했다');
  const c = cards.allCards().find((x) => x.id === g.id);
  ok(cards.stateOf(c) !== 'gap' && c.cover.to === who && c.cover.backup && c.cover.picked && c.cover.by === PM && c.cover.why === why, `정한 뒤: ${JSON.stringify(c.cover)}`);
  eq([gapN(), cards.cardFacts().none.length], [n - 1, none - 1], '빈자리 수');
  const line = cards.coverHTML(c), panel = cards.cardPanelHTML(g.id);
  ok(line.includes(people[who].name) && line.includes('PM이 정함') && line.includes('title="') && line.includes('여유 가운데'), `받을 사람 줄: ${line}`);
  ok(panel.includes('정함') && panel.includes('추천대로') && !BAD.test(panel), '연 카드에 정한 사람과 까닭이 보여야 함');
  ok(!fillable().some((x) => x.id === g.id), '정한 카드는 채울 빈자리에서 빠진다');
  ok(act.clearCover(g.id), '되돌리지 못했다'); const back = cards.allCards().find((x) => x.id === g.id);
  eq([cards.stateOf(back), back.cover, gapN(), cards.cardFacts().none.length], ['gap', null, n, none], '되돌린 뒤');
  // 다른 창에서 받은 것(서버 저장)에도 같은 모양으로 남고, 모르는 사람이나 카드는 버린다
  const other = fillable().find((x) => x.id !== g.id)?.id || 'nocard2';
  ok(adopt({ abs: structuredClone(state.abs), team: { fills: {}, asks: [], covers: { [g.id]: { to: who, by: PM, why: '검사', at: TODAY }, nocard: { to: who, by: PM }, [other]: { to: 'nobody', by: PM } } } }), '받지 못했다');
  eq(Object.keys(state.team.covers), [g.id], '받은 뒤 남은 것'); eq(cards.allCards().find((x) => x.id === g.id).cover.to, who, '받은 뒤의 받을 사람');
  return `${g.id}: ${people[who].name}, 빈자리 ${n}장에서 ${n - 1}장`;
});

await test('12.5', 'PM이 아닌 계정은 받을 사람을 정하거나 되돌리지 못하고, 채우기 단추도 보이지 않는다. 담당자 자신과 회사 밖 사람, 없는 카드도 받지 않는다', () => {
  fresh(); const g = firstGap(), who = recFor(g).pick.id, n = gapN(), ext = Object.keys(people).find((id) => people[id].external), full = cards.allCards().find((c) => c.full);
  eq([act.setCover(g.id, g.who, 'x'), act.setCover(g.id, ext, 'x'), act.setCover(g.id, 'nobody', 'x'), act.setCover('nocard', who, 'x'), act.setCover(full.id, who, 'x'), gapN()], [false, false, false, false, false, n], 'PM이 넣어도 받지 않는 것');
  ok(fillButton().includes('fill-open') && cards.cardsView().includes('채우기'), 'PM에게는 단추가 보인다');
  const other = accounts.find((a) => a.id !== PM && !absences.some((x) => x.pm === a.id)); ok(other, 'PM이 아닌 시연 계정이 없다');
  act.persona(other.id); act.go('cards');
  eq([act.setCover(g.id, who, '몰래'), gapN(), cards.stateOf(cards.allCards().find((c) => c.id === g.id))], [false, n, 'gap'], '사원이 정함');
  eq([fillButton(), cards.cardsView().includes('fill-open')], ['', false], '사원에게 보이는 단추');
  cards.actions['fill-open'](); ok(!deckOpen() && !cards.cardsView().includes('class="fd"'), '사원에게는 더미가 열리지 않는다');
  act.persona(PM); ok(act.setCover(g.id, who, '검사'), 'PM이 정함'); act.persona(other.id);
  eq([act.clearCover(g.id), cards.allCards().find((c) => c.id === g.id).cover?.to], [false, who], '사원이 되돌림');
  return `${other.id} 계정: 정하기와 되돌리기 모두 거절`;
});

await test('12.6', '카드 더미: 맨 위 카드, 추천한 사람과 까닭, 다른 후보, 단추 둘이 보인다. 맡기면 다음 카드로 넘어가고, 되돌리면 그 카드가 돌아온다', () => {
  fresh(); const list = fillable(), n = list.length, gaps = gapN(), A = cards.actions, shown = (id) => cards.cardsView().includes(`data-top data-id="${id}"`);
  ok(n > 0 && cards.cardsView().includes(`빈자리 ${n}장 채우기`), '채우기 단추의 장수'); A['fill-open'](); ok(deckOpen(), '더미가 열리지 않았다');
  const top = list[0], r = recFor(top), html = cards.cardsView();
  ok(html.includes('class="fd"') && shown(top.id) && html.includes(top.title) && html.includes(people[top.who].name) && !html.includes('class="wb"'), '맨 위 카드');
  ok(html.includes('추천') && html.includes('나중에') && html.includes('추천대로 맡기기') && html.includes('data-act="fill-later"') && html.includes('data-act="fill-take"') && html.includes(`1 / ${n}`) && html.includes('data-k="fillrec"'), '단추와 차례');
  ok(!BAD.test(html) && !/data-lucide="(heart|x)"/.test(html) && !html.replace(/<[^>]*>/g, '').includes('AI'), `빈 값이나 쓰지 않기로 한 표시: ${html.match(BAD)?.[0]}`); // 규칙으로 고른 추천이라 AI 라고 적지 않는다
  if (r.pick) ok(html.includes(nameOf(r.pick.id)) && r.pick.reasons.every((t) => html.includes(t)) && !disabled(html), '추천한 사람과 까닭'); else ok(html.includes(r.none) && disabled(html), '추천이 없으면 단추가 꺼지고 까닭이 보인다');
  for (const x of r.others) ok(html.includes(nameOf(x.id)) && html.includes(x.worse) && html.includes(`data-to="${x.id}"`) === x.ok, `다른 후보 ${x.id}`);
  eq((html.match(/data-peek=/g) || []).length, Math.min(2, n - 1), '뒤에 비치는 카드');
  // 끝까지 넘긴다: 추천이 있으면 맡기고, 없으면 나중으로 미룬다. 처음 맡긴 것은 한 번 되돌려 본다
  let took = 0, put = 0, undone = false, guard = 0;
  while (guard++ < 400) {
    const now = fillable().find((c) => shown(c.id)); if (!now) break;
    const rr = recFor(now), view = cards.cardsView();
    if (!rr.pick) { ok(disabled(view) && view.includes(rr.none), `${now.id}: 추천이 없는데 단추가 켜져 있다`); A['fill-take'](); eq(gapN(), gaps - took, '꺼진 단추는 아무것도 바꾸지 않는다'); A['fill-later'](); put++; ok(!shown(now.id), '나중으로 미루면 다음 카드가 온다'); continue; }
    ok(rr.pick.facts.after >= 0 && rr.pick.facts.here, `${now.id}: 추천한 사람의 남는 시간 ${rr.pick.facts.after}`);
    A['fill-take'](); took++; const after = cards.cardsView();
    ok(after.includes('받기로 했어요') && after.includes('data-act="fill-undo"') && after.includes(now.short || now.title) && after.includes(nameOf(rr.pick.id)) && !BAD.test(after), `${now.id}: 맡긴 뒤의 한 줄`);
    eq([gapN(), cards.allCards().find((c) => c.id === now.id).cover?.to], [gaps - took, rr.pick.id], `${now.id} 맡긴 뒤`);
    if (!undone) { undone = true; A['fill-undo'](); took--; ok(shown(now.id) && !cards.cardsView().includes('data-act="fill-undo"') && gapN() === gaps - took, '되돌리면 그 카드가 맨 위로 돌아온다'); A['fill-take'](); took++; }
  }
  const end = cards.cardsView(); ok(took > 0 && guard < 400, '한 장도 맡기지 못했다');
  ok(end.includes(put ? '나중에 하기로 했어요' : '빈자리를 모두 채웠어요') && end.includes('카드로 돌아가기') && !end.includes('data-top') && !BAD.test(end), '끝난 화면');
  eq([gapN(), fillable().length], [gaps - took, put], '끝난 뒤의 빈자리');
  A['fill-close'](); ok(!deckOpen() && cards.cardsView().includes('class="wb"'), '닫으면 카드가 다시 보인다');
  // 다른 사람을 직접 고른다: 고를 수 있는 다른 후보가 있는 카드까지 넘긴 뒤 그 사람에게 맡긴다
  fresh(); A['fill-open'](); let manual = ''; const c = fillable().find((x) => recFor(x).others.some((y) => y.ok));
  if (c) { let g2 = 0; while (!shown(c.id) && g2++ < 400) A['fill-later'](); const o = recFor(c).others.find((y) => y.ok); A['fill-pick']({ dataset: { to: o.id } }); const got = cards.allCards().find((x) => x.id === c.id).cover;
    ok(got?.to === o.id && got.why.startsWith('직접 고름') && got.by === PM, `직접 고름: ${JSON.stringify(got)}`); const next = fillable().find((x) => shown(x.id)), off = next && recFor(next).others.find((y) => !y.ok);
    if (off) { const before = gapN(); A['fill-pick']({ dataset: { to: off.id } }); eq([gapN(), shown(next.id)], [before, true], '고를 수 없는 사람은 직접 골라도 맡기지 않는다'); } manual = `, 직접 고름 ${c.id}`; }
  // 화면을 떠나거나 계정이 바뀌면 넘기던 것을 지운다
  fresh(); A['fill-open'](); ok(deckOpen(), '다시 열기'); act.go('home'); ok(!deckOpen(), '화면을 떠나면 닫힌다'); act.go('cards'); ok(cards.cardsView().includes('class="wb"'), '돌아오면 카드가 보인다');
  A['fill-open'](); ok(deckOpen(), '또 열기'); act.persona(accounts.find((a) => a.id !== PM).id); ok(!deckOpen(), '계정이 바뀌면 닫힌다'); act.persona(PM);
  return `빈자리 ${n}장: 맡김 ${took}장, 나중에 ${put}장${manual}`;
});

await test('12.7', '업무 카드는 자세히만 보이고 모든 카드의 상황과 평가가 남는다', () => {
  fresh(); const html = cards.cardsView(), count = (html.match(/<li class="wcard"/g) || []).length;
  ok(!html.includes('data-dense') && !html.includes('wb-dense') && !html.includes('간단히'), '보기 전환을 없앰');
  ok(['when', 'eval'].every((k) => html.includes(`class="sb-cell" data-k="${k}"`)) && html.includes('상황') && html.includes('평가'), '자세한 항목');
  eq(count, cards.allCards().length, '모든 카드가 보임');
  return `카드 ${count}장`;
});

const pass = results.filter((r) => r.ok).length;
document.title = `${pass === results.length ? 'PASS' : 'FAIL'} ${pass}/${results.length}`;
document.getElementById('out').textContent = JSON.stringify(results, null, 1);
