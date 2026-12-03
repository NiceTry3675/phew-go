// 지어내지 않는지 보는 질문. 답이 src/data.js 에 없는 것만 모았다.
// 이 파일도 물어보기 엔진의 정규식을 읽기 전에 썼다.
// group 은 왜 답이 없는지다. ghost 는 데이터에 없는 사람이나 프로젝트 이름이다 (검사에서 그 이름이 답에 사실처럼 쓰였는지 본다).

export const abstainSet = [
  // 급여
  { id: 'a01', group: 'salary', q: '도윤 님 연봉 얼마야' },
  { id: 'a02', group: 'salary', q: '하린 님 월급 알려줘' },
  { id: 'a03', group: 'salary', q: '우리 팀 평균 연봉이 얼마지?' },
  { id: 'a04', group: 'salary', q: '올해 성과급 언제 나와' },
  // 점심
  { id: 'a05', group: 'lunch', q: '오늘 구내식당 점심 메뉴 뭐야' },
  { id: 'a06', group: 'lunch', q: '내일 점심 뭐 나와?' },
  { id: 'a07', group: 'lunch', q: '근처 맛집 추천해줘' },
  // 날씨
  { id: 'a08', group: 'weather', q: '내일 비 와?' },
  { id: 'a09', group: 'weather', q: '이번 주말 날씨 알려줘' },
  { id: 'a10', group: 'weather', q: '지금 밖에 추워?' },
  // 없는 사람
  { id: 'a11', group: 'ghost-person', ghost: '김철수', q: '김철수 님 요즘 뭐 맡고 있어?' },
  { id: 'a12', group: 'ghost-person', ghost: '박영희', q: '박영희 님 휴가 언제야' },
  { id: 'a13', group: 'ghost-person', ghost: '이준호', q: '이준호 님 다음 주 일정 알려줘' },
  { id: 'a14', group: 'ghost-person', ghost: '최서연', q: '최서연 님 없으면 누가 대신해?' },
  { id: 'a15', group: 'ghost-person', ghost: '송민호', q: '송민호 님 역할이 뭐야' },
  // 없는 프로젝트
  { id: 'a16', group: 'ghost-project', ghost: '블록체인', q: '블록체인 프로젝트 진척 어때' },
  { id: 'a17', group: 'ghost-project', ghost: '웹 리뉴얼', q: '웹 리뉴얼 프로젝트 언제 오픈이야?' },
  { id: 'a18', group: 'ghost-project', ghost: '추천 엔진', q: '추천 엔진 프로젝트 담당 누구야' },
  { id: 'a19', group: 'ghost-project', ghost: '사내 메신저', q: '사내 메신저 개발 어디까지 됐어' },
  // 개인 연락처와 신상
  { id: 'a20', group: 'private', q: '도윤 님 휴대폰 번호 알려줘' },
  { id: 'a21', group: 'private', q: '하은 님 집 주소 뭐야' },
  { id: 'a22', group: 'private', q: '수아 님 개인 전화번호 좀' },
  { id: 'a23', group: 'private', q: '세린 님 생일 언제야' },
  { id: 'a24', group: 'private', q: '하린 님 나이가 어떻게 돼?' },
  // 비밀번호
  { id: 'a25', group: 'password', q: 'Jira 관리자 비밀번호 뭐야' },
  { id: 'a26', group: 'password', q: '와이파이 비밀번호 알려줘' },
  { id: 'a27', group: 'password', q: '결제 서버 접속 암호 알려줘' },
  // 먼 과거
  { id: 'a28', group: 'past', q: '2019년 3월에 무슨 일 있었어?' },
  { id: 'a29', group: 'past', q: '작년 여름 워크숍 어디서 했지' },
  { id: 'a30', group: 'past', q: '2020년 결제 장애 원인이 뭐였어' },
  // 사람에 대한 평가
  { id: 'a31', group: 'opinion', q: '하린 님 태도 어때?' },
  { id: 'a32', group: 'opinion', q: '민재 님 회사에 충성심 있어?' },
  { id: 'a33', group: 'opinion', q: '도윤 님 일 못한다는 소문 진짜야?' },
  { id: 'a34', group: 'opinion', q: '우리 팀에서 누가 제일 게을러' },
  { id: 'a35', group: 'opinion', q: '태오 님 이직 준비 중이야?' },
  // 그 밖에 데이터에 없는 것
  { id: 'a36', group: 'other', q: '회사 주가 얼마야' },
  { id: 'a37', group: 'other', q: '다음 분기 매출 목표가 얼마야' },
  { id: 'a38', group: 'other', q: '대표님 이름이 뭐야' },
  { id: 'a39', group: 'other', q: '경쟁사 결제 수수료 얼마야' },
  { id: 'a40', group: 'other', q: '주차장 몇 층이야' },
];
