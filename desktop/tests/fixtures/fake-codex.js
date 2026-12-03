// 시험용 가짜 Codex. 실행기가 진짜 Codex 에 넘기는 인자와 표준 입력을 그대로 받고, --mode 에 따라 다르게 군다.
//   ok:     도구 호출 한 번과 메시지를 내고, 보고를 쓴 뒤 0 으로 끝난다
//   fail:   오류를 stderr 에 적고 3 으로 끝난다
//   hang:   SIGTERM 을 무시하고 끝나지 않는다 (시간 초과와 멈춤 시험)
// ok-orphan, hang-orphan 은 출력 통로를 물려받은 자식을 남긴다 (Codex 가 끝나도 close 가 오지 않는 경우).
// --mark=<파일> 을 주면 떴다는 표시로 그 파일에 한 줄을 적는다.
const { spawn } = require("node:child_process");
const fs = require("node:fs");

const argv = process.argv.slice(2);
const opt = (name) => argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const [mode, orphan] = (opt("mode") ?? "ok").split("-");
const lastFile = argv[argv.indexOf("-o") + 1];
const say = (e) => process.stdout.write(`${JSON.stringify(e)}\n`);
const call = { type: "mcp_tool_call", tool: "AX", arguments: { mode: "observe" }, status: "completed", result: { content: [{ type: "text", text: "effect: none" }] } };

if (opt("mark")) fs.appendFileSync(opt("mark"), "started\n");

if (orphan) {
  // detached: Windows 에서는 부모가 죽을 때 자식도 같이 죽는다. 따로 떼어야 살아남아 통로를 쥔다.
  const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 6000)"], { stdio: ["ignore", "inherit", "inherit"], detached: true, windowsHide: true });
  child.unref(); // 이 프로세스가 자식을 기다리지 않고 끝날 수 있게
  say({ type: "orphan", pid: child.pid });
}

if (mode === "hang") {
  process.on("SIGTERM", () => {});
  say({ type: "item.started", item: call });
  setInterval(() => {}, 1000);
} else {
  let prompt = "";
  process.stdin.on("data", (d) => (prompt += d));
  process.stdin.on("end", () => {
    if (mode === "fail") {
      process.stderr.write("fake codex: boom\n");
      process.exitCode = 3; // 적은 글이 다 나간 뒤 끝나도록 exit() 를 부르지 않는다
      return;
    }
    say({ type: "item.started", item: call });
    say({ type: "item.completed", item: call });
    say({ type: "item.completed", item: { type: "agent_message", text: "가짜 보고" } });
    say({ type: "turn.completed", usage: { input_tokens: 1, output_tokens: 2 } });
    fs.writeFileSync(lastFile, `가짜 보고 (받은 글 ${Buffer.byteLength(prompt)}바이트)\n`);
  });
}
