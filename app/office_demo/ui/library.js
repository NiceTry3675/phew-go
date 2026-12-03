"use strict";
let libView = "org";
$(".l-subtitle").textContent =
  `${D.departments.length}개 부서 / 내부 ${D.people.filter((p) => !p.department_id.startsWith("EXT")).length}명과 외부 협업 ${D.people.filter((p) => p.department_id.startsWith("EXT")).length}명 / ${D.projects.length}개 프로젝트`;
const leaders = ["yejun", "soyoung", "jungwoo"];
function personButton(id, label) {
  return `<button class="person-row" data-person="${id}">${avatar(id)}<span><strong>${esc(name(id))}</strong><small>${esc(label || people[id].role)}</small></span></button>`;
}
function departmentCard(d) {
  const members = D.people
    .filter((p) => p.department_id === d.id)
    .sort((a, b) => (a.id === d.lead_person_id ? -1 : b.id === d.lead_person_id ? 1 : 0));
  return `<details class="dept-card" ${d.id === "D01" ? "open" : ""}><summary><div><div><h2>${esc(d.name)}</h2><small>팀장 ${esc(name(d.lead_person_id))} / ${members.length}명</small></div></div>${icon("chevron-down")}</summary><div class="dept-members">${members.map((p) => personButton(p.id, p.id === d.lead_person_id ? "팀장" : p.role)).join("")}</div></details>`;
}
function renderLibrary() {
  const target = $("#l-content");
  $$("[data-view]").forEach((b) => b.classList.toggle("active", b.dataset.view === libView));
  if (libView === "org")
    target.innerHTML = `<div class="org-ceo">${personButton("dojin", "대표")}</div><div class="org-branches">${leaders
      .map(
        (id) =>
          `<section class="org-branch"><div class="org-director">${personButton(id)}</div><div class="branch-departments">${D.departments
            .filter((d) => d.parent_leader_id === id)
            .map(departmentCard)
            .join("")}</div></section>`,
      )
      .join(
        "",
      )}</div><p class="l-section-note org-note">연결선은 직속 보고 관계입니다. 팀을 펼치면 구성원이 보입니다.</p><section class="org-external"><h2>외부 협업 창구</h2><div class="external-grid">${D.people
      .filter((p) => p.department_id.startsWith("EXT"))
      .map((p) => personButton(p.id, p.organization))
      .join("")}</div></section>`;
  if (libView === "network")
    target.innerHTML = `<div class="network-lead"><span>딜리버리 책임자</span><button data-person="yejun">송예준</button>${icon("chevron-right")}<span>PMO 팀장</span><button data-person="sunghun">박성훈</button></div><div class="pm-lanes">${[
      "haneul",
      "hyejin",
      "junho",
    ]
      .map(
        (id) =>
          `<section class="pm-lane"><header>${personButton(id, "프로젝트 매니저")}</header>${D.projects
            .filter((p) => p.pm_id === id)
            .map(
              (p) =>
                `<article class="network-project"><button data-project="${p.id}"><span class="size-badge">${p.size}</span><strong>${esc(p.short_name)}</strong>${icon("arrow-up-right")}</button><div><span>실무 리드</span><button data-person="${p.lead_id}">${esc(name(p.lead_id))}</button></div><div><span>업무 책임</span><button data-person="${p.sponsor_id}">${esc(name(p.sponsor_id))}</button></div><p>${p.department_ids
                  .map((id) => D.departments.find((d) => d.id === id)?.short_name)
                  .map(esc)
                  .join(" / ")}</p></article>`,
            )
            .join("")}</section>`,
      )
      .join(
        "",
      )}</div><div class="program-banner"><span class="l-kicker">함께 쓰는 기준과 결과</span><div class="dependency-list">${(D.project_dependencies || []).map((x) => `<div><button data-project="${x.from_project_id}">${esc(projects[x.from_project_id].short_name)}</button>${icon("arrow-right")}<button data-project="${x.to_project_id}">${esc(projects[x.to_project_id].short_name)}</button><span>${esc(x.reason)}</span><button data-doc="${x.document_id}" aria-label="${esc(x.reason)} 문서">${icon("file-text")}</button></div>`).join("")}</div></div>`;
  if (libView === "projects")
    target.innerHTML = `<div class="program-banner"><span class="l-kicker">PROGRAM / 10.19 – 12.18</span><div class="program-title"><h2>전사 업무 플랫폼 개선</h2><button data-doc="DOC-PM03">프로그램 개요 ${icon("arrow-up-right")}</button></div><p>이정우 책임 / 최혜진 조율</p><div class="program-children">${D.programs[0].project_ids.map((id) => `<button data-project="${id}">${icon("corner-down-right")}${esc(projects[id].short_name)}</button>`).join("")}</div></div><div class="project-grid">${D.projects
      .map((p) => {
        const ts = D.tasks.filter((t) => t.project_id === p.id),
          done = ts.filter((t) => t.status_at_baseline === "완료").length;
        return `<button class="project-card" data-project="${p.id}"><span class="project-code">${esc(p.id)} / ${p.size} 프로젝트</span><h2>${esc(p.short_name)}</h2><p>${esc(p.goal)}</p><div class="project-progress"><span style="width:${(done / ts.length) * 100}%"></span></div><footer><span>PM ${esc(name(p.pm_id))} / ${done} of ${ts.length} 완료</span><span>${p.target_date.slice(5).replace("-", ".")} 마감</span></footer></button>`;
      })
      .join("")}</div>`;
  if (libView === "documents") {
    target.innerHTML = `<label class="doc-filter">${icon("search")}<input aria-label="문서 검색" placeholder="문서 제목, 담당자, 내용 검색"></label><div class="doc-list" id="doc-list"></div>`;
    const show = (q) => {
      $("#doc-list").innerHTML =
        D.documents
          .filter((d) =>
            (d.title + d.content + keywordText(d) + name(d.owner_id) + d.id).toLowerCase().includes(q.toLowerCase()),
          )
          .map((d) => docChip(d.id))
          .join("") || "<p>일치하는 문서가 없습니다.</p>";
      icons();
    };
    show("");
    $(".doc-filter input").oninput = (e) => show(e.target.value);
  }
  icons();
}
function showProject(id) {
  const p = projects[id];
  if (!p) return;
  const ts = D.tasks.filter((t) => t.project_id === id);
  modal(
    p.full_name,
    `<p class="project-modal-goal">${esc(p.goal)}</p><div class="project-meta"><span>${p.size} 프로젝트</span><span>${p.start_date} → ${p.target_date}</span><span>${p.department_ids.length}개 부서 협업</span>${p.program_id ? '<button data-doc="DOC-PM03">상위 프로그램</button>' : ""}</div><h3>담당과 역할</h3><div class="role-grid">${p.assignments.map((a) => `<details class="role-card"><summary>${avatar(a.person_id)}<span><strong>${esc(name(a.person_id))}</strong><small>${esc(a.role)}</small></span>${icon("chevron-down")}</summary><div><p>${esc(a.responsibility)}</p><p class="muted">실행 ${a.owns_task_ids.join(", ") || "없음"}<br>검토 ${a.reviews_task_ids.join(", ") || "없음"}</p><button class="inline-person" data-person="${a.person_id}">소속과 보고 관계</button></div></details>`).join("")}</div><h3>세부 업무 <span class="muted">${ts.length}개</span></h3><p class="l-section-note">업무를 선택하면 완료 조건과 결과 파일을 볼 수 있습니다.</p><div class="task-table-wrap"><table class="library-table"><thead><tr><th>업무</th><th>실행 담당</th><th>검토 담당</th><th>마감</th><th>상태</th><th>선행 업무</th></tr></thead><tbody>${ts.map((t) => `<tr><td><button class="task-link" data-task="${t.id}"><small>${t.id}</small><strong>${esc(t.title)}</strong></button></td><td><button class="inline-person" data-person="${t.owner_id}">${esc(name(t.owner_id))}</button></td><td><button class="inline-person" data-person="${t.reviewer_id}">${esc(name(t.reviewer_id))}</button></td><td>${t.end_date.slice(5).replace("-", ".")}</td><td><span class="task-state ${t.status_at_baseline === "완료" ? "done" : ""}">${esc(t.status_at_baseline)}</span></td><td>${esc(t.dependency_ids.join(", ") || "없음")}</td></tr>`).join("")}</tbody></table></div>`,
  );
  $("#modal").classList.add("wide");
}
function showTask(id) {
  const t = D.tasks.find((x) => x.id === id);
  if (!t) return;
  modal(
    t.title,
    `<p class="muted">${t.id} / ${esc(projects[t.project_id].short_name)}</p><div class="project-meta"><span>${esc(t.status_at_baseline)}</span><span>${t.end_date} 마감</span><span>예상 ${t.effort_hours}시간</span></div><p>실행 <button class="inline-person" data-person="${t.owner_id}">${esc(name(t.owner_id))}</button>　검토 <button class="inline-person" data-person="${t.reviewer_id}">${esc(name(t.reviewer_id))}</button></p><h3>완료 조건</h3><p>${esc(t.acceptance)}</p><h3>선행 업무</h3>${
      t.dependency_ids.length
        ? t.dependency_ids
            .map((id) => {
              const x = D.tasks.find((z) => z.id === id);
              return `<p><button class="task-link" data-task="${id}">${esc(id + " / " + x.title)}</button></p>`;
            })
            .join("")
        : '<p class="muted">선행 업무 없이 시작할 수 있습니다.</p>'
    }<h3>결과와 근거</h3><div class="doc-list">${t.document_ids.map(docChip).join("")}</div><p><button class="inline-person" data-project="${t.project_id}">프로젝트로 돌아가기</button></p>`,
  );
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-view],[data-project],[data-task]");
  if (el?.dataset.view) {
    libView = el.dataset.view;
    renderLibrary();
  }
  if (el?.dataset.project) showProject(el.dataset.project);
  if (el?.dataset.task) showTask(el.dataset.task);
});
renderLibrary();
const projectParam = new URLSearchParams(location.search).get("project");
if (projectParam) {
  libView = "projects";
  renderLibrary();
  showProject(projectParam);
}
