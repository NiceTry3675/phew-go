// 콕핏의 로그인 세션으로 스킬과 실행 결과를 연결한다. 비밀번호와 토큰은 렌더러로 넘기지 않는다.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const runner = require('./runner');

function createBridge({ apiUrl, cookies, fetchImpl = fetch, skillsDir = runner.SKILLS_DIR }) {
  const base = new URL(apiUrl);
  if (base.protocol !== 'https:' && !(base.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname))) throw new Error('콕핏 주소는 HTTPS 또는 이 컴퓨터 주소여야 합니다.');
  async function request(route, body) {
    const jar = await cookies.get({ url: base.origin });
    const headers = { Cookie: jar.map((c) => `${c.name}=${c.value}`).join('; ') };
    if (body) headers['Content-Type'] = 'application/json';
    const res = await fetchImpl(`${base.origin}/api${route}`, { method: body ? 'POST' : 'GET', headers, redirect: 'error', signal: AbortSignal.timeout(10000), ...(body ? { body: JSON.stringify(body) } : {}) });
    if (res.status === 401) throw new Error('앱의 콕핏 창에서 먼저 로그인해 주세요.');
    if (!res.ok) throw new Error(`콕핏 연결 실패 (${res.status})`);
    return res.json();
  }
  return {
    async list() {
      const me = await request('/auth/me');
      if (!me.user) throw new Error('앱의 콕핏 창에서 먼저 로그인해 주세요.');
      const data = await request('/skills');
      return { user: me.user, skills: data.skills.filter((s) => !s.bundled).map((s) => ({ id: s.id, title: s.title, version: s.version, installed: fs.existsSync(path.join(skillsDir, s.id, 'SKILL.md')) })) };
    },
    async install(id) {
      if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(id)) throw new Error('스킬 이름을 확인해 주세요.');
      const data = await request('/skills'), source = data.skills.find((s) => !s.bundled && s.id === id);
      if (!source || typeof source.markdown !== 'string' || source.markdown.length > 48000) throw new Error('스킬을 찾지 못했습니다.');
      const skill = runner.parseSkillText(source.markdown, id);
      runner.checkSkill(skill);
      if (skill.source !== 'demonstration' || !skill.body.includes('## Steps')) throw new Error('앱에서 실행할 스킬 형식이 아닙니다.');
      const dir = path.resolve(skillsDir, id), root = path.resolve(skillsDir);
      if (path.dirname(dir) !== root) throw new Error('저장 위치가 올바르지 않습니다.');
      if (fs.existsSync(dir) && fs.lstatSync(dir).isSymbolicLink()) throw new Error('링크 폴더에는 저장하지 않습니다.');
      const file = path.join(dir, 'SKILL.md'), receipt = path.join(dir, '.phew-source.json');
      const digest = (text) => createHash('sha256').update(text).digest('hex');
      for (const target of [file, receipt]) if (fs.existsSync(target) && fs.lstatSync(target).isSymbolicLink()) throw new Error('링크 파일에는 저장하지 않습니다.');
      const provenance = { id, origin: base.origin, version: source.version, digest: digest(source.markdown) };
      if (fs.existsSync(file)) {
        const current = fs.readFileSync(file, 'utf8');
        if (current === source.markdown) return { id, unchanged: true };
        let previous;
        try { previous = JSON.parse(fs.readFileSync(receipt, 'utf8')); } catch { /* 직접 만든 앱 스킬 */ }
        if (previous?.id !== id || previous.origin !== base.origin || previous.digest !== digest(current)) throw new Error('앱에서 따로 수정한 스킬이 있어요. 기존 내용을 확인한 뒤 다른 업무 카드로 저장해 주세요.');
        fs.writeFileSync(file + '.tmp', source.markdown, { flag: 'wx' });
        fs.renameSync(file + '.tmp', file);
        fs.writeFileSync(receipt, JSON.stringify(provenance));
        return { id, updated: true };
      }
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(file, source.markdown, { flag: 'wx' });
      fs.writeFileSync(receipt, JSON.stringify(provenance), { flag: 'wx' });
      return { id, unchanged: false };
    },
    async report(record) {
      const data = await request('/desktop/runs', record);
      return { sent: true, id: data.id, kind: data.kind };
    },
  };
}
module.exports = { createBridge };
