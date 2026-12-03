// 업무 카드를 에이전트가 읽는 스킬 문서와 데이터로 바꾼다. 받은 사람이 자기 AI에게 넘겨 바로 이어서 한다.
// 카드에 적힌 것만 옮긴다. 비어 있는 칸은 비어 있다고 적어서, 받은 AI가 지어내지 않고 사람에게 묻게 한다.
import { people, projects, messages } from './data.js';
import { nameOf, fmtDay, sixW } from './engine.js';

const KIND = { deadline: '마감이 있는 일', inbox: '문의와 응대', skill: '되풀이하는 일' };
const place = (x) => (x.local && !x.moved ? '담당자 PC에만 있음. 공유 폴더로 옮겨야 함' : x.where || '위치를 아직 모름');
const val = (f) => (f && typeof f === 'object' ? f.v || '' : f || '');
const day = (v) => (v ? fmtDay(v) : '');
const evidence = (c) => [...new Set(['due', 'next', 'done', 'approver', 'rule'].flatMap((k) => c[k]?.src || []).concat((c.files || []).flatMap((x) => x.src || []), (c.contacts || []).flatMap((x) => x.src || []), (c.faq || []).flatMap((x) => x.src || [])))].filter((id) => messages[id]);

// meta: { who, role, to, soft, absence } 화면이 아는 것 (담당, 직무, 받는 쪽, 부재)
export function skillData(c, meta = {}) {
  const p = projects.find((x) => x.id === (c.project || c.p)), full = Array.isArray(c.steps);
  const blanks = full ? sixW(c).filter((w) => !w.ok).map((w) => w.label) : ['카드가 아직 요약뿐이에요. 담당자가 확인하면 채워져요'];
  return {
    schema: 'phew.workcard/1', id: c.id, title: c.title, project: p?.name || '', kind: KIND[c.kind] || KIND[c.due ? 'deadline' : 'inbox'],
    owner: meta.who ? { name: nameOf(meta.who), role: meta.role || people[meta.who]?.role || '' } : null,
    cycle: c.cycle || '', hours: c.hours ?? null, when_to_use: c.summary || '', why: c.why || '',
    due: day(val(c.due)), next_action: val(c.next), done_when: val(c.done), approver: val(c.approver), rule: val(c.rule),
    steps: c.steps || [], cautions: c.cautions || [], faq: (c.faq || []).filter((x) => x.a).map((x) => ({ q: x.q, a: x.a })),
    files: (c.files || []).map((x) => ({ name: x.name, where: place(x) })), systems: c.systems || [],
    contacts: (c.contacts || []).map((x) => ({ name: nameOf(x.id), role: x.role || '' })),
    handover: meta.to ? { to: nameOf(meta.to), state: meta.soft ? '추천, 확정 전' : '정해짐', absence: meta.absence ? { kind: meta.absence.kind, from: day(meta.absence.start), to: day(meta.absence.end), back: day(meta.absence.back) } : null } : null,
    external: !!c.external, blanks, evidence: full ? evidence(c).map((id) => ({ title: messages[id].title, where: messages[id].where, at: messages[id].at })) : [],
  };
}

const list = (items, empty) => (items.length ? items.map((x) => `- ${x}`).join('\n') : `- ${empty}`);
// 스킬 문서: 맨 위의 이름과 설명으로 AI가 언제 이 스킬을 쓸지 정하고, 본문을 따라 한다
export function skillDoc(c, meta = {}) {
  const d = skillData(c, meta), ask = d.approver || (meta.pm ? nameOf(meta.pm) : '담당자');
  const head = [d.owner ? `담당 ${d.owner.name}${d.owner.role ? ` (${d.owner.role})` : ''}` : '', d.project ? `프로젝트 ${d.project}` : '', d.cycle ? `주기 ${d.cycle}` : '', d.hours != null ? `걸리는 시간 ${d.hours}시간` : ''].filter(Boolean).join(', ');
  const never = ['카드에 없는 날짜, 공수, 약속을 지어내지 않는다. 모르면 추정하지 말고 ' + ask + '에게 묻는다', ...(d.external ? ['회사 밖으로 나가는 답은 사람이 확인한 뒤에 보낸다'] : []), ...d.cautions];
  // metadata: 데스크톱 에이전트의 실행기(desktop/src/runner.js)가 읽는 값. 화면에 보일 이름, 권한 등급, 입력, 어디서 왔는지.
  // 카드는 화면을 조작하는 절차가 아니라 지식이라 등급은 가장 낮은 조회로 둔다. 문의를 받는 일에만 입력을 받는다.
  const one = (v) => String(v || '').replace(/\s+/g, ' ').trim();
  return [`---`, `name: phew-${d.id}`, `description: ${d.title}. ${d.when_to_use}`.replace(/\n/g, ' '), 'metadata:', `  title: ${one(d.title)}`, '  grade: 조회', ...(d.kind === KIND.inbox ? ['  input: 들어온 질문이나 요청'] : []), `  source: 콕핏의 업무 카드 ${d.id}`, `---`, '',
    `# ${d.title}`, '', head ? `${head}.` : '', d.handover ? `${d.handover.to}에게 넘어간다 (${d.handover.state})${d.handover.absence ? `. ${d.handover.absence.kind} ${d.handover.absence.from}부터 ${d.handover.absence.to}까지` : ''}.` : '', '',
    '## 언제 쓰나', '', d.when_to_use || '카드에 아직 없다.', '',
    '## 왜 중요한가', '', d.why || '카드에 아직 없다.', '',
    '## 끝나는 모습', '', list([d.done_when, d.due ? `기한 ${d.due}` : ''].filter(Boolean), '카드에 아직 없다. 담당자에게 묻는다'), '',
    '## 하는 순서', '', d.steps.length ? d.steps.map((x, i) => `${i + 1}. ${x}`).join('\n') : d.next_action ? `1. ${d.next_action}` : '카드에 아직 없다. 담당자가 화면으로 한 번 보여 주면 채워진다.', '',
    '## 판단 기준과 조심할 것', '', list([d.rule, ...never].filter(Boolean), '없음'), '',
    '## 이렇게 물으면 이렇게 답한다', '', d.faq.length ? d.faq.map((x) => `- 물음: ${x.q}\n  답: ${x.a}`).join('\n') : '- 카드에 아직 없다. 답을 모르는 질문은 사람에게 넘긴다', '',
    '## 자료가 있는 곳', '', list([...d.files.map((x) => `${x.name}: ${x.where}`), ...d.systems.map((x) => `${x} (화면에서 확인)`)], '카드에 아직 없다'), '',
    '## 얽힌 사람', '', list([...d.contacts.map((x) => `${x.name}${x.role ? `: ${x.role}` : ''}`), d.approver ? `승인: ${d.approver}` : ''].filter(Boolean), '카드에 아직 없다'), '',
    '## 비어 있는 칸', '', list(d.blanks, '없음. 육하원칙 여섯 칸이 모두 찼다'), '',
    '## 근거', '', list(d.evidence.map((x) => `${x.title} (${x.where}, ${x.at})`), '원문이 붙어 있지 않다'), ''].filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n');
}
// 여러 장을 한 문서로 (한 사람의 카드를 통째로 넘길 때)
export const skillBundle = (cards) => cards.map(({ card, meta }) => skillDoc(card, meta)).join('\n\n');
