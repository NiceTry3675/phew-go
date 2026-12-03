const base = "/api/office/v1";
export function createOfficeClient(scenario = "base") {
  async function get(path, params = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const url = new URL(base + path, location.origin);
      for (const [key, value] of Object.entries(params)) if (value != null) url.searchParams.set(key, value);
      const response = await fetch(url, { signal: controller.signal, credentials: "same-origin", cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.detail?.message || `데이터 요청 실패 (${response.status})`);
      if (!payload.meta || !("data" in payload)) throw new Error("API 응답 형식이 올바르지 않습니다.");
      return payload;
    } catch (error) {
      if (error.name === "AbortError") throw new Error("데이터 요청 시간이 초과되었습니다. 서버 상태를 확인해 주세요.");
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }
  return Object.freeze({
    scenario,
    bootstrap: () => get("/bootstrap", { scenario }),
    list: (resource, params = {}) => get(`/entities/${encodeURIComponent(resource)}`, { ...params, scenario }),
    record: (resource, id) => get(`/entities/${encodeURIComponent(resource)}/${encodeURIComponent(id)}`, { scenario }),
    search: (q, params = {}) => get("/search", { ...params, q, scenario }),
    fileUrl: (id) => `${base}/files/${encodeURIComponent(id)}/content`,
    emailUrl: (id) => `${base}/emails/${encodeURIComponent(id)}/download`,
  });
}
