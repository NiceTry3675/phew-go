function parseLink(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'phewgo:' || url.username || url.password || url.port || url.search || url.hash || !['', '/'].includes(url.pathname)) return null;
    return ['skills', 'teach', 'home'].includes(url.hostname) ? url.hostname : null;
  } catch { return null; }
}
module.exports = { parseLink };
