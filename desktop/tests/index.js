// `node --test tests/` 의 진입점.
// Node 22 부터는 폴더를 주면 그 안을 뒤지지 않고 폴더를 모듈로 실행한다 (곧 이 파일).
// 각 파일은 환경 변수와 모듈 캐시를 따로 써야 한다. 한 프로세스에서 require하면
// 임시 스킬 경로가 설정되기 전에 실행기가 로드되어 실제 skills/에 쓰게 된다.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const files = fs.readdirSync(__dirname).filter((f) => f.endsWith(".test.js")).sort().map(f => path.join(__dirname, f));
const env = { ...process.env };
delete env.NODE_TEST_CONTEXT;
const result = spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit', env });
process.exitCode = result.status ?? 1;
