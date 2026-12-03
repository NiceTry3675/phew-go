// 설정. 패널의 설정 화면에서 바꾸고, 실행기와 가르치기가 실행할 때마다 여기서 읽는다.
// 기본값은 환경변수에서 온다 (스크립트로 돌릴 때는 설정 파일 없이 환경변수만 쓴다).
const fs = require("node:fs");
const path = require("node:path");

const DEFAULTS = {
  qualityProfile: "2026-11-29-sol-medium-ultrafast",
  engine: "web", // 실행 엔진 (runner.js 의 ENGINES)
  model: process.env.PHEWGO_MODEL ?? "gpt-6.2-sol",
  effort: process.env.PHEWGO_EFFORT ?? "medium", // 스킬을 실행할 때의 추론 강도
  fast: true, // 빠른 처리 (service_tier=ultrafast)
  teachEffort: process.env.PHEWGO_TEACH_EFFORT ?? "medium", // 스킬 초안을 쓸 때의 추론 강도
  localMode: false, // 켜면 실행 엔진 대신 이 컴퓨터의 모델로 실행한다
  localProvider: "lmstudio", // lmstudio | ollama
  localModel: process.env.PHEWGO_LOCAL_MODEL ?? "",
  theme: "system", // system | light | dark
  glass: 20, // 투명도(%). 0 이면 뒤가 비치지 않는다
  alwaysOnTop: true,
};
const EFFORTS = ["low", "medium", "high", "xhigh", "max"];

let current = { ...DEFAULTS };
let file = null;

// 아는 키만, 같은 종류의 값만 받는다.
function clean(patch) {
  const out = {};
  for (const [key, value] of Object.entries(patch ?? {})) {
    if (key in DEFAULTS && typeof value === typeof DEFAULTS[key]) out[key] = value;
  }
  return out;
}

function load(settingsFile) {
  file = settingsFile;
  try {
    const saved = clean(JSON.parse(fs.readFileSync(file, "utf8")));
    current = { ...DEFAULTS, ...saved };
    if (saved.qualityProfile !== DEFAULTS.qualityProfile) {
      set({ qualityProfile: DEFAULTS.qualityProfile, model: DEFAULTS.model, effort: DEFAULTS.effort, teachEffort: DEFAULTS.teachEffort, fast: true, localMode: false });
    }
  } catch {
    current = { ...DEFAULTS };
  }
  return current;
}

function set(patch) {
  current = { ...current, ...clean(patch) };
  if (file) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify(current, null, 2)}\n`);
  }
  return current;
}

const get = () => current;
// 실제로 쓸 엔진: Local AI Mode 가 켜져 있으면 고른 엔진과 상관없이 로컬이다.
const engine = () => (current.localMode ? "local" : current.engine);

module.exports = { load, get, set, engine, EFFORTS, DEFAULTS };
