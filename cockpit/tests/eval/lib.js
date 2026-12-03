// 평가 화면들이 함께 쓰는 작은 도구. 결과는 <pre id="out"> 에 JSON 으로 남기고, scripts/evaluate.py 가 읽는다.
// 화면의 스크립트는 처음부터 끝까지 한 번에 돈다 (기다리는 곳이 없다). 그래야 브라우저가 화면을 내보낼 때 결과가 이미 적혀 있고, 시간도 실제 시간으로 재진다.

export const KINDS = ['now', 'person', 'project', 'away', 'cover', 'gap', 'schedule', 'clash', 'spare', 'todo', 'knowledge', 'help', 'unknown'];
export const params = new URLSearchParams(location.search);

// 구간마다 따로 감싼다. 한 구간이 깨져도 나머지 결과는 남는다.
export function section(fn) {
  const t0 = performance.now();
  try { const out = fn(); return { ...out, sectionMs: Math.round(performance.now() - t0) }; }
  catch (e) { return { failed: true, error: String(e?.message || e).slice(0, 300), sectionMs: Math.round(performance.now() - t0) }; }
}
// 브라우저 시계가 구분하는 가장 작은 시간(ms). 이보다 짧은 일은 한 번만 재서는 알 수 없다
function clockStep() {
  const seen = new Set(); for (let i = 0; i < 20000; i++) seen.add(performance.now());
  const s = [...seen].sort((a, b) => a - b); let step = Infinity;
  for (let i = 1; i < s.length; i++) step = Math.min(step, s[i] - s[i - 1]);
  return Number.isFinite(step) ? Math.round(step * 1000) / 1000 : null;
}
export function finish(result) {
  document.getElementById('out').textContent = JSON.stringify({ done: true, agent: (navigator.userAgent.match(/Chrome\/(\d+)/) || [])[1] || '', clockStepMs: clockStep(), ...result });
  document.title = '평가 끝';
}

// 분위수 (가까운 순위). 값이 없으면 null.
export function quantile(values, p) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))];
}
const r3 = (v) => (v == null ? null : Math.round(v * 1000) / 1000);
export const spread = (values) => ({ n: values.length, p50: r3(quantile(values, 0.5)), p95: r3(quantile(values, 0.95)), p99: r3(quantile(values, 0.99)), max: r3(values.length ? Math.max(...values) : null), mean: r3(values.length ? values.reduce((a, b) => a + b, 0) / values.length : null) });
export const median = (values) => r3(quantile(values, 0.5));

// 한 번 부르는 데 걸린 시간(ms). 브라우저의 시계는 0.1ms 단위라서, 같은 일을 여러 번 이어 부르고 나눈다.
export function perCall(fn, reps = 10) {
  const t0 = performance.now();
  for (let i = 0; i < reps; i++) fn();
  return (performance.now() - t0) / reps;
}
export function once(fn) { const t0 = performance.now(); const out = fn(); return [performance.now() - t0, out]; }
