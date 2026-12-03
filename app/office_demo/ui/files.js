"use strict";
const PC = "PC/정하늘",
  ff = D.local_files;
let fileFolder = PC + "/Documents/프로젝트",
  fileQuery = "",
  fileSelected = null,
  fileSort = "name",
  fileHistory = [];
const fileIcon = (f) =>
  f.extension === "pdf"
    ? "file-text"
    : ["json", "sql", "log"].includes(f.extension)
      ? "file-code-2"
      : f.extension === "svg"
        ? "image"
        : f.extension === "ics"
          ? "calendar-days"
          : "file-text";
const bytes = (b) => (b < 1024 ? b + " B" : (b / 1024).toFixed(1) + " KB");
const prettyFolder = (p) =>
  p === PC
    ? "정하늘 PC"
    : p.split("/").at(-1).replace("Desktop", "바탕 화면").replace("Documents", "문서").replace("Downloads", "다운로드");
function fileShell() {
  $("#app").innerHTML =
    `<header class="f-titlebar"><div class="f-title">${icon("folder-closed")}<span>파일 탐색기</span></div><nav class="app-links"><a href="index.html">조직과 업무</a><a href="gmail.html">메일</a><a href="slack.html">Slack</a><a href="portal.html">업무포털</a></nav><span class="mock-badge">가상 PC</span></header><div class="f-addressbar">${ib("arrow-left", "이전 폴더", "f-back")}${ib("arrow-up", "상위 폴더", "f-up")}<nav class="f-address" id="f-address" aria-label="폴더 경로"></nav><label class="f-search">${icon("search")}<input id="file-search" aria-label="PC 파일 검색" placeholder="이 PC에서 검색"></label></div><div class="f-tools"><span id="f-location"></span><button id="file-sort">${icon("arrow-down-up")}이름순</button><span class="push"></span><span id="f-count"></span></div><div class="f-layout"><aside class="f-sidebar" aria-label="폴더"><div class="f-owner">${avatar("haneul")}<span>정하늘<small>스칼라</small></span></div><nav id="f-nav"></nav></aside><main class="f-main"><div class="f-columns"><span>이름</span><span>수정한 날짜</span><span>유형</span><span>크기</span></div><div id="f-list" class="f-list" aria-label="파일 목록"></div></main><aside id="f-preview" class="f-preview" aria-label="파일 미리보기"></aside></div><footer class="f-status"><span>모의 업무 폴더</span><span>프로젝트 문서와 메일, 대화가 연결되어 있습니다.</span></footer>`;
  $("#file-search").oninput = (e) => {
    fileQuery = e.target.value;
    renderFilesPC();
  };
  $("#file-sort").onclick = () => {
    fileSort = fileSort === "name" ? "date" : "name";
    renderFilesPC();
  };
  renderFilesPC();
}
function folderItems() {
  if (fileFolder === "recent" || fileQuery)
    return ff
      .filter((f) =>
        (f.name + " " + keywordText(f) + " " + f.content + " " + name(f.owner_id) + " " + f.path)
          .toLowerCase()
          .includes(fileQuery.toLowerCase()),
      )
      .map((f) => ({ ...f, isFolder: false }));
  const folders = new Set(),
    files = [];
  for (const f of ff) {
    if (!f.path.startsWith(fileFolder + "/")) continue;
    const rest = f.path.slice(fileFolder.length + 1);
    if (rest.includes("/")) folders.add(fileFolder + "/" + rest.split("/")[0]);
    else files.push({ ...f, isFolder: false });
  }
  return [...folders]
    .map((p) => ({ id: p, name: prettyFolder(p), path: p, isFolder: true, modified_at: "2026-11-27T18:30:00+09:00" }))
    .concat(files);
}
function goFolder(p) {
  if (fileFolder !== p) fileHistory.push(fileFolder);
  fileFolder = p;
  fileQuery = "";
  fileSelected = null;
  $("#file-search").value = "";
  renderFilesPC();
}
function selectFile(id) {
  fileSelected = ff.find((f) => f.id === id) || null;
  renderFilesPC();
}
function closePreview() {
  fileSelected = null;
  renderFilesPC();
}
function renderFilesPC() {
  const nav = [
    ["recent", "clock-3", "최근 파일"],
    [PC, "monitor", "정하늘 PC"],
    [PC + "/Desktop", "layout-dashboard", "바탕 화면"],
    [PC + "/Downloads", "download", "다운로드"],
    [PC + "/Documents", "file-text", "문서"],
    [PC + "/Documents/프로젝트", "folders", "프로젝트"],
  ];
  $("#f-nav").innerHTML =
    nav
      .map(
        ([p, i, label]) =>
          `<button data-folder-path="${p}" class="${fileFolder === p && !fileQuery ? "active" : ""}">${icon(i)}${label}</button>`,
      )
      .join("") +
    `<div class="f-side-label">프로젝트</div>` +
    D.projects
      .map(
        (p) =>
          `<button class="f-project-nav" data-folder-path="${PC}/Documents/프로젝트/${p.id[0].toUpperCase() + p.id.slice(1)}_${p.short_name.replaceAll(" ", "")}">${icon("folder-closed")}<span>${esc(p.short_name)}</span></button>`,
      )
      .join("");
  const pieces = fileFolder.split("/");
  $("#f-address").innerHTML =
    fileFolder === "recent"
      ? "<span>최근 파일</span>"
      : pieces
          .slice(1)
          .map(
            (p, i) =>
              `<button data-folder-path="${pieces.slice(0, i + 2).join("/")}">${esc(prettyFolder(pieces.slice(0, i + 2).join("/")))}</button>${i < pieces.length - 2 ? icon("chevron-right") : ""}`,
          )
          .join("");
  let rows = folderItems().sort(
    (a, b) =>
      Number(b.isFolder) - Number(a.isFolder) ||
      (fileSort === "date" || fileFolder === "recent"
        ? b.modified_at.localeCompare(a.modified_at) || a.name.localeCompare(b.name, "ko")
        : a.name.localeCompare(b.name, "ko")),
  );
  $("#f-location").textContent = fileQuery ? "검색 결과" : prettyFolder(fileFolder);
  $("#f-count").textContent = rows.length + "개 항목";
  $("#file-sort").innerHTML = icon("arrow-down-up") + (fileSort === "name" ? "이름순" : "수정한 날짜순");
  $("#f-list").innerHTML =
    rows
      .map(
        (f) =>
          `<button class="f-row ${fileSelected?.id === f.id ? "selected" : ""}" ${f.isFolder ? `data-folder-path="${esc(f.path)}"` : `data-file-id="${f.id}"`} aria-label="${esc(f.name)}${f.isFolder ? " 폴더" : ""}" ${!f.isFolder ? `aria-pressed="${fileSelected?.id === f.id}"` : ""}><span class="f-name ${f.isFolder ? "folder" : ""}">${icon(f.isFolder ? "folder-closed" : fileIcon(f))}<span>${esc(f.name)}${fileQuery ? `<small>${esc(f.folder.replace(PC + "/", ""))}</small>` : ""}</span></span><span class="f-date">2026-11-27 18:30</span><span>${f.isFolder ? "파일 폴더" : esc(f.kind)}</span><span class="f-size">${f.isFolder ? "" : bytes(f.size_bytes)}</span></button>`,
      )
      .join("") || '<div class="empty">일치하는 파일이 없습니다.</div>';
  const f = fileSelected;
  $("#f-preview").innerHTML = f
    ? `<div class="f-preview-heading">${ib("x", "미리보기 닫기", "f-preview-close")}${icon(fileIcon(f))}<h1>${esc(f.name)}</h1><span>${esc(f.kind)} / ${bytes(f.size_bytes)}</span></div><div class="f-preview-actions"><a href="${window.officeApi.fileUrl(f.id)}" download>${icon("download")}저장</a>${fileQuery || fileFolder !== f.folder ? `<button data-folder-path="${esc(f.folder)}">${icon("folder-open")}폴더 열기</button>` : ""}</div><div class="f-preview-body"><pre>${esc(f.content)}</pre></div><dl><dt>담당</dt><dd><button data-person="${f.owner_id}">${esc(name(f.owner_id))}</button></dd><dt>위치</dt><dd>${esc(f.folder.replace(PC + "/", ""))}</dd></dl><h2>관련 업무</h2>${f.project_id ? `<a class="f-related" href="index.html?project=${f.project_id}">${icon("briefcase-business")}${esc(projects[f.project_id].short_name)}</a>` : ""}${f.related_email_ids.length ? `<a class="f-related" href="gmail.html?mail=${f.related_email_ids.at(-1)}">${icon("mail")}관련 메일 ${f.related_email_ids.length}통</a>` : ""}${f.related_slack_ids.length ? `<a class="f-related" href="slack.html?message=${f.related_slack_ids.at(-1)}">${icon("messages-square")}관련 대화 열기</a>` : ""}`
    : `<div class="f-preview-empty">${icon("panel-right")}<h2>파일을 선택해 주세요</h2><p>내용과 담당자, 관련 메일을<br>여기에서 볼 수 있습니다.</p></div>`;
  icons();
}
document.addEventListener("click", (e) => {
  const a = e.target.closest("[data-folder-path],[data-file-id],[data-action]");
  if (!a) return;
  if (a.dataset.action === "f-preview-close") {
    closePreview();
    return;
  }
  if (a.dataset.folderPath) goFolder(a.dataset.folderPath);
  if (a.dataset.fileId) selectFile(a.dataset.fileId);
  if (a.dataset.action === "f-up" && fileFolder !== PC) {
    goFolder(fileFolder === "recent" ? PC : fileFolder.split("/").slice(0, -1).join("/"));
  }
  if (a.dataset.action === "f-back" && fileHistory.length) {
    fileFolder = fileHistory.pop();
    fileQuery = "";
    fileSelected = null;
    $("#file-search").value = "";
    renderFilesPC();
  }
});
document.addEventListener("dblclick", (e) => {
  const a = e.target.closest("[data-file-id]");
  if (a) {
    const f = ff.find((x) => x.id === a.dataset.fileId);
    if (f?.document_ids.length) showDoc(f.document_ids[0]);
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && fileSelected && !$("#modal").open) {
    fileSelected = null;
    renderFilesPC();
  }
});
fileShell();
const fileParam = new URLSearchParams(location.search).get("file");
if (fileParam) {
  const f = ff.find((f) => f.id === fileParam);
  if (f) {
    fileFolder = f.folder;
    fileSelected = f;
    renderFilesPC();
  }
}
