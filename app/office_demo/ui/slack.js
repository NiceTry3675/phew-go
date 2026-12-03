"use strict";
const SKEY = "phew-office-slack-skala-v3:" + window.officeApi.scenario;
let ss = storage.read(SKEY, { channel: "pm-work", local: [], saved: [], reactions: {}, drafts: {} });
if (!Array.isArray(ss.local)) ss.local = [];
if (!Array.isArray(ss.saved)) ss.saved = [];
if (!D.slack_channels.some((c) => c.id === ss.channel)) ss.channel = "pm-work";
let thread = null,
  view = "messages",
  search = "",
  historyChannels = [],
  highlight = null;
const saveS = () => storage.write(SKEY, ss);
const channels = Object.fromEntries(D.slack_channels.map((c) => [c.id, c]));
const allMessages = () => [...D.slack_messages, ...ss.local];
const channel = () => channels[ss.channel];
const textS = (x) =>
  esc(x)
    .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
    .replace(/_([^_\n]+)_/g, "<em>$1</em>")
    .replace(/~([^~\n]+)~/g, "<del>$1</del>")
    .replace(/`([^`\n]+)`/g, "<code>$1</code>")
    .replace(/@([가-힣]{2,4})/g, "<mark>@$1</mark>");
function slackShell() {
  $("#app").innerHTML =
    `<header class="s-top"><div class="s-history">${ib("arrow-left", "이전 채널", "back")}${ib("arrow-right", "채널 목록", "channel-list")}${ib("clock-3", "최근 채널", "history")}</div><form class="s-search" id="s-search">${icon("search")}<input aria-label="스칼라 검색" placeholder="스칼라 검색" autocomplete="off"></form><div class="s-top-tools"><span class="mock-badge">오프라인 시연</span>${ib("circle-help", "도움말", "help")}</div></header><div class="s-shell"><nav class="s-rail" aria-label="Slack 탐색"><button class="s-workspace" data-action="workspace" aria-label="스칼라 워크스페이스">S</button>${[
      ["home", "house", "홈"],
      ["dms", "messages-square", "DM"],
      ["activity", "bell", "활동"],
      ["files", "files", "파일"],
      ["saved", "bookmark", "나중에"],
      ["more", "ellipsis", "더 보기"],
    ]
      .map(
        ([a, i, l]) =>
          `<button class="s-rail-item ${a === "home" ? "active" : ""}" data-action="${a}"><span>${icon(i)}</span><span>${l}</span></button>`,
      )
      .join(
        "",
      )}<div class="s-rail-bottom">${ib("plus", "새 메시지", "new-message")}<button class="icon-button" aria-label="정하늘 프로필" data-person="haneul">${avatar("haneul")}</button></div></nav><aside class="s-sidebar"><div class="s-workspace-name"><button data-action="workspace">스칼라 ${icon("chevron-down")}</button>${ib("square-pen", "새 메시지", "new-message")}</div><div class="s-side-scroll"><button class="s-side-item" data-action="threads">${icon("messages-square")}<span>스레드</span></button><button class="s-side-item" data-action="drafts">${icon("file-pen-line")}<span>초안 및 전송됨</span></button><button class="s-side-item" data-action="people">${icon("users-round")}<span>디렉터리</span></button><div class="s-side-section"><button data-action="toggle-channels">${icon("chevron-down")}채널</button>${ib("plus", "채널 찾기", "channel-list")}</div><nav id="s-channels" class="s-channel-list" aria-label="채널"></nav><div class="s-side-section"><span>다이렉트 메시지</span>${ib("plus", "새 다이렉트 메시지", "dms")}</div><nav id="s-dms" aria-label="다이렉트 메시지"></nav></div><div class="s-side-bottom"><a href="gmail.html">메일</a><a href="index.html">조직과 업무</a><a href="files.html">PC 파일</a><a href="portal.html">업무포털</a></div></aside><main class="s-main" id="s-main"></main></div>`;
  $("#s-search").onsubmit = (e) => {
    e.preventDefault();
    search = $("#s-search input").value.trim();
    thread = null;
    view = search ? "search" : "messages";
    renderS();
  };
  $("#s-search input").addEventListener("input", (e) => {
    if (!e.target.value) {
      search = "";
      view = "messages";
      renderS();
    }
  });
  renderS();
}
function renderS() {
  $("#s-channels").innerHTML = D.slack_channels
    .filter((c) => c.kind !== "dm")
    .map(
      (c) =>
        `<button class="s-side-item ${ss.channel === c.id ? "active" : ""} ${c.id === "pm-work" ? "unread" : ""}" data-channel="${c.id}" ${ss.channel === c.id ? 'aria-current="page"' : ""}>${icon("hash")}<span>${esc(c.name)}</span>${c.id === "pm-work" && ss.channel !== c.id ? '<span class="s-unread-dot">1</span>' : ""}</button>`,
    )
    .join("");
  $("#s-dms").innerHTML = D.slack_channels
    .filter((c) => c.kind === "dm")
    .map(
      (c) =>
        `<button class="s-side-item ${ss.channel === c.id ? "active" : ""}" data-channel="${c.id}"><span class="s-dm-dot">●</span><span>${esc(c.name)}</span></button>`,
    )
    .join("");
  const c = channel(),
    chDocs = [
      ...new Set(
        allMessages()
          .filter((m) => m.channel_id === c.id)
          .flatMap((m) => m.document_ids),
      ),
    ];
  $("#s-main").innerHTML =
    `<section class="s-conversation"><header class="s-channel-header"><button class="icon-button s-mobile-menu" data-action="mobile-menu" aria-label="채널 메뉴">${icon("menu")}</button><button class="s-channel-title" data-action="channel-info">${icon(c.kind === "dm" ? "circle-user" : "hash")}<span>${esc(c.name)}</span>${icon("chevron-down")}</button><div class="s-channel-tools"><button data-action="members" aria-label="채널 멤버 ${c.member_ids.length}명">${icon("users-round")}${c.member_ids.length}</button><button disabled title="오프라인 시연에서 음성 통화는 제공하지 않습니다." class="optional">${icon("headphones")}허들 ${icon("chevron-down")}</button>${ib("ellipsis-vertical", "채널 설정", "channel-info")}</div></header><nav class="s-tabs" aria-label="채널 콘텐츠"><button class="${view === "messages" ? "active" : ""}" data-view="messages">${icon("message-square")}메시지</button><button class="${view === "files" ? "active" : ""}" data-view="files">${icon("folder-closed")}파일</button><button class="${view === "pins" ? "active" : ""}" data-view="pins">${icon("pin")}핀</button><button data-action="channel-info" aria-label="채널 정보 추가">${icon("plus")}</button></nav><div class="s-message-scroll" id="s-scroll">${view === "messages" ? renderMessages(c) : view === "files" ? renderFiles(chDocs) : view === "pins" ? renderPins(c) : renderCollection(view)}</div>${view === "messages" ? composer(false) : ""}</section>${thread ? renderThreadS() : ""}`;
  bindComposers();
  icons();
  if (highlight) {
    document.querySelector(`[data-message-id="${highlight}"]`)?.scrollIntoView({ block: "center" });
    highlight = null;
  }
}
function renderMessages(c) {
  let roots = allMessages()
      .filter((m) => m.channel_id === c.id && !m.thread_root_id)
      .sort((a, b) => a.at.localeCompare(b.at)),
    date = "";
  return (
    `<div class="s-channel-intro"><h1>${c.kind === "dm" ? "" : "# "}${esc(c.name)}</h1><p>${esc(c.topic)}</p></div>` +
    roots
      .map((m) => {
        const line =
          m.at.slice(0, 10) !== date ? `<div class="s-date-divider"><span>${shortDate(m.at)}</span></div>` : "";
        date = m.at.slice(0, 10);
        return line + messageS(m);
      })
      .join("")
  );
}
function messageS(m, inThread = false) {
  const replies = allMessages().filter((x) => x.thread_root_id === m.id),
    reaction = ss.reactions[m.id] || [],
    seedReaction = ["SL-Q02-1", "SL-W001"].includes(m.id) ? ["확인"] : [];
  return `<article class="s-message" data-message-id="${m.id}">${avatar(m.sender_id)}<div class="s-message-content"><div class="s-message-byline"><button data-person="${m.sender_id}">${esc(name(m.sender_id))}</button><time datetime="${m.at}">${time(m.at)}</time>${m.fixture_only ? '<span class="s-app-tag">조건 변경 / 예외 입력</span>' : ""}${m.id.startsWith("LOCAL") ? '<span class="s-app-tag">로컬 시연</span>' : ""}</div><div class="s-message-text">${textS(m.text)}</div>${
    m.document_ids.length
      ? `<div class="s-docs">${m.document_ids
          .slice(0, inThread ? 2 : 2)
          .map(docChip)
          .join(
            "",
          )}${m.document_ids.length > 2 ? `<button class="s-replies" data-more-docs="${m.id}">파일 ${m.document_ids.length - 2}개 더 보기</button>` : ""}</div>`
      : ""
  }${reaction.length || seedReaction.length ? `<div class="s-reactions">${[...new Set([...seedReaction, ...reaction])].map((r) => `<button class="s-reaction ${reaction.includes(r) ? "active" : ""}" data-reaction="${r}" data-message="${m.id}" aria-label="${r} 반응" aria-pressed="${reaction.includes(r)}">${r === "확인" ? "✓" : r === "좋아요" ? "👍" : "👀"} ${seedReaction.includes(r) ? 2 + Number(reaction.includes(r)) : 1}</button>`).join("")}</div>` : ""}${
    replies.length && !inThread
      ? `<button class="s-replies" data-thread="${m.id}">${[...new Set(replies.map((x) => x.sender_id))]
          .slice(0, 3)
          .map((id) => avatar(id))
          .join("")}<span>${replies.length}개의 댓글</span><small>최근 댓글 ${time(replies.at(-1).at)}</small></button>`
      : ""
  }</div>${!inThread ? `<div class="s-message-tools">${ib("smile-plus", "반응 추가", "react", `data-message="${m.id}"`)}${ib("message-square", "스레드에서 답장", "reply", `data-message="${m.id}"`)}${ib("bookmark", ss.saved.includes(m.id) ? "저장 취소" : "나중에 저장", "save", `data-message="${m.id}"`)}${ib("ellipsis-vertical", "메시지 정보", "message-info", `data-message="${m.id}"`)}</div>` : ""}</article>`;
}
function composer(isThread) {
  const id = isThread ? "thread" : "channel",
    key = isThread ? "thread:" + thread : ss.channel;
  return `<div class="s-composer-wrap"><form class="s-composer" data-composer="${id}"><div class="s-format">${[
    ["bold", "굵게", "**"],
    ["italic", "기울임", "_"],
    ["strikethrough", "취소선", "~"],
    ["link", "링크", "link"],
    ["list", "목록", "- "],
    ["list-ordered", "번호 목록", "1. "],
    ["code", "코드", "`"],
  ]
    .map(
      ([i, l, t]) =>
        `<button type="button" class="icon-button" data-format="${esc(t)}" data-target="${id}" title="${l}" aria-label="${l}">${icon(i)}</button>`,
    )
    .join(
      "",
    )}</div><textarea aria-label="${isThread ? "스레드 답장" : "#" + channel().name + "에 메시지 보내기"}" id="s-input-${id}" placeholder="${isThread ? "답장..." : channel().kind === "dm" ? channel().name + "님에게 메시지 보내기" : "#" + channel().name + "에 메시지 보내기"}" rows="2">${esc(ss.drafts[key] || "")}</textarea><footer>${ib("plus", "채널 자료 첨부", "attach", `data-target="${id}"`)}${ib("smile", "이모지 삽입", "emoji", `data-target="${id}"`)}${ib("at-sign", "멤버 멘션", "mention", `data-target="${id}"`)}<button class="s-send" type="submit" aria-label="${isThread ? "답장" : "메시지"} 로컬 전송">${icon("send-horizontal")}</button></footer></form><div class="s-composer-caption">Enter로 전송  /  오프라인 로컬 시연</div></div>`;
}
function renderThreadS() {
  const root = allMessages().find((m) => m.id === thread);
  if (!root) {
    thread = null;
    return "";
  }
  const replies = allMessages()
    .filter((m) => m.thread_root_id === thread)
    .sort((a, b) => a.at.localeCompare(b.at));
  return `<aside class="s-thread" aria-label="스레드"><header><strong>스레드</strong>${ib("x", "스레드 닫기", "close-thread")}</header><div class="s-thread-scroll">${messageS(root, true)}<div class="s-thread-separator">${replies.length}개의 댓글</div>${replies.map((m) => messageS(m, true)).join("")}</div>${composer(true)}</aside>`;
}
function renderFiles(ids) {
  return ids.length
    ? `<div class="s-file-grid">${ids.map(docChip).join("")}</div>`
    : '<div class="empty">이 채널에 공유된 파일이 없습니다.</div>';
}
function renderPins(c) {
  const ids = c.project_id
    ? D.documents
        .filter((d) => d.project_ids.includes(c.project_id))
        .slice(0, 3)
        .map((d) => d.id)
    : ["DOC-PM01", "DOC-PM02", "DOC-PM04"];
  return `<div class="s-channel-intro"><h1>고정된 자료</h1><p>업무 범위와 판단 기준을 먼저 확인하세요.</p></div>${renderFiles(ids)}`;
}
function renderCollection(v) {
  let ms = [];
  let title = "";
  if (v === "search") {
    title = `“${search}” 검색 결과`;
    const q = search.toLowerCase();
    ms = allMessages().filter((m) =>
      (
        m.text +
        " " +
        keywordText(m) +
        " " +
        name(m.sender_id) +
        " " +
        channels[m.channel_id]?.name +
        " " +
        m.document_ids.join(" ")
      )
        .toLowerCase()
        .includes(q),
    );
  }
  if (v === "saved") {
    title = "나중에";
    ms = allMessages().filter((m) => ss.saved.includes(m.id));
  }
  if (v === "threads") {
    title = "스레드";
    const roots = new Set(
      allMessages()
        .map((m) => m.thread_root_id)
        .filter(Boolean),
    );
    ms = allMessages().filter((m) => roots.has(m.id));
  }
  if (v === "activity") {
    title = "활동";
    ms = allMessages().filter((m) => m.text.includes("@정하늘"));
  }
  return `<div class="s-search-results"><h2>${esc(title)} <span class="muted">${ms.length}</span></h2>${ms.map((m) => `<button class="s-result" data-result="${m.id}"><strong>${esc(name(m.sender_id))} <small>  /  # ${esc(channels[m.channel_id]?.name)}  /  ${shortDate(m.at)} ${time(m.at)}</small></strong><p>${esc(m.text.slice(0, 300))}</p></button>`).join("") || '<div class="empty">표시할 메시지가 없습니다.</div>'}</div>`;
}
function bindComposers() {
  for (const form of $$("[data-composer]")) {
    const isThread = form.dataset.composer === "thread",
      input = form.querySelector("textarea"),
      key = isThread ? "thread:" + thread : ss.channel;
    input.addEventListener("input", () => {
      ss.drafts[key] = input.value;
      saveS();
    });
    form.onsubmit = (e) => {
      e.preventDefault();
      post(isThread, input);
    };
    input.onkeydown = (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        post(isThread, input);
      }
    };
  }
}
function post(isThread, input) {
  const text = input.value.trim();
  if (!text) {
    toast("메시지를 입력해 주세요.");
    return;
  }
  if (text.length > 10000) {
    toast("시연 메시지는 10,000자 이내로 입력해 주세요.");
    return;
  }
  const root = isThread ? thread : null,
    id = "LOCAL-S-" + Date.now();
  ss.local.push({
    id,
    channel_id: ss.channel,
    sender_id: "haneul",
    at: replayTimestamp(allMessages().map((m) => m.at)),
    created_at: new Date().toISOString(),
    time_basis: "합성 시연의 마지막 사건 이후; 실제 게시 시각 아님",
    text,
    thread_root_id: root,
    document_ids: [],
    synthetic: true,
    external_effect: false,
    provenance: "브라우저 로컬 시연 입력",
  });
  delete ss.drafts[isThread ? "thread:" + thread : ss.channel];
  saveS();
  renderS();
  if (isThread) {
    const sc = $(".s-thread-scroll");
    if (sc) sc.scrollTop = sc.scrollHeight;
  } else $("#s-scroll").scrollTop = $("#s-scroll").scrollHeight;
  toast("로컬 시연 메시지로 저장했습니다. 실제 Slack에는 게시되지 않습니다.");
}
function openChannel(id) {
  if (!channels[id]) return;
  historyChannels.push(ss.channel);
  ss.channel = id;
  thread = null;
  view = "messages";
  search = "";
  $("#s-search input").value = "";
  saveS();
  renderS();
  $(".s-shell").classList.remove("mobile-nav");
}
function react(mid, r) {
  ss.reactions[mid] ??= [];
  const old = ss.reactions[mid];
  ss.reactions[mid] = old.includes(r) ? old.filter((x) => x !== r) : [...old, r];
  saveS();
  const scroll = $("#s-scroll").scrollTop;
  renderS();
  $("#s-scroll").scrollTop = scroll;
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("button");
  if (!el || el.dataset.person || el.dataset.doc) return;
  if (el.dataset.channel) {
    $("#modal").close();
    openChannel(el.dataset.channel);
    return;
  }
  if (el.dataset.view) {
    view = el.dataset.view;
    thread = null;
    renderS();
    return;
  }
  if (el.dataset.thread) {
    thread = el.dataset.thread;
    const pos = $("#s-scroll").scrollTop;
    renderS();
    $("#s-scroll").scrollTop = pos;
    return;
  }
  if (el.dataset.result) {
    const m = allMessages().find((x) => x.id === el.dataset.result);
    openChannel(m.channel_id);
    highlight = m.thread_root_id || m.id;
    thread = m.thread_root_id || m.id;
    renderS();
    return;
  }
  if (el.dataset.reaction) {
    react(el.dataset.message, el.dataset.reaction);
    return;
  }
  if (el.dataset.pickReaction) {
    react(el.dataset.message, el.dataset.pickReaction);
    $("#modal").close();
    return;
  }
  if (el.dataset.moreDocs) {
    const m = allMessages().find((x) => x.id === el.dataset.moreDocs);
    modal("공유 문서", renderFiles(m.document_ids));
    return;
  }
  if (el.dataset.format) {
    const input = $("#s-input-" + el.dataset.target),
      t = el.dataset.format,
      v = input.value,
      s = input.selectionStart,
      n = input.selectionEnd,
      part = v.slice(s, n);
    input.value =
      v.slice(0, s) +
      (t === "link" ? "[링크 설명](문서 ID)" : t === "- " || t === "1. " ? t + part : t + part + t) +
      v.slice(n);
    input.dispatchEvent(new Event("input"));
    input.focus();
    return;
  }
  if (el.dataset.insert) {
    const input = $("#s-input-" + el.dataset.target);
    if (input) {
      input.value += el.dataset.insert;
      input.dispatchEvent(new Event("input"));
      $("#modal").close();
      input.focus();
    }
    return;
  }
  const a = el.dataset.action,
    mid = el.dataset.message;
  if (a === "reply") {
    thread = mid;
    const pos = $("#s-scroll").scrollTop;
    renderS();
    $("#s-scroll").scrollTop = pos;
    $("#s-input-thread").focus();
  }
  if (a === "close-thread") {
    const pos = $("#s-scroll").scrollTop;
    thread = null;
    renderS();
    $("#s-scroll").scrollTop = pos;
  }
  if (a === "save") {
    ss.saved = ss.saved.includes(mid) ? ss.saved.filter((x) => x !== mid) : [...ss.saved, mid];
    saveS();
    toast(ss.saved.includes(mid) ? "나중에 볼 항목에 저장했습니다." : "저장을 취소했습니다.");
  }
  if (a === "react")
    modal(
      "반응 선택",
      `<div class="s-reactions">${["확인", "좋아요", "살펴봄"].map((r) => `<button class="s-reaction" data-pick-reaction="${r}" data-message="${mid}">${r === "확인" ? "✓" : r === "좋아요" ? "👍" : "👀"} ${r}</button>`).join("")}</div>`,
    );
  if (a === "message-info") {
    const m = allMessages().find((x) => x.id === mid);
    modal(
      "메시지 정보",
      `<p>${esc(m.id)}  /  ${esc(m.provenance)}</p>${m.source_email_id ? `<a class="text-link" href="gmail.html?mail=${m.source_email_id}">연결된 메일 ${m.source_email_id} 열기</a>` : ""}<p class="synthetic-note">합성 데이터  /  외부 게시 없음</p>`,
    );
  }
  if (a === "channel-info" || a === "workspace")
    modal(
      a === "workspace" ? "스칼라" : channel().name,
      `<p>${esc(a === "workspace" ? "12개 부서가 협업하는 가상 IT 서비스 회사입니다." : channel().topic)}</p><p class="synthetic-note">모든 인물 / 대화 / 문서는 시연을 위해 생성했습니다.</p><a class="text-link" href="index.html">조직도와 업무 관계도</a>`,
    );
  if (a === "members" || a === "people")
    modal(
      a === "members" ? "채널 멤버" : "구성원",
      (a === "members" ? channel().member_ids : D.people.map((p) => p.id))
        .map(
          (id) =>
            `<button class="s-profile-list" data-person="${id}">${avatar(id)}<span><strong>${esc(name(id))}</strong><br><small class="muted">${esc(people[id]?.role || "")}</small></span></button>`,
        )
        .join(""),
    );
  if (["saved", "threads", "activity"].includes(a)) {
    view = a;
    thread = null;
    renderS();
  }
  if (a === "files") {
    view = "files";
    thread = null;
    renderS();
  }
  if (a === "home") {
    view = "messages";
    renderS();
  }
  if (a === "dms" || a === "new-message" || a === "channel-list" || a === "history")
    modal(
      a === "history" ? "최근 채널" : a === "dms" || a === "new-message" ? "다이렉트 메시지" : "채널",
      D.slack_channels
        .filter((c) =>
          a === "dms" || a === "new-message"
            ? c.kind === "dm"
            : a === "history"
              ? historyChannels.includes(c.id)
              : c.kind !== "dm",
        )
        .map(
          (c) =>
            `<button class="s-profile-list" data-channel="${c.id}">${icon(c.kind === "dm" ? "user" : "hash")}${esc(c.name)}</button>`,
        )
        .join("") || "<p>아직 채널 이동 기록이 없습니다.</p>",
    );
  if (a === "back") {
    const id = historyChannels.pop();
    if (id) {
      ss.channel = id;
      view = "messages";
      thread = null;
      saveS();
      renderS();
    } else toast("이전 채널이 없습니다.");
  }
  if (a === "drafts")
    modal(
      "로컬 초안",
      Object.entries(ss.drafts)
        .filter(([, v]) => v.trim())
        .map(([k, v]) => `<p><strong>${esc(channels[k]?.name || "스레드 답장")}</strong><br>${esc(v)}</p>`)
        .join("") || "<p>작성 중인 초안이 없습니다.</p>",
    );
  if (a === "attach") {
    const target = el.dataset.target;
    modal(
      "자료 선택",
      D.documents
        .filter((d) => !channel().project_id || d.project_ids.includes(channel().project_id))
        .map(
          (d) =>
            `<button class="s-profile-list" data-insert="${esc(" [" + d.id + "  /  " + d.title + "] ")}" data-target="${target}">${icon("file-text")}${esc(d.title)}</button>`,
        )
        .join(""),
    );
  }
  if (a === "emoji")
    modal(
      "이모지",
      `<div class="s-reactions">${["👍", "✅", "👀", "🙌"].map((x) => `<button class="s-reaction" data-insert="${x}" data-target="${el.dataset.target}">${x}</button>`).join("")}</div>`,
    );
  if (a === "mention")
    modal(
      "멤버 멘션",
      channel()
        .member_ids.map(
          (id) =>
            `<button class="s-profile-list" data-insert="@${esc(name(id))} " data-target="${el.dataset.target}">${avatar(id)}${esc(name(id))}</button>`,
        )
        .join(""),
    );
  if (a === "toggle-channels") $(".s-sidebar").classList.toggle("hidden-sections");
  if (a === "mobile-menu") $(".s-shell").classList.toggle("mobile-nav");
  if (a === "help" || a === "more")
    modal(
      "오프라인 Slack 목업",
      `<p>채널 ${D.slack_channels.filter((c) => c.kind !== "dm").length}개와 DM 4개, 합성 메시지 ${D.slack_messages.length}개를 탐색할 수 있습니다. 검색 / 스레드 / 파일 / 반응 / 나중에 저장 / 로컬 메시지 입력을 제공합니다.</p><p>이메일에서 재구성한 대화는 메시지 정보에서 원문 메일로 연결됩니다. 실제 Slack 워크스페이스와 연결되지 않습니다.</p><p><a class="text-link" href="gmail.html">메일 목업</a>  /  <a class="text-link" href="index.html">조직과 업무</a></p>`,
    );
});
slackShell();
const msgParam = new URLSearchParams(location.search).get("message");
if (msgParam) {
  const m = allMessages().find((x) => x.id === msgParam);
  if (m) {
    ss.channel = m.channel_id;
    thread = m.thread_root_id || m.id;
    highlight = thread;
    renderS();
  }
} else if (ss.channel === "pm-work") {
  highlight = "SL-Q02-1";
  renderS();
}
