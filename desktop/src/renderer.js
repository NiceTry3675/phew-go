// 패널의 화면. 한 칸(#view)에 화면 하나를 그린다: 홈, 스킬 목록, 스킬, 실행, 실행 기록, 가르치기.
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
};
const button = (text, onClick, { primary = false, id = "" } = {}) => {
  const b = el("button", { className: `button${primary ? " primary" : ""}`, textContent: text, id });
  b.addEventListener("click", onClick);
  return b;
};
const actions = (...buttons) => el("div", { className: "actions" }, ...buttons);
const labeled = (label, input) => el("label", { className: "field" }, el("span", { textContent: label }), input);
const chevron = () => el("span", { className: "chev", textContent: "›" });
// 보고는 모델이 쓴 글이라 **굵게** 표시가 섞여 있다. 그 표시만 굵은 글씨로 바꾸고 나머지는 글자 그대로 둔다.
const report = (text) => el("div", { className: "report" }, ...String(text || "보고가 없습니다.").split("**").map((part, i) => (i % 2 ? el("strong", { textContent: part }) : part)));
const cleanError = (e) => e.message.replace(/^Error invoking remote method '[^']+': Error: /, "");
const seconds = (ms) => Math.round((ms ?? 0) / 1000);

const state = {
  skills: [],
  engines: [],
  models: [],
  efforts: [],
  settings: {},
  engine: "", // 실제로 쓸 엔진 (Local AI Mode 가 켜져 있으면 local)
  runs: [], // 끝난 실행, 최근 것부터
  run: null, // 지금 보고 있는 실행: { skill, input, lines, done, startedAt, now }
  expanded: false, // 실행 중에 패널을 펼쳐 두었는가 (기본은 작게 접는다)
  back: null, // 뒤로 버튼이 갈 곳
  nativeAutomation: true,
};
// 가르치기의 진행: 준비 → 기록 중 → 초안 → 확인 → 저장
// script: 예시로 불러온 대본의 id (비어 있으면 사람이 직접 해 보인다). scripts: 불러올 수 있는 대본들. demoLine: 대역이 지금 하는 일
const teach = { stage: "idle", head: { goal: "", varies: "", request: "" }, script: "", scripts: [], demoLine: "", moments: [], notes: [], view: null, revised: false, asked: 0, answers: {}, note: "", name: null };

let readyForNavigation = false, queuedNavigation = null;
const navigateDesktop = (page) => { if (page === 'skills') skillsView(); else if (page === 'teach') teachOpen(); else home(); };
window.phewgo.onDesktopNavigate((page) => { if (!readyForNavigation) queuedNavigation = page; else navigateDesktop(page); });

// ---- 공통 --------------------------------------------------------------------
function show(title, back, ...nodes) {
  $("title").textContent = title;
  state.back = back;
  $("back").hidden = !back;
  $("logo").style.display = back ? "none" : "";
  $("view").textContent = "";
  $("view").append(...nodes.filter((n) => n !== null && n !== undefined && n !== false));
  scroller.scrollTop = 0;
  fit();
}

// 패널의 높이를 내용에 맞춘다. 내용이 바뀔 때마다(줄이 늘거나 접힌 것을 펼 때) 다시 맞춘다.
const scroller = document.querySelector("main");
let fitQueued = false;
function fit() {
  if (fitQueued) return;
  fitQueued = true;
  requestAnimationFrame(() => {
    fitQueued = false;
    if (document.body.classList.contains("pill")) return window.phewgo.fitWindow(PILL);
    const pad = parseFloat(getComputedStyle(scroller).paddingTop) + parseFloat(getComputedStyle(scroller).paddingBottom);
    window.phewgo.fitWindow({ width: PANEL_WIDTH, height: document.querySelector("header").offsetHeight + $("view").offsetHeight + pad + document.querySelector("footer").offsetHeight });
  });
}
new ResizeObserver(fit).observe($("view"));

// 시연을 기록하는 동안은 늘, 스킬을 실행하는 동안은 펼치지 않았으면 작게 접는다.
// 패널이 화면 오른쪽을 덮고 있으면 그 아래의 버튼을 사람이 누를 수 없고, 에이전트가 조작하는 화면도 가린다.
const PANEL_WIDTH = 380;
const PILL = { width: 320, height: 44 };
function layout() {
  const recording = teach.stage === "recording";
  const running = Boolean(state.run && !state.run.done);
  const compact = recording || (running && !state.expanded);
  document.body.classList.toggle("pill", compact);
  document.body.classList.toggle("rec", recording);
  $("pill").hidden = !compact;
  if (compact) {
    $("pill-text").textContent = "";
    $("pill-text").append(el("b", { textContent: recording ? "기록 중" : "실행 중" }), recording ? "평소처럼 해 보이세요" : state.run.now || state.run.skill.name);
    $("pill-action").textContent = recording ? "끝내기" : "펼치기";
  }
  fit();
}
$("pill-action").addEventListener("click", () => {
  if (teach.stage === "recording") return window.phewgo.teachStop();
  state.expanded = true;
  layout();
});

function setState() {
  layout();
  const node = $("state");
  const running = state.run && !state.run.done;
  node.className = teach.stage === "recording" ? "rec" : running || teach.stage === "working" ? "busy" : "";
  node.textContent =
    teach.stage === "recording" ? "시연 기록 중" : running ? `실행 중 · ${state.run.skill.name}` : teach.stage === "working" ? "스킬 초안 작성 중" : state.nativeAutomation ? "실행 준비 완료" : "스킬 확인 모드 / 자동 실행은 Mac 전용";
}

async function refresh() {
  const [{ skills }, runs, conf] = await Promise.all([window.phewgo.listSkills(), window.phewgo.listRuns(), window.phewgo.getSettings()]);
  Object.assign(state, { skills, runs, ...conf });
}

async function saveSettings(patch) {
  Object.assign(state, await window.phewgo.setSettings(patch));
  applyGlass();
}

// 투명도(%)를 칠하는 정도로 바꿔 CSS 에 넘긴다. 글자가 놓이는 면과 머리는 바탕보다 덜 비치게 한다.
function applyGlass(glass = state.settings.glass ?? 0) {
  const root = document.documentElement.style;
  root.setProperty("--paint-bg", `${100 - glass}%`);
  root.setProperty("--paint-surface", `${100 - glass * 0.6}%`);
  root.setProperty("--paint-head", `${100 - glass * 0.35}%`);
}

const engineLabel = () => state.engines.find((e) => e.id === state.engine)?.label ?? state.engine;
const modelLabel = () => (state.engine === "local" ? state.settings.localModel || "모델 이름 없음" : (state.models.find((m) => m.id === state.settings.model)?.label ?? state.settings.model));
const toggle = (on, onChange, id = "") => {
  const node = el("button", { className: "switch", id });
  node.setAttribute("role", "switch");
  node.setAttribute("aria-checked", String(Boolean(on)));
  node.addEventListener("click", async () => {
    const next = node.getAttribute("aria-checked") !== "true";
    node.setAttribute("aria-checked", String(next));
    await onChange(next);
  });
  return node;
};

// 보고에서 PM에게 넘긴 건인지 읽는다. 스킬들이 보고에 판정을 적는다.
const handedToPm = (run) => run.ok && /PM 판단 필요|PM에게 넘/.test(run.report ?? "");
const runTag = (run) =>
  !run.ok ? el("span", { className: "tag stop", textContent: run.timedOut ? "시간 초과" : "중단" }) : handedToPm(run) ? el("span", { className: "tag warn", textContent: "PM에게 넘김" }) : el("span", { className: "tag done", textContent: "처리 완료" });
const clock = (iso) => new Date(iso).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });

// ---- 홈 ----------------------------------------------------------------------
function home() {
  const today = new Date().toDateString();
  const runs = state.runs.filter((r) => new Date(r.at).toDateString() === today);
  const stat = (n, label) => el("div", {}, el("b", { textContent: String(n) }), el("span", { textContent: label }));
  const teachButton = el("button", { className: "button primary big", id: "nav-teach" }, el("span", { className: "rec-dot" }), "새로운 업무 가르치기");
  teachButton.addEventListener("click", teachOpen);
  if (!state.nativeAutomation) { teachButton.disabled = true; teachButton.title = '시연 기록은 Mac에서 사용합니다.'; }
  const nav = (id, title, detail, onClick) => {
    const row = el("button", { className: "row", id }, el("span", { className: "grow" }, el("strong", { textContent: title }), detail ? el("small", { textContent: detail }) : null), chevron());
    row.addEventListener("click", onClick);
    return row;
  };
  const running = state.run && !state.run.done;
  const teaching = teach.stage !== "idle" && teach.stage !== "saved";
  const last = state.runs[0];

  show(
    "Phew, Go!",
    null,
    running ? el("div", { className: "rows banner" }, nav("nav-run", `실행 중: ${state.run.skill.name}`, "진행 상황 보기", runView)) : null,
    teaching ? el("div", { className: "rows banner" }, nav("nav-teaching", "가르치는 중", teach.stage === "recording" ? "시연을 기록하고 있습니다" : "이어서 하기", teachOpen)) : null,
    el(
      "div",
      { className: "card" },
      el("div", { className: "card-title", textContent: "오늘" }),
      el("div", { className: "stats" }, stat(runs.filter((r) => r.ok && !handedToPm(r)).length, "처리 완료"), stat(runs.filter(handedToPm).length, "PM에게 넘김"), stat(runs.filter((r) => !r.ok).length, "중단")),
    ),
    teachButton,
    el(
      "div",
      { className: "rows" },
      nav("nav-cockpit", "콕핏", "업무 카드와 프로젝트 보기", () => window.phewgo.openCockpit().catch((e) => alert(cleanError(e)))),
      nav("nav-demo", "시연 업무 화면", "업무 포털, 메일, 근태 앱", demoView),
      nav("nav-cockpit-skills", "콕핏 스킬 가져오기", "저장한 스킬을 이 앱에서 실행", cockpitSkillsView),
      nav("nav-skills", "스킬", `${state.skills.length}개 · 시연으로 배운 것 ${state.skills.filter((s) => s.source === "demonstration").length}개`, skillsView),
      nav("nav-history", "실행 기록", last ? `마지막: ${clock(last.at)} ${last.title}` : "아직 없습니다", historyView),
      nav("nav-settings", "설정", `${engineLabel()} · ${modelLabel()}`, settingsView),
    ),
    el(
      "div",
      { className: "rows" },
      el(
        "div",
        { className: "row" },
        el("span", { className: "grow" }, el("strong", { textContent: "Local AI Mode" })),
        toggle(state.settings.localMode, async (on) => {
          await saveSettings({ localMode: on });
          home();
        }, "local-mode"),
      ),
    ),
  );
  setState();
}

function demoView() {
  const pages = [['portal', '업무 포털'], ['mail', '메일'], ['chat', '팀 메신저'], ['files', 'PC 자료'], ['organization', '조직과 업무'], ['attendance', '근태 앱']];
  const message = el('p', { className: 'dim', role: 'status', textContent: '더미 데이터가 들어 있는 실제 업무 화면을 열어요.' });
  show('시연 업무 화면', home, message, el('div', { className: 'rows' }, ...pages.map(([id, name]) => button(name, async () => {
    try { await window.phewgo.openDemo(id); message.textContent = `${name} 화면을 열었어요.`; }
    catch (e) { message.textContent = cleanError(e); }
  }))));
}

async function cockpitSkillsView() {
  const message = el('p', { className: 'dim', role: 'status', textContent: '콕핏에 연결하고 있어요.' });
  const list = el('div', { className: 'rows' });
  show('콕핏 스킬 가져오기', home, message, actions(button('콕핏 열기', () => window.phewgo.openCockpit().catch((e) => { message.textContent = cleanError(e); })), button('다시 불러오기', cockpitSkillsView)), list);
  try {
    const data = await window.phewgo.cockpitSkills();
    message.textContent = `${data.user} 계정의 저장된 스킬 ${data.skills.length}개`;
    for (const skill of data.skills) {
      const b = button(`${skill.title} ${skill.installed ? '(앱에 있음)' : '가져오기'}`, async () => {
        b.disabled = true;
        try { const result = await window.phewgo.installCockpitSkill(skill.id); await refresh(); skillsView(result.id); }
        catch (e) { message.textContent = cleanError(e); b.disabled = false; }
      });
      list.append(b);
    }
    if (!data.skills.length) message.textContent += '. 콕핏의 스킬 만들기에서 업무 카드에 저장해 주세요.';
  } catch (e) { message.textContent = cleanError(e); }
  fit();
}

// ---- 스킬 --------------------------------------------------------------------
function skillsView(highlight = "") {
  const rows = state.skills.map((skill) => {
    const title = el("strong", { textContent: `${skill.name} ` });
    if (skill.source === "demonstration") title.append(el("span", { className: "tag", textContent: "시연으로 배움" }));
    const apps = skill.open.map((t) => t.app).join(", ");
    const row = el("button", { className: "row" }, el("span", { className: "grow" }, title, el("small", { textContent: `${skill.grade || "등급 없음"} · ${apps || "대상 앱 없음"}` })), chevron());
    row.dataset.skill = skill.id;
    row.addEventListener("click", () => skillView(skill));
    return row;
  });
  show("스킬", home, rows.length ? el("div", { className: "rows" }, ...rows) : el("p", { className: "dim", textContent: "아직 스킬이 없습니다. 업무를 한 번 해 보이면 스킬이 됩니다." }));
  if (typeof highlight === "string" && highlight) document.querySelector(`[data-skill="${highlight}"]`)?.scrollIntoView({ block: "center" });
}

function skillView(skill) {
  const input = skill.input ? el("textarea", { id: "skill-input", rows: 4, placeholder: skill.examples?.[0] ? `예: ${skill.examples[0]}` : "이번에 처리할 내용을 붙여 넣으세요" }) : null;
  const busy = (state.run && !state.run.done) || teach.stage === "recording";
  const run = button("실행", () => start(skill, input?.value.trim() ?? ""), { primary: true, id: "skill-run" });
  run.disabled = busy || !state.nativeAutomation;
  // 입력의 예시 (스킬의 metadata.examples). 누르면 입력 칸을 그 문장으로 채운다. 무엇을 어떤 모양으로 넣는지 보여 주는 것이라 작게 둔다.
  const examples = input && skill.examples?.length
    ? el(
        "p",
        { className: "small dim example", id: "skill-examples" },
        ...skill.examples.map((text, i) => {
          const b = el("button", { className: "text-link", type: "button", textContent: skill.examples.length > 1 ? `예시 넣기 ${i + 1}` : "예시 넣기", title: text });
          b.addEventListener("click", () => {
            input.value = text;
            input.focus();
          });
          return b;
        }),
      )
    : null;
  const taught = skill.source === "demonstration";
  // 시연으로 가르친 스킬은 지울 수 있다. 한 번 더 묻는다.
  const remove = () =>
    show(
      "스킬",
      () => skillView(skill),
      el(
        "div",
        { className: "card" },
        el("p", { textContent: `"${skill.name}" 스킬을 지울까요? 지운 스킬은 되돌릴 수 없고, 다시 쓰려면 다시 가르쳐야 합니다.` }),
        actions(
          button("지우기", async () => {
            try {
              await window.phewgo.deleteSkill(skill.id);
              await refresh();
              skillsView();
            } catch (e) {
              skillView(skill);
            }
          }, { id: "skill-delete-confirm" }),
          button("그대로 두기", () => skillView(skill), { primary: true }),
        ),
      ),
    );
  show(
    "스킬",
    skillsView,
    el(
      "div",
      { className: "card" },
      el("h2", {}, `${skill.name} `, taught ? el("span", { className: "tag", textContent: "시연으로 배움" }) : null),
      el("p", { className: "small dim", textContent: `권한 등급: ${skill.grade || "없음"} · 쓰는 앱: ${skill.open.map((t) => t.app).join(", ") || "없음"}` }),
      input ? labeled(skill.input, input) : el("p", { className: "dim", textContent: "입력 없이 실행하는 스킬입니다." }),
      examples,
      actions(run),
      !state.nativeAutomation ? el("p", { className: "small dim", textContent: "Windows에서는 스킬을 확인할 수 있습니다. 시연 기록과 화면 자동 실행은 Mac에서 사용합니다." }) : null,
      busy ? el("p", { className: "small dim", textContent: "다른 실행이나 기록이 끝나면 실행할 수 있습니다." }) : null,
    ),
    skill.summary.length ? el("div", { className: "card" }, el("div", { className: "card-title", textContent: "이 스킬이 하는 일" }), el("ul", { className: "learned" }, ...skill.summary.map((line) => el("li", { textContent: line })))) : null,
    taught ? actions(button("스킬 지우기", remove, { id: "skill-delete" })) : null,
  );
  input?.focus();
}

// ---- 실행 --------------------------------------------------------------------
async function start(skill, input) {
  if (skill.input && !input) return;
  state.run = { skill, input, lines: [], done: null, startedAt: Date.now(), steps: 0, last: "", via: `${engineLabel()} · ${modelLabel()}` };
  runView();
  setState();
  try {
    await window.phewgo.runSkill(skill.id, "", input); // 엔진은 설정에서 정한다
  } catch (e) {
    finish({ ok: false, report: `시작하지 못했습니다: ${cleanError(e)}`, steps: 0, elapsedMs: 0 });
  }
}

// 보고에 적힌 판정을 배지로 올린다. 스킬들이 보고에 "사실 확인 답변"이나 "PM 판단 필요"를 적는다.
function verdict(done) {
  if (!done.ok) return el("span", { className: "tag stop", textContent: done.timedOut ? "시간 초과" : "중단" });
  if (handedToPm(done)) return el("span", { className: "tag warn", textContent: "PM 판단 필요 · PM에게 넘김" });
  if (/사실 확인 답변/.test(done.report ?? "")) return el("span", { className: "tag done", textContent: "사실 확인 답변 · 처리 완료" });
  return el("span", { className: "tag done", textContent: "처리 완료" });
}

function runView() {
  const run = state.run;
  if (!run) return home();
  const log = el("div", { id: "log" }, ...run.lines.map(([text, cls]) => el("div", { className: cls, textContent: text })));
  const meter = el("div", { className: "meter", id: "meter" });
  const tick = () => {
    if (!meter.isConnected) return clearInterval(timer);
    const elapsed = run.done ? seconds(run.done.elapsedMs) : seconds(Date.now() - run.startedAt);
    meter.textContent = `${elapsed}초 · 조작 ${run.done?.steps ?? run.steps}번 · ${run.via}`;
  };
  const timer = setInterval(tick, 1000);
  // 지난 줄은 접어 두고, 지금 하는 일 한 줄만 크게 보인다.
  const past = el("details", {}, el("summary", { id: "log-count", textContent: `지나온 과정 ${run.lines.length}줄` }), log);
  show(
    "실행",
    home,
    el(
      "div",
      { className: "card" },
      el("h2", { textContent: run.skill.name }),
      run.done ? el("div", { className: "verdict" }, verdict(run.done)) : el("div", { className: "now", id: "now", textContent: run.now || "준비 중" }),
      meter,
      run.input ? el("p", { className: "small dim selectable", textContent: run.input }) : null,
      run.sent ? sentNote(run.sent) : null,
      past,
    ),
    run.done ? el("div", { className: "card" }, el("div", { className: "card-title", textContent: "보고" }), report(run.done.report)) : null,
    run.done
      ? actions(button("같은 스킬 다시", () => skillView(run.skill)), button("홈으로", home))
      : actions(button("작게 접기", () => { state.expanded = false; layout(); }), button("실행 멈추기", () => window.phewgo.cancelRun())),
  );
  tick();
}

// 결과를 PM 화면(백엔드)으로 보냈는지 알리는 한 줄.
const sentNote = (sent) => el("p", { className: `small ${sent.ok ? "dim" : "alert"}`, id: "sent", textContent: sent.text });

function addLine(text, cls = "") {
  state.run.lines.push([text, cls]);
  $("log")?.append(el("div", { className: cls, textContent: text }));
  if ($("log-count")) $("log-count").textContent = `지나온 과정 ${state.run.lines.length}줄`;
}

// 지금 하는 일을 바꾼다. 실행 화면의 큰 줄과 접은 모양의 글이 함께 바뀐다.
function setNow(text) {
  state.run.now = text;
  if ($("now")) $("now").textContent = text;
  if (document.body.classList.contains("pill")) layout();
}

async function finish(summary) {
  if (!state.run) return;
  state.run.done = { ...summary, at: new Date().toISOString() };
  state.expanded = false; // 다음 실행은 다시 작게 시작한다
  await refresh();
  setState();
  if ($("log")) runView(); // 실행 화면을 보고 있었으면 결과로 다시 그린다
  else if (!state.back) home(); // 홈에 있었으면 숫자를 새로 그린다
}

window.phewgo.onSkillEvent((e) => {
  const run = state.run;
  if (!run) return;
  if (e.type === "prepare") {
    addLine(e.text);
    setNow(e.text);
  } else if (e.type === "message") {
    run.last = e.text;
    addLine(e.text, "say");
  } else if (e.type === "step" && e.phase === "start") {
    setNow(e.text);
  } else if (e.type === "step" && e.phase === "end") {
    run.steps = e.n;
    addLine(`${e.ok ? "✓" : "✗"} ${e.text}`, e.ok ? "" : "bad");
  } else if (e.type === "done") {
    // 마지막 말이 곧 보고면 기록에서는 뺀다 (보고 칸에 한 번만 보인다).
    if (e.report && e.report === run.last) run.lines = run.lines.filter(([text]) => text !== run.last);
    finish(e);
  } else if (e.type === "sent") {
    run.sent = { ok: e.ok, text: e.text };
    if ($("log") && run.done) runView(); // 실행 화면을 보고 있으면 그 줄을 넣어 다시 그린다
  }
});

// ---- 실행 기록 ----------------------------------------------------------------
function historyView() {
  const rows = state.runs.map((run) => {
    const row = el("button", { className: "row" }, el("span", { className: "grow" }, el("strong", { textContent: run.title }), el("small", { textContent: `${new Date(run.at).toLocaleDateString("ko-KR", { month: "long", day: "numeric" })} ${clock(run.at)} · ${seconds(run.elapsedMs)}초 · 조작 ${run.steps}번` })), runTag(run), chevron());
    row.addEventListener("click", () =>
      show(
        "실행 기록",
        historyView,
        el("div", { className: "card" }, el("h2", { textContent: run.title }), el("div", { className: "meter" }, runTag(run), `${clock(run.at)} · ${seconds(run.elapsedMs)}초 · 조작 ${run.steps}번`), run.input ? el("p", { className: "small dim selectable", textContent: run.input }) : null),
        el("div", { className: "card" }, el("div", { className: "card-title", textContent: "보고" }), report(run.report)),
      ),
    );
    return row;
  });
  show("실행 기록", home, rows.length ? el("div", { className: "rows" }, ...rows) : el("p", { className: "dim", textContent: "아직 실행한 스킬이 없습니다." }));
}

// ---- 설정 --------------------------------------------------------------------
function settingsView() {
  const s = state.settings;
  const select = (key, options) => {
    const node = el("select", {}, ...options.map(([value, label]) => el("option", { value, textContent: label, selected: value === s[key] })));
    node.addEventListener("change", () => saveSettings({ [key]: node.value }));
    return node;
  };
  const row = (title, detail, control) => el("div", { className: "row" }, el("span", { className: "grow" }, el("strong", { textContent: title }), detail ? el("small", { textContent: detail }) : null), control);
  const models = state.models.some((m) => m.id === s.model) ? state.models : [{ id: s.model, label: s.model }, ...state.models];
  const efforts = state.efforts.map((e) => [e, e]);
  const localModel = el("input", { type: "text", value: s.localModel, placeholder: "띄워 둔 이름 (예: holo4)", spellcheck: false });
  localModel.addEventListener("change", () => saveSettings({ localModel: localModel.value.trim() }));
  const cloud = state.engines.filter((e) => e.id !== "local").map((e) => [e.id, e.label]);
  // 끄는 동안은 바로 보여 주고, 놓으면 저장한다.
  const glass = el("input", { type: "range", min: "0", max: "70", step: "5", value: String(s.glass ?? 0), id: "glass" });
  glass.addEventListener("input", () => applyGlass(Number(glass.value)));
  glass.addEventListener("change", () => saveSettings({ glass: Number(glass.value) }));

  show(
    "설정",
    home,
    el("h3", { textContent: "실행" }),
    el(
      "div",
      { className: "rows" },
      row("실행 엔진", null, select("engine", cloud)),
      row("모델", null, select("model", models.map((m) => [m.id, m.label]))),
      row("추론 강도", "스킬을 실행할 때", select("effort", efforts)),
      row("빠른 처리", "Ultrafast 등급으로 요청", toggle(s.fast, (on) => saveSettings({ fast: on }))),
    ),
    el("h3", { textContent: "Local AI Mode" }),
    el(
      "div",
      { className: "rows" },
      row("사용", null, toggle(s.localMode, (on) => saveSettings({ localMode: on }), "settings-local-mode")),
      row("모델을 띄운 프로그램", null, select("localProvider", [["lmstudio", "LM Studio"], ["ollama", "Ollama"]])),
      row("모델 이름", null, localModel),
    ),
    el("h3", { textContent: "가르치기" }),
    el("div", { className: "rows" }, row("초안의 추론 강도", "스킬 초안을 쓸 때", select("teachEffort", efforts))),
    el("h3", { textContent: "화면" }),
    el(
      "div",
      { className: "rows" },
      row("모양", null, select("theme", [["system", "시스템 설정에 맞춤"], ["light", "밝게"], ["dark", "어둡게"]])),
      row("투명도", null, glass),
      row("늘 위에 두기", "다른 창에 가려지지 않게", toggle(s.alwaysOnTop, (on) => saveSettings({ alwaysOnTop: on }))),
    ),
  );
}

// ---- 가르치기 ------------------------------------------------------------------
const progress = (n) => el("div", { className: "steps-nav" }, ...[1, 2, 3, 4].map((i) => el("i", { className: i <= n ? "on" : "" })));

function teachOpen() {
  if (teach.stage === "recording") return teachRecording();
  if (teach.stage === "review") return teachReview();
  if (teach.stage === "working") return; // 초안을 기다리는 화면이 이미 떠 있다
  teachIdle();
}

function teachIdle(message = "") {
  teach.stage = "idle";
  setState();
  const goal = el("textarea", { rows: 2, value: teach.head.goal, placeholder: "예: 고객사에서 온 요청을 확인하고 고객 요청 대장에 등록한다" });
  const varies = el("textarea", { rows: 2, value: teach.head.varies, placeholder: "예: 요청마다 보낸 사람, 받은 경로, 프로젝트, 요청 내용이 다르다" });
  const request = el("textarea", { rows: 3, value: teach.head.request, placeholder: "지금 해 보일 요청을 붙여 넣으세요" });
  // 예시 불러오기 (예행연습용): 저장소에 둔 대본이 있으면 화면 아래에 작은 글자로만 보인다. 누르면 대본에 적힌 말로 위의 칸을 채우고,
  // "시연 시작"을 눌렀을 때 사람 대신 대본대로 화면을 눌러 해 보인다. 고른 뒤에는 그 사실과 되돌리는 글자를 같은 자리에 적는다.
  const textLink = (text, onClick, id) => {
    const b = el("button", { className: "text-link", textContent: text, id, type: "button" });
    b.addEventListener("click", onClick);
    return b;
  };
  const keepTyped = () => (teach.head = { goal: goal.value.trim(), varies: varies.value.trim(), request: request.value.trim() });
  const picked = teach.scripts.find((s) => s.id === teach.script);
  const example = picked
    ? el(
        "p",
        { className: "small dim example", id: "teach-example" },
        "예시대로 대신 해 보입니다. 실제 마우스가 움직입니다. ",
        textLink("직접 할게요", () => {
          keepTyped();
          teach.script = "";
          teachIdle();
        }, "teach-example-off"),
      )
    : teach.scripts.length
      ? el(
          "p",
          { className: "small dim example", id: "teach-example" },
          ...teach.scripts.map((s, i) =>
            textLink(teach.scripts.length > 1 ? `예시 불러오기 ${i + 1}` : "예시 불러오기", () => {
              teach.script = s.id;
              teach.head = { goal: s.goal, varies: s.varies, request: s.request };
              teachIdle();
            }, `teach-example-${s.id}`),
          ),
        )
      : null;
  const begin = button("시연 시작", async () => {
    teach.head = { goal: goal.value.trim(), varies: varies.value.trim(), request: request.value.trim() };
    teach.demoLine = "";
    try {
      await window.phewgo.teachStart({ ...teach.head, script: teach.script || undefined });
      teachRecording();
    } catch (e) {
      teachIdle(cleanError(e));
    }
  }, { primary: true, id: "teach-start" });
  show(
    "가르치기",
    home,
    progress(1),
    el("h2", { textContent: "어떤 업무를 가르칠까요?" }),
    el("p", { className: "dim", textContent: "한 줄 적고 평소처럼 한 번 해 보이면 됩니다. 말로 설명하지 않아도 됩니다." }),
    message ? el("p", { className: "fail", textContent: message }) : null,
    labeled("무슨 일인가요?", goal),
    labeled("매번 달라지는 것 (선택)", varies),
    labeled("시연에 쓸 요청 (선택)", request),
    actions(begin),
    example,
  );
  goal.focus();
}

function teachRecording() {
  teach.stage = "recording";
  setState();
  if (teach.script) {
    // 대본으로 해 보이는 중: 실제 마우스가 움직인다. 끝나면 기록도 저절로 끝난다.
    return show(
      "가르치기",
      home,
      progress(2),
      el(
        "div",
        { className: "card recording" },
        el("div", { className: "dot" }),
        el("strong", { textContent: "대본대로 해 보이는 중" }),
        el("p", { className: "dim", id: "teach-demo-line", textContent: teach.demoLine || "곧 시작합니다." }),
        button("멈추기", () => window.phewgo.teachStop(), { primary: true, id: "teach-stop" }),
      ),
      el("p", { className: "small dim", textContent: "실제 마우스가 움직입니다. 끝날 때까지 컴퓨터를 만지지 마세요. 끝나면 기록도 함께 끝납니다." }),
    );
  }
  show(
    "가르치기",
    home,
    progress(2),
    el(
      "div",
      { className: "card recording" },
      el("div", { className: "dot" }),
      el("strong", { textContent: "기록 중" }),
      el("p", { className: "dim", textContent: "평소처럼 업무를 해 보이세요. 누른 것, 적은 글, 화면에 보인 글을 적습니다. 키 입력 자체는 적지 않습니다." }),
      button("기록 끝내기", () => window.phewgo.teachStop(), { primary: true, id: "teach-stop" }),
    ),
    el("p", { className: "small dim", textContent: '메뉴 막대의 "● 기록 중 > 기록 끝내기"로도 끝낼 수 있습니다. 이 패널에서 누른 것은 기록하지 않습니다.' }),
  );
}

// 모델을 기다리는 동안 몇 초 지났는지 보여 준다.
function teachWaiting(text, step) {
  teach.stage = "working";
  setState();
  const line = el("strong", { textContent: text });
  const started = Date.now();
  const timer = setInterval(() => (line.textContent = `${text} (${seconds(Date.now() - started)}초)`), 1000);
  show("가르치기", home, progress(step), el("div", { className: "card recording" }, line, el("p", { className: "dim", textContent: "보통 15~20초 걸립니다." })));
  return () => clearInterval(timer);
}

async function teachDraft() {
  const stop = teachWaiting(`동작 ${teach.moments.length}개를 기록했습니다. 스킬 초안을 만드는 중`, 3);
  try {
    teach.view = await window.phewgo.teachDraft();
    Object.assign(teach, { revised: false, asked: 0, answers: {}, note: "", name: null });
    stop();
    teachReview();
  } catch (e) {
    stop();
    teachIdle(`초안을 만들지 못했습니다: ${cleanError(e)}`);
  }
}

// 확인: 이해한 것을 보여 주고, 시연에 없던 경우를 한 번에 하나씩 묻는다. 다 묻고 나면 답을 반영한다.
function teachReview(message = "") {
  teach.stage = "review";
  setState();
  const v = teach.view;
  const asking = !teach.revised && teach.asked < v.questions.length;
  const q = v.questions[teach.asked];

  // 이미 주고받은 것: 질문은 왼쪽, 답은 오른쪽
  const talk = v.questions.slice(0, teach.asked).flatMap((done) => [
    el("div", { className: "bubble ask", textContent: done.question }),
    el("div", { className: `bubble answer${teach.answers[done.id] ? "" : " skipped"}`, textContent: teach.answers[done.id] || "건너뜀 (이 경우에는 멈추고 보고)" }),
  ]);

  const answer = el("textarea", { rows: 2, placeholder: "한 문장이면 됩니다", id: "teach-answer" });
  const next = (skip) => () => {
    const text = skip ? "" : answer.value.trim();
    if (!skip && !text) return answer.focus();
    if (text) teach.answers[q.id] = text;
    else delete teach.answers[q.id];
    teach.asked += 1;
    teachReview();
  };
  answer.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      next(false)();
    }
  });

  const note = el("textarea", { rows: 2, value: teach.note, placeholder: "잘못 이해한 것이나 더할 것이 있으면 적으세요", id: "teach-note" });
  note.addEventListener("input", () => (teach.note = note.value));
  const apply = async () => {
    const stop = teachWaiting(v.questions.length ? "답을 반영하는 중" : "고칠 점을 반영하는 중", 4);
    try {
      teach.view = await window.phewgo.teachRevise(teach.answers, teach.note.trim());
      Object.assign(teach, { revised: true, asked: 0, answers: {}, note: "" });
      stop();
      teachReview();
    } catch (e) {
      stop();
      teachReview(`반영하지 못했습니다: ${cleanError(e)}`);
    }
  };
  const name = el("input", { type: "text", value: teach.name ?? v.name, spellcheck: false });
  name.addEventListener("input", () => (teach.name = name.value));
  const save = (overwrite) => async () => {
    try {
      teachSaved((await window.phewgo.teachSave(name.value.trim(), overwrite)).id);
    } catch (e) {
      const text = cleanError(e);
      // 같은 이름이 있으면 덮어쓸지 한 번 더 묻는다.
      if (!text.includes("이미 있습니다")) return teachReview(`저장하지 못했습니다: ${text}`);
      show(
        "가르치기",
        home,
        progress(4),
        el("div", { className: "card" }, el("p", { textContent: `"${name.value.trim()}" 이름의 스킬이 이미 있습니다. 덮어쓸까요?` }), actions(button("덮어쓰기", save(true), { primary: true, id: "teach-overwrite" }), button("이름 바꾸기", () => teachReview()))),
      );
    }
  };
  const learned = el(
    "div",
    { className: "card" },
    el("div", { className: "card-title", textContent: teach.revised ? "답을 반영해 이렇게 이해했어요" : "이렇게 이해했어요" }),
    el("ul", { className: "learned" }, ...v.summary.map((line) => el("li", { textContent: line }))),
    el("details", {}, el("summary", { textContent: `기록한 동작 ${teach.moments.length}개 보기` }), el("ol", {}, ...teach.moments.map((m) => el("li", { textContent: `[${m.app}] ${m.action}` })))),
  );

  show(
    "가르치기",
    home,
    progress(teach.revised ? 4 : 3),
    el("h2", {}, `${v.title} `, el("span", { className: "tag", textContent: v.grade })),
    message ? el("p", { className: "fail", textContent: message }) : null,
    ...teach.notes.map((n) => el("p", { className: "small dim", textContent: n })),
    learned,
    ...talk,
    asking
      ? el(
          "div",
          { className: "card" },
          el("div", { className: "card-title", textContent: `시연에 나오지 않아 여쭤볼게요 · ${teach.asked + 1} / ${v.questions.length}` }),
          el("div", { className: "question" }, el("strong", { textContent: q.question }), el("small", { textContent: q.why }), answer),
          actions(button("다음", next(false), { primary: true, id: "teach-next" }), button("건너뛰기", next(true), { id: "teach-skip" })),
        )
      : null,
    // 질문이 끝났거나(아직 반영 전) 반영한 뒤: 고칠 점과 저장
    !asking && !teach.revised && v.questions.length ? el("div", { className: "card" }, labeled("더 고칠 점 (선택)", note), actions(button("답 반영", apply, { primary: true, id: "teach-apply" }), button("다시 답하기", () => { teach.asked = 0; teachReview(); }))) : null,
    !asking && (teach.revised || !v.questions.length)
      ? el("div", { className: "card" }, labeled("고칠 점 (선택)", note), labeled("스킬 이름 (영문, 저장할 폴더 이름)", name), actions(button("스킬로 저장", save(false), { primary: true, id: "teach-save" }), button("고칠 점 반영", apply, { id: "teach-apply" })))
      : null,
    actions(button("처음부터", () => teachIdle())),
  );
  if (asking) {
    answer.focus();
    scroller.scrollTop = scroller.scrollHeight;
  }
}

async function teachSaved(id) {
  teach.stage = "saved";
  teach.head = { goal: "", varies: "", request: "" };
  await refresh();
  setState();
  const skill = state.skills.find((s) => s.id === id);
  show(
    "가르치기",
    home,
    progress(4),
    el(
      "div",
      { className: "card recording" },
      el("strong", { textContent: `"${teach.view.title}" 스킬을 저장했습니다` }),
      el("p", { className: "dim", textContent: "시연과 다른 요청을 넣어 예행연습해 보세요." }),
      skill ? button("예행연습하기", () => skillView(skill), { primary: true, id: "teach-rehearse" }) : null,
    ),
    actions(button("홈으로", home), button("다른 업무 가르치기", () => teachIdle())),
  );
}

window.phewgo.onTeachEvent((e) => {
  if (e.type === "recorded") {
    teach.moments = e.moments;
    teach.notes = e.notes ?? [];
    if (!e.moments.length) return teachIdle("기록된 동작이 없습니다. 다시 해 보여 주세요.");
    teachDraft();
  } else if (e.type === "demo") {
    teach.demoLine = e.text;
    const line = $("teach-demo-line");
    if (line) line.textContent = e.text;
  } else if (e.type === "error") {
    teachIdle(e.message);
  }
});

// ---- 시작 --------------------------------------------------------------------
$("back").addEventListener("click", () => state.back?.());
$("hide").addEventListener("click", () => window.phewgo.hideWindow());
$("settings").addEventListener("click", settingsView);

async function main() {
  window.phewgo.teachScripts().then((list) => (teach.scripts = list)).catch(() => {}); // 대본이 없으면 가르치기 화면에 "예시 불러오기"가 나오지 않는다
  const { apiUrl, nativeAutomation = true } = await window.phewgo.getConfig();
  state.nativeAutomation = nativeAutomation;
  const host = new URL(apiUrl).host;
  window.phewgo
    .getInfo()
    .then((info) => ($("status").textContent = `백엔드 연결됨 · ${info.team ?? host}`))
    .catch(() => ($("status").textContent = `백엔드에 연결하지 못했습니다 · ${host}`));
  await refresh();
  applyGlass();
  setState();
  readyForNavigation = true;
  navigateDesktop(queuedNavigation || 'home'); queuedNavigation = null;
}

main();
