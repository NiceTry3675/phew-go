// 콕핏이 지금 밝히고 있는 것. 묻는 칸의 답, 날짜 누르기, 사람과 프로젝트 누르기가 여기로 모인다.
//   day: 보는 날 (비어 있으면 오늘). person, project: 그쪽만 남길 사람과 프로젝트. risk: 빈자리 카드만 남기기.
//   cards, people: 답이 가리킨 카드와 사람. 줄기에서는 이름표가 붙고 그래프에서는 고리가 둘린다.
export const focus = { day: '', person: '', project: '', risk: false, cards: [], people: [] };
export function setFocus(f = {}) { Object.assign(focus, { person: '', project: '', risk: false, cards: [], people: [] }, f); }
export const hasFocus = () => !!(focus.person || focus.project || focus.risk || focus.cards.length || focus.people.length);
