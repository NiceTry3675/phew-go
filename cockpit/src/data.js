// 자료 묶음을 고른다. 화면은 팀의 시연 시나리오(퇴사로 인한 인원 변경)를 옮긴 묶음(team)으로 열리고, 검사와 평가는 처음의 작은 묶음(story)으로 돈다.
// team 은 핵심 이야기(data.pharma.js: 제약 프로젝트, 퇴사하는 사람의 카드 일곱 장과 인력 대안) 위에
// 팀의 가상 회사 자료에서 가져온 배경(data.team.js: 다른 프로젝트 둘과 돌아오는 변동 셋)을 얹은 것이다.
// 평가에서 잰 값과 정답이 처음의 자료에 묶여 있어서, 시연 자료를 바꿔도 그 값이 흔들리지 않게 묶음을 나눴다.
// 주소에 ?pack=story 나 ?pack=team 을 붙이면 바꿔 볼 수 있다. 실제 서비스에서는 이 모양의 데이터를 백엔드가 준다 (docs/API.md).
import * as story from './data.story.js';
import * as pharma from './data.pharma.js';
import { extend } from './data.team.js';

const want = (() => {
  try {
    const q = new URLSearchParams(location.search).get('pack');
    if (q === 'story' || q === 'team') return q;
    return location.pathname.startsWith('/tests/') ? 'story' : 'team';
  } catch { return 'team'; }
})();
const P = want === 'story' ? story : extend(pharma);
export const PACK = want;
export const CLOCKS = P.CLOCKS, people = P.people, DEMO_PASS = P.DEMO_PASS, accounts = P.accounts, faces = P.faces, samples = P.samples;
export const projects = P.projects, org = P.org, work = P.work, calendar = P.calendar, workCards = P.workCards, workDetail = P.workDetail, spare = P.spare;
export const facts = P.facts, messages = P.messages, absences = P.absences, RULE_ACTIONS = P.RULE_ACTIONS, DEFAULT_RULES = P.DEFAULT_RULES, timeline = P.timeline, decisions = P.decisions;
