// 데스크톱 기록 형식을 읽고 같은 실행기가 읽는 스킬 문서를 만든다.
const one = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const lines = (v) => String(v || '').split('\n').map(one).filter(Boolean);
export function importRecord(record, answers = {}) {
  if (!record || !Array.isArray(record.moments) || !record.moments.some((m) => m?.action)) throw new Error('동작이 들어 있는 record.json을 골라 주세요.');
  if (record.moments.length > 2000) throw new Error('기록은 2,000걸음 이내로 나누어 주세요.');
  const apps = (record.apps || []).filter((a) => a && typeof a.app === 'string');
  if (!apps.length || apps.some((a) => [a.app, a.url || '', a.path || ''].some((s) => typeof s !== 'string' || /[;|"\r\n]/.test(s)))) throw new Error('앱 이름과 주소를 확인해 주세요.');
  const qa = Object.entries(answers).filter(([, v]) => typeof v === 'string').map(([k, v]) => `${one(k)}: ${one(v)}`);
  return { title: one(record.goal || record.example_request), description: one(record.goal || record.example_request),
    purpose: one(record.goal || record.example_request), environment: apps.map((a) => `${a.app}${a.url ? `: ${a.url}` : ''}`).join('\n'),
    input: one(record.varies), open: apps.map((a) => `${a.path || a.app}${a.url ? ` | ${a.url}` : ''}`).join(' ; '),
    steps: record.moments.filter((m) => m?.action).map((m) => one([m.app, m.window, typeof m.action === 'string' ? m.action : JSON.stringify(m.action), m.said].filter(Boolean).join(': '))),
    decision: qa.join('\n'), stop: '예상과 다른 화면이 나오거나 대상과 값을 확인할 수 없으면 멈추고 담당자에게 묻는다.',
    grade: '조회', allowed: apps.map((a) => a.app).join(', '), report: '확인한 값, 수행한 걸음, 멈춘 이유를 보고한다.' };
}
export function desktopSkill(draft, id) {
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(id)) throw new Error('스킬 이름을 확인해 주세요.');
  const steps = Array.isArray(draft.steps) ? draft.steps.map(one).filter(Boolean) : lines(draft.steps);
  if (!one(draft.title) || !steps.length || !lines(draft.stop).length) throw new Error('이름, 걸음, 멈출 때를 적어 주세요.');
  const section = (name, values, numbered = false) => ['', `## ${name}`, ...values.map((s, i) => `${numbered ? `${i + 1}.` : '-'} ${one(s)}`)];
  return ['---', `name: ${id}`, `description: ${one(draft.description || draft.title)}`, 'metadata:', `  title: ${one(draft.title)}`,
    `  grade: ${one(draft.grade || '조회')}`, ...(draft.input ? [`  input: ${one(draft.input)}`] : []),
    `  open: ${JSON.stringify(draft.open || '')}`, '  source: demonstration', '---', `# Skill: ${one(draft.title)}`, '', one(draft.purpose || draft.title),
    ...section('Allowed scope', lines(draft.allowed || '업무 카드에 적힌 앱과 화면만 사용한다.')),
    ...section('Environment', lines(draft.environment || draft.open || '시작할 앱과 화면을 담당자에게 확인한다.')),
    ...section('Steps', steps, true), ...section('Decision', lines(draft.decision)),
    ...section('Stop', lines(draft.stop)), ...section('Report', lines(draft.report || '확인한 결과와 멈춘 이유를 보고한다.'), true), ''].join('\n');
}
