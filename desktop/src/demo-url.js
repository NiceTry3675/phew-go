// 시연 자료의 고정 주소를 앱이 연결한 서버로 맞춘다.
function resolveDemoUrl(value, base = process.env.PHEWGO_API_URL) {
  if (!base || typeof value !== 'string') return value;
  let source, target;
  try { source = new URL(value); target = new URL(base); } catch { return value; }
  if (!['localhost', '127.0.0.1'].includes(source.hostname) || source.port !== '8781' || !source.pathname.startsWith('/office-demo/')) return value;
  if (target.protocol !== 'https:' && !(target.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(target.hostname))) throw new Error('시연 서버 주소가 올바르지 않습니다.');
  return target.origin + source.pathname + source.search + source.hash;
}
function resolveDemoText(text) {
  return text.replace(/https?:\/\/(?:127\.0\.0\.1|localhost):8781\/office-demo\/[^\s<>"')]+/g, (url) => resolveDemoUrl(url));
}
function nativeDemoArgs(app, base = process.env.PHEWGO_API_URL) {
  const name = String(app || '').normalize('NFC').split(/[\\/]/).pop();
  if (!base || !['스칼라 근태', '스칼라 근태.app'].includes(name)) return [];
  const url = resolveDemoUrl('http://127.0.0.1:8781/office-demo/', base);
  return ['--args', '-server', new URL(url).origin];
}
module.exports = { resolveDemoUrl, resolveDemoText, nativeDemoArgs };
