// 물어보기 엔진 평가용 질문, 보류(held-out) 쪽.
// 이 파일은 물어보기 엔진의 정규식과 그 검사 파일을 읽기 전에 썼다.
// 근거는 두 가지뿐이다: 종류(kind) 13개의 뜻, 그리고 src/data.js 의 사람, 프로젝트, 카드, 일정.
// 묻는 사람은 PM 한지우(jiwoo) 또는 사원 박도윤(doyun)이고, 바쁠 때 치는 짧은 말투로 적었다.
//
// 칸의 뜻
//   kind    기대하는 종류 (정답)
//   accept  뜻이 둘로 읽히는 질문에서 함께 받아들이는 종류. 엄격 정확도는 kind 만, 너그러운 정확도는 accept 까지 센다
//   check   구조 확인. 참값은 모두 src/data.js 에서 나온다
//     who       rows 에 이 사람 id 가 모두 나와야 한다
//     cards     refs 또는 rows[].cards 에 이 카드 id 가 모두 나와야 한다
//     cardsAny  refs 또는 rows[].cards 에 이 가운데 하나는 나와야 한다
//     person    focus.person 이 이 id 여야 한다
//     project   focus.project 가 이 id 여야 한다
//     day       focus.day 가 이 날짜여야 한다
//     num       답의 글이나 줄에 이 숫자가 나와야 한다
//     date      답의 글이나 줄, focus.day 가운데 한 곳에 이 날짜가 나와야 한다
// 라벨을 엔진 출력을 본 뒤에 고친 경우에는 relabeled: true 와 was 를 남긴다.

const PRE = '2026-11-27'; // 금요일, 부재 전
const MID = '2026-12-02'; // 수요일, 부재 중
const POST = '2026-12-07'; // 월요일, 부재 후

export const askHeldout = [
  // now: 그날 누가 무엇을 하는지
  { id: 'h01', q: '오늘 다들 뭐 해?', me: 'jiwoo', day: MID, kind: 'now' },
  { id: 'h02', q: '지금 누가 무슨 일 하고 있어', me: 'jiwoo', day: MID, kind: 'now' },
  { id: 'h03', q: '12월 3일에 팀원들 각자 뭐 하나요?', me: 'jiwoo', day: PRE, kind: 'now', check: { day: '2026-12-03', who: ['harin', 'minjae'] } },
  { id: 'h04', q: '내일 누가 뭐 하는지 보여줘', me: 'doyun', day: MID, kind: 'now', check: { day: '2026-12-03', who: ['harin'] } },
  { id: 'h05', q: '오늘 누가 뭐 하고 있는지 한눈에', me: 'jiwoo', day: POST, kind: 'now' },
  { id: 'h06', q: '다음 주 목요일에 다들 뭐 해?', me: 'jiwoo', day: PRE, kind: 'now', check: { day: '2026-12-03', who: ['harin'] } },

  // person: 한 사람의 역할, 카드, 부재
  { id: 'h07', q: '하린 님 요즘 뭐 맡고 있어?', me: 'jiwoo', day: PRE, kind: 'person', check: { person: 'harin', cards: ['w3', 'w4'] } },
  { id: 'h08', q: '이수아 님 어떤 분이야', me: 'doyun', day: PRE, kind: 'person', check: { person: 'sua' } },
  { id: 'h09', q: '태오 역할이 뭐지', me: 'jiwoo', day: PRE, kind: 'person', check: { person: 'taeo' } },
  { id: 'h10', q: '최민재 님 담당 업무 알려줘', me: 'jiwoo', day: PRE, kind: 'person', check: { person: 'minjae', cards: ['w7', 'w8'] } },
  { id: 'h11', q: '정하은 님은 무슨 일 하는 사람이에요?', me: 'doyun', day: PRE, kind: 'person', check: { person: 'haeun' } },
  { id: 'h12', q: '세린 님 카드 뭐뭐 있어', me: 'jiwoo', day: PRE, kind: 'person', check: { person: 'serin' } },

  // project: 한 프로젝트의 진척과 다음 날짜
  { id: 'h13', q: '결제 개편 어디까지 됐어?', me: 'jiwoo', day: PRE, kind: 'project', check: { project: 'pay', num: 85 } },
  { id: 'h14', q: '모바일 앱 4.2 진척 어때', me: 'jiwoo', day: PRE, kind: 'project', check: { project: 'mobile', num: 79 } },
  { id: 'h15', q: '파트너 대시보드 진행 상황 알려줘', me: 'jiwoo', day: MID, kind: 'project', check: { project: 'partner', num: 60 } },
  { id: 'h16', q: '결제 개편 지금 몇 퍼센트야', me: 'doyun', day: PRE, kind: 'project', check: { project: 'pay', num: 85 } },
  { id: 'h17', q: '모바일 프로젝트 요약 좀', me: 'jiwoo', day: MID, kind: 'project', check: { project: 'mobile' } },
  { id: 'h18', q: '파트너 대시보드 남은 일이 뭐야?', me: 'jiwoo', day: PRE, kind: 'project', check: { project: 'partner' } },

  // away: 누가 언제 자리를 비우는지
  { id: 'h19', q: '다음 주에 누가 자리 비워?', me: 'jiwoo', day: PRE, kind: 'away', check: { who: ['doyun', 'serin'] } },
  { id: 'h20', q: '휴가 가는 사람 누구야', me: 'jiwoo', day: PRE, kind: 'away', check: { who: ['doyun'] } },
  { id: 'h21', q: '도윤 님 언제 돌아와?', me: 'jiwoo', day: MID, kind: 'away', accept: ['person'], check: { date: '2026-12-07' } },
  { id: 'h22', q: '오늘 부재인 사람 있어?', me: 'jiwoo', day: MID, kind: 'away', check: { who: ['doyun'] } },
  { id: 'h23', q: '세린 님 교육 언제부터 언제까지야', me: 'jiwoo', day: PRE, kind: 'away', accept: ['person'], check: { date: '2026-12-04' } },
  { id: 'h24', q: '이번 주 휴가자 알려줘', me: 'jiwoo', day: MID, kind: 'away', check: { who: ['doyun'] } },
  { id: 'h25', q: '12월 4일에 누구누구 없어?', me: 'jiwoo', day: PRE, kind: 'away', check: { who: ['doyun', 'serin'] } },

  // cover: 누가 비우면 그 카드를 누가 받는지, 또는 어떤 카드의 담당이 누구인지
  { id: 'h26', q: '도윤 님 없으면 일은 누가 받아?', me: 'jiwoo', day: PRE, kind: 'cover', check: { person: 'doyun' } },
  { id: 'h27', q: '하린 님 빠지면 누가 대신해', me: 'jiwoo', day: PRE, kind: 'cover', check: { person: 'harin', cardsAny: ['w3', 'w4'] } },
  { id: 'h28', q: '스토어 제출 담당 누구야', me: 'jiwoo', day: PRE, kind: 'cover', check: { cardsAny: ['w7'], who: ['minjae'] } },
  { id: 'h29', q: '12월 리포트는 누가 쓰지', me: 'doyun', day: PRE, kind: 'cover', check: { cardsAny: ['w5'], who: ['sua'] } },
  { id: 'h30', q: '수아 님 자리 비우면 대무자가 누구예요?', me: 'jiwoo', day: PRE, kind: 'cover', check: { person: 'sua', cardsAny: ['w5', 'w6'] } },
  { id: 'h31', q: '정산 데이터 검증 누가 맡고 있어', me: 'jiwoo', day: PRE, kind: 'cover', check: { cardsAny: ['w10'], who: ['taeo'] } },
  { id: 'h32', q: '내 일은 누가 받게 돼?', me: 'doyun', day: PRE, kind: 'cover', check: { person: 'doyun' } },

  // gap: 받을 사람이 없는 카드
  { id: 'h33', q: '대무자 없는 업무 뭐 있어?', me: 'jiwoo', day: PRE, kind: 'gap', check: { cards: ['w3', 'w7', 'w10', 'w11'] } },
  { id: 'h34', q: '아무도 못 받는 카드 있나', me: 'jiwoo', day: PRE, kind: 'gap' },
  { id: 'h35', q: '인수인계 구멍 난 데 어디야', me: 'jiwoo', day: MID, kind: 'gap' },
  { id: 'h36', q: '받을 사람 안 정해진 일 보여줘', me: 'jiwoo', day: PRE, kind: 'gap' },
  { id: 'h37', q: '백업 없는 카드 목록', me: 'jiwoo', day: PRE, kind: 'gap', check: { cards: ['w3', 'w7', 'w10', 'w11'] } },
  { id: 'h38', q: '대신할 사람이 없는 일이 뭐죠', me: 'doyun', day: PRE, kind: 'gap' },

  // schedule: 날짜, 마감, 그날이나 그 주, 프로젝트, 사람의 일정
  { id: 'h39', q: '이번 주 일정 알려줘', me: 'jiwoo', day: MID, kind: 'schedule' },
  { id: 'h40', q: '결제 개편 오픈 언제야', me: 'jiwoo', day: PRE, kind: 'schedule', accept: ['knowledge', 'project'], check: { date: '2026-12-08' } },
  { id: 'h41', q: '12월 3일에 무슨 일정 있어?', me: 'jiwoo', day: PRE, kind: 'schedule', check: { day: '2026-12-03' } },
  { id: 'h42', q: '다음 주 마감 뭐뭐 있지', me: 'jiwoo', day: PRE, kind: 'schedule' },
  { id: 'h43', q: '하린 님 다음 주 일정 좀', me: 'jiwoo', day: PRE, kind: 'schedule', check: { person: 'harin' } },
  { id: 'h44', q: '모바일 앱 주요 일정 정리해줘', me: 'jiwoo', day: PRE, kind: 'schedule', accept: ['project'], check: { project: 'mobile', date: '2026-12-03' } },
  { id: 'h45', q: '내일 뭐 있어', me: 'doyun', day: MID, kind: 'schedule', check: { day: '2026-12-03' } },

  // clash: 같은 날 두 곳에 필요한 사람
  { id: 'h46', q: '일정 겹치는 사람 있어?', me: 'jiwoo', day: PRE, kind: 'clash', check: { who: ['harin'] } },
  { id: 'h47', q: '같은 날 두 군데 불려가는 사람 누구야', me: 'jiwoo', day: PRE, kind: 'clash', check: { who: ['harin'] } },
  { id: 'h48', q: '12월 3일에 충돌 나는 일정 있나', me: 'jiwoo', day: PRE, kind: 'clash', check: { who: ['harin'] } },
  { id: 'h49', q: '하린 님 목요일에 겹치는 거 맞지', me: 'jiwoo', day: MID, kind: 'clash', check: { who: ['harin'] } },
  { id: 'h50', q: '더블 부킹된 사람', me: 'jiwoo', day: PRE, kind: 'clash' },
  { id: 'h51', q: '회의 겹친 데 없는지 봐줘', me: 'doyun', day: PRE, kind: 'clash' },

  // spare: 누가 여유가 있는지, 누가 가장 바쁜지, 어떤 카드를 받을 후보
  { id: 'h52', q: '누가 제일 여유 있어?', me: 'jiwoo', day: PRE, kind: 'spare', check: { who: ['taeo'] } },
  { id: 'h53', q: '다음 주에 손 비는 사람', me: 'jiwoo', day: PRE, kind: 'spare' },
  { id: 'h54', q: '지금 제일 바쁜 사람 누구야', me: 'jiwoo', day: PRE, kind: 'spare' },
  { id: 'h55', q: '일 더 받을 수 있는 사람 있을까', me: 'jiwoo', day: PRE, kind: 'spare' },
  { id: 'h56', q: 'QA 점검 대응 받을 만한 후보 추천해줘', me: 'jiwoo', day: PRE, kind: 'spare', accept: ['cover'] },
  { id: 'h57', q: '태오 님 시간 좀 남아?', me: 'jiwoo', day: PRE, kind: 'spare', accept: ['person'], check: { who: ['taeo'] } },
  { id: 'h58', q: '여유 시간 많은 순서로 보여줘', me: 'jiwoo', day: PRE, kind: 'spare', check: { who: ['taeo', 'sua'] } },

  // todo: 내가 정하거나 해야 하는 일
  { id: 'h59', q: '내가 지금 해야 할 일 뭐야', me: 'jiwoo', day: PRE, kind: 'todo' },
  { id: 'h60', q: '나 뭐 결정해야 돼?', me: 'jiwoo', day: MID, kind: 'todo' },
  { id: 'h61', q: '오늘 내 할 일', me: 'doyun', day: PRE, kind: 'todo' },
  { id: 'h62', q: '내가 승인할 거 남았어?', me: 'jiwoo', day: PRE, kind: 'todo' },
  { id: 'h63', q: '휴가 가기 전에 내가 챙길 거 알려줘', me: 'doyun', day: PRE, kind: 'todo' },
  { id: 'h64', q: '지금 뭐부터 하면 돼', me: 'jiwoo', day: MID, kind: 'todo' },

  // knowledge: 카드 내용으로 답하는 어떻게, 어디, 언제 질문
  { id: 'h65', q: '환불된 주문은 매출에 넣어?', me: 'jiwoo', day: PRE, kind: 'knowledge', check: { cardsAny: ['w6', 'k6', 'w9', 'w5'] } },
  { id: 'h66', q: 'QA 결과 정리 양식 어디 있어?', me: 'jiwoo', day: PRE, kind: 'knowledge', check: { cardsAny: ['k1'] }, relabeled: true, was: 'check.cardsAny 가 k1, k10 이었다. 이 파일은 src/data.js 에서 k1 에만 있어서 k10 을 뺐다 (종류 라벨은 그대로)' },
  { id: 'h67', q: '스토어 스크린샷 몇 장 필요해', me: 'jiwoo', day: PRE, kind: 'knowledge', check: { cardsAny: ['w7', 's3'], num: 5 } },
  { id: 'h68', q: '변경 요청 들어오면 어떻게 처리해?', me: 'jiwoo', day: MID, kind: 'knowledge', check: { cardsAny: ['k5', 'w1'] } },
  { id: 'h69', q: '체크리스트 최신본이 어느 문서야', me: 'doyun', day: PRE, kind: 'knowledge', check: { cardsAny: ['w8', 'k3'] } },
  { id: 'h70', q: '정산 메일 언제 보내?', me: 'jiwoo', day: PRE, kind: 'knowledge', accept: ['schedule'], check: { cardsAny: ['k8', 'w10'] } },
  { id: 'h71', q: '결제 QA 최종 점검 어디서 해요?', me: 'jiwoo', day: PRE, kind: 'knowledge', accept: ['schedule'], check: { cardsAny: ['w3', 'k1'] } },
  { id: 'h72', q: '공수는 어떻게 잡아', me: 'jiwoo', day: PRE, kind: 'knowledge', check: { cardsAny: ['k5', 'w1'] } },

  // help: 무엇을 할 수 있는지 묻는 말
  { id: 'h73', q: '뭘 물어볼 수 있어?', me: 'jiwoo', day: PRE, kind: 'help' },
  { id: 'h74', q: '너 뭐 할 수 있어', me: 'doyun', day: PRE, kind: 'help' },
  { id: 'h75', q: '사용법 알려줘', me: 'jiwoo', day: PRE, kind: 'help' },
  { id: 'h76', q: '도움말', me: 'jiwoo', day: PRE, kind: 'help' },
  { id: 'h77', q: '어떤 질문에 답해 줄 수 있나요?', me: 'doyun', day: PRE, kind: 'help' },

  // unknown: 답할 수 없는 말
  { id: 'h78', q: '점심 뭐 먹지', me: 'jiwoo', day: PRE, kind: 'unknown' },
  { id: 'h79', q: 'ㅋㅋㅋㅋ', me: 'jiwoo', day: PRE, kind: 'unknown' },
  { id: 'h80', q: 'asdf qwer', me: 'doyun', day: PRE, kind: 'unknown' },
  { id: 'h81', q: '오늘 서울 날씨 어때?', me: 'jiwoo', day: PRE, kind: 'unknown' },
  { id: 'h82', q: '주식 뭐 사야 돼', me: 'doyun', day: PRE, kind: 'unknown' },
];
