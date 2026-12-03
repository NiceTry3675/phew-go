// 물어보기 엔진 평가용 질문, 개발(development) 쪽.
// 이 파일은 물어보기 엔진의 코드와 그 검사 파일을 읽은 뒤에 썼다. 엔진이 알아듣도록 만든 말씨가 많이 들어 있어서 보류 쪽보다 쉬운 묶음이다.
// 라벨은 엔진 출력이 아니라 종류의 뜻으로 붙였다. 칸의 뜻은 ask_heldout.js 와 같다.

const PRE = '2026-11-27';
const MID = '2026-12-02';

export const askDev = [
  // now
  { id: 'd01', q: '지금 누가 뭐 해요?', me: 'jiwoo', day: PRE, kind: 'now', check: { day: PRE } },
  { id: 'd02', q: '12월 3일에 누가 뭐 해요?', me: 'jiwoo', day: PRE, kind: 'now', check: { day: '2026-12-03', who: ['harin', 'doyun'] } },
  { id: 'd03', q: '현황 알려줘', me: 'jiwoo', day: PRE, kind: 'now' },
  { id: 'd04', q: '결제 개편에서 지금 누가 뭐 해요?', me: 'jiwoo', day: PRE, kind: 'now', check: { project: 'pay', who: ['harin'] } },
  { id: 'd05', q: '모레는 누가 뭐 해요?', me: 'jiwoo', day: MID, kind: 'now', check: { day: '2026-12-04' } },

  // person
  { id: 'd06', q: '윤하린 님 업무 알려줘', me: 'jiwoo', day: PRE, kind: 'person', check: { person: 'harin', cards: ['w3', 'w4'] } },
  { id: 'd07', q: '하린이 지금 뭐 해?', me: 'jiwoo', day: PRE, kind: 'person', check: { person: 'harin' } },
  { id: 'd08', q: '도윤 카드', me: 'jiwoo', day: PRE, kind: 'person', check: { person: 'doyun' } },
  { id: 'd09', q: '내 업무 알려줘', me: 'doyun', day: PRE, kind: 'person', check: { person: 'doyun' } },
  { id: 'd10', q: '한지우', me: 'doyun', day: PRE, kind: 'person', check: { person: 'jiwoo' } },
  { id: 'd11', q: '강태오 님은 어떤 일을 맡고 있어요?', me: 'jiwoo', day: PRE, kind: 'person', check: { person: 'taeo', cards: ['w9', 'w10'] } },

  // project
  { id: 'd12', q: '결제 개편 어떻게 되고 있어?', me: 'jiwoo', day: PRE, kind: 'project', check: { project: 'pay', num: 85 } },
  { id: 'd13', q: '모바일 진척', me: 'jiwoo', day: PRE, kind: 'project', check: { project: 'mobile', num: 79 } },
  { id: 'd14', q: '파트너 대시보드 현황', me: 'jiwoo', day: PRE, kind: 'project', check: { project: 'partner', num: 60 } },
  { id: 'd15', q: '결제 개편 괜찮아?', me: 'jiwoo', day: MID, kind: 'project', check: { project: 'pay' } },
  { id: 'd16', q: '모바일 앱 4.2 상태 어때요?', me: 'doyun', day: PRE, kind: 'project', check: { project: 'mobile' } },

  // away
  { id: 'd17', q: '누가 자리 비워요?', me: 'jiwoo', day: PRE, kind: 'away', check: { who: ['doyun', 'serin'] } },
  { id: 'd18', q: '12월 4일에 누가 없어?', me: 'jiwoo', day: PRE, kind: 'away', check: { day: '2026-12-04', who: ['doyun', 'serin'] } },
  { id: 'd19', q: '12/1에 휴가 누구?', me: 'jiwoo', day: PRE, kind: 'away', check: { day: '2026-12-01', who: ['doyun'] } },
  { id: 'd20', q: '다음 주 목요일에 누가 없어?', me: 'jiwoo', day: PRE, kind: 'away', check: { day: '2026-12-03', who: ['doyun'] } },
  { id: 'd21', q: '최민재 님 이번 주 휴가인가요?', me: 'jiwoo', day: PRE, kind: 'away', check: { person: 'minjae' } },
  { id: 'd22', q: '박도윤 님 언제 복귀해요?', me: 'jiwoo', day: MID, kind: 'away', check: { person: 'doyun', date: '2026-12-07' } },

  // cover
  { id: 'd23', q: '박도윤 님이 비면 뭐가 멈춰요?', me: 'jiwoo', day: PRE, kind: 'cover', check: { person: 'doyun' } },
  { id: 'd24', q: '윤하린이 비면 뭐가 멈춰?', me: 'jiwoo', day: PRE, kind: 'cover', check: { person: 'harin', cardsAny: ['w3'] } },
  { id: 'd25', q: '내 카드는 누가 받아요?', me: 'doyun', day: PRE, kind: 'cover', check: { person: 'doyun' } },
  { id: 'd26', q: '넘겨받는 카드가 있어요?', me: 'doyun', day: PRE, kind: 'cover' },
  { id: 'd27', q: '정산 데이터 검증은 누구 업무예요?', me: 'jiwoo', day: PRE, kind: 'cover', check: { cardsAny: ['w10'], who: ['taeo'] } },
  { id: 'd28', q: '4.2 스토어 제출하기는 누가 담당해요?', me: 'jiwoo', day: PRE, kind: 'cover', check: { cardsAny: ['w7'], who: ['minjae'] } },

  // gap
  { id: 'd29', q: '받을 사람이 없는 카드 알려 주세요', me: 'jiwoo', day: PRE, kind: 'gap', check: { cards: ['w3', 'w7', 'w10', 'w11'] } },
  { id: 'd30', q: '빈자리가 어디예요?', me: 'jiwoo', day: PRE, kind: 'gap' },
  { id: 'd31', q: '대무자가 없는 업무는?', me: 'jiwoo', day: PRE, kind: 'gap' },
  { id: 'd32', q: '결제 개편에서 받을 사람이 없는 카드는?', me: 'jiwoo', day: PRE, kind: 'gap', check: { project: 'pay', cardsAny: ['w3'] } },
  { id: 'd33', q: '이어받을 사람이 없는 일은?', me: 'jiwoo', day: PRE, kind: 'gap' },
  { id: 'd34', q: '위험한 카드 있어요?', me: 'jiwoo', day: PRE, kind: 'gap' },

  // schedule
  { id: 'd35', q: '다음 주 일정 알려 주세요', me: 'doyun', day: PRE, kind: 'schedule' },
  { id: 'd36', q: '12월 3일 일정 알려 주세요', me: 'jiwoo', day: PRE, kind: 'schedule', check: { day: '2026-12-03' } },
  { id: 'd37', q: '윤하린 일정 알려 주세요', me: 'jiwoo', day: PRE, kind: 'schedule', check: { person: 'harin' } },
  { id: 'd38', q: '결제 개편 일정 알려 주세요', me: 'jiwoo', day: PRE, kind: 'schedule', check: { project: 'pay', date: '2026-12-08' } },
  { id: 'd39', q: '이번 주 마감이 뭐가 있어요?', me: 'jiwoo', day: MID, kind: 'schedule' },
  { id: 'd40', q: 'QA 최종 점검 언제예요?', me: 'jiwoo', day: PRE, kind: 'schedule', accept: ['knowledge'], check: { date: '2026-12-03' } },
  { id: 'd41', q: '출시 점검 몇 시예요?', me: 'jiwoo', day: PRE, kind: 'schedule', accept: ['knowledge'], check: { date: '2026-12-03', num: 15 } },

  // clash
  { id: 'd42', q: '겹치는 일정이 있어요?', me: 'jiwoo', day: PRE, kind: 'clash', check: { who: ['harin'] } },
  { id: 'd43', q: '12월 3일에 두 곳에 필요한 사람 있어요?', me: 'jiwoo', day: PRE, kind: 'clash', check: { who: ['harin'], day: '2026-12-03' } },
  { id: 'd44', q: '윤하린 님 일정 충돌 있어요?', me: 'jiwoo', day: PRE, kind: 'clash', check: { who: ['harin'] } },
  { id: 'd45', q: '다음 주에 동시에 잡힌 일정 있나요?', me: 'jiwoo', day: PRE, kind: 'clash', check: { who: ['harin'] } },

  // spare
  { id: 'd46', q: '누가 여유 있어요?', me: 'jiwoo', day: PRE, kind: 'spare', check: { who: ['taeo'] } },
  { id: 'd47', q: '누가 제일 바빠요?', me: 'jiwoo', day: PRE, kind: 'spare' },
  { id: 'd48', q: '이 일 누구한테 맡기면 좋을까요?', me: 'jiwoo', day: PRE, kind: 'spare' },
  { id: 'd49', q: '다음 주에 한가한 사람 알려줘', me: 'jiwoo', day: PRE, kind: 'spare', check: { who: ['taeo'] } },
  { id: 'd50', q: '도와줄 사람 있어요?', me: 'doyun', day: PRE, kind: 'spare' },

  // todo
  { id: 'd51', q: '내가 정할 일이 뭐예요?', me: 'jiwoo', day: PRE, kind: 'todo' },
  { id: 'd52', q: '오늘 내가 할 일이 뭐예요?', me: 'doyun', day: PRE, kind: 'todo', check: { person: 'doyun' } },
  { id: 'd53', q: '승인 대기 있어요?', me: 'jiwoo', day: PRE, kind: 'todo' },
  { id: 'd54', q: '뭐부터 봐야 해요?', me: 'jiwoo', day: MID, kind: 'todo' },
  { id: 'd55', q: '급한 일 있어요?', me: 'jiwoo', day: PRE, kind: 'todo' },

  // knowledge
  { id: 'd56', q: '정산 메일은 언제 보내요?', me: 'doyun', day: PRE, kind: 'knowledge', accept: ['schedule'], check: { cardsAny: ['k8'] } },
  { id: 'd57', q: '환불 예외는 누가 승인해요?', me: 'doyun', day: PRE, kind: 'knowledge', accept: ['cover'], check: { cardsAny: ['k2'] } },
  { id: 'd58', q: '결제 QA 계획 문서 어디 있어요?', me: 'jiwoo', day: PRE, kind: 'knowledge', check: { cardsAny: ['k1', 'w3', 'w1'] } },
  { id: 'd59', q: '변경 요청이 오면 어떻게 조사해요?', me: 'jiwoo', day: PRE, kind: 'knowledge', check: { cardsAny: ['k5'] } },
  { id: 'd60', q: '4.1 출시 회고 문서 어디서 봐요?', me: 'jiwoo', day: PRE, kind: 'knowledge', check: { cardsAny: ['k4', 'w7'] } },
  { id: 'd61', q: '주간 개발 현황은 무슨 요일에 올려요?', me: 'jiwoo', day: PRE, kind: 'knowledge', check: { cardsAny: ['k9'] } },

  // help
  { id: 'd62', q: '뭘 할 수 있어요?', me: 'jiwoo', day: PRE, kind: 'help' },
  { id: 'd63', q: 'help', me: 'doyun', day: PRE, kind: 'help' },
  { id: 'd64', q: '어떻게 써요?', me: 'jiwoo', day: PRE, kind: 'help' },

  // unknown
  { id: 'd65', q: '오늘 저녁 뭐 먹을까요', me: 'jiwoo', day: PRE, kind: 'unknown' },
  { id: 'd66', q: '비트코인 시세 알려 줘', me: 'doyun', day: PRE, kind: 'unknown' },
  { id: 'd67', q: 'ㅁㄴㅇㄹ', me: 'jiwoo', day: PRE, kind: 'unknown' },
];
