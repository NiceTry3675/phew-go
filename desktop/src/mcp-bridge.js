// 다리: Codex 가 MCP 서버로 띄우는 작은 프로그램. 표준 입출력을 실행기가 쥔 브라우저 서버의 소켓에 그대로 잇는다.
//   node mcp-bridge.js <소켓 경로>
// 왜 필요한지는 browser-session.js 머리의 설명에 있다.
const net = require("node:net");

const socket = net.connect(process.argv[2]);
socket.on("error", (e) => {
  process.stderr.write(`브라우저 서버에 붙지 못했습니다: ${e.message}\n`);
  process.exit(1);
});
socket.on("close", () => process.exit(0));
process.stdin.pipe(socket);
socket.pipe(process.stdout);
process.stdin.on("end", () => socket.end());
