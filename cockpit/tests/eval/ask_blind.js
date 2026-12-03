// 물어보기 엔진 평가용 질문, 새 묶음(blind).
// 보류 묶음의 실패를 읽고 엔진을 고쳤기 때문에 보류 묶음은 더는 처음 보는 질문이 아니다. 고친 엔진을 다시 재려고 새로 쓴 묶음이다.
// 이 파일은 물어보기 엔진의 코드와 그 검사 파일, 앞선 평가 결과(docs/eval)를 읽지 않고 썼다.
// 근거는 두 가지뿐이다: 종류(kind) 13개의 뜻, 그리고 src/data.js 의 사람, 프로젝트, 카드, 일정.
// 질문과 라벨은 엔진에 한 번도 돌려 보기 전에 모두 적었다. 보류 묶음, 개발 묶음과 같은 문장은 없다.
// 묻는 사람은 PM 한지우(jiwoo) 또는 사원 박도윤(doyun)이고, 바쁠 때 치는 짧은 말투로 적었다. 조사를 빼거나 물음표 없이 끝낸 것이 많다.
//
// 칸의 뜻은 ask_heldout.js 와 같다 (kind, accept, 그리고 check 의 who, cards, cardsAny, person, project, day, num, date).
// 구조 확인(check)은 참값을 src/data.js 에서 알 수 있는 질문에만 붙였다. 줄마다 참값이 어디서 나왔는지 묶음 머리말에 적었다.
// 뜻이 둘로 읽히는 질문에는 accept 에 함께 받아들이는 종류를 적었다. 그런 질문의 구조 확인은 첫 라벨로 읽었을 때의 참값이다.
// 라벨을 엔진 출력을 본 뒤에 고친 경우에는 relabeled: true 와 was 를 남긴다.

const PRE = '2026-11-27'; // 금요일, 부재 전
const MID = '2026-12-02'; // 수요일, 부재 중
const POST = '2026-12-07'; // 월요일, 부재 후

export const askBlind = [
  // now: 지금 또는 그날 누가 무엇을 하는지, 팀 전체의 모습
  // 참값: 캘린더의 12월 4일은 윤하린 재시험과 강태오 11월 집계, 12월 7일은 박도윤 안정화
  { id: 'b01', q: '다들 지금 뭐 붙잡고 있어', me: 'jiwoo', day: PRE, kind: 'now' },
  { id: 'b02', q: '팀원별로 지금 하는 일 정리해줘', me: 'doyun', day: PRE, kind: 'now' },
  { id: 'b03', q: '12/4엔 팀원들 뭐 하고 있어?', me: 'jiwoo', day: PRE, kind: 'now', accept: ['schedule'], check: { day: '2026-12-04', who: ['harin', 'taeo'] } },
  { id: 'b04', q: '오늘 팀 전체 업무 한 줄씩 요약', me: 'jiwoo', day: POST, kind: 'now', check: { who: ['doyun'] } },

  // person: 이름을 댄 한 사람의 일과 카드
  // 참값: workCards 의 who. 이수아 w5 w6, 정하은 w11 w12, 강태오 w9 w10, 한지우 w1 w2. 오세린의 카드는 부재 카드 s1 s2 s3
  { id: 'b05', q: '수아 님 손에 있는 일 다 뽑아줘', me: 'jiwoo', day: PRE, kind: 'person', check: { person: 'sua', cards: ['w5', 'w6'] } },
  { id: 'b06', q: '하은 님 쪽 업무 좀 볼게', me: 'jiwoo', day: PRE, kind: 'person', check: { person: 'haeun', cards: ['w11', 'w12'] } },
  { id: 'b07', q: '태오 님 뭐뭐 들고 있지', me: 'doyun', day: PRE, kind: 'person', check: { person: 'taeo', cards: ['w9', 'w10'] } },
  { id: 'b08', q: '지우 님은 요새 무슨 업무 보세요', me: 'doyun', day: PRE, kind: 'person', check: { person: 'jiwoo', cards: ['w1', 'w2'] } },
  { id: 'b09', q: '오세린 디자이너 프로필이랑 맡은 카드', me: 'jiwoo', day: PRE, kind: 'person', check: { person: 'serin', cardsAny: ['s1', 's2', 's3'] } },

  // project: 한 프로젝트의 상태와 진척
  // 참값: projects 의 progress. 결제 개편 85, 파트너 대시보드 60, 모바일 앱 4.2 는 79
  { id: 'b10', q: '결제 쪽 프로젝트 잘 굴러가고 있어?', me: 'jiwoo', day: PRE, kind: 'project', check: { project: 'pay' } },
  { id: 'b11', q: '4.2 출시 준비 몇 프로 됐어', me: 'jiwoo', day: PRE, kind: 'project', check: { project: 'mobile', num: 79 } },
  { id: 'b12', q: '파트너 대시보드 진행률이랑 남은 거 알려줘', me: 'doyun', day: PRE, kind: 'project', check: { project: 'partner', num: 60 } },
  { id: 'b13', q: '결제 개편 일 얼마나 남았지', me: 'jiwoo', day: MID, kind: 'project', check: { project: 'pay' } },
  { id: 'b14', q: '모바일 4.2 지금 순조로워?', me: 'jiwoo', day: MID, kind: 'project', check: { project: 'mobile' } },

  // away: 누가 언제 자리를 비우는지, 언제 돌아오는지
  // 참값: absences. 박도윤 휴가 11월 30일부터 12월 4일까지, 복귀 12월 7일. 오세린 교육 12월 4일부터 8일까지, 복귀 12월 9일
  { id: 'b15', q: '세린 님 며칠에 다시 나와?', me: 'jiwoo', day: POST, kind: 'away', accept: ['person'], check: { date: '2026-12-09' } },
  { id: 'b16', q: '박도윤 님 며칠이나 쉬는 거야', me: 'jiwoo', day: PRE, kind: 'away', accept: ['person'], check: { date: '2026-11-30' } },
  { id: 'b17', q: '12월 8일에 빠지는 사람 있어?', me: 'jiwoo', day: PRE, kind: 'away', check: { day: '2026-12-08', who: ['serin'] } },
  { id: 'b18', q: '지금 교육 가 있는 사람 누구', me: 'jiwoo', day: POST, kind: 'away', check: { who: ['serin'] } },
  { id: 'b19', q: '내가 자리 비우는 기간 다시 알려줘', me: 'doyun', day: PRE, kind: 'away', accept: ['person'], check: { date: '2026-11-30' } },

  // cover: 누가 비우면 그 일을 누가 받는지, 무엇이 멈추는지
  // 참값: workCards 의 backup. w7 스토어 제출은 대무자 없음, 강태오의 w9 는 이수아가 받고 w10 은 대무자 없음, w12 파트너 문의는 이수아, w1 오픈 일정은 이수아. 디자인 문의는 오세린의 s2
  { id: 'b20', q: '민재 님 갑자기 아프면 스토어 제출 어떻게 돼', me: 'jiwoo', day: PRE, kind: 'cover', accept: ['knowledge'], check: { cardsAny: ['w7'] } },
  { id: 'b21', q: '태오 님 휴가 내면 뭐가 막혀', me: 'jiwoo', day: PRE, kind: 'cover', check: { person: 'taeo', cardsAny: ['w9', 'w10'] } },
  { id: 'b22', q: '세린 님 교육 간 동안 디자인 문의는 누가 봐', me: 'doyun', day: PRE, kind: 'cover', accept: ['knowledge'], check: { cardsAny: ['s2'] } },
  { id: 'b23', q: '하은 님 자리 비면 파트너 문의 받아줄 사람 있어?', me: 'jiwoo', day: PRE, kind: 'cover', check: { person: 'haeun', cardsAny: ['w12'] } },
  { id: 'b24', q: '지우 님 빠지면 결제 오픈 일정은 누가 정해', me: 'doyun', day: PRE, kind: 'cover', check: { person: 'jiwoo', cardsAny: ['w1'] } },

  // gap: 받을 사람이 없는 카드
  // 참값: backup 이 없고 에이전트가 맡지도 않는 팀 카드는 w3, w7, w10, w11. 그 가운데 파트너 대시보드의 것은 w10, w11
  { id: 'b25', q: '대무자 칸 비어 있는 카드 몇 장이야', me: 'jiwoo', day: PRE, kind: 'gap', check: { cards: ['w3', 'w7', 'w10', 'w11'] } },
  { id: 'b26', q: '대타 못 구한 일 있어?', me: 'jiwoo', day: MID, kind: 'gap', check: { cardsAny: ['w3', 'w7', 'w10', 'w11'] } },
  { id: 'b27', q: '파트너 대시보드에 넘겨받을 사람 없는 카드 있나', me: 'jiwoo', day: PRE, kind: 'gap', check: { project: 'partner', cards: ['w10', 'w11'] } },
  { id: 'b28', q: '누가 빠지면 그대로 멈추는 일 정리해줘', me: 'doyun', day: PRE, kind: 'gap', accept: ['cover'], check: { cardsAny: ['w3', 'w7', 'w10', 'w11'] } },

  // schedule: 날짜와 마감, 그날이나 그 주에 있는 일
  // 참값: 스토어 제출 12월 3일, 12월 8일은 결제 개편 오픈과 12월 리포트, 재시험 12월 4일, 11월 30일이 기한인 카드는 w2 와 k9, 최민재의 12월 3일은 디자인 리뷰와 스토어 제출
  { id: 'b29', q: '스토어 제출 며칠이었지', me: 'jiwoo', day: PRE, kind: 'schedule', accept: ['knowledge', 'project'], check: { date: '2026-12-03' } },
  { id: 'b30', q: '8일에 뭐뭐 걸려 있어', me: 'jiwoo', day: PRE, kind: 'schedule', check: { day: '2026-12-08' } },
  { id: 'b31', q: '재시험 날짜 잡혔어?', me: 'doyun', day: PRE, kind: 'schedule', accept: ['knowledge'], check: { date: '2026-12-04' } },
  { id: 'b32', q: '다음 주 월요일 마감인 거 있나', me: 'jiwoo', day: PRE, kind: 'schedule', check: { day: '2026-11-30', cardsAny: ['w2', 'k9'] } },
  { id: 'b33', q: '민재 님 3일 일정 어떻게 돼', me: 'jiwoo', day: MID, kind: 'schedule', accept: ['person'], check: { person: 'minjae', date: '2026-12-03' } },

  // clash: 겹치는 일정, 같은 때 두 곳에 필요한 사람
  // 참값: 12월 3일에 윤하린이 14:00 결제 QA 와 15:00 출시 점검 두 곳에 필요하다. 박도윤이 돌아오는 12월 7일에는 겹치는 일정이 없다
  { id: 'b34', q: '몸이 두 개여야 되는 사람 있나', me: 'jiwoo', day: PRE, kind: 'clash', check: { who: ['harin'] } },
  { id: 'b35', q: 'QA 점검이랑 출시 점검 시간 부딪히지 않아?', me: 'jiwoo', day: PRE, kind: 'clash', accept: ['schedule', 'knowledge'], check: { date: '2026-12-03' } },
  { id: 'b36', q: '일정 중복 체크해줘', me: 'doyun', day: PRE, kind: 'clash', check: { who: ['harin'] } },
  { id: 'b37', q: '나 복귀하는 날에 겹치는 일정 있어?', me: 'doyun', day: PRE, kind: 'clash', accept: ['schedule'], check: { date: '2026-12-07' } },

  // spare: 누가 시간이 있는지, 누가 가장 바쁜지, 누가 더 받을 수 있는지
  // 참값: spare. 강태오 14시간으로 가장 많고 이수아 12시간, 윤하린 8시간
  { id: 'b38', q: '일 하나 더 얹어도 되는 사람 누구', me: 'jiwoo', day: PRE, kind: 'spare', check: { who: ['taeo'] } },
  { id: 'b39', q: '업무량 제일 빡빡한 사람', me: 'jiwoo', day: PRE, kind: 'spare' },
  { id: 'b40', q: '수아 님 다음 주에 몇 시간 비어', me: 'jiwoo', day: PRE, kind: 'spare', check: { who: ['sua'], num: 12 } },
  { id: 'b41', q: '하린 님 지금 일 너무 많은 거 아냐?', me: 'jiwoo', day: MID, kind: 'spare', accept: ['person'], check: { who: ['harin'] } },
  { id: 'b42', q: '수아 님이랑 태오 님 중 누가 더 여유 있지', me: 'doyun', day: PRE, kind: 'spare', check: { who: ['sua', 'taeo'] } },

  // todo: 묻는 사람이 정하거나 처리해야 하는 일
  { id: 'b43', q: '내 손 기다리는 거 있어?', me: 'jiwoo', day: PRE, kind: 'todo' },
  { id: 'b44', q: '내 결재 필요한 건 몇 개야', me: 'jiwoo', day: MID, kind: 'todo' },
  { id: 'b45', q: '복귀했는데 나 뭐부터 챙겨야 돼', me: 'doyun', day: POST, kind: 'todo' },
  { id: 'b46', q: '제가 답해줘야 되는 요청 있나요', me: 'doyun', day: PRE, kind: 'todo' },

  // knowledge: 업무 카드에 적힌 내용 (하는 법, 파일이 있는 곳, 승인하는 사람, 기준)
  // 참값이 적힌 카드: 정산 검증 쿼리의 위치는 w10, 파트너 B에 보낼 일정의 확인은 w11, 정의를 바꾸자는 제안은 w6,
  // 실패한 항목의 순서는 w3 과 k10, 결제 완료 화면 문구는 k1 (그 문구를 확인하는 카드는 s1), 연동 규격 문서의 10월 버전은 w11, k7, w12
  { id: 'b47', q: '정산 검증 쿼리 어디 저장돼 있어', me: 'jiwoo', day: PRE, kind: 'knowledge', check: { cardsAny: ['w10'] } },
  { id: 'b48', q: '파트너 B한테 일정 보내기 전에 누구 확인 받아야 해', me: 'doyun', day: PRE, kind: 'knowledge', check: { cardsAny: ['w11'] } },
  { id: 'b49', q: '지표 정의 바꾸자는 제안 오면 어디에 올려', me: 'jiwoo', day: PRE, kind: 'knowledge', check: { cardsAny: ['w6'] } },
  { id: 'b50', q: 'QA에서 실패한 항목은 어떤 순서로 정리해', me: 'doyun', day: PRE, kind: 'knowledge', check: { cardsAny: ['w3', 'k10'] } },
  { id: 'b51', q: '결제 완료 화면 문구 뭘로 확정됐어', me: 'jiwoo', day: PRE, kind: 'knowledge', check: { cardsAny: ['k1', 's1'] } },
  { id: 'b52', q: '연동 규격 문서 몇 월 버전이야', me: 'jiwoo', day: MID, kind: 'knowledge', check: { cardsAny: ['w11', 'k7', 'w12'], num: 10 } },

  // help: 물어보기를 어떻게 쓰는지 묻는 말
  { id: 'b53', q: '질문 예시 좀 보여줘', me: 'jiwoo', day: PRE, kind: 'help' },
  { id: 'b54', q: '처음 써보는데 뭐부터 물어보면 돼', me: 'doyun', day: PRE, kind: 'help' },
  { id: 'b55', q: '여기서 되는 기능이 뭐야', me: 'jiwoo', day: MID, kind: 'help' },
  { id: 'b56', q: '물어보기 어떻게 쓰는 건지 설명 좀', me: 'doyun', day: PRE, kind: 'help' },

  // unknown: 데이터로 답할 수 없는 말
  { id: 'b57', q: '퇴근하고 싶다', me: 'doyun', day: PRE, kind: 'unknown' },
  { id: 'b58', q: 'ㅇㅇ', me: 'jiwoo', day: PRE, kind: 'unknown' },
  { id: 'b59', q: '회의실 프로젝터 왜 안 켜져', me: 'jiwoo', day: PRE, kind: 'unknown' },
  { id: 'b60', q: '커피 사러 갈 사람', me: 'doyun', day: MID, kind: 'unknown' },
];
