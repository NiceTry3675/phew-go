"use strict";
const D = window.PHEW_DATA,
  people = Object.fromEntries([...D.people, ...D.service_actors].map((p) => [p.id, p])),
  projects = Object.fromEntries(D.projects.map((p) => [p.id, p])),
  docs = Object.fromEntries(D.documents.map((d) => [d.id, d]));
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const esc = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const icon = (n, c = "") => `<i data-lucide="${n}" class="${c}" aria-hidden="true"></i>`;
const ib = (i, label, action, extra = "") =>
  `<button type="button" class="icon-button" title="${esc(label)}" aria-label="${esc(label)}" data-action="${action}" ${extra}>${icon(i)}</button>`;
const name = (id) => people[id]?.name || id;
const colors = ["#266579", "#77526d", "#4c6b50", "#8c6043", "#4d5b8e", "#7b514e"];
const avatar = (id, size = "") =>
  `<span class="avatar ${size}" style="--avatar-color:${colors[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % colors.length]}">${esc(name(id).slice(-2))}</span>`;
const shortDate = (s) =>
  new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric" }).format(new Date(s));
const time = (s) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(s));
// Keep new replay inputs after the last fictional event; preserve wall-clock creation separately.
const replayTimestamp = (dates) =>
  new Date(Math.max(Date.now(), ...dates.map((s) => Date.parse(s) + 60000))).toISOString();
const icons = () => window.lucide.createIcons({ attrs: { "stroke-width": 1.65 } });
const storage = {
  read(k, fallback) {
    try {
      const v = JSON.parse(localStorage.getItem(k));
      return v && typeof v === "object" ? { ...fallback, ...v } : fallback;
    } catch {
      return fallback;
    }
  },
  write(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
      return true;
    } catch {
      toast("브라우저 저장 공간이 부족합니다. 현재 화면에서만 유지됩니다.");
      return false;
    }
  },
};
let toastTimer;
function toast(text) {
  $("#toast").textContent = text;
  $("#toast").classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("#toast").classList.remove("visible"), 3600);
}
function modal(title, html) {
  $("#modal").classList.remove("wide");
  $("#modal-title").textContent = title;
  $("#modal-body").innerHTML = html;
  $("#modal").showModal();
  icons();
}
function showDoc(id) {
  const d = docs[id];
  if (!d) return;
  const fs = D.local_files.filter((f) => d.local_file_ids.includes(f.id));
  modal(
    d.title,
    `<div class="document-meta">${esc(d.id)} / v${esc(d.version)} / ${esc(name(d.owner_id))}</div><p class="synthetic-note">11월 27일 PC 현재본 / 가상 업무 문서</p><div class="document-body">${esc(d.content)}</div><h3>PC 파일</h3><div class="file-links">${fs.map((f) => `<a class="file-link" href="files.html?file=${encodeURIComponent(f.id)}">${icon("folder-open")}<span>${esc(f.name)}<small>${esc(f.folder.replace("PC/정하늘/", ""))}</small></span>${icon("arrow-up-right")}</a>`).join("")}</div><a class="text-link" href="${window.officeApi.fileUrl(d.local_file_ids[0])}" download>문서 파일 저장</a>`,
  );
}
function showPerson(id) {
  const p = people[id];
  if (!p) return;
  const reports = D.people.filter((x) => x.reports_to_id === id);
  const ps = D.projects.filter((x) => x.stakeholder_ids.includes(id));
  modal(
    p.name,
    `${avatar(id, "large")}<p>${esc(p.department_name)} / ${esc(p.role)}</p><p class="muted">${esc(p.email)}</p>${p.reports_to_id ? `<p><strong>직속 상관</strong> <button class="inline-person" data-person="${p.reports_to_id}">${esc(name(p.reports_to_id))}</button></p>` : "<p>조직의 최상위 책임자 또는 외부 협업자</p>"}${reports.length ? `<p><strong>보고받는 구성원</strong> ${reports.map((x) => `<button class="inline-person" data-person="${x.id}">${esc(x.name)}</button>`).join(" ")}</p>` : ""}<h3>담당 역할</h3><p>${esc(p.job_to_be_done)}</p><p class="muted">${esc(p.decision_scope)}</p>${ps.length ? `<h3>참여 프로젝트</h3>${ps.map((x) => `<p><a class="text-link" href="index.html?project=${x.id}">${esc(x.short_name)}</a> / ${esc(x.assignments.find((a) => a.person_id === id)?.role)}</p>`).join("")}` : ""}`,
  );
}
function docChip(id) {
  return `<button class="doc-chip" data-doc="${esc(id)}">${icon("file-text")}<span>${esc(docs[id]?.title || id)}</span></button>`;
}
document.body.insertAdjacentHTML(
  "beforeend",
  '<dialog id="modal"><header><h2 id="modal-title"></h2><button type="button" aria-label="닫기" class="icon-button" id="modal-close">×</button></header><div id="modal-body"></div></dialog><div id="toast" role="status" aria-live="polite"></div>',
);
$("#modal-close").onclick = () => $("#modal").close();
$("#modal").addEventListener("click", (e) => {
  if (e.target === $("#modal")) $("#modal").close();
});
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-doc],[data-person]");
  if (b?.dataset.doc) showDoc(b.dataset.doc);
  else if (b?.dataset.person) showPerson(b.dataset.person);
});

const keywordMap = Object.fromEntries((D.keywords || []).map((k) => [k.id, k]));
function keywordText(r) {
  return (r.retrieval?.keyword_ids || []).flatMap((id) => keywordMap[id]?.aliases || []).join(" ");
}
