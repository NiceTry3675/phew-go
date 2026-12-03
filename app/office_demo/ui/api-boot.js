import { createOfficeClient } from "./api-client.js";
const page = document.querySelector("script[data-page]").dataset.page;
const scenario = new URLSearchParams(location.search).get("scenario") || "base";
const notice = document.createElement("div");
notice.className = "api-loading";
notice.setAttribute("role", "status");
notice.textContent = "업무 데이터를 불러오는 중입니다.";
document.body.append(notice);
function script(path) {
  return new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src = path;
    el.onload = resolve;
    el.onerror = () => reject(new Error("화면 파일을 읽지 못했습니다."));
    document.head.append(el);
  });
}
try {
  if (!["library", "gmail", "slack", "files", "portal"].includes(page)) throw new Error("등록되지 않은 화면입니다.");
  window.officeApi = createOfficeClient(scenario);
  const result = await window.officeApi.bootstrap();
  if (!result.meta.synthetic || result.meta.source !== "fixture")
    throw new Error("이 공개 시연 화면은 합성 데이터만 표시합니다.");
  window.PHEW_DATA = result.data;
  await script("assets/lucide.min.js");
  await script("common.js");
  await script(page + ".js");
  // 가상 업무 화면 안에서 도는 Phew 도우미 (목업). 기본은 꺼 둔다: 이 화면을 직접 조작하는 에이전트의 흐름에 끼어들지 않게.
  // 주소에 ?phew=1 을 붙이면 켜지고(?phew=open 은 펼친 채로), 한 번 켜면 이 브라우저에서 화면을 옮겨 다녀도 켜져 있다.
  // 끄기는 ?phew=off. 불러오지 못해도 원래 화면은 그대로 돈다.
  {
    const want = new URLSearchParams(location.search).get("phew");
    let on = !!want && want !== "off";
    try {
      if (want === "off") localStorage.removeItem("phew-office-assist-on");
      else if (want) localStorage.setItem("phew-office-assist-on", "1");
      on = localStorage.getItem("phew-office-assist-on") === "1";
    } catch {
      // 저장소를 못 쓰면 주소에 붙였을 때만 켠다
    }
    if (on) await script("phew-assist.js").catch(() => {});
  }
  notice.remove();
  if (result.meta.hypothetical) {
    notice.className = "api-scenario";
    notice.textContent = result.meta.scenario_label + " / 메일과 대화는 원본 기록";
    document.body.append(notice);
    document.addEventListener("click", (event) => {
      const a = event.target.closest("a[href]");
      if (!a || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (
        url.origin === location.origin &&
        url.pathname.startsWith("/office-demo/") &&
        /(?:\.html|\/)$/u.test(url.pathname)
      ) {
        url.searchParams.set("scenario", scenario);
        a.href = url.href;
      }
    });
  }
} catch (error) {
  notice.className = "api-loading api-error";
  notice.setAttribute("role", "alert");
  notice.textContent = error.message + " ";
  const retry = document.createElement("button");
  retry.textContent = "다시 불러오기";
  retry.onclick = () => location.reload();
  notice.append(retry);
}
