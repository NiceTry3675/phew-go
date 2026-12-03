"use strict";
const GKEY = "phew-office-gmail-skala-v3:" + window.officeApi.scenario;
let gs = storage.read(GKEY, {
  account: "haneul",
  read: [],
  stars: [],
  archived: [],
  trash: [],
  drafts: [],
  sent: [],
  compact: false,
});
for (const k of ["read", "stars", "archived", "trash", "drafts", "sent"]) if (!Array.isArray(gs[k])) gs[k] = [];
if (!people[gs.account]) gs.account = "haneul";
let folder = "inbox",
  query = "",
  opened = null,
  selected = new Set(),
  page = 0,
  currentDraft = null;
gs.accounts ??= {};
const accountFlags = ["read", "stars", "archived", "trash"];
const storeG = () => {
  gs.accounts[gs.account] = Object.fromEntries(accountFlags.map((k) => [k, [...gs[k]]]));
  return storage.write(GKEY, gs);
};
const mailLogo =
  '<svg class="g-logo" viewBox="0 0 32 24" aria-hidden="true" fill="none" stroke="#5f6368" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="28" height="20" rx="3"/><path d="M3.5 5l12.5 8.5L28.5 5"/></svg>';
function ownMail() {
  return [...D.emails, ...gs.sent].filter(
    (m) => m.sender_id === gs.account || m.to_ids.includes(gs.account) || m.cc_ids.includes(gs.account),
  );
}
function allThreads() {
  const map = new Map();
  for (const m of ownMail()) {
    if (!map.has(m.thread_id)) map.set(m.thread_id, []);
    map.get(m.thread_id).push(m);
  }
  return [...map]
    .map(([id, ms]) => ({
      id,
      ms: ms.sort((a, b) => a.sent_at.localeCompare(b.sent_at)),
      last: ms.slice().sort((a, b) => b.sent_at.localeCompare(a.sent_at))[0],
    }))
    .sort((a, b) => b.last.sent_at.localeCompare(a.last.sent_at));
}
function isUnread(t) {
  return !gs.read.includes(t.id) && t.ms.some((m) => m.unread === true) && t.last.sender_id !== gs.account;
}
function matching(t) {
  const inTrash = gs.trash.includes(t.id),
    archive = gs.archived.includes(t.id);
  if (folder === "trash" ? !inTrash : inTrash) return false;
  if (
    folder === "inbox" &&
    (archive || !t.ms.some((m) => m.to_ids.includes(gs.account) || m.cc_ids.includes(gs.account)))
  )
    return false;
  if (folder === "starred" && !gs.stars.includes(t.id)) return false;
  if (folder === "sent" && !t.ms.some((m) => m.sender_id === gs.account && m.delivery_state !== "synthetic_draft"))
    return false;
  if (folder === "drafts" && !t.ms.some((m) => m.delivery_state === "synthetic_draft")) return false;
  if (folder.startsWith("label:") && !t.ms.some((m) => m.project_ids.includes(folder.slice(6)))) return false;
  if (query) {
    let q = query.toLowerCase();
    if (q.includes("has:attachment")) {
      if (!t.ms.some((m) => m.attachment_ids?.length)) return false;
      q = q.replace("has:attachment", "").trim();
    }
    if (q.includes("is:starred")) {
      if (!gs.stars.includes(t.id)) return false;
      q = q.replace("is:starred", "").trim();
    }
    q = q.replace(/^from:/, "");
    const corpus = t.ms
      .map((m) =>
        [m.subject, m.body, keywordText(m), name(m.sender_id), people[m.sender_id]?.email, ...m.document_ids].join(" "),
      )
      .join(" ")
      .toLowerCase();
    if (
      !q
        .split(/\s+/)
        .filter(Boolean)
        .every((x) => corpus.includes(x))
    )
      return false;
  }
  return true;
}
function shell() {
  const a = people[gs.account];
  $("#app").innerHTML =
    `<header class="g-header"><div class="g-brand">${ib("menu", "기본 메뉴", "menu")}${mailLogo}<span>메일</span></div><form class="g-search" id="g-search">${ib("search", "메일 검색", "search-focus")}<input aria-label="메일 검색" placeholder="메일 검색" value="${esc(query)}" autocomplete="off">${ib("sliders-horizontal", "검색 옵션", "search-help")}</form><div class="g-header-tools"><span class="mock-badge">오프라인 시연</span>${ib("circle-help", "도움말", "help")}${ib("settings", "설정", "settings")}${ib("grid-3x3", "앱", "apps")}<button class="icon-button g-account" data-action="account" aria-label="${esc(a.name)} 가상 계정 전환">${avatar(gs.account)}</button></div></header><div class="g-shell"><aside class="g-sidebar"><button class="compose" data-action="compose">${icon("pencil")}<span>편지쓰기</span></button><nav class="g-nav" id="folders" aria-label="메일함"></nav><div class="g-label-title">라벨 ${ib("plus", "프로젝트 라벨 안내", "labels")}</div><nav class="g-nav" id="labels" aria-label="프로젝트 라벨"></nav><div class="g-sidebar-bottom">스칼라  /  가상 계정<br>${esc(a.name)}<br><a href="slack.html">Slack</a>  /  <a href="index.html">조직과 업무</a><a href="files.html">PC 파일</a></div></aside><main class="g-content" id="g-content"></main><aside class="g-right" aria-label="보조 도구">${ib("calendar-days", "프로젝트 일정", "calendar")}${ib("lightbulb", "주간 업무 메모", "notes")}${ib("circle-check", "담당 업무", "tasks")}${ib("contact-round", "연락처", "contacts")}<hr>${ib("plus", "자료실 열기", "apps")}</aside></div><div id="compose-host"></div>`;
  $("#g-search").onsubmit = (e) => {
    e.preventDefault();
    query = $("#g-search input").value;
    page = 0;
    opened = null;
    renderG();
  };
  $("#g-search input").addEventListener("input", (e) => {
    query = e.target.value;
    page = 0;
    opened = null;
    renderG();
  });
  renderG();
}
function renderG() {
  document.body.classList.toggle("compact", gs.compact);
  const threads = allThreads(),
    unread = threads.filter((t) => !gs.trash.includes(t.id) && !gs.archived.includes(t.id) && isUnread(t)).length;
  const nav = [
    ["inbox", "inbox", "받은편지함", unread],
    ["starred", "star", "별표편지함", ""],
    ["snoozed", "clock-3", "다시 알림", ""],
    ["sent", "send", "보낸편지함", ""],
    [
      "drafts",
      "file",
      "임시보관함",
      gs.drafts.filter((d) => d.account === gs.account).length +
        threads.filter((t) => t.ms.some((m) => m.sender_id === gs.account && m.delivery_state === "synthetic_draft"))
          .length || "",
    ],
    ["all", "mails", "전체보관함", ""],
    ["trash", "trash-2", "휴지통", ""],
  ];
  $("#folders").innerHTML = nav
    .map(
      ([id, i, label, count]) =>
        `<button data-folder="${id}" class="${folder === id ? "active" : ""}" ${folder === id ? 'aria-current="page"' : ""}>${icon(i)}<span>${label}</span><strong>${count}</strong></button>`,
    )
    .join("");
  $("#labels").innerHTML = D.projects
    .map(
      (p, i) =>
        `<button data-folder="label:${p.id}" class="${folder === "label:" + p.id ? "active" : ""}"><span class="g-label-dot" style="background:${["#7695cd", "#6c9a81", "#c6a270", "#9b82b6", "#c48b92", "#8c9db0"][i % 6]}"></span><span>${esc(p.short_name)}</span></button>`,
    )
    .join("");
  if (opened) {
    const t = threads.find((t) => t.id === opened);
    if (t) {
      renderThread(t);
      icons();
      return;
    }
    opened = null;
  }
  let list = folder === "snoozed" ? [] : threads.filter(matching),
    rows = list.slice(page * 30, (page + 1) * 30);
  if (!rows.length && page) {
    page = 0;
    rows = list.slice(0, 30);
  }
  const drafts = folder === "drafts" ? gs.drafts.filter((d) => d.account === gs.account) : [];
  $("#g-content").innerHTML =
    `<div class="g-toolbar"><input class="g-check" type="checkbox" aria-label="현재 목록 모두 선택" id="select-all" ${rows.length && rows.every((t) => selected.has(t.id)) ? "checked" : ""}>${ib("chevron-down", "선택 옵션", "selection")}${selected.size ? ib("archive", "선택 메일 보관", "archive") + ib("trash-2", "선택 메일 휴지통으로 이동", "trash") + ib("mail-open", "선택 메일 읽음 표시", "mark-read") : ib("rotate-cw", "새로고침", "refresh")}${ib("ellipsis-vertical", "더보기", "more")}<span class="push">${list.length + drafts.length ? page * 30 + 1 : 0}–${Math.min((page + 1) * 30, list.length) + drafts.length} / ${list.length + drafts.length}개</span>${ib("chevron-left", "이전 페이지", "prev", page === 0 ? "disabled" : "")}${ib("chevron-right", "다음 페이지", "next", (page + 1) * 30 >= list.length ? "disabled" : "")}</div>${!query && folder === "inbox" ? `<div class="g-tabs"><button class="g-tab active" data-category="primary">${icon("inbox")}기본</button><button class="g-tab" data-category="promotions">${icon("tag")}프로모션</button><button class="g-tab" data-category="social">${icon("users")}소셜</button></div>` : ""}<section class="g-list" aria-label="메일 목록">${drafts.map((d) => `<div class="g-row unread" data-draft="${d.id}" tabindex="0" role="button" aria-label="초안 ${esc(d.subject)}"><span></span>${icon("file")}<span class="g-sender" style="color:#b3261e">임시보관</span><div class="g-summary"><span class="subject">${esc(d.subject || "(제목 없음)")}</span><span class="snippet">— ${esc(d.body)}</span></div><span class="g-date">로컬 초안</span></div>`).join("")}${rows.map(rowG).join("") || (!drafts.length ? '<div class="empty">이 메일함에는 대화가 없습니다.</div>' : "")}<footer class="g-footer"><span>합성 이메일 ${D.emails.length}통  /  실제 송수신 없음</span><span>스칼라 시연 자료</span></footer></section>`;
  $("#select-all").onchange = (e) => {
    rows.forEach((t) => (e.target.checked ? selected.add(t.id) : selected.delete(t.id)));
    renderG();
  };
  icons();
}
function rowG(t) {
  const ms = t.ms,
    last = t.last,
    senders = [...new Set(ms.map((m) => (m.sender_id === gs.account ? "나" : name(m.sender_id))))].join(", "),
    attachments = [...new Set(ms.flatMap((m) => m.attachment_ids || []))].slice(0, 2),
    isDraft = last.delivery_state === "synthetic_draft";
  return `<div class="g-row ${isUnread(t) ? "unread" : ""} ${selected.has(t.id) ? "selected" : ""}" data-thread="${t.id}" role="button" tabindex="0" aria-label="${esc(senders + " " + ms[0].subject)}"><input class="g-check" type="checkbox" aria-label="${esc(ms[0].subject)} 선택" data-select="${t.id}" ${selected.has(t.id) ? "checked" : ""}><button class="icon-button ${gs.stars.includes(t.id) ? "starred" : ""}" data-star="${t.id}" aria-label="${esc(ms[0].subject)} 별표" aria-pressed="${gs.stars.includes(t.id)}">${icon("star")}</button><span class="g-sender">${esc(senders)} ${ms.length > 1 ? `<span class="muted">${ms.length}</span>` : ""}</span><div class="g-summary">${isDraft ? '<span class="g-small-label">초안</span>' : ""}${last.fixture_only ? '<span class="g-small-label fixture">예외 입력</span>' : ""}<span class="subject">${esc(ms[0].subject)}</span><span class="snippet">— ${esc(last.body.replaceAll("\n", " "))}</span></div><span class="g-date">${shortDate(last.sent_at)}</span>${attachments.length ? `<div class="g-row-attachments">${attachments.map(docChip).join("")}</div>` : ""}</div>`;
}
function renderThread(t) {
  $("#g-content").innerHTML =
    `<div class="g-toolbar">${ib("arrow-left", "받은편지함으로 돌아가기", "back")}<span style="width:8px"></span>${ib("archive", "이 대화 보관", "archive")}${ib("trash-2", "이 대화 휴지통으로 이동", "trash")}${ib("mail", "읽지 않음으로 표시", "unread")}${ib("ellipsis-vertical", "대화 정보", "thread-info")}<span class="push">${t.ms.length}개의 메일</span></div><article class="g-detail"><h1 class="g-subject">${esc(t.ms[0].subject)} <span class="g-small-label">받은편지함</span></h1>${t.ms
      .map(
        (m) =>
          `<section class="g-message"><div class="g-message-header">${avatar(m.sender_id)}<div><button class="sender" data-person="${m.sender_id}">${esc(name(m.sender_id))}</button><small>&lt;${esc(people[m.sender_id]?.email)}&gt;</small></div><span class="when">${shortDate(m.sent_at)} ${time(m.sent_at)}</span>${ib("reply", "이 메일에 답장", "reply", `data-mail="${m.id}"`)}</div><div class="g-to">받는사람: ${m.to_ids.map(name).map(esc).join(", ")}${m.cc_ids.length ? "  /  참조: " + m.cc_ids.map(name).map(esc).join(", ") : ""}  /  <span>${m.id}${m.delivery_state === "synthetic_draft" ? "  /  미발송 초안" : ""}${m.fixture_only ? "  /  예외 평가 입력" : ""}</span></div><div class="g-message-body">${esc(m.body)}</div><div class="g-attachments">${(m.attachment_ids || []).map((id) => `<button class="g-attachment" data-doc="${id}">${icon("file-text")}<span>${esc(docs[id].title)}<br><small class="muted">${id}.md</small></span></button>`).join("")}</div>${
            m.document_ids.length
              ? `<div class="g-attachments" style="margin-top:12px">${m.document_ids
                  .filter((id) => !(m.attachment_ids || []).includes(id))
                  .map(docChip)
                  .join("")}</div>`
              : ""
          }</section>`,
      )
      .join(
        "",
      )}<div class="g-detail-actions"><button class="g-outline" data-action="reply" data-mail="${t.last.id}">${icon("reply")}답장</button><button class="g-outline" data-action="forward" data-mail="${t.last.id}">${icon("forward")}전달</button></div></article>`;
}
function compose(draft = null, m = null, forward = false) {
  if (currentDraft) saveDraft();
  currentDraft = draft
    ? { ...draft }
    : {
        id: "GD-" + Date.now(),
        account: gs.account,
        to: m && !forward ? people[m.sender_id]?.email || "" : "",
        subject: m ? (forward ? "Fwd: " : "Re: ") + m.subject : "",
        body: forward ? `\n\n---------- 전달된 합성 메시지 ----------\n${m.subject}\n${m.body}` : "",
        replyThread: m && !forward ? m.thread_id : null,
      };
  $("#compose-host").innerHTML =
    `<section class="g-compose" role="dialog" aria-label="새 메일 작성"><header><span>새 메일</span>${ib("x", "초안 저장 후 닫기", "close-compose")}</header><label>받는사람<input id="compose-to" aria-label="받는사람" list="contacts-list" value="${esc(currentDraft.to)}"></label><datalist id="contacts-list">${D.people.map((p) => `<option value="${esc(p.email)}">${esc(p.name)}</option>`).join("")}</datalist><label><input id="compose-subject" aria-label="제목" placeholder="제목" value="${esc(currentDraft.subject)}"></label><textarea id="compose-body" aria-label="메일 본문">${esc(currentDraft.body)}</textarea><footer><button class="g-send" data-action="send-local">보내기</button><small>오프라인  /  이 브라우저에만 저장</small>${ib("trash-2", "이 초안 삭제", "discard-draft")}</footer></section>`;
  $$(".g-compose input,.g-compose textarea").forEach((el) => el.addEventListener("input", () => saveDraft()));
  icons();
  $("#compose-to").focus();
}
function saveDraft() {
  if (!currentDraft || !$("#compose-to")) return;
  currentDraft.to = $("#compose-to").value;
  currentDraft.subject = $("#compose-subject").value;
  currentDraft.body = $("#compose-body").value;
  gs.drafts = gs.drafts.filter((d) => d.id !== currentDraft.id);
  gs.drafts.push({ ...currentDraft });
  storeG();
}
function closeCompose() {
  saveDraft();
  currentDraft = null;
  $("#compose-host").innerHTML = "";
  renderG();
}
function mutateThreads(type) {
  const ids = opened ? [opened] : [...selected];
  if (!ids.length) return;
  for (const id of ids) {
    if (type === "archive" && !gs.archived.includes(id)) gs.archived.push(id);
    if (type === "trash" && !gs.trash.includes(id)) gs.trash.push(id);
    if (type === "mark-read" && !gs.read.includes(id)) gs.read.push(id);
  }
  selected.clear();
  opened = null;
  storeG();
  renderG();
  toast(
    type === "trash"
      ? "시연 휴지통으로 이동했습니다. 더보기에서 복원할 수 있습니다."
      : type === "archive"
        ? "보관했습니다. 전체보관함에서 확인할 수 있습니다."
        : "읽음으로 표시했습니다.",
  );
}
document.addEventListener("click", (e) => {
  if (e.target.closest("#modal")) return;
  const el = e.target.closest("button,[data-thread],[data-draft],[data-select]");
  if (!el) return;
  if (el.dataset.doc || el.dataset.person) return;
  if (el.dataset.star) {
    const id = el.dataset.star;
    gs.stars = gs.stars.includes(id) ? gs.stars.filter((x) => x !== id) : [...gs.stars, id];
    storeG();
    renderG();
    return;
  }
  if (el.dataset.select) {
    el.checked ? selected.add(el.dataset.select) : selected.delete(el.dataset.select);
    renderG();
    return;
  }
  if (el.dataset.folder) {
    folder = el.dataset.folder;
    opened = null;
    page = 0;
    selected.clear();
    renderG();
    return;
  }
  if (el.dataset.thread) {
    opened = el.dataset.thread;
    if (!gs.read.includes(opened)) gs.read.push(opened);
    storeG();
    renderG();
    return;
  }
  if (el.dataset.draft) {
    compose(gs.drafts.find((d) => d.id === el.dataset.draft));
    return;
  }
  if (el.dataset.category) {
    if (el.dataset.category !== "primary") {
      $$(".g-tab").forEach((t) => t.classList.toggle("active", t === el));
      $(".g-list").innerHTML = '<div class="empty">이 카테고리에는 시연 메일이 없습니다.</div>';
    } else renderG();
    return;
  }
  const action = el.dataset.action;
  if (["archive", "trash", "mark-read"].includes(action)) {
    mutateThreads(action);
    return;
  }
  if (action === "menu") document.body.classList.toggle("nav-collapsed");
  if (action === "back") {
    opened = null;
    renderG();
  }
  if (action === "search-focus") $("#g-search input").focus();
  if (action === "refresh") {
    renderG();
    toast("로컬 시연 자료를 다시 표시했습니다.");
  }
  if (action === "next" || action === "prev") {
    page += action === "next" ? 1 : -1;
    renderG();
  }
  if (action === "compose") compose();
  if (action === "close-compose") closeCompose();
  if (action === "discard-draft") {
    gs.drafts = gs.drafts.filter((d) => d.id !== currentDraft?.id);
    currentDraft = null;
    $("#compose-host").innerHTML = "";
    storeG();
    renderG();
    toast("로컬 초안을 삭제했습니다.");
  }
  if (action === "reply" || action === "forward") {
    compose(
      null,
      [...D.emails, ...gs.sent].find((m) => m.id === el.dataset.mail),
      action === "forward",
    );
  }
  if (action === "unread") {
    gs.read = gs.read.filter((x) => x !== opened);
    opened = null;
    storeG();
    renderG();
  }
  if (action === "send-local") {
    saveDraft();
    const ids = currentDraft.to
      .split(/[,;]/)
      .map((x) => x.trim())
      .filter(Boolean)
      .map((addr) => Object.values(people).find((p) => p.email === addr)?.id);
    if (!ids.length || ids.some((x) => !x)) {
      toast("받는사람에서 가상 주소록의 .example 주소를 선택해 주세요.");
      return;
    }
    if (!currentDraft.subject.trim() || !currentDraft.body.trim()) {
      toast("제목과 본문을 입력해 주세요.");
      return;
    }
    const id = "LOCAL-" + Date.now();
    gs.sent.push({
      id,
      thread_id: currentDraft.replyThread || id,
      sender_id: gs.account,
      to_ids: ids,
      cc_ids: [],
      project_ids: [],
      subject: currentDraft.subject,
      body: currentDraft.body,
      sent_at: replayTimestamp([...D.emails, ...gs.sent].map((m) => m.sent_at)),
      created_at: new Date().toISOString(),
      time_basis: "합성 시연의 마지막 사건 이후; 실제 발송 시각 아님",
      document_ids: [],
      attachment_ids: [],
      phase: "local",
      synthetic: true,
      external_effect: false,
      delivery_state: "local_simulated",
    });
    gs.drafts = gs.drafts.filter((d) => d.id !== currentDraft.id);
    currentDraft = null;
    $("#compose-host").innerHTML = "";
    storeG();
    renderG();
    toast("시연 보낸편지함에 저장했습니다. 실제 이메일은 발송되지 않습니다.");
  }
  if (action === "account")
    modal(
      "가상 계정 선택",
      `<p class="synthetic-note">로그인 없이 시연 인물의 메일을 전환합니다.</p><div class="g-account-list">${D.people.map((p) => `<button data-account="${p.id}">${avatar(p.id)}<span>${esc(p.name)}<small>${esc(p.email)}</small></span></button>`).join("")}</div>`,
    );
  if (action === "settings")
    modal(
      "빠른 설정",
      `<h3>표시 밀도</h3><div class="g-settings"><button data-density="default">기본</button><button data-density="compact">촘촘하게</button></div><p class="synthetic-note">기본 데스크톱 레이아웃을 참고한 오프라인 목업입니다.</p>`,
    );
  if (action === "apps")
    modal(
      "시연 앱",
      `<div class="g-settings"><a class="g-outline" role="button" href="slack.html">Slack</a><a class="g-outline" role="button" href="index.html">조직과 업무</a><a class="g-outline" role="button" href="portal.html">업무포털</a></div>`,
    );
  if (action === "search-help")
    modal(
      "메일 검색",
      "<p>제목 / 본문 / 보낸사람 / 문서 ID로 찾을 수 있습니다.</p><p><code>from:김유나</code>  /  <code>has:attachment</code>  /  <code>is:starred</code></p>",
    );
  if (action === "help")
    modal(
      "오프라인 메일 목업",
      `<p>${D.emails.length}통의 합성 이메일을 가상 계정별로 확인합니다. 별표 / 읽음 / 보관 / 초안은 이 브라우저에 저장됩니다.</p><p>메일 검색과 첨부 문서 열기, 가상 주소록으로 로컬 답장을 시연할 수 있습니다. 실제 Google 계정 연결과 외부 발송은 없습니다.</p>`,
    );
  if (action === "calendar")
    modal(
      "프로젝트 마감",
      D.projects
        .map(
          (p) =>
            `<p><strong>${esc(p.short_name)}</strong>  /  ${p.target_date}<br><span class="muted">PM ${esc(name(p.pm_id))}  /  실무 리드 ${esc(name(p.lead_id))}</span></p>`,
        )
        .join(""),
    );
  if (action === "notes") showDoc("DOC-PM01");
  if (action === "tasks")
    modal(
      "담당 업무",
      D.tasks
        .filter((t) => t.owner_id === gs.account)
        .map(
          (t) =>
            `<p><strong>${esc(t.title)}</strong><br>${t.start_date}~${t.end_date}  /  ${t.effort_hours}h  /  ${t.id}</p>`,
        )
        .join("") || "<p>등록된 세부 업무가 없습니다.</p>",
    );
  if (action === "contacts")
    modal(
      "업무 연락처",
      D.people
        .map((p) => `<p><button class="g-outline" data-person="${p.id}">${esc(p.name)}</button> ${esc(p.role)}</p>`)
        .join(""),
    );
  if (action === "labels")
    modal(
      "프로젝트 라벨",
      "<p>메일에 연결된 6개 프로젝트가 라벨로 제공됩니다. 프로젝트 이름을 선택하면 관련 대화만 표시됩니다.</p>",
    );
  if (action === "thread-info") {
    const t = allThreads().find((t) => t.id === opened);
    modal(
      "대화 정보",
      `<p>대화 ID: ${esc(t.id)}</p><p>원문: ${t.ms.map((m) => `<a class="text-link" href="emails/${m.id}.eml" download>${esc(m.id)}.eml</a>`).join("  /  ")}</p><p class="synthetic-note">합성 기록  /  실제 메일 서비스와 무관</p>`,
    );
  }
  if (action === "more" || action === "selection")
    modal(
      "메일 관리",
      `<p>현재 선택 ${selected.size}개</p><button class="g-outline" data-restore="true">휴지통의 시연 메일 복원</button>`,
    );
});
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-account],[data-density],[data-restore]");
  if (!el) return;
  if (el.dataset.account) {
    if (currentDraft) closeCompose();
    storeG();
    gs.account = el.dataset.account;
    for (const k of accountFlags) gs[k] = [...(gs.accounts[gs.account]?.[k] || [])];
    opened = null;
    folder = "inbox";
    query = "";
    page = 0;
    selected.clear();
    storeG();
    $("#modal").close();
    shell();
  }
  if (el.dataset.density) {
    gs.compact = el.dataset.density === "compact";
    storeG();
    $("#modal").close();
    renderG();
  }
  if (el.dataset.restore) {
    gs.trash = [];
    storeG();
    $("#modal").close();
    renderG();
    toast("시연 휴지통의 메일을 복원했습니다.");
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.matches("[data-thread],[data-draft]")) e.target.click();
  if (e.key === "Escape" && currentDraft) closeCompose();
});
shell();
const mailParam = new URLSearchParams(location.search).get("mail");
if (mailParam) {
  const m = D.emails.find((m) => m.id === mailParam);
  if (m) {
    gs.account = m.to_ids.includes("haneul") ? "haneul" : m.to_ids[0];
    storeG();
    shell();
    opened = m.thread_id;
    renderG();
  }
}
