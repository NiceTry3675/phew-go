// 실행 결과를 백엔드에 보낸다. PM 의 화면(콕핏의 "자동 처리")이 이 기록을 읽는다.
// 보내지 못해도 실행 자체는 끝난 것이다. 보냈는지 못 보냈는지만 앱의 기록 칸에 알린다.
//
//   PHEWGO_AGENT_TOKEN  백엔드의 PHEW_AGENT_TOKEN 과 같은 값. 배포된 백엔드는 이 값이 있어야 받는다.
//                       로컬 백엔드(localhost)는 토큰 없이도 이 컴퓨터에서 온 것을 받는다.
//   PHEWGO_OWNER        누구의 에이전트인가 (콕핏의 계정 이름, 예: doyun). 없어도 된다.
const SEND_TIMEOUT_MS = 8000;

// 실행 요약을 백엔드가 받는 모양으로 옮긴다. 화면에 보일 이름과 등급은 스킬 파일에서 온다.
function runRecord(skill, summary, input, owner = process.env.PHEWGO_OWNER ?? "") {
  return {
    run_id: require("node:crypto").randomUUID(),
    skill: summary.skill ?? skill?.id ?? "",
    title: skill?.name ?? summary.skill ?? "",
    grade: skill?.grade ?? "",
    input: String(input ?? ""),
    ok: summary.ok === true,
    cancelled: summary.cancelled === true,
    timedOut: summary.timedOut === true,
    report: String(summary.report ?? ""),
    steps: Number(summary.steps) || 0,
    elapsedMs: Number(summary.elapsedMs) || 0,
    engine: String(summary.engine ?? ""),
    owner: String(owner).trim(),
  };
}

// 에이전트를 띄우기도 전에 멈춘 실행은 보내지 않는다. 아무 일도 하지 않았다.
const worthSending = (summary) => Boolean(summary?.skill) && !(summary.cancelled && !summary.steps && !summary.logDir);

// 보낸 결과를 돌려준다: { sent: true, id, kind } 또는 { sent: false, why }
async function sendRun(apiUrl, record, { token = process.env.PHEWGO_AGENT_TOKEN ?? "", fetchImpl = fetch, timeoutMs = SEND_TIMEOUT_MS } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token.trim()) headers.Authorization = `Bearer ${token.trim()}`;
  try {
    const res = await fetchImpl(`${apiUrl}/api/agent/runs`, { method: "POST", headers, body: JSON.stringify(record), signal: AbortSignal.timeout(timeoutMs) });
    const body = await res.json().catch(() => ({}));
    if (res.status === 201) return { sent: true, id: body.id, kind: body.kind };
    const why = { 401: "토큰이 맞지 않습니다 (PHEWGO_AGENT_TOKEN)", 503: "백엔드가 에이전트의 결과를 받지 않게 돼 있습니다 (백엔드에 PHEW_AGENT_TOKEN 을 정해야 합니다)", 404: "이 백엔드에는 결과를 받는 길이 없습니다" }[res.status];
    return { sent: false, why: why ?? `백엔드가 받지 않았습니다 (${res.status}${body.error ? ` ${body.error}` : ""})` };
  } catch (e) {
    return { sent: false, why: `백엔드에 닿지 않았습니다 (${e.name === "TimeoutError" ? "시간 초과" : e.message})` };
  }
}

// 기록 칸에 적을 한 줄
function sentLine(result) {
  if (!result.sent) return { ok: false, text: `결과를 PM 화면으로 보내지 못했습니다: ${result.why}` };
  return { ok: true, text: result.kind === "handoff" ? "결과를 PM 화면으로 보냈습니다 (PM 에게 넘긴 건으로 올라갑니다)" : "결과를 PM 화면으로 보냈습니다" };
}

module.exports = { runRecord, worthSending, sendRun, sentLine };
