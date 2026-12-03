// 실행 결과를 백엔드에 보내는 부분. 백엔드 자리에는 가짜 fetch 를 세운다.
const test = require("node:test");
const assert = require("node:assert/strict");
const { runRecord, worthSending, sendRun, sentLine } = require("../src/report-run");

const skill = { id: "customer-request-log", name: "고객 요청 확인과 등록", grade: "되돌릴 수 있는 변경" };
const summary = { skill: "customer-request-log", engine: "web", ok: true, cancelled: false, timedOut: false, report: "1. 판정: PM 판단 필요", steps: 21, elapsedMs: 28000, logDir: "/tmp/x" };
const reply = (status, body) => async (url, init) => { reply.seen = { url, init }; return { status, json: async () => body }; };

test("실행 요약을 백엔드가 받는 모양으로 옮긴다", () => {
  const r = runRecord(skill, summary, "12월 5일로 당길 수 있는지", " doyun ");
  assert.match(r.run_id, /^[0-9a-f-]{36}$/);
  delete r.run_id;
  assert.deepEqual(r, { skill: "customer-request-log", title: "고객 요청 확인과 등록", grade: "되돌릴 수 있는 변경", input: "12월 5일로 당길 수 있는지", ok: true, cancelled: false, timedOut: false,
    report: "1. 판정: PM 판단 필요", steps: 21, elapsedMs: 28000, engine: "web", owner: "doyun" });
  // 로그 폴더처럼 이 컴퓨터의 경로는 보내지 않는다
  assert.equal("logDir" in r, false);
});

test("스킬 정보나 숫자가 없어도 모양은 지킨다", () => {
  const r = runRecord(null, { skill: "x", ok: "yes", steps: "많이" }, undefined, "");
  assert.deepEqual([r.title, r.grade, r.input, r.ok, r.steps, r.elapsedMs, r.owner], ["x", "", "", false, 0, 0, ""]);
});

test("에이전트를 띄우기 전에 멈춘 실행은 보내지 않는다", () => {
  assert.equal(worthSending(summary), true);
  assert.equal(worthSending({ skill: "x", cancelled: true, steps: 0, logDir: null }), false);
  assert.equal(worthSending({ skill: "x", cancelled: true, steps: 3, logDir: "/tmp/x" }), true); // 조작하다 멈춘 것은 보낸다
  assert.equal(worthSending({ ok: false, report: "스킬을 찾지 못함" }), false);
});

test("토큰이 있으면 실어 보내고, 받았다는 답을 돌려준다", async () => {
  const out = await sendRun("http://localhost:8080", runRecord(skill, summary, "요청"), { token: " t0ken ", fetchImpl: reply(201, { id: 7, kind: "handoff" }) });
  assert.deepEqual(out, { sent: true, id: 7, kind: "handoff" });
  assert.equal(reply.seen.url, "http://localhost:8080/api/agent/runs");
  assert.equal(reply.seen.init.method, "POST");
  assert.equal(reply.seen.init.headers.Authorization, "Bearer t0ken");
  assert.equal(JSON.parse(reply.seen.init.body).title, "고객 요청 확인과 등록");
  assert.match(sentLine(out).text, /PM 에게 넘긴 건/);
});

test("토큰이 없으면 싣지 않는다", async () => {
  await sendRun("http://localhost:8080", {}, { token: "", fetchImpl: reply(201, { id: 1, kind: "done" }) });
  assert.equal("Authorization" in reply.seen.init.headers, false);
});

test("받지 않거나 닿지 않으면 까닭을 알린다. 던지지 않는다", async () => {
  const cases = [[401, /토큰이 맞지 않습니다/], [503, /PHEW_AGENT_TOKEN/], [404, /받는 길이 없습니다/], [400, /받지 않았습니다 \(400 bad_request\)/]];
  for (const [status, want] of cases) {
    const out = await sendRun("http://x", {}, { token: "", fetchImpl: reply(status, { error: "bad_request" }) });
    assert.equal(out.sent, false);
    assert.match(out.why, want);
    assert.equal(sentLine(out).ok, false);
  }
  const down = await sendRun("http://x", {}, { token: "", fetchImpl: async () => { throw new Error("ECONNREFUSED"); } });
  assert.deepEqual([down.sent, /닿지 않았습니다 \(ECONNREFUSED\)/.test(down.why)], [false, true]);
  const broken = await sendRun("http://x", {}, { token: "", fetchImpl: async () => ({ status: 201, json: async () => { throw new Error("본문 없음"); } }) });
  assert.equal(broken.sent, true); // 본문을 읽지 못해도 받았다는 것은 상태 코드로 안다
});
