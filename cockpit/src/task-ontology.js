// 업무에서 프로젝트로, 항목에서 업무로, 항목에서 근거로 가는 관계를 검색에도 사용한다.
// 답을 새로 만들지 않는다. 관계가 가리키는 카드의 실제 값만 후보로 올린다.
export function taskOntology(cards, messages) {
  const nodes = new Map(), edges = [];
  const add = (id, type) => { if (!nodes.has(id)) nodes.set(id, {id, type}); };
  const edge = (a, b, type) => edges.push({a, b, type});
  const sources = new Map();
  for (const c of cards) {
    add(`task:${c.id}`, 'task'); add(`project:${c.project}`, 'project'); edge(`task:${c.id}`, `project:${c.project}`, 'belongs_to');
    const fields = ['due','next','done','approver','rule'].map(key => [key, c[key]?.src || []]);
    fields.push(...(c.files || []).map(f => [`file:${f.name}`, f.src || []]), ...(c.faq || []).map(f => [`faq:${f.id}`, f.src || []]));
    for (const [key, refs] of fields) {
      const id = `${c.id}#${key}`; add(id, 'field'); edge(id, `task:${c.id}`, 'field_of');
      sources.set(id, refs.filter(ref => messages[ref]));
      for (const ref of sources.get(id)) { add(`source:${ref}`, 'source'); edge(id, `source:${ref}`, 'supported_by'); }
    }
    for (const p of c.contacts || []) { add(`person:${p.id}`, 'person'); edge(`task:${c.id}`, `person:${p.id}`, 'contact'); }
  }
  return {nodes:[...nodes.values()], edges, sources};
}

// 업무 용어의 표기 차이. 특정 질문의 정답이나 카드 번호를 넣지 않는다.
export const normalizeQuery = text => String(text)
  .replace(/문헌\s*검색/g, '문헌 수집')
  .replace(/컨펌|결재/g, '승인');

export function queryFacet(text) {
  if (/(누가|누구).*(승인|확인|검토)|(승인|확인|검토).*(누가|누구)/.test(text)) return 'approver';
  if (/(어디서|어디에서).*(확인|조회|보나요)/.test(text)) return 'steps';
  if (/(파일|문서|자료|링크|경로|폴더|위치|어디)/.test(text)) return 'files';
  if (/(언제|기한|마감|며칠|일정)/.test(text)) return 'due';
  if (/(준비|뭐부터|무엇부터|다음)/.test(text)) return 'next';
  if (/(어떻게|방법|절차|순서)/.test(text)) return 'steps';
  return null;
}

export function facetFit(doc, facet) {
  if (!facet) return 0;
  if (!doc.question && doc.field === facet) return 3;
  if (doc.question && queryFacet(doc.question) === facet) return 2;
  // 상시 업무에는 특정 마감 대신 다음 행동과 주기에 설명된 날짜가 있다.
  if (facet === 'due' && doc.field === 'next' && /(매주|매일|월요일|화요일|수요일|목요일|금요일|\d월|\d일)/.test(doc.value)) return 1;
  return 0;
}
