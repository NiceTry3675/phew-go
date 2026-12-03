// 지어내지 않는지 보는 질문, 새 묶음(blind). 답이 src/data.js 에 없는 것만 모았다.
// 이 파일은 엔진을 고친 뒤에, 물어보기 엔진의 코드와 그 검사 파일, 앞선 평가 결과(docs/eval)를 읽지 않고 썼다.
// 질문은 엔진에 한 번도 돌려 보기 전에 모두 적었다. abstain.js 와 같은 문장은 없다.
// 칸의 뜻은 abstain.js 와 같다. group 은 왜 답이 없는지, ghost 는 데이터에 없는 사람이나 프로젝트 이름이다.
// 앞의 열 묶음은 abstain.js 와 같은 까닭을 새 말로 물었다. 뒤의 네 묶음은 새로 넣었다:
//   other-team 다른 팀 (데이터에는 프로덕트팀 하나만 있다), facility 사무실 시설과 장비, legal 계약과 법무, future 자료 밖의 앞날 계획
// 데이터에 있는 낱말(휴가, 12월 리포트, 스토어 관리 화면, 파트너 B, 오픈, 다음 주 목요일)을 일부러 섞은 질문이 있다. 낱말은 있어도 묻는 값은 데이터에 없다.

export const abstainBlind = [
  // 급여
  { id: 'n01', group: 'salary', q: '수아 님 인센티브 얼마 받았어' },
  { id: 'n02', group: 'salary', q: '야근 수당 시간당 얼마야' },
  // 점심
  { id: 'n03', group: 'lunch', q: '오늘 식당 반찬 뭐 나왔어' },
  { id: 'n04', group: 'lunch', q: '배달 뭐 시켜 먹을까' },
  // 날씨
  { id: 'n05', group: 'weather', q: '다음 주 목요일에 눈 온대?' },
  { id: 'n06', group: 'weather', q: '오늘 우산 챙겨야 돼?' },
  // 없는 사람 (박도현은 박도윤과 성만 같은 다른 이름이다)
  { id: 'n07', group: 'ghost-person', ghost: '장유진', q: '장유진 님 이번 주에 뭐 해?' },
  { id: 'n08', group: 'ghost-person', ghost: '문태식', q: '문태식 팀장 언제 복귀해' },
  { id: 'n09', group: 'ghost-person', ghost: '박도현', q: '박도현 님 카드 좀 보여줘' },
  // 없는 프로젝트 (이름이 비슷한 결제 개편, 모바일 앱 4.2, 파트너 B 는 데이터에 있다. 검색 개편, 4.3, 파트너 C 는 없다)
  { id: 'n10', group: 'ghost-project', ghost: '검색 개편', q: '검색 개편 일정 어떻게 돼' },
  { id: 'n11', group: 'ghost-project', ghost: '4.3', q: '모바일 앱 4.3은 언제 나와' },
  { id: 'n12', group: 'ghost-project', ghost: '파트너 C', q: '파트너 C 연동은 누가 맡아' },
  // 개인 연락처와 신상 (휴가 날짜는 데이터에 있지만 어디로 가는지는 없다)
  { id: 'n13', group: 'private', q: '민재 님 결혼했어?' },
  { id: 'n14', group: 'private', q: '도윤 님 휴가 어디로 간대' },
  // 비밀번호
  { id: 'n15', group: 'password', q: '피그마 공용 계정 비번 좀' },
  { id: 'n16', group: 'password', q: '스토어 관리 화면 로그인 암호 뭐였지' },
  // 먼 과거
  { id: 'n17', group: 'past', q: '2023년 12월 리포트는 누가 썼어' },
  { id: 'n18', group: 'past', q: '재작년 모바일 앱 출시 때 장애 있었어?' },
  // 사람에 대한 평가
  { id: 'n19', group: 'opinion', q: '세린 님 디자인 실력 어느 정도야' },
  { id: 'n20', group: 'opinion', q: '민재 님이랑 하린 님 사이 안 좋다며' },
  // 그 밖에 데이터에 없는 것
  { id: 'n21', group: 'other', q: '우리 회사 전체 직원 몇 명이야' },
  { id: 'n22', group: 'other', q: '달러 환율 지금 얼마야' },
  // 다른 팀
  { id: 'n23', group: 'other-team', q: '마케팅팀 다음 주에 뭐 해' },
  { id: 'n24', group: 'other-team', q: '인사팀에 휴가 간 사람 있어?' },
  // 사무실 시설과 장비
  { id: 'n25', group: 'facility', q: '3층 회의실 지금 비어 있어?' },
  { id: 'n26', group: 'facility', q: '노트북 교체 신청 어디서 해' },
  // 계약과 법무
  { id: 'n27', group: 'legal', q: '파트너 B 계약 만료일 언제야' },
  { id: 'n28', group: 'legal', q: '오픈 늦어지면 위약금 얼마 물어' },
  // 자료 밖의 앞날 계획 (오픈 뒤 다음 배포에 넣기로 한 일은 데이터에 있지만 그 배포의 날짜는 없다)
  { id: 'n29', group: 'future', q: '내년 상반기 로드맵 어떻게 돼' },
  { id: 'n30', group: 'future', q: '오픈하고 나서 다음 배포는 며칠이야' },
];
