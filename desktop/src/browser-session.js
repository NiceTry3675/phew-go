// 브라우저 연결 하나를 실행기가 쥐고, 실행마다 이어 쓴다.
//
// 왜: Playwright MCP 를 확장 모드로 띄우면 연결할 때마다 Chrome 에 새 탭이 생기고, 끝나도 그 탭이 남는다.
// 새 연결은 이전 연결이 쓰던 탭을 볼 수 없다(HTTP 서버로 띄워 여러 클라이언트가 붙어도 같다).
// 그래서 실행마다 Codex 가 서버를 새로 띄우면 탭이 실행 횟수만큼 쌓인다.
//
// 어떻게: 실행기가 Playwright MCP 를 한 번만 띄워 두고, Codex 에는 그 서버로 이어 주는 작은 다리
// (mcp-bridge.js)를 MCP 서버로 알려 준다. Codex 는 실행마다 다리를 새로 띄우지만 뒤의 서버와 탭은 같다.
// 탭은 실행기가 끝날 때(close) 닫는다.
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const readline = require("node:readline");

const PLAYWRIGHT_MCP = path.join(__dirname, "../node_modules/@playwright/mcp/cli.js");
const BRIDGE = path.join(__dirname, "mcp-bridge.js");
const HOST_CALL_TIMEOUT_MS = 15 * 1000;

let session = null;

// Electron 안에서는 process.execPath 가 Electron 이다. 그 실행 파일을 Node 로 돌린다.
function nodeSpawn(args, env = {}) {
  const inElectron = Boolean(process.versions.electron);
  return spawn(process.execPath, args, {
    stdio: ["pipe", "pipe", "pipe"],
    env: { ...process.env, ...(inElectron ? { ELECTRON_RUN_AS_NODE: "1" } : {}), ...env },
  });
}

const alive = (s) => s && s.child.exitCode === null && !s.child.killed;

// 서버를 띄우고(이미 떠 있으면 그대로) 다리가 붙을 소켓의 경로를 돌려준다.
async function ensure() {
  if (alive(session)) return session.socketPath;
  if (!fs.existsSync(PLAYWRIGHT_MCP)) throw new Error("Playwright MCP 가 없습니다. desktop 폴더에서 npm install 을 실행하세요.");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "phewgo-browser-"));
  // Chrome 실행 파일을 직접 알려 준다. 알려 주지 않으면 서버가 Chrome 의 프로필 폴더를 읽어 확장이 깔렸는지
  // 확인하는데, macOS 가 다른 앱의 데이터 폴더 읽기를 막으면 "확장을 찾을 수 없다"로 실패한다.
  const chrome = process.env.PHEWGO_CHROME_BIN ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  // --background(조작하는 탭을 앞으로 가져오지 않기)는 쓰지 않는다. 가려진 탭에서는 같은 동작 다섯 개가
  // 1초에서 28초로 느려졌다. 입력은 페이지로 직접 가므로 다른 앱에 찍히지는 않는다.
  const child = nodeSpawn([PLAYWRIGHT_MCP, "--extension", "--session-name", "Phew, Go!", "--output-dir", dir], {
    PLAYWRIGHT_MCP_EXECUTABLE_PATH: chrome,
  });
  const s = {
    child,
    dir,
    socketPath: path.join(dir, "mcp.sock"),
    server: null,
    bridge: null, // 지금 붙어 있는 다리 (한 번에 하나)
    runNo: 0,
    ids: new Map(), // 서버로 보낸 id → { bridge, id: 다리가 쓴 원래 id }
    waiting: new Map(), // 실행기가 직접 보낸 요청
    hostSeq: 0,
    initResult: null,
    used: false, // 한 번이라도 다리가 붙었는가 (탭이 열려 있을 수 있다)
    stderr: "",
  };
  session = s;
  child.stderr.on("data", (d) => (s.stderr = (s.stderr + d).slice(-2000)));
  child.on("close", () => {
    for (const w of s.waiting.values()) w.reject(new Error(`브라우저 서버가 끝났습니다: ${s.stderr.trim().split("\n").pop() ?? ""}`));
    s.waiting.clear();
    s.server?.close();
    s.bridge?.destroy();
  });

  // 서버 → 실행기 또는 다리
  readline.createInterface({ input: child.stdout }).on("line", (line) => {
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }
    if (msg.method === undefined && s.waiting.has(msg.id)) {
      const w = s.waiting.get(msg.id);
      s.waiting.delete(msg.id);
      clearTimeout(w.timer);
      return msg.error ? w.reject(new Error(msg.error.message ?? "브라우저 서버 오류")) : w.resolve(msg.result);
    }
    if (msg.method === undefined && s.ids.has(msg.id)) {
      // 다리가 보낸 요청의 답: 원래 id 로 되돌려, 그 요청을 보낸 다리가 아직 붙어 있을 때만 넘긴다.
      const from = s.ids.get(msg.id);
      s.ids.delete(msg.id);
      if (from.bridge === s.bridge) s.bridge.write(`${JSON.stringify({ ...msg, id: from.id })}\n`);
      return;
    }
    if (msg.method !== undefined && s.bridge) s.bridge.write(`${line}\n`); // 서버가 보내는 알림과 요청
  });

  // 실행기가 서버와 먼저 인사해 둔다. 다리가 보내는 initialize 에는 이때 받은 답을 그대로 준다.
  s.initResult = await hostRequest(s, "initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "phewgo-desktop", version: "0" },
  });
  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);

  // 다리 → 서버
  s.server = net.createServer((socket) => {
    s.bridge?.destroy(); // 실행은 한 번에 하나다. 남아 있는 예전 다리는 끊는다.
    s.bridge = socket;
    s.used = true;
    const run = ++s.runNo;
    socket.on("error", () => {});
    socket.on("close", () => {
      if (s.bridge === socket) s.bridge = null;
    });
    readline.createInterface({ input: socket }).on("line", (line) => {
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        return;
      }
      if (msg.method === "initialize") {
        socket.write(`${JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: s.initResult })}\n`);
      } else if (msg.method === "notifications/initialized") {
        // 이미 인사를 마쳤다
      } else if (msg.method !== undefined && msg.id !== undefined) {
        // 요청: id 가 실행끼리 겹치지 않게 바꿔 보낸다.
        const id = `run${run}-${JSON.stringify(msg.id)}`;
        s.ids.set(id, { bridge: socket, id: msg.id });
        child.stdin.write(`${JSON.stringify({ ...msg, id })}\n`);
      } else if (msg.method === "notifications/cancelled" && msg.params?.requestId !== undefined) {
        const requestId = `run${run}-${JSON.stringify(msg.params.requestId)}`;
        child.stdin.write(`${JSON.stringify({ ...msg, params: { ...msg.params, requestId } })}\n`);
      } else {
        child.stdin.write(`${line}\n`); // 그 밖의 알림, 서버 요청에 대한 답
      }
    });
  });
  await new Promise((resolve, reject) => s.server.once("error", reject).listen(s.socketPath, resolve));
  return s.socketPath;
}

function hostRequest(s, method, params, timeoutMs = HOST_CALL_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const id = `host-${++s.hostSeq}`;
    const timer = setTimeout(() => {
      s.waiting.delete(id);
      reject(new Error(`브라우저 서버가 응답하지 않습니다 (${method})`));
    }, timeoutMs);
    s.waiting.set(id, { resolve, reject, timer });
    s.child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
  });
}

async function hostCall(s, name, args = {}, timeoutMs) {
  const result = await hostRequest(s, "tools/call", { name, arguments: args }, timeoutMs);
  return (result?.content ?? []).map((c) => c.text ?? "").join("\n");
}

// 이어 쓰는 탭을 Chrome 에서 앞으로 가져온다. 가려진 탭에서는 조작이 크게 느려진다.
// 처음 실행에는 탭이 아직 없다. 그때는 서버가 새 탭을 앞에 연다.
async function activate() {
  const s = session;
  if (!alive(s) || !s.used) return;
  try {
    const current = (await hostCall(s, "browser_tabs", { action: "list" })).match(/^- (\d+): \(current\)/m);
    if (current) await hostCall(s, "browser_tabs", { action: "select", index: Number(current[1]) });
  } catch {
    /* 탭을 앞으로 가져오지 못해도 실행은 된다 */
  }
}

// 에이전트 커서: 페이지에서 일어나는 조작(누르기, 입력, 선택)의 자리를 url 로 알리게 한다 (pointer-overlay.js 가 받아 커서를 그린다).
// 페이지에 넣는 것은 듣기만 하는 script 와 알림 함수 하나다. 화면에 보이는 요소를 더하지 않으므로 에이전트가 읽는 페이지 내용은 그대로다.
// 연결 하나에 한 번만 넣는다. 그 뒤에 여는 페이지에도 적용된다. 넣지 못해도 실행은 된다 (커서만 안 나온다).
async function installPointer(url, script) {
  const s = session;
  if (!alive(s) || s.pointerUrl === url) return;
  const code = `async (page) => {
    const context = page.context();
    try {
      await context.exposeBinding('__phewgoPointer', (source, data) => {
        fetch(${JSON.stringify(url)}, { method: 'POST', body: JSON.stringify(data) }).catch(() => {});
      });
    } catch (e) {
      if (!/registered/i.test(String(e))) throw e;
    }
    await context.addInitScript(${JSON.stringify(script)});
    for (const p of context.pages()) await p.evaluate(${JSON.stringify(script)}).catch(() => {});
    return 'pointer-ok';
  }`;
  s.used = true; // 이 호출로 탭이 열릴 수 있다
  const out = await hostCall(s, "browser_run_code_unsafe", { code });
  if (!out.includes("pointer-ok")) throw new Error(`페이지에 커서 알림을 넣지 못했습니다: ${out.slice(0, 200)}`);
  s.pointerUrl = url;
}

// 호스트가 페이지에서 코드를 한 번 돌린다 (async (page) => ...). 실행 밖에서 화면 상태를 되돌릴 때 쓴다 (scripts/demo-reset.js).
// 탭이 열릴 수 있으므로 다 쓴 뒤에는 close() 를 부른다. 첫 호출은 확장과 연결을 맺느라 오래 걸릴 수 있어 넉넉히 기다린다.
async function runCode(code, timeoutMs = 60 * 1000) {
  await ensure();
  const s = session;
  s.used = true;
  return hostCall(s, "browser_run_code_unsafe", { code }, timeoutMs);
}

// Codex 설정에 넣을 값: 다리를 MCP 서버로 띄우는 명령.
function bridgeCommand(socketPath) {
  return { command: process.versions.electron ? "node" : process.execPath, args: [BRIDGE, socketPath] };
}

// 탭을 닫고 서버를 끝낸다. 실행기가 끝날 때 한 번 부른다.
async function close() {
  const s = session;
  session = null;
  if (!s) return;
  if (alive(s) && s.used) {
    try {
      // browser_close 는 연결만 끊고 탭을 남긴다. 탭은 하나씩 닫아야 한다 (뒤 번호부터).
      const open = [...(await hostCall(s, "browser_tabs", { action: "list" })).matchAll(/^- (\d+):/gm)].map((m) => Number(m[1]));
      for (const index of open.reverse()) await hostCall(s, "browser_tabs", { action: "close", index });
    } catch {
      /* 닫지 못한 탭은 Chrome 에 남는다 */
    }
  }
  s.server?.close();
  s.bridge?.destroy();
  s.child.kill("SIGTERM");
  fs.rmSync(s.socketPath, { force: true });
}

process.on("exit", () => session?.child.kill("SIGTERM"));

module.exports = { ensure, activate, installPointer, runCode, bridgeCommand, close };
