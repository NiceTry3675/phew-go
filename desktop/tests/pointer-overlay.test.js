// 에이전트 커서: 좌표 파일을 따라 읽는 부분과, 한 줄을 그릴 것으로 바꾸는 부분. 창을 띄우는 부분은 Electron 이 있어야 해서 여기서 다루지 않는다.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./helpers");
const { tail, toDraw, webToScreen, forWeb, PAGE_SCRIPT } = require("../src/pointer-overlay");

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test("새로 붙는 줄만 읽고, 반쯤 쓰인 줄은 다 쓰인 뒤에 읽는다", async () => {
  const file = path.join(ROOT, "feed-a.jsonl");
  fs.writeFileSync(file, "");
  const rows = [];
  const stop = tail(file, (r) => rows.push(r), 5);
  fs.appendFileSync(file, '{"action":"click","x":10,"y":20}\n{"action":"ty');
  await wait(30);
  assert.deepEqual(rows, [{ action: "click", x: 10, y: 20 }]);
  fs.appendFileSync(file, 'pe"}\n');
  await wait(30);
  assert.deepEqual(rows[1], { action: "type" });
  stop();
});

test("깨진 줄은 넘기고, 파일을 비우면 처음부터 다시 읽는다", async () => {
  const file = path.join(ROOT, "feed-b.jsonl");
  fs.writeFileSync(file, 'not json\n{"action":"scroll","x":1,"y":2}\n');
  const rows = [];
  const stop = tail(file, (r) => rows.push(r), 5);
  await wait(30);
  assert.equal(rows.length, 1);
  fs.writeFileSync(file, '{"action":"click","x":3,"y":4}\n');
  await wait(30);
  assert.deepEqual(rows[1], { action: "click", x: 3, y: 4 });
  stop();
});

test("멈출 때 아직 안 읽은 줄을 마저 읽고, 파일이 없어도 죽지 않는다", () => {
  const file = path.join(ROOT, "feed-c.jsonl");
  const rows = [];
  const stop = tail(file, (r) => rows.push(r), 1000);
  fs.writeFileSync(file, '{"action":"click","x":5,"y":6}\n');
  stop();
  assert.equal(rows.length, 1);
  assert.doesNotThrow(tail(path.join(ROOT, "없는-파일.jsonl"), () => {}, 1000));
});

test("좌표가 있는 클릭은 그 자리에서 누르는 모양으로 그린다", () => {
  assert.deepEqual(toDraw({ action: "click", x: 100.5, y: 200 }, null), { point: { x: 100.5, y: 200 }, label: "클릭", press: true });
  assert.deepEqual(toDraw({ action: "set_value", x: 1, y: 2 }, { x: 9, y: 9 }), { point: { x: 1, y: 2 }, label: "입력", press: false });
});

test("좌표가 없는 동작은 마지막 자리에서 말만 바꾸고, 자리를 모르면 그리지 않는다", () => {
  assert.deepEqual(toDraw({ action: "keypress" }, { x: 7, y: 8 }), { point: { x: 7, y: 8 }, label: "키 입력", press: false });
  assert.equal(toDraw({ action: "keypress" }, null), null);
  assert.equal(toDraw({ action: "click", x: "10", y: null }, null), null);
  assert.equal(toDraw(null, null), null);
});

test("모르는 동작 이름은 말 없이 자리만 옮긴다", () => {
  assert.deepEqual(toDraw({ action: "something_new", x: 1, y: 2 }, null), { point: { x: 1, y: 2 }, label: "", press: false });
});

// 웹 페이지가 알린 자리를 화면 좌표로 바꾼다. 아래 숫자는 이 노트북의 Chrome 에서 실제로 온 값이다.
const chrome = { sx: 0, sy: 33, oh: 859, ih: 682, dpr: 2 };

test("페이지 안의 자리에 창의 위치와 위쪽 테두리(탭, 주소창) 높이를 더한다", () => {
  assert.deepEqual(webToScreen({ action: "click", x: 1353, y: 177, ...chrome }, 2), { action: "click", x: 1353, y: 33 + (859 - 682) + 177 });
  assert.deepEqual(webToScreen({ action: "select", x: 10, y: 20, ...chrome, sx: 200 }, 2), { action: "select", x: 210, y: 230 });
});

test("페이지를 확대해 보고 있으면 그 비율만큼 늘린다", () => {
  // 150% 확대: 페이지의 배율은 3, 화면의 배율은 2. 보이는 영역의 높이는 페이지 단위로 줄어든다 (682 / 1.5).
  const r = webToScreen({ action: "click", x: 100, y: 100, ...chrome, ih: 682 / 1.5, dpr: 3 }, 2);
  assert.equal(r.x, 150);
  assert.ok(Math.abs(r.y - (33 + 177 + 150)) < 1e-9);
});

test("배율을 모르거나 터무니없으면 확대하지 않은 것으로 본다", () => {
  assert.equal(webToScreen({ action: "click", x: 10, y: 10, ...chrome, dpr: undefined }, 2).x, 10);
  assert.equal(webToScreen({ action: "click", x: 10, y: 10, ...chrome, dpr: 400 }, 2).x, 10);
  assert.equal(webToScreen({ action: "click", x: 10, y: 10, ...chrome }, 0).x, 10);
});

test("숫자가 빠진 알림은 버린다", () => {
  assert.equal(webToScreen({ action: "click", x: 10, y: 10, sx: 0, sy: 0, oh: 800 }, 2), null);
  assert.equal(webToScreen({ action: "click", x: "10", y: 10, ...chrome }, 2), null);
  assert.equal(webToScreen(null, 2), null);
});

test("받을 준비를 하기 전에는 실행기에 넘길 값이 없다", () => {
  assert.equal(forWeb(), null);
});

test("페이지에 넣는 글은 문법이 맞고, 화면에 보이는 요소를 만들지 않는다", () => {
  assert.doesNotThrow(() => new Function(`return ${PAGE_SCRIPT}`));
  assert.doesNotMatch(PAGE_SCRIPT, /createElement|appendChild|innerHTML|insertAdjacent|\.style\b/);
});
