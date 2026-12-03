// 기존 화면에 보이는 합성 업무 자료만 전달한다. 외부 파일 접근 권한을 만들지 않는다.
import { people, projects, absences, calendar } from './data.js';
import { buildIndex, search } from './knowledge.js';

export function chatContext(question, cards, day, persona, history = []) {
  const sources = [], byId = new Map();
  const add = (title, text, card = '') => {
    if (!text) return;
    const s = { id: `s${sources.length + 1}`, title, text: String(text).slice(0, 1400) };
    sources.push(s); byId.set(s.id, { ...s, card });
  };
  const query = `${history.filter(x => x.role === 'user').slice(-1).map(x => x.text).join(' ')} ${question}`;
  const index = buildIndex(cards.map(c => c.raw));
  for (const h of search(index, query, 10)) {
    const c = cards.find(c => c.id === h.card);
    add(`${c?.title || h.card}: ${h.label}`, h.value, c?.id);
  }
  for (const c of cards) {
    const cover = c.cover;
    add(c.title, `프로젝트: ${projects.find(p => p.id === c.p)?.name || c.p}. 업무: ${c.title}. 담당: ${people[c.who]?.name || c.who}. 기한: ${c.due || '미등록'}. 다음 행동: ${c.next || '미등록'}. 목적: ${c.why || '미등록'}. 예상 소요: ${c.hours ?? '미등록'}시간. 확인할 빈칸: ${c.gaps}개. 이어받을 대상: ${cover ? people[cover.to]?.name || cover.to : '미정'}. 배정: ${cover?.soft ? '제안, 미확정' : cover?.backup ? '평소 대리자, 이번 배정 승인과 다름' : cover ? cover.state || '배정 기록 있음' : '없음'}.`, c.id);
  }
  for (const a of absences) add('인원 변동', `${people[a.owner]?.name || a.owner}: ${a.start}부터 ${a.end}까지. ${a.reason || a.label || a.type || ''}`);
  for (const p of projects) add(p.name, JSON.stringify({ project: p.name, events: p.events }));
  add('개인 일정', calendar.map(e => `${e.day} ${e.time || ''} ${people[e.who]?.name || e.who}: ${e.label}`).join('\n'));
  const body = { question: question.slice(0, 2000), context: `화면 기준일 ${day}. 질문자 ${people[persona]?.name || persona}. 전체 카드 ${cards.length}장. 자료가 생략될 수 있으므로 전체 수량은 추정하지 않는다.`, history: history.slice(-6), sources };
  // 서버의 64 KiB 제한보다 작게 유지하고 검색 근거부터 보존한다.
  while (sources.length > 1 && new TextEncoder().encode(JSON.stringify(body)).length > 60000) byId.delete(sources.pop().id);
  return { body, byId };
}
