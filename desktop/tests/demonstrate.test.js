// 대역(대본대로 화면을 대신 누르는 것)의 판단 부분. 실제로 화면을 누르는 부분은 여기서 다루지 않는다.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { DESKTOP } = require("./helpers");
const { checkSteps, pickTarget, findField, findFieldRef } = require("../src/demonstrate");

// 기록기의 --probe 가 근태 프로그램에서 실제로 적은 줄 (자리만 줄였다)
const probed = [
  { kind: "start", mode: "probe", trusted: true },
  { kind: "probe", app: "스칼라 근태", visited: 58 },
  { kind: "probe", name: "성명", found: true, center: [323, 197], self: { name: "성명", role: "AXStaticText" }, hit: [{ name: "성명", role: "AXStaticText" }] },
  { kind: "probe", name: "성명", found: true, center: [402, 197], self: { name: "성명", role: "AXTextField", value: "박민준" }, hit: [{ name: "성명", role: "AXTextField" }] },
  { kind: "probe", name: "조회", found: true, center: [970, 197], self: { name: "조회", role: "AXButton" }, hit: [{ name: "조회", role: "AXButton" }, { name: "조회 조건", role: "AXGroup" }] },
  { kind: "stop", reason: "probe done" },
];

test("이름표와 입력란의 이름이 같으면 종류로 가린다", () => {
  assert.deepEqual(pickTarget(probed, "성명", ["AXTextField", "AXSearchField"]), { x: 402, y: 197, role: "AXTextField" });
  assert.deepEqual(pickTarget(probed, "조회", ["AXButton"]), { x: 970, y: 197, role: "AXButton" });
});

test("바라는 종류가 없으면 찾은 것 가운데 처음 것을 쓴다", () => {
  assert.equal(pickTarget(probed, "성명", ["AXButton"]).x, 323);
});

test("찾지 못했거나 앱이 없으면 누르지 않고 멈춘다", () => {
  assert.throws(() => pickTarget(probed, "저장", ["AXButton"]), /찾지 못했습니다/);
  assert.throws(() => pickTarget([{ kind: "probe", name: "저장", found: false }], "저장", ["AXButton"]), /찾지 못했습니다/);
  assert.throws(() => pickTarget([{ kind: "probe", error: "앱을 찾지 못했습니다: 없는 앱" }], "저장", ["AXButton"]), /없는 앱/);
});

test("그 자리에서 다른 것이 읽히면 가려진 것으로 보고 멈춘다", () => {
  const covered = [{ kind: "probe", name: "조회", found: true, center: [10, 10], self: { name: "조회", role: "AXButton" }, hit: [{ name: "안내 창", role: "AXSheet" }] }];
  assert.throws(() => pickTarget(covered, "조회", ["AXButton"]), /가려져/);
});

// HCU 가 읽어 준 창의 글 (모양은 실제 결과에서 가져왔다)
const tree = [
  'app: "스칼라 근태"',
  ' - window "스칼라 근태관리":',
  '  - textbox "성명" [active=true disabled=false] [ref=r1]:',
  "   - /value: 박민준",
  '  - text [disabled=false] [ref=r3]:',
  "   - /text: 성명",
  '  - combobox "부서" [disabled=false] [ref=r5]:',
  '  - textbox "조회 시작일" [disabled=false] [ref=r7]:',
  '  - button "조회" [disabled=false] [ref=r10]',
].join("\n");

test("이름이 꼭 같은 입력란의 참조를 찾는다", () => {
  assert.equal(findFieldRef(tree, "성명"), "r1");
  assert.equal(findFieldRef(tree, "부서"), "r5");
  assert.equal(findFieldRef(tree, "조회 시작일"), "r7");
});

test("입력란의 지금 값도 함께 읽는다. 비어 있으면 빈 글이다", () => {
  assert.deepEqual(findField(tree, "성명"), { ref: "r1", value: "박민준" });
  assert.deepEqual(findField(tree, "조회 시작일"), { ref: "r7", value: "" }); // 아래 줄은 다른 요소의 것이다
  const quoted = ['  - textbox "메모" [ref=r2]:', '   - /placeholder: "예: 홍길동"', '   - /value: "a: b"'].join("\n");
  assert.deepEqual(findField(quoted, "메모"), { ref: "r2", value: "a: b" });
});

test("입력란이 아니거나 이름의 일부만 맞으면 찾지 않는다", () => {
  assert.equal(findFieldRef(tree, "조회"), null); // 버튼이다
  assert.equal(findFieldRef(tree, "시작일"), null);
  assert.equal(findFieldRef("", "성명"), null);
});

test("대본의 단계는 한 줄에 한 가지 일만 적는다", () => {
  assert.throws(() => checkSteps([]), /단계가 없습니다/);
  assert.throws(() => checkSteps([{ app: "A", click: "조회", type: "성명", value: "x" }]), /하나만/);
  assert.throws(() => checkSteps([{ click: "조회" }]), /app/);
  assert.throws(() => checkSteps([{ app: "A", type: "성명" }]), /value/);
  assert.throws(() => checkSteps([{ wait: 99 }]), /0~30/);
  assert.throws(() => checkSteps([{ app: "A", click: "  " }]), /이름/);
});

test("저장소에 둔 대본은 모양이 맞고, 저장할 이름과 요청이 있다", () => {
  const dir = path.join(DESKTOP, "teach/demo");
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    const script = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
    assert.doesNotThrow(() => checkSteps(script.steps), file);
    assert.match(script.name, /^[a-z0-9-]+$/, file);
    assert.ok(script.goal && script.request, file);
  }
});

test("대본 목록은 모양이 맞는 파일만 담고, 파일 이름을 id 로 쓴다", () => {
  const { listScripts } = require("../src/demonstrate");
  const { ROOT } = require("./helpers");
  const dir = path.join(ROOT, "scripts-a");
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, "ok.json"), JSON.stringify({ goal: "확인한다", steps: [{ wait: 1 }] }));
  fs.writeFileSync(path.join(dir, "no-goal.json"), JSON.stringify({ steps: [{ wait: 1 }] }));
  fs.writeFileSync(path.join(dir, "bad-step.json"), JSON.stringify({ goal: "확인한다", steps: [{ click: "조회" }] }));
  fs.writeFileSync(path.join(dir, "broken.json"), "{");
  fs.writeFileSync(path.join(dir, "note.txt"), "대본이 아니다");
  assert.deepEqual(listScripts(dir).map((s) => s.id), ["ok"]);
  assert.deepEqual(listScripts(path.join(ROOT, "없는-폴더")), []);
  // 저장소에 둔 대본도 목록에 나온다
  assert.ok(listScripts().some((s) => s.id === "quick-check"));
});

test("자리는 값 넣기와 그 뒤의 첫 누르기까지만 한 번에 찾는다", () => {
  const { namesAhead } = require("../src/demonstrate");
  const steps = [
    { activate: "A" },
    { app: "A", click: "메뉴" },
    { app: "A", type: "검색어", value: "x" },
    { app: "A", type: "기간", value: "y" },
    { app: "A", click: "조회" },
    { app: "A", click: "결과" },
    { app: "B", type: "성명", value: "z" },
  ];
  assert.deepEqual(namesAhead(steps, 1), ["메뉴"]); // 누르면 화면이 바뀔 수 있다
  assert.deepEqual(namesAhead(steps, 2), ["검색어", "기간", "조회"]);
  assert.deepEqual(namesAhead(steps, 4), ["조회"]);
  assert.deepEqual(namesAhead(steps, 5), ["결과"]); // 다른 앱의 것은 함께 찾지 않는다
  assert.deepEqual(namesAhead(steps, 6), ["성명"]);
});

test("누를 자리의 맨 위 창을 찾는다. 시스템의 층은 건너뛴다", () => {
  const { ownerAt } = require("../src/demonstrate");
  // 이 노트북에서 실제로 읽힌 창들: 메뉴 막대, Dock, 늘 위에 둔 에이전트 패널, 근태 프로그램, Chrome
  const windows = [
    ["Window Server", 24, 1, 0, 0, 1512, 33],
    ["Dock", 20, 1, 0, 0, 1512, 982],
    ["Electron", 3, 1, 1109, 33, 380, 851],
    ["스칼라 근태", 0, 1, 286, 114, 940, 552],
    ["Google Chrome", 0, 1, 0, 33, 1512, 859],
    ["알림 센터", -2147483601, 1, 8, 221, 360, 180],
  ];
  assert.equal(ownerAt(windows, { x: 1353, y: 387 }), "Electron"); // 업무포털의 "조회" 위에 패널이 있다
  assert.equal(ownerAt(windows, { x: 91, y: 379 }), "Google Chrome");
  assert.equal(ownerAt(windows, { x: 970, y: 197 }), "스칼라 근태");
  assert.equal(ownerAt(windows, { x: 100, y: 950 }), null); // 어느 창도 없는 자리
  assert.equal(ownerAt([["가림막", 0, 0, 0, 0, 1512, 982], ...windows], { x: 91, y: 379 }), "Google Chrome"); // 보이지 않는 창은 건너뛴다
});
