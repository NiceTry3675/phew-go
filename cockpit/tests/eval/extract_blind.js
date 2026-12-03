// 카드 만들기(extractInput) 평가용 입력과 정답, 새 묶음(blind). 메일, 메신저 글, 이름표가 붙은 메모, 번호가 붙은 순서, 파일 한 건.
// 이 파일은 엔진을 고친 뒤에, 카드 만들기 코드와 그 검사 파일, 앞선 평가 결과(docs/eval)를 읽지 않고 썼다.
// 입력과 정답은 엔진에 한 번도 돌려 보기 전에 모두 적었다. extract_set.js 와 같은 입력은 없다.
// 정답(gold)은 글을 읽고 붙였다. 엔진 출력을 보고 붙이지 않았다. 칸의 뜻은 extract_set.js 와 같다. 사람과 프로젝트는 src/data.js 에 있는 것만 썼다.
//   due      기한 (ISO 날짜). 글에 기한이 없으면 빈 문자열. 날짜가 둘이면 해 달라는 일의 기한(까지)을 적었다
//   people   글에 나온 사람의 id (이름 두 자만 적힌 사람도 넣는다)
//   files    글에 나온 파일 이름 (올린 파일 자체도 넣는다). 확장자가 붙은 것만 파일로 본다
//   steps    번호가 붙은 순서의 개수
//   why, caution, faq   그 내용이 이름표와 함께 글에 있는지
// 까다롭지만 사람이 읽으면 헷갈리지 않는 경우를 섞었다.
//   날짜가 아닌 숫자: 개수, 시각, 걸리는 날 수(3일), 백분율, 판 번호, 날 없이 달만 적힌 제목(12월 리포트)
//   보낸 날짜 머리말과 진짜 기한이 함께 있는 메일 (y01), 나가는 날과 의견 기한이 함께 있는 메일 (y06)
//   이름 두 자에 님을 붙여 부른 사람 (y02, y03, y08, y09, y11), 사람 이름과 글자가 같은 낱말 "지우지 말고" (y08)
//   판 번호가 든 파일 이름 (y01, y03, y04, y06, y12), 날짜가 하나도 없는 입력 (y02, y05, y09, y12)
//   월과 일을 점으로 이은 날짜 12.4(금) (y11)
// 요일은 2026년 달력과 맞췄다 (11월 27일이 금요일).

export const extractBlind = [
  { id: 'y01', kind: 'paste', name: '메일: 결제 정책 문서 개정 검토 요청',
    text: '제목: 결제 정책 문서 개정 검토 요청\n보낸 사람: 박도윤\n보낸 날짜: 2026년 11월 26일 (목) 오후 4:12\n환불 기준 문구를 고쳤습니다. 12월 11일(금)까지 검토 의견 부탁드립니다.\n첨부: 결제 정책 문서 v3.docx\n윤하린 님도 같이 봐 주세요.',
    gold: { due: '2026-12-11', people: ['doyun', 'harin'], files: ['결제 정책 문서 v3.docx'], steps: 0, why: false, caution: false, faq: false } },
  { id: 'y02', kind: 'paste', name: '메신저: 리포트 목차',
    text: '수아 님, 12월 리포트 목차 먼저 잡아 둘게요. 표는 3개, 그래프는 2개 넣을 생각이에요. 태오 님 집계 받으면 채울게요',
    gold: { due: '', people: ['sua', 'taeo'], files: [], steps: 0, why: false, caution: false, faq: false } },
  { id: 'y03', kind: 'paste', name: '메신저: 스토어 설명문 확인',
    text: '민재 님, 12/2(수)까지 확인 부탁드려요. 스토어 설명문 v2.txt 올려 뒀어요. 세린 님이 문구 봐 주셨어요',
    gold: { due: '2026-12-02', people: ['minjae', 'serin'], files: ['스토어 설명문 v2.txt'], steps: 0, why: false, caution: false, faq: false } },
  { id: 'y04', kind: 'paste', name: '노하우: 주간 개발 현황',
    text: '제목: 주간 개발 현황 올리기\n왜: 월요일 아침에 팀이 가장 먼저 보는 글이에요\n언제: 11월 30일\n누가: 박도윤 님\n자료: 주간 현황 양식 v2.docx\n1. Jira에서 지난주 배포 3건과 장애를 모아요\n2. 양식에 채우고 막힌 일은 맨 위에 둬요\n3. 10:00 전에 #dev-weekly에 올려요\n조심: 원인이 확인되지 않은 장애는 원인을 적지 않아요',
    gold: { due: '2026-11-30', people: ['doyun'], files: ['주간 현황 양식 v2.docx'], steps: 3, why: true, caution: true, faq: false } },
  { id: 'y05', kind: 'paste', name: '메모: 변경 요청 순서',
    text: '변경 요청 받았을 때 하는 순서\n1) 접수했다고만 답해요\n2) 보드에서 관련 작업과 마감을 찾아요\n3) 검증할 사람의 그 주 일정을 봐요\n4) 정리해서 한지우 님에게 올려요\n주의: 화면 추가는 3일, 문구 변경은 반나절로 봐요. 모르면 추정하지 않아요',
    gold: { due: '', people: ['jiwoo'], files: [], steps: 4, why: false, caution: true, faq: false } },
  { id: 'y06', kind: 'paste', name: '메일: 12월 리포트 초안 공유',
    text: '제목: 12월 리포트 초안 공유\n보낸 사람: 이수아\n12월 8일(화)에 파트너에게 나가는 리포트입니다. 초안 의견은 12월 4일(금)까지 주세요.\n첨부: 12월 리포트 초안 v0.9.pptx\n강태오 님, 정하은 님께 함께 보냅니다.',
    gold: { due: '2026-12-04', people: ['sua', 'taeo', 'haeun'], files: ['12월 리포트 초안 v0.9.pptx'], steps: 0, why: false, caution: false, faq: false } },
  { id: 'y07', kind: 'paste', name: '메일: 연동 일정안 회신 요청',
    text: '제목: 연동 일정안 회신 요청\n보낸 사람: 파트너 B 담당자\n오픈 뒤 연동 일정안을 12월 10일(목) 오전 10시까지 회신해 주시면 감사하겠습니다.\n정하은 님께도 같은 내용을 보냈습니다.',
    gold: { due: '2026-12-10', people: ['partnerb', 'haeun'], files: [], steps: 0, why: false, caution: false, faq: false } },
  { id: 'y08', kind: 'paste', name: '메신저: 시안 요청',
    text: '세린 님, 예전 시안은 지우지 말고 남겨 주세요. 새 시안은 12월 1일(화)까지 부탁드려요',
    gold: { due: '2026-12-01', people: ['serin'], files: [], steps: 0, why: false, caution: false, faq: false } },
  { id: 'y09', kind: 'paste', name: '노하우: 디자인 문의 답하기',
    text: '디자인 문의 답하는 법\n이유: 답이 늦으면 개발이 추측으로 만들어요\n물으면: 버튼 색은 어디서 봐요?\n답: 디자인 가이드의 컴포넌트 규칙에 있어요\n물으면: 가이드에 없는 문구는 어떻게 해요?\n답: 답하지 않고 민재 님에게 넘겨요\n조심: 확정되지 않은 시안은 보여 주지 않아요',
    gold: { due: '', people: ['minjae'], files: [], steps: 0, why: true, caution: true, faq: true } },
  { id: 'y10', kind: 'paste', name: '메일: 오픈 공지 준비 순서',
    text: '제목: 오픈 공지 준비 순서\n보낸 사람: 한지우\n12월 8일(화) 오전까지 아래 순서로 준비해 주세요.\n1. 공지 문구를 정하은 님에게 확인받아요\n2. 09:30에 예약 발송을 걸어요\n3. 발송 뒤 30분 동안 문의 채널을 봐요\n자료: 오픈 공지 문구.docx',
    gold: { due: '2026-12-08', people: ['jiwoo', 'haeun'], files: ['오픈 공지 문구.docx'], steps: 3, why: false, caution: false, faq: false } },
  { id: 'y11', kind: 'paste', name: '메신저: 재시험 결과',
    text: '하린 님, 재시험 결과는 12.4(금)까지 부탁드려요. 실패율이 0.5%를 넘는 항목만 적어 주시면 돼요',
    gold: { due: '2026-12-04', people: ['harin'], files: [], steps: 0, why: false, caution: false, faq: false } },
  { id: 'y12', kind: 'file', name: '모바일 4.2 출시 체크리스트 v2.xlsx', text: '',
    gold: { due: '', people: [], files: ['모바일 4.2 출시 체크리스트 v2.xlsx'], steps: 0, why: false, caution: false, faq: false } },
];
