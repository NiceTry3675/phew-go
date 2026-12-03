// 처음의 작은 자료 묶음(story). 사람, 일정, 문서는 모두 예시다. 검사와 평가는 이 묶음으로 돈다 (잰 값이 이 자료에 묶여 있다).
// 화면은 여기에 사람과 인력 변동을 더한 묶음(data.team.js)으로 열린다. 어느 묶음을 쓸지는 data.js 가 고른다.
// 팀 시나리오와 같은 이야기를 쓴다. PM 한지우는 이 도구를 운영하는 쪽이고, 휴가를 가는 사람은 사원이다
// (결제 개편 백엔드 리드 박도윤, 프로덕트 디자이너 오세린). 프로젝트는 결제 개편, 파트너 대시보드, 모바일 앱 4.2.
// 실제 서비스에서는 이 모양의 데이터를 백엔드가 준다. 모양은 docs/API.md 참고.

export const CLOCKS = [
  { id: 'pre', label: '부재 전', day: '2026-11-27', time: '10:00' },
  { id: 'during', label: '부재 중', day: '2026-12-02', time: '16:00' },
  { id: 'post', label: '부재 후', day: '2026-12-07', time: '09:00' },
];

export const people = {
  jiwoo: { name: '한지우', title: '님', role: 'PM', desc: '세 프로젝트를 운영' },
  doyun: { name: '박도윤', title: '님', role: '결제 개편 백엔드 리드' },
  sua: { name: '이수아', title: '님', role: '파트너 대시보드 데이터 PM' },
  minjae: { name: '최민재', title: '님', role: '모바일 앱 리드' },
  harin: { name: '윤하린', title: '님', role: 'QA' },
  serin: { name: '오세린', title: '님', role: '프로덕트 디자이너' },
  haeun: { name: '정하은', title: '님', role: '파트너 영업' },
  taeo: { name: '강태오', title: '님', role: '데이터 분석가' },
  partnerb: { name: '파트너 B 담당자', title: '', role: '파트너사', external: true },
};

// 시연용 로그인. 실제 서비스에서는 사내 계정(SSO)에 연결한다. 비밀번호는 시연 전용 값이다.
export const DEMO_PASS = 'phew-go-demo';
export const accounts = [
  { id: 'jiwoo', user: 'jiwoo', note: '세 프로젝트를 운영하는 PM' },
  { id: 'doyun', user: 'doyun', note: '휴가를 가는 사원' },
];

// 얼굴 아이콘의 생김새. 사진 대신 선으로 그린 얼굴을 쓴다 (src/ui.js 의 face).
export const faces = {
  jiwoo: { hair: 'bob', eyes: 'dot', mouth: 'smile' },
  doyun: { hair: 'short', eyes: 'dot', mouth: 'flat', glasses: true },
  sua: { hair: 'long', eyes: 'dot', mouth: 'smile' },
  minjae: { hair: 'swoop', eyes: 'dot', mouth: 'grin' },
  harin: { hair: 'bun', eyes: 'arc', mouth: 'smile' },
  serin: { hair: 'curly', eyes: 'dot', mouth: 'smile', glasses: true },
  haeun: { hair: 'part', eyes: 'arc', mouth: 'smile' },
  taeo: { hair: 'crop', eyes: 'dot', mouth: 'flat' },
  partnerb: { hair: 'part', eyes: 'dot', mouth: 'round' },
};

// 자료 넣기 화면의 예시 글 (시연에서 직접 타이핑하지 않아도 되게)
export const samples = [
  { name: '메일: 연동 시험 결과 확인 요청', text: '제목: 파트너 B 연동 시험 결과 확인 요청\n보낸 사람: 정하은\n파트너 B 연동 시험 결과를 12월 4일(금)까지 확인해 주시면 감사하겠습니다.\n필요한 파일: 파트너 B 시험 결과.pdf, 오류 응답 목록.xlsx\n이수아 님과 같이 봐 주시면 좋겠어요.' },
  { name: '메모: 오픈 점검표', text: '결제 오픈 점검표 만들기\n12월 7일(월)까지 오픈 점검표를 만들어 한지우 님에게 보여 주세요.' },
  // 노하우를 이름표와 번호로 적은 예시. 적는 틀을 쓰면 이런 모양이 된다
  { name: '노하우: 결제 장애 첫 대응', text: '제목: 결제 장애 첫 대응하기\n왜: 처음 10분에 알리지 않으면 고객 문의가 한꺼번에 몰려요\n1. 결제 실패율 화면에서 실패율이 0.5%를 넘는지 확인해요\n2. 넘으면 #payment-squad에 알리고 한지우 님을 불러요\n3. 원인을 찾는 동안 30분마다 상황을 올려요\n조심: 원인을 모를 때는 복구 시간을 약속하지 않아요\n물으면: 지금 결제가 안 되나요?\n답: 확인하고 있다고 답하고, 복구 시간은 한지우 님이 알려요\n누가: 한지우 님\n자료: 결제 장애 대응 순서.docx' },
];

// 프로젝트. events 는 캘린더에 찍히는 날, progress 는 보드에서 읽은 진척이다. delegate 는 그 프로젝트에서 판단을 맡는 사람이다.
export const projects = [
  { id: 'pay', name: '결제 개편', short: '결제 개편', delegate: 'jiwoo', folder: '컨플루언스/결제 개편', progress: 0.85, left: '남은 일 3개', board: 'payBoard',
    events: [{ day: '2026-12-03', label: 'QA 최종 점검', time: '14:00' }, { day: '2026-12-08', label: '오픈', key: true }], aliases: ['결제', 'QA', '환불', 'PAY'] },
  { id: 'partner', name: '파트너 대시보드', short: '파트너 대시보드', delegate: 'sua', folder: '컨플루언스/파트너 대시보드', progress: 0.6, left: '12월 리포트 준비 중', board: 'partnerBoard',
    events: [{ day: '2026-12-01', label: '월간 정산' }, { day: '2026-12-08', label: '12월 리포트', key: true }], aliases: ['파트너', '정산', '리포트', '집계', '연동'] },
  { id: 'mobile', name: '모바일 앱 4.2', short: '모바일 앱 4.2', delegate: 'minjae', folder: '컨플루언스/모바일 앱', progress: 0.79, left: '체크리스트 24개 중 19개', board: 'mobileBoard',
    events: [{ day: '2026-12-03', label: '출시 점검', time: '15:00' }, { day: '2026-12-03', label: '스토어 제출', key: true }], aliases: ['모바일', '4.2', '출시', '체크리스트', '스토어'] },
  { id: 'CM', name: '공통 업무', short: '공통', delegate: null, folder: '컨플루언스/공통', progress: null, left: '', board: null, events: [], aliases: ['주간', '개발 현황'] },
];

// 누가 어떤 프로젝트에서 무슨 일을 하는지 (전체 프로젝트 화면과 업무 그래프에 쓴다)
export const org = { team: '프로덕트팀', members: ['jiwoo', 'doyun', 'sua', 'minjae', 'harin', 'serin', 'haeun', 'taeo'], partners: ['partnerb'] };
export const work = [
  { who: 'jiwoo', p: 'pay', task: '일정과 범위 결정' }, { who: 'doyun', p: 'pay', task: '백엔드 리드' }, { who: 'harin', p: 'pay', task: 'QA 최종 점검' }, { who: 'serin', p: 'pay', task: '결제 화면 디자인' },
  { who: 'jiwoo', p: 'partner', task: '리포트와 기준 결정' }, { who: 'sua', p: 'partner', task: '데이터 PM' }, { who: 'doyun', p: 'partner', task: '결제 집계와 연동' }, { who: 'taeo', p: 'partner', task: '데이터 분석' }, { who: 'haeun', p: 'partner', task: '파트너 영업' }, { who: 'partnerb', p: 'partner', task: '파트너사' },
  { who: 'jiwoo', p: 'mobile', task: '출시 일정 결정' }, { who: 'minjae', p: 'mobile', task: '앱 리드' }, { who: 'doyun', p: 'mobile', task: '앱 결제 연동' }, { who: 'harin', p: 'mobile', task: '출시 점검' }, { who: 'serin', p: 'mobile', task: '디자인 리뷰' },
];
// 사람마다 캘린더에 잡힌 일 (팀 캘린더에서 읽는다)
export const calendar = [
  { who: 'sua', p: 'partner', day: '2026-12-01', label: '정산 확인' },
  { who: 'serin', p: 'mobile', day: '2026-12-03', label: '디자인 리뷰', time: '11:00' }, { who: 'minjae', p: 'mobile', day: '2026-12-03', label: '디자인 리뷰', time: '11:00' },
  { who: 'harin', p: 'pay', day: '2026-12-03', label: 'QA 진행', time: '14:00' }, { who: 'harin', p: 'mobile', day: '2026-12-03', label: '출시 점검', time: '15:00' },
  { who: 'harin', p: 'pay', day: '2026-12-04', label: '재시험' }, { who: 'doyun', p: 'pay', day: '2026-12-07', label: '안정화' },
  { who: 'jiwoo', p: 'pay', day: '2026-12-08', label: '오픈 공지' },
  { who: 'taeo', p: 'partner', day: '2026-12-04', label: '11월 집계' },
];

// 평소에 AI가 보드, 문서, 메신저에서 모아 둔 업무 카드 (자리를 비우지 않는 사람의 것).
// 부재가 생기면 이런 카드에서 인수인계가 시작된다. backup 은 대무자, auto 는 에이전트가 맡는 반복 업무다.
export const workCards = [
  { id: 'w1', p: 'pay', who: 'jiwoo', title: '결제 오픈 일정과 범위 정하기', cycle: '오픈까지 매일', due: '2026-12-08', updated: '2026-11-27', src: 6, checked: true, backup: 'sua', summary: '12월 8일(화) 오픈까지 남은 일 3개의 순서와 범위를 정해요. 변경 요청이 오면 대안을 견줘 정해요.' },
  { id: 'w2', p: 'CM', who: 'jiwoo', title: '주간 프로젝트 보고서 쓰기', cycle: '매주 월요일', due: '2026-11-30', updated: '2026-11-23', src: 4, checked: true, backup: null, auto: true, summary: '세 프로젝트의 진척, 다음 주 일정, 부재와 위험을 정리해요. 초안은 에이전트가 업무 카드와 일정에서 만들어요.' },
  { id: 'w3', p: 'pay', who: 'harin', title: '결제 QA 최종 점검 진행하기', cycle: '한 번, 12월 3일(목)', due: '2026-12-03', updated: '2026-11-25', src: 5, checked: true, backup: null, summary: '12월 3일(목) 14:00부터 17:00까지 QA룸에서 최종 점검을 진행해요. 실패한 항목은 심각도 순으로 적어요.' },
  { id: 'w4', p: 'mobile', who: 'harin', title: '4.2 출시 점검 진행하기', cycle: '한 번, 12월 3일(목)', due: '2026-12-03', updated: '2026-11-26', src: 4, checked: true, backup: 'minjae', summary: '12월 3일(목) 15:00 출시 점검을 진행해요. 같은 날 결제 QA 최종 점검과 겹쳐요.' },
  { id: 'w5', p: 'partner', who: 'sua', title: '12월 리포트 쓰기', cycle: '매월', due: '2026-12-08', updated: '2026-11-23', src: 5, checked: true, backup: 'taeo', summary: '11월 활동 집계와 결제 집계를 받아 12월 8일(화)에 파트너에게 나갈 리포트를 써요.' },
  { id: 'w6', p: 'partner', who: 'sua', title: '파트너 지표 정의 관리하기', cycle: '상시', due: '', updated: '2026-10-12', src: 3, checked: false, backup: 'taeo', summary: '대시보드에 쓰는 지표의 뜻을 문서로 관리해요. 10월 12일 뒤로 바뀐 적이 없어요.' },
  { id: 'w7', p: 'mobile', who: 'minjae', title: '4.2 스토어에 제출하기', cycle: '한 번, 12월 3일(목)', due: '2026-12-03', updated: '2026-11-26', src: 4, checked: true, backup: null, summary: '출시 점검이 끝나면 그날 스토어 심사에 제출해요. 제출 권한은 최민재 님에게만 있어요.' },
  { id: 'w8', p: 'mobile', who: 'minjae', title: '출시 체크리스트 관리하기', cycle: '출시 전까지 매일', due: '2026-12-02', updated: '2026-11-26', src: 3, checked: true, backup: 'harin', summary: '항목 24개의 담당과 상태를 관리해요. 남은 5개는 12월 2일(수)까지예요.' },
  { id: 'w9', p: 'partner', who: 'taeo', title: '11월 파트너 활동 집계하기', cycle: '매월', due: '2026-12-04', updated: '2026-11-26', src: 3, checked: false, backup: 'sua', summary: '11월 주문과 로그인 기록을 모아 12월 4일(금)에 최종 집계를 내요.' },
  { id: 'w10', p: 'partner', who: 'taeo', title: '정산 데이터 검증하기', cycle: '매월 1일', due: '2026-12-01', updated: '2026-11-02', src: 2, checked: false, backup: null, summary: '정산 배치 결과와 주문 원장이 맞는지 견줘요. 검증 쿼리는 강태오 님 PC에만 있어요.' },
  { id: 'w11', p: 'partner', who: 'haeun', title: '파트너 B와 연동 일정 협의하기', cycle: '오픈까지 매주', due: '2026-12-10', updated: '2026-11-25', src: 4, checked: true, backup: null, summary: '파트너 B와 오픈 뒤 연동 일정을 맞춰요. 회사 밖으로 나가는 약속이라 사람이 확인해요.' },
  { id: 'w12', p: 'partner', who: 'haeun', title: '파트너 문의 먼저 받기', cycle: '상시', due: '', updated: '2026-11-24', src: 3, checked: true, backup: 'sua', summary: '파트너사 문의를 먼저 받아 담당자에게 나눠 줘요.' },
];
// 다음 주(11월 30일 ~ 12월 4일)에 더 받을 수 있는 시간. 받을 사람 후보의 값(가용 시간에서 하던 일을 뺀 것)과 같다.
export const spare = { jiwoo: 4, doyun: 0, sua: 12, minjae: 8, harin: 8, serin: 6, haeun: 10, taeo: 14 };

// 업무 그래프의 사실. 관련도와 겹침은 여기서 계산한다 (실제 서비스에서는 메일, 슬랙 참여 기록에서 뽑는다).
export const facts = [
  { s: 'harin', p: 'participated', o: 'pay', n: 14 }, { s: 'serin', p: 'participated', o: 'pay', n: 6 }, { s: 'minjae', p: 'participated', o: 'pay', n: 2 },
  { s: 'sua', p: 'participated', o: 'partner', n: 15 }, { s: 'taeo', p: 'participated', o: 'partner', n: 10 }, { s: 'haeun', p: 'participated', o: 'partner', n: 7 }, { s: 'harin', p: 'participated', o: 'partner', n: 1 },
  { s: 'minjae', p: 'participated', o: 'mobile', n: 16 }, { s: 'harin', p: 'participated', o: 'mobile', n: 7 }, { s: 'serin', p: 'participated', o: 'mobile', n: 8 }, { s: 'sua', p: 'participated', o: 'mobile', n: 1 },
  { s: 'harin', p: 'authored', o: 'k1', why: '결제 QA 계획을 같이 쓰고 점검을 진행함' },
  { s: 'harin', p: 'knows', o: 'k2', why: '환불 시험 사례를 만듦' },
  { s: 'minjae', p: 'worked', o: 'k3', why: '출시 체크리스트 초안을 씀' },
  { s: 'minjae', p: 'authored', o: 'k4', why: '4.1 출시 회고를 씀' },
  { s: 'sua', p: 'authored', o: 'k6', why: '지표 정의 문서를 씀' },
  { s: 'sua', p: 'knows', o: 'k7', why: '10월 연동 규격 문서를 같이 씀' },
  { s: 'minjae', p: 'worked', o: 's2', why: '디자인 문의를 가장 많이 함' }, { s: 'minjae', p: 'worked', o: 's3', why: '스토어 제출을 맡음' },
  { s: 'harin', p: 'worked', o: 's1', why: '결제 완료 화면을 검수함' },
  { s: 'harin', p: 'assigned', o: 'pay' }, { s: 'harin', p: 'assigned', o: 'mobile' },
  { s: 'serin', p: 'assigned', o: 'pay' }, { s: 'serin', p: 'assigned', o: 'mobile' },
  { s: 'jiwoo', p: 'approves', o: 'pay' }, { s: 'jiwoo', p: 'approves', o: 'partner' },
];

// 근거 원문. ch 는 자료 종류다 (허락을 끄거나 한 건을 빼면 그 근거로 채운 칸이 비게 된다).
export const messages = {
  payBoard: { ch: 'board', from: 'Jira', at: '11월 27일', title: 'PAY 보드, 남은 일 3개', where: 'Jira', text: 'QA 최종 점검, 안정화, 오픈 공지가 남았어요. 담당은 한지우, 박도윤.', marks: ['QA 최종 점검', '안정화', '오픈 공지'] },
  mobileBoard: { ch: 'board', from: 'Jira', at: '11월 26일', title: 'APP 보드, 4.2 출시', where: 'Jira', text: '체크리스트 24개 중 19개 완료. 남은 5개의 담당은 최민재, 윤하린.', marks: ['24개 중 19개', '남은 5개'] },
  partnerBoard: { ch: 'board', from: 'Jira', at: '11월 25일', title: 'PTN 보드, 12월 리포트', where: 'Jira', text: '12월 리포트 초안을 준비하고 있어요. 담당은 이수아, 결제 집계는 박도윤.', marks: ['12월 리포트'] },
  qaPlan: { ch: 'doc', from: '박도윤 님', at: '11월 24일', title: '결제 개편 QA 계획 v3', where: '컨플루언스', text: '최종 점검 12월 3일(목) 14:00~17:00, 7층 QA룸, 진행 윤하린', marks: ['12월 3일(목) 14:00~17:00', '윤하린'] },
  paySchedule: { ch: 'doc', from: '한지우 님', at: '11월 24일', title: '결제 개편 일정표', where: '컨플루언스', text: '12월 8일(화) 오픈, QA 최종 점검 뒤 이틀은 안정화', marks: ['12월 8일(화) 오픈', '이틀은 안정화'] },
  policy: { ch: 'doc', from: '박도윤 님', at: '10월 30일', title: '결제 정책 문서 v2', where: '컨플루언스', text: '환불은 결제 뒤 7일 안에 받아요. 예외를 누가 승인하는지는 적혀 있지 않아요.', marks: ['7일 안에'] },
  changeGuide: { ch: 'doc', from: '박도윤 님', at: '11월 20일', title: '변경 요청 확인 순서', where: '컨플루언스', text: '고객이 변경을 요청하면 접수만 하고 약속하지 않아요. 보드에서 관련 작업과 마감을 찾고, 검증할 사람의 그 주 일정을 확인한 뒤 한지우 님에게 올려요. 공수는 문구 변경 반나절, 화면 추가 3일로 봐요. 기록은 공유 드라이브의 변경 요청 대장에 남겨요.', marks: ['접수만 하고 약속하지 않아요', '문구 변경 반나절, 화면 추가 3일'] },
  reviewNote: { ch: 'doc', from: '오세린 님', at: '11월 25일', title: '디자인 리뷰 회의록', where: '컨플루언스', text: '결제 완료 문구 “결제가 끝났어요. 영수증은 메일로 보냈어요”로 확정', marks: ['결제가 끝났어요. 영수증은 메일로 보냈어요'] },
  figma: { ch: 'doc', from: '오세린 님', at: '11월 25일', title: '결제 완료 화면 최종', where: '피그마', text: '회의록과 같은 문구', marks: [] },
  checklist: { ch: 'doc', from: '최민재 님', at: '11월 26일', title: '모바일 4.2 출시 체크리스트', where: '컨플루언스', text: '항목 24개 중 19개 완료. 남은 5개는 12월 2일(수)까지 마쳐요.', marks: ['24개 중 19개 완료', '12월 2일(수)까지'] },
  checklistOld: { ch: 'doc', from: '최민재 님', at: '11월 2일', title: '4.2 출시 체크리스트 (초안)', where: '컨플루언스', text: '11월 2일 뒤로 고친 적 없음', marks: ['11월 2일'] },
  retro41: { ch: 'doc', from: '최민재 님', at: '10월 16일', title: '4.1 출시 회고', where: '컨플루언스', text: '오전에 점검해서 그날 심사 제출. 결제 실패율이 0.5%를 넘으면 출시를 미뤘어요.', marks: ['그날 심사 제출', '0.5%'] },
  metricDef: { ch: 'doc', from: '이수아 님', at: '10월 12일', title: '파트너 대시보드 지표 정의', where: '컨플루언스', text: '결제 매출: 환불된 주문은 주문 수에는 넣고 매출에서는 빼요. 2025년 12월부터 같은 기준', marks: ['환불된 주문은 주문 수에는 넣고 매출에서는 빼요'] },
  metricData: { ch: 'doc', from: '파트너 대시보드', at: '11월 26일', title: '11월 결제 집계', where: '파트너 대시보드', text: '부분 환불이 41건 있어요. 최종 집계는 12월 4일(금)에 나와요.', marks: ['41건', '12월 4일(금)'] },
  contract: { ch: 'doc', from: '박도윤 님', at: '10월 12일', title: '파트너 결제 연동 규격', where: '컨플루언스', text: '10월 버전이에요. 오픈 뒤 규격은 적혀 있지 않아요.', marks: ['10월 버전'] },
  reportPlan: { ch: 'doc', from: '이수아 님', at: '11월 23일', title: '12월 리포트 일정', where: '컨플루언스', text: '12월 리포트는 12월 8일(화)에 파트너에게 나가요.', marks: ['12월 8일(화)'] },
  qaCal: { ch: 'cal', from: '윤하린 님', at: '11월 25일', title: '결제 개편 최종 QA', where: '팀 캘린더', text: '12월 3일(목) 14:00~17:00', marks: ['12월 3일(목) 14:00~17:00'] },
  harinCal: { ch: 'cal', from: '윤하린 님', at: '11월 26일', title: '윤하린 님 12월 3일(목) 일정', where: '팀 캘린더', text: '09:00~12:00 비어 있음, 14:00 결제 QA, 15:00 4.2 출시 점검', marks: ['14:00 결제 QA', '15:00 4.2 출시 점검'] },
  metricThread: { ch: 'chat', from: '이수아 님', at: '11월 20일', title: '부분 환불도 빼자는 제안', where: '#data', text: '부분 환불도 매출에서 빼면 어떨까요? 도윤 님 돌아오시면 정해요.', marks: ['부분 환불도 매출에서'] },
  qaSlack: { ch: 'chat', from: '윤하린 님', at: '11월 26일', title: 'QA 결과는 같은 표로', where: '#payment-squad', text: '지난 3번처럼 실패한 항목만 심각도 순으로 정리해 주시면 돼요.', marks: ['실패한 항목만', '심각도 순'] },
  refundSlack: { ch: 'chat', from: '정하은 님', at: '11월 19일', title: '환불 예외 문의', where: '#payment-squad', text: '7일이 지난 환불 요청이 또 들어왔어요. 예외로 받아도 될까요?', marks: ['7일이 지난 환불'] },
  weeklySlack: { ch: 'chat', from: '박도윤 님', at: '11월 23일', title: '주간 개발 현황', where: '#dev-weekly', text: '지난주 배포와 장애, 막힌 일을 올렸어요. 매주 월요일 10:00에 올려요. 다음은 11월 30일(월)이에요.', marks: ['매주 월요일 10:00'] },
  releaseSlack: { ch: 'chat', from: '최민재 님', at: '11월 26일', title: '출시 점검 뒤 바로 제출', where: '#mobile-release', text: '12월 3일(목) 15:00 출시 점검이 끝나면 그날 스토어에 제출할게요. 결제 확인 결과만 먼저 알려 주세요.', marks: ['12월 3일(목) 15:00', '그날 스토어에 제출'] },
  settleRoutine: { ch: 'mail', from: '박도윤 님', at: '11월 1일', title: '11월 파트너 정산 안내', where: '보낸 메일', text: '정산 메일은 매월 1일 09:00에 같은 양식으로 보냈어요. 지난 5번 모두 같았어요.', marks: ['매월 1일 09:00'] },
  settleMail: { ch: 'mail', from: '정하은 님', at: '11월 26일', title: '12월 정산 메일 날짜', where: '받은 메일', text: '이번 달 정산 메일은 12월 2일(수)에 보내 주실 수 있을까요? 1일에 정산 마감이 끝나서요.', marks: ['12월 2일(수)'] },
  contractMail: { ch: 'mail', from: '파트너 B 담당자', at: '11월 25일', title: '오픈 뒤 연동 규격 문의', where: '받은 메일', text: '오픈 뒤에 영수증 재발송 규격이 바뀌는지 알려 주실 수 있을까요?', marks: ['영수증 재발송 규격'] },
  localQa: { ch: 'local', from: '내 PC/문서', at: '11월 26일 수정', title: 'QA 결과 정리 양식.xlsx', where: '내 PC/문서', text: 'QA 결과 정리 양식.xlsx 파일이에요. 공유 폴더에는 없어요.', marks: ['QA 결과 정리 양식.xlsx'] },
  guideDoc: { ch: 'doc', from: '오세린 님', at: '11월 18일', title: '디자인 가이드', where: '피그마', text: '컴포넌트 규칙과 화면별 문구를 모아 둔 가이드예요.', marks: [] },
  shotSlack: { ch: 'chat', from: '최민재 님', at: '11월 25일', title: '스토어 스크린샷 요청', where: '#mobile-release', text: '스토어 제출에 쓸 4.2 스크린샷 5장을 12월 2일(수)까지 부탁드려요.', marks: ['5장', '12월 2일(수)까지'] },
};

const f = (v, src = [], by = 'ai') => ({ v, src, by });

// 팀 카드의 육하원칙과 노하우. 카드 번호로 찾는다. 자료에서 읽지 못한 칸은 비워 둔다: 담당자가 채우거나, 다른 사람이 채워 달라고 요청한다.
export const workDetail = {
  w1: {
    short: '오픈 일정 결정', kind: 'deadline', why: '순서와 범위를 늦게 정하면 안정화 이틀을 지키지 못해 12월 8일(화) 오픈이 밀려요.',
    due: f('2026-12-08', ['paySchedule']), next: f('12월 3일(목) 결제 QA와 4.2 출시 점검이 겹친 윤하린 님의 일정부터 풀어요', ['qaCal', 'harinCal']),
    done: f('QA 최종 점검, 안정화, 오픈 공지를 모두 마치고 12월 8일(화)에 오픈', ['payBoard', 'paySchedule']), approver: f('한지우 님', ['payBoard', 'changeGuide']), rule: f('공수는 문구 변경 반나절, 화면 추가 3일로 봐요. QA 최종 점검 뒤 이틀은 안정화로 비워 둬요', ['changeGuide', 'paySchedule']),
    files: [{ name: '결제 개편 일정표', where: '컨플루언스/결제 개편', src: ['paySchedule'] }, { name: '결제 개편 QA 계획 v3', where: '컨플루언스/결제 개편', src: ['qaPlan'] }, { name: '변경 요청 대장', where: '공유 드라이브/결제 개편', src: ['changeGuide'] }],
    systems: ['Jira PAY 보드', '팀 캘린더'],
    contacts: [{ id: 'doyun', role: '백엔드 리드, 안정화 담당' }, { id: 'harin', role: 'QA 최종 점검 진행, 검증하는 사람' }, { id: 'haeun', role: '파트너 영업, 고객 요청을 전함' }],
    steps: ['PAY 보드에서 남은 일 3개의 상태를 매일 확인해요', '결제 개편 일정표와 견줘 순서와 날짜가 밀리지 않았는지 봐요', '변경 요청이 오면 관련 작업과 마감, 검증할 사람의 그 주 일정을 조사한 내용부터 받아요', '이번 오픈에 넣을지 오픈 뒤로 미룰지 견줘 정하고, 변경 요청 대장에 남겨요'],
    cautions: ['고객이 변경을 요청해도 받을지와 일정은 바로 약속하지 않아요.', '박도윤 님이 11월 30일(월)부터 12월 4일(금)까지 휴가예요. QA 최종 점검 날에 백엔드 리드가 자리에 없어요.'],
    faq: [{ id: 'w1q1', asker: 'serin', q: '결제 개편 오픈은 언제인가요?', a: '12월 8일(화)이에요. QA 최종 점검 뒤 이틀은 안정화예요', src: ['paySchedule'], found: true }, { id: 'w1q2', asker: 'haeun', q: '고객이 변경을 요청하면 바로 받아도 되나요?', a: '접수만 하고 약속하지 않아요. 관련 작업과 마감, 검증할 사람의 그 주 일정을 확인한 뒤에 정해요', src: ['changeGuide'], found: true }],
    required: ['due', 'next', 'done', 'files', 'rule'], hours: 5, external: false, tags: ['고객 오픈 선행', '판단 필요'],
  },
  w2: {
    short: '주간 보고서', kind: 'skill', why: '보고서가 늦으면 겹친 일정과 대무자 없는 업무를 한 주가 시작된 뒤에야 알게 돼요.',
    due: f('2026-11-30', [], 'guess'), next: f('초안의 진척을 세 보드와 맞추고, 12월 3일(목) 결제 QA와 4.2 출시 점검이 겹친 것을 위험에 적어요', ['payBoard', 'partnerBoard', 'mobileBoard', 'harinCal']),
    done: f('세 프로젝트의 진척, 다음 주 일정, 부재와 위험이 모두 담긴 보고서를 월요일에 마침', [], 'guess'), approver: f('한지우 님', [], 'guess'),
    files: [],
    systems: ['업무 카드', '팀 캘린더', 'Jira'],
    contacts: [{ id: 'doyun', role: '결제 개편 진척 확인, 11월 30일(월)부터 휴가' }, { id: 'sua', role: '파트너 대시보드 진척 확인' }, { id: 'minjae', role: '모바일 앱 4.2 진척 확인' }],
    steps: ['에이전트가 업무 카드와 일정에서 초안을 만들어요', '초안의 진척을 Jira의 세 보드와 맞춰 봐요', '다음 주 일정에서 같은 날 두 곳에 필요한 사람과 자리를 비우는 사람을 확인해요', '대무자가 없는 업무를 위험에 적고 보고서를 마쳐요'],
    cautions: ['에이전트가 만드는 것은 초안이에요. 보드와 다른 곳이 없는지 읽어 본 뒤에 내보내요.', '다음 주에는 박도윤 님이 11월 30일(월)부터, 오세린 님이 12월 4일(금)부터 자리를 비워요. 부재에서 빠뜨리지 않아요.'],
    faq: [{ id: 'w2q1', asker: 'sua', q: '보고서의 진척은 어디에서 가져오나요?', a: 'Jira의 세 보드에서 읽어요. 결제 개편, 파트너 대시보드, 모바일 앱 4.2 보드예요', src: ['payBoard', 'partnerBoard', 'mobileBoard'], found: true }, { id: 'w2q2', asker: 'minjae', q: '다음 주에 겹치는 일정이 있나요?', a: '12월 3일(목)에 윤하린 님이 14:00 결제 QA와 15:00 4.2 출시 점검 두 곳에 필요해요', src: ['harinCal'], found: true }],
    required: ['due', 'next', 'done'], hours: 1, external: false, tags: ['반복 업무'],
  },
  w3: {
    short: 'QA 점검 진행', kind: 'deadline', why: '최종 점검이 하루라도 밀리면 안정화 이틀을 채우지 못해 12월 8일(화) 오픈이 밀려요.',
    due: f('2026-12-03', ['qaPlan', 'qaCal']), next: f('결제 개편 QA 계획 v3을 읽고 12월 3일(목) 14:00에 7층 QA룸에서 최종 점검을 시작해요', ['qaPlan']),
    done: f('14:00부터 17:00까지 점검을 마치고 실패한 항목을 심각도 순으로 적음', ['qaPlan', 'qaSlack']), approver: f('한지우 님', ['payBoard']), rule: f(''),
    files: [{ name: '결제 개편 QA 계획 v3', where: '컨플루언스/결제 개편', src: ['qaPlan'] }, { name: 'QA 시트', where: '구글 시트/결제 개편', src: [] }, { name: '결제 개편 일정표', where: '컨플루언스/결제 개편', src: ['paySchedule'] }],
    systems: ['Jira PAY 보드', '팀 캘린더', '슬랙'],
    contacts: [{ id: 'doyun', role: '백엔드 리드, 12월 4일(금)까지 휴가' }, { id: 'jiwoo', role: '범위와 일정 결정' }, { id: 'minjae', role: '같은 날 4.2 출시 점검, 시간이 겹침' }],
    steps: ['결제 개편 QA 계획 v3에서 점검할 항목을 확인해요', '12월 3일(목) 14:00에 7층 QA룸에서 점검을 시작해요', '항목마다 결과를 QA 시트에 적고, 실패한 항목에는 심각도를 붙여요', '17:00에 마치면 실패한 항목을 심각도 순으로 놓고 12월 4일(금) 재시험할 것을 골라요'],
    cautions: ['같은 날 15:00에 모바일 4.2 출시 점검이 있어요. 두 곳 모두 윤하린 님이 필요해요.', '대무자가 정해져 있지 않아요. 윤하린 님이 자리를 비우면 진행할 사람부터 정해야 해요.'],
    faq: [{ id: 'w3q1', asker: 'minjae', q: '결제 QA 최종 점검은 몇 시에 끝나나요?', a: '12월 3일(목) 14:00에 시작해 17:00에 끝나요. 7층 QA룸에서 해요', src: ['qaPlan', 'qaCal'], found: true }, { id: 'w3q2', asker: 'jiwoo', q: '심각도는 어떤 기준으로 나누나요?', a: '', src: ['qaSlack'] }],
    required: ['due', 'next', 'done', 'approver', 'files', 'rule'], hours: 4, external: false, tags: ['고객 오픈 선행', '판단 필요'],
  },
  w4: {
    short: '출시 점검 진행', kind: 'deadline', why: '출시 점검이 밀리면 그날 스토어 제출을 못 해 심사가 주말에 걸릴 수 있어요.',
    due: f('2026-12-03', ['harinCal', 'releaseSlack']), next: f('체크리스트에서 남은 5개가 12월 2일(수)까지 끝나는지 확인해요', ['checklist', 'mobileBoard']),
    done: f('출시 점검을 마치고 결과를 최민재 님에게 알려 그날 스토어 제출로 넘김', ['releaseSlack']), approver: f('최민재 님', ['mobileBoard', 'releaseSlack']), rule: f(''),
    files: [{ name: '모바일 4.2 출시 체크리스트', where: '컨플루언스/모바일 앱', src: ['checklist'] }],
    systems: ['Jira APP 보드', '팀 캘린더', '슬랙'],
    contacts: [{ id: 'minjae', role: '앱 리드, 결과를 받아 스토어에 제출' }, { id: 'doyun', role: '앱 결제 연동, 12월 4일(금)까지 휴가' }, { id: 'jiwoo', role: '출시 일정 결정' }],
    steps: ['12월 2일(수)까지 체크리스트 24개가 모두 끝났는지 확인해요', '12월 3일(목) 15:00에 출시 점검을 시작해요', '결제와 환불을 한 번씩 해 보고 결과를 먼저 최민재 님에게 알려요', '점검이 끝나면 결과를 #mobile-release에 올려요'],
    cautions: ['같은 날 14:00부터 17:00까지 결제 QA 최종 점검이 있어요. 두 곳 모두 윤하린 님이 필요해요.', '4.1 때는 결제 실패율이 0.5%를 넘으면 출시를 미뤘어요. 이번에도 같은 기준인지는 정해지지 않았어요.'],
    faq: [{ id: 'w4q1', asker: 'serin', q: '4.2 출시 점검은 언제 하나요?', a: '12월 3일(목) 15:00에 해요. 끝나면 그날 스토어에 제출해요', src: ['harinCal', 'releaseSlack'], found: true }, { id: 'w4q2', asker: 'minjae', q: '출시 점검에서 무엇이 나오면 스토어 제출을 미루나요?', a: '', src: ['retro41'] }],
    required: ['due', 'next', 'done', 'approver', 'files', 'rule'], hours: 2, external: false, tags: ['판단 필요'],
  },
  w5: {
    short: '12월 리포트', kind: 'deadline', why: '집계를 늦게 받으면 12월 8일(화)에 파트너에게 리포트가 나가지 못해요.',
    due: f('2026-12-08', ['reportPlan']), next: f('12월 4일(금)에 최종 집계가 나오면 받아서 리포트 초안에 넣어요', ['metricData', 'partnerBoard']),
    done: f('12월 8일(화)에 파트너에게 리포트 발송', ['reportPlan']), approver: f('한지우 님', [], 'guess'), rule: f('환불된 주문은 주문 수에는 넣고 매출에서는 빼요', ['metricDef']),
    files: [{ name: '12월 리포트 일정', where: '컨플루언스/파트너 대시보드', src: ['reportPlan'] }, { name: '파트너 대시보드 지표 정의', where: '컨플루언스/파트너 대시보드', src: ['metricDef'] }, { name: '11월 결제 집계', where: '파트너 대시보드', src: ['metricData'] }, { name: '12월 리포트 초안', where: '', src: ['partnerBoard'] }],
    systems: ['Jira PTN 보드', '파트너 대시보드'],
    contacts: [{ id: 'taeo', role: '11월 활동 집계 담당' }, { id: 'doyun', role: '결제 집계 담당, 12월 4일(금)까지 휴가' }, { id: 'jiwoo', role: '리포트와 기준 결정' }],
    steps: ['12월 4일(금)에 강태오 님에게서 11월 활동 집계를 받아요', '11월 결제 집계를 받아 환불된 주문이 지표 정의대로 들어갔는지 확인해요', '두 집계를 리포트 초안에 넣고, 기준이 바뀌면 리포트 맨 위에 적어요', '승인을 받은 뒤 12월 8일(화)에 파트너에게 보내요'],
    cautions: ['부분 환불 기준은 박도윤 님이 12월 7일(월)에 돌아와야 정해져요. 리포트는 그다음 날 나가요.', '12월 8일(화)은 결제 개편 오픈과 같은 날이에요. 한지우 님은 그날 오픈 공지가 있어요.'],
    faq: [{ id: 'w5q1', asker: 'taeo', q: '부분 환불 41건도 12월 리포트부터 매출에서 빼나요?', a: '아직 정하지 않았어요. 박도윤 님이 돌아오면 정하기로 했어요', src: ['metricData', 'metricThread'], found: true }, { id: 'w5q2', asker: 'haeun', q: '12월 리포트는 언제 파트너에게 나가나요?', a: '12월 8일(화)에 나가요', src: ['reportPlan'], found: true }],
    required: ['due', 'next', 'done', 'approver', 'files', 'rule'], hours: 4, external: true, tags: ['판단 필요'],
  },
  w6: {
    short: '지표 정의 관리', kind: 'inbox', why: '지표의 뜻이 문서와 어긋나면 집계와 리포트의 숫자가 서로 달라져요.',
    due: f(''), next: f('박도윤 님이 돌아오면 부분 환불도 매출에서 뺄지 같이 정해요', ['metricThread']),
    done: f('바뀐 정의를 지표 정의 문서에 반영', [], 'guess'), approver: f('한지우 님', [], 'guess'), rule: f(''),
    files: [{ name: '파트너 대시보드 지표 정의', where: '컨플루언스/파트너 대시보드', src: ['metricDef'] }, { name: '11월 결제 집계', where: '파트너 대시보드', src: ['metricData'] }],
    systems: ['파트너 대시보드', '슬랙'],
    contacts: [{ id: 'taeo', role: '집계할 때 지표의 뜻을 묻는 사람' }, { id: 'doyun', role: '결제 집계 담당, 부분 환불 기준을 같이 정할 사람' }, { id: 'jiwoo', role: '리포트와 기준 결정' }],
    steps: ['지표의 뜻을 묻는 말이 오면 지표 정의 문서에서 찾아 답해요', '정의를 바꾸자는 제안이 오면 #data에 올려 같이 정해요', '정해지면 지표 정의 문서를 고치고 언제부터 쓰는 기준인지 적어요', '기준이 바뀌면 리포트 맨 위에도 적어요'],
    cautions: ['지표 정의 문서는 10월 12일 뒤로 바뀐 적이 없어요. 11월 20일에 나온 부분 환불 제안은 문서에 들어 있지 않아요.', '결제 매출은 2025년 12월부터 같은 기준이에요. 기준을 바꾸면 그 전 숫자와 바로 견줄 수 없어요.'],
    faq: [{ id: 'w6q1', asker: 'haeun', q: '환불된 주문도 결제 매출에 들어가나요?', a: '주문 수에는 넣고 매출에서는 빼요. 2025년 12월부터 같은 기준이에요', src: ['metricDef'], found: true }, { id: 'w6q2', asker: 'taeo', q: '정의를 바꾸자는 제안이 오면 어떤 기준으로 정하나요?', a: '', src: ['metricThread'] }],
    required: ['next', 'done', 'approver', 'files', 'rule'], hours: 1, external: false, tags: ['판단 필요'],
  },
  w7: {
    short: '스토어 제출', kind: 'deadline', why: '12월 3일(목)에 제출하지 못하면 심사가 주말에 걸려 4.2 출시가 늦어질 수 있어요.',
    due: f('2026-12-03', ['releaseSlack']), next: f('12월 3일(목) 15:00 출시 점검이 끝나면 결제 확인 결과를 받고 그날 스토어에 제출해요', ['releaseSlack']),
    done: f('12월 3일(목)에 4.2를 스토어 심사에 제출', ['releaseSlack']), approver: f(''), rule: f(''),
    files: [{ name: '모바일 4.2 출시 체크리스트', where: '컨플루언스/모바일 앱', src: ['checklist'] }, { name: '4.2 스토어 스크린샷', where: '피그마', src: ['shotSlack'] }, { name: '4.1 출시 회고', where: '컨플루언스/모바일 앱', src: ['retro41'] }],
    systems: ['스토어 관리 화면', '슬랙'],
    contacts: [{ id: 'harin', role: '출시 점검 진행, 같은 날 결제 QA와 겹침' }, { id: 'doyun', role: '결제 확인 담당, 12월 4일(금)까지 휴가' }, { id: 'serin', role: '스토어 스크린샷 5장을 넘기는 사람' }, { id: 'jiwoo', role: '출시 일정 결정' }],
    steps: ['12월 2일(수)까지 스크린샷 5장과 남은 체크리스트 5개가 끝났는지 확인해요', '출시 점검이 끝나면 결제 확인 결과부터 받아요', '스토어 관리 화면에서 4.2를 심사에 제출해요'],
    cautions: ['최민재 님이 자리에 없으면 그날 제출하지 못해요. 제출할 수 있는 사람이 한 명뿐이고 대무자도 없어요.', '4.1 때는 결제 실패율이 0.5%를 넘으면 출시를 미뤘어요. 4.2에도 같은 기준인지는 알 수 없어요.'],
    faq: [{ id: 'w7q1', asker: 'serin', q: '스토어 스크린샷은 언제까지 몇 장 필요한가요?', a: '12월 2일(수)까지 5장이 필요해요', src: ['shotSlack'], found: true }, { id: 'w7q2', asker: 'harin', q: '출시 점검이 끝나면 무엇부터 알려야 하나요?', a: '결제 확인 결과를 가장 먼저 알려 주면 돼요', src: ['releaseSlack'], found: true }],
    required: ['due', 'next', 'done', 'files', 'rule'], hours: 2, external: true, tags: ['판단 필요'],
  },
  w8: {
    short: '체크리스트 관리', kind: 'deadline', why: '남은 5개가 12월 2일(수)까지 끝나지 않으면 12월 3일(목) 출시 점검을 할 수 없어요.',
    due: f('2026-12-02', ['checklist']), next: f('남은 5개가 12월 2일(수)까지 끝나는지 담당자와 확인해요', ['checklist', 'mobileBoard']),
    done: f('12월 2일(수)까지 항목 24개 모두 완료', ['checklist']), approver: f(''),
    files: [{ name: '모바일 4.2 출시 체크리스트', where: '컨플루언스/모바일 앱', src: ['checklist'] }],
    systems: ['Jira APP 보드'],
    contacts: [{ id: 'harin', role: '남은 항목 담당, 출시 점검 진행' }, { id: 'doyun', role: '앱 결제 연동, 남은 항목을 챙기는 사람' }],
    steps: ['매일 체크리스트에서 남은 항목의 담당과 상태를 확인해요', '끝난 항목은 체크리스트에 적고 Jira APP 보드의 숫자와 맞는지 봐요', '24개가 모두 끝나면 출시 점검을 진행하는 윤하린 님에게 알려요'],
    cautions: ['제목이 비슷한 초안 문서가 있어요. 초안은 11월 2일 뒤로 고친 적이 없어요.', '남은 5개는 앱 결제 연동 항목이에요. 박도윤 님은 11월 30일(월)부터 12월 4일(금)까지 휴가예요.'],
    faq: [{ id: 'w8q1', asker: 'harin', q: '체크리스트 최신본은 어느 문서인가요?', a: '11월 26일에 고친 모바일 4.2 출시 체크리스트가 최신이에요', src: ['checklist', 'checklistOld'], found: true }, { id: 'w8q2', asker: 'jiwoo', q: '남은 5개는 누가 맡고 있나요?', a: '최민재 님과 윤하린 님이 맡고 있어요', src: ['mobileBoard'], found: true }],
    required: ['due', 'next', 'done', 'files'], hours: 2, external: false, tags: [],
  },
  w9: {
    short: '활동 집계', kind: 'deadline', why: '집계가 밀리면 12월 8일(화)에 파트너에게 나갈 12월 리포트를 쓸 날이 모자라요.',
    due: f('2026-12-04', ['metricData']), next: f('12월 4일(금) 최종 집계에 맞춰 11월 주문과 로그인 기록부터 모아요', ['metricData']),
    done: f('이수아 님이 11월 최종 집계를 받았다고 답함', [], 'guess'), approver: f('이수아 님', [], 'guess'), rule: f('환불된 주문은 주문 수에는 넣고 매출에서는 빼요', ['metricDef']),
    files: [{ name: '파트너 대시보드 지표 정의', where: '컨플루언스/파트너 대시보드', src: ['metricDef'] }, { name: '12월 리포트 일정', where: '컨플루언스/파트너 대시보드', src: ['reportPlan'] }, { name: '11월 활동 집계', where: '', src: [] }],
    systems: ['파트너 대시보드', '팀 캘린더'],
    contacts: [{ id: 'sua', role: '12월 리포트 담당, 집계를 받는 사람' }, { id: 'doyun', role: '결제 집계 담당' }],
    steps: ['11월 주문과 로그인 기록을 모아요', '지표 정의 문서의 기준대로 집계해요', '12월 4일(금)에 최종 집계를 내요', '12월 리포트를 쓰는 이수아 님에게 최종 집계를 넘겨요'],
    cautions: ['부분 환불이 41건 있어요. 부분 환불도 매출에서 뺄지는 아직 정해지지 않았어요.'],
    faq: [{ id: 'w9q1', asker: 'sua', q: '11월 최종 집계는 언제 나오나요?', a: '12월 4일(금)에 나와요', src: ['metricData'], found: true }, { id: 'w9q2', asker: 'haeun', q: '환불된 주문도 주문 수에 들어가나요?', a: '주문 수에는 들어가요. 매출에서만 빼요', src: ['metricDef'], found: true }],
    required: ['due', 'next', 'done', 'approver', 'files', 'rule'], hours: 5, external: false, tags: [],
  },
  w10: {
    short: '정산 검증', kind: 'deadline', why: '검증이 빠지면 주문 원장과 맞지 않는 정산이 파트너에게 그대로 나가요.',
    due: f('2026-12-01', ['settleRoutine']), next: f('12월 1일(화) 정산 배치가 끝나면 검증 쿼리로 배치 결과와 주문 원장을 견줘요', [], 'guess'),
    done: f('정산 배치 결과와 주문 원장이 맞는 것을 확인함', [], 'guess'), approver: f('이수아 님', [], 'guess'), rule: f(''),
    files: [{ name: '정산 검증 쿼리', where: '내 PC', local: true, src: [] }],
    systems: ['팀 캘린더'],
    contacts: [{ id: 'sua', role: '12월 1일(화)에 정산을 확인하는 사람' }, { id: 'doyun', role: '정산 메일 담당, 12월 4일(금)까지 휴가' }],
    steps: ['팀 캘린더에서 12월 1일(화) 월간 정산을 확인해요', '정산 배치가 끝나면 검증 쿼리로 배치 결과와 주문 원장을 견줘요', '견준 결과를 그날 정산을 확인하는 이수아 님에게 알려요'],
    cautions: ['검증 쿼리가 강태오 님 PC에만 있고 대무자가 없어요. 강태오 님이 자리를 비우면 검증이 멈춰요.', '정산 메일이 매월 1일 09:00에 나가요. 검증이 늦으면 맞지 않는 정산이 먼저 나갈 수 있어요.'],
    faq: [{ id: 'w10q1', asker: 'sua', q: '정산 배치 결과와 주문 원장이 맞지 않으면 어떻게 하나요?', a: '', src: [] }],
    required: ['due', 'next', 'done', 'approver', 'files', 'rule'], hours: 2, external: false, tags: ['판단 필요'],
  },
  w11: {
    short: '연동 일정', kind: 'deadline', why: '일정을 못 맞추면 12월 8일(화) 오픈 뒤에 파트너 B 연동이 늦어져요.',
    due: f('2026-12-10', [], 'guess'), next: f('파트너 B가 물은 오픈 뒤 영수증 재발송 규격이 바뀌는지부터 확인해요', ['contractMail']),
    done: f('파트너 B가 오픈 뒤 연동 일정에 동의한다고 답함', [], 'guess'), approver: f('한지우 님', ['changeGuide']), rule: f('파트너 B가 일정이나 변경을 요청하면 접수만 하고 약속하지 않아요. 한지우 님에게 올려요', ['changeGuide']),
    files: [{ name: '파트너 결제 연동 규격', where: '컨플루언스/파트너 대시보드', src: ['contract'] }, { name: '결제 개편 일정표', where: '컨플루언스/결제 개편', src: ['paySchedule'] }],
    systems: ['회사 메일'],
    contacts: [{ id: 'partnerb', role: '협의 상대, 오픈 뒤 규격을 물음' }, { id: 'jiwoo', role: '나가는 약속을 확인하는 사람' }, { id: 'doyun', role: '연동 규격을 쓴 사람' }],
    steps: ['파트너 B가 물은 내용을 연동 규격 문서에서 찾아요', '문서에 없으면 추측하지 않고 박도윤 님에게 물어요', '결제 개편 일정표를 보고 오픈 뒤 일정안을 써요', '한지우 님이 확인한 일정만 파트너 B에 보내요'],
    cautions: ['연동 규격 문서는 10월 버전이에요. 오픈 뒤 규격은 적혀 있지 않아요.', '연동 규격을 쓴 박도윤 님이 11월 30일(월)부터 12월 4일(금)까지 자리를 비워요.'],
    faq: [{ id: 'w11q1', asker: 'partnerb', q: '오픈 뒤에 영수증 재발송 규격이 바뀌나요?', a: '연동 규격 문서는 10월 버전이라 오픈 뒤 규격이 적혀 있지 않아요. 확인한 뒤에 답해요', src: ['contractMail', 'contract'], found: true }, { id: 'w11q2', asker: 'sua', q: '파트너 B에 보낼 일정은 누가 확인하나요?', a: '한지우 님이 확인해요. 그 전에는 약속하지 않아요', src: ['changeGuide'], found: true }],
    required: ['due', 'next', 'done', 'approver', 'files', 'rule'], hours: 3, external: true, tags: ['판단 필요'],
  },
  w12: {
    short: '파트너 문의', kind: 'inbox', why: '먼저 받는 사람이 없으면 파트너 문의가 담당자를 찾지 못해 답이 늦어져요.',
    due: f(''), next: f('문의가 오면 무엇을 묻는지 보고 담당자에게 넘겨요', ['refundSlack']),
    done: f('문의마다 담당자가 받았다고 답함', [], 'guess'), approver: f(''), rule: f('결제 연동은 박도윤 님, 리포트는 이수아 님, 환불은 #payment-squad에 넘겨요', ['contract', 'reportPlan', 'refundSlack']),
    files: [],
    systems: ['회사 메일', '슬랙'],
    contacts: [{ id: 'partnerb', role: '문의하는 파트너사' }, { id: 'doyun', role: '결제 연동 문의를 받는 사람' }, { id: 'sua', role: '리포트 문의를 받는 사람, 대무자' }, { id: 'jiwoo', role: '변경 요청과 일정을 정하는 사람' }],
    steps: ['회사 메일로 들어온 파트너 문의를 확인해요', '무엇을 묻는지 보고 담당자를 골라요', '담당자에게 넘기고 파트너에게는 받았다고만 알려요', '담당자가 답했는지 확인해요'],
    cautions: ['회사 밖으로 나가는 답은 담당자가 확인한 뒤에 보내요.'],
    faq: [{ id: 'w12q1', asker: 'sua', q: '7일이 지난 환불 요청이 들어오면 어디에 넘기나요?', a: '#payment-squad에 올려 예외로 받아도 되는지 물어요', src: ['refundSlack'], found: true }, { id: 'w12q2', asker: 'sua', q: '결제 연동 규격을 물으면 어떻게 하나요?', a: '연동 규격 문서는 10월 버전이에요. 답하지 않고 박도윤 님에게 넘겨요', src: ['contract'], found: true }],
    required: ['next', 'done', 'rule'], hours: 2, external: true, tags: ['상시 응대'],
  },
};

// 박도윤 님의 인수인계 카드 원형. 허락한 자료에 따라 만들어진다. short 는 캘린더에 쓰는 짧은 이름이다.
const doyunCards = [
  {
    id: 'k1', cycle: '한 번, 12월 3일(목)', project: 'pay', kind: 'deadline', from: ['doc', 'cal', 'board'], short: 'QA 점검 대응',
    title: '결제 QA 최종 점검 대응하기',
    summary: '오픈 전 마지막 점검이에요. 점검에서 나온 결제 오류를 나눠 맡아 고쳐요. PAY 보드에 남은 일은 3개예요.',
    why: '오류가 남으면 안정화 이틀이 모자라 12월 8일(화) 오픈이 밀려요.',
    due: f('2026-12-03', ['qaPlan', 'qaCal']), next: f('12월 3일(목) 14:00 최종 점검이 끝나면 실패한 항목을 윤하린 님과 나눠요', ['qaPlan']),
    done: f('심각도 높은 오류가 0건', [], 'guess'), approver: f('한지우 님', ['payBoard']),
    files: [
      { name: '결제 개편 QA 계획 v3', where: '컨플루언스/결제 개편', src: ['qaPlan'] },
      { name: 'QA 결과 정리 양식.xlsx', where: '내 PC/문서', local: true, src: ['localQa'] },
    ],
    systems: ['Jira PAY 보드'],
    contacts: [{ id: 'harin', role: 'QA 진행, 모바일 출시 점검과 겹침', src: ['harinCal'] }, { id: 'jiwoo', role: '범위와 일정 결정', src: ['payBoard'] }],
    steps: ['팀 캘린더에서 12월 3일(목) 14:00 최종 점검을 확인해요', 'QA가 끝나면 실패한 항목을 윤하린 님과 나눠요', '안정화 이틀 동안 PAY 보드를 매일 봐요'],
    cautions: ['같은 날 15:00에 모바일 4.2 출시 점검이 있어요. 윤하린 님이 둘 다 필요해요.'],
    faq: [{ id: 'copy', asker: 'serin', q: '결제 완료 화면 문구, 최종안으로 확정됐나요?', a: '“결제가 끝났어요. 영수증은 메일로 보냈어요”로 확정됐어요', src: ['reviewNote', 'figma'], found: true }],
    required: ['due', 'next', 'done', 'approver', 'files'], hours: 3, external: false, approval: 'none', tags: ['고객 오픈 선행'], dependsOn: ['harin'],
  },
  {
    id: 'k2', cycle: '상시, 한 달에 서너 건', project: 'pay', kind: 'inbox', from: ['doc', 'chat'], short: '환불 문의',
    title: '환불 예외 문의에 답하기',
    summary: '7일이 지난 환불을 예외로 받을지 묻는 문의가 한 달에 서너 건 와요.',
    why: '답이 늦으면 고객 응대가 멈춰요.',
    due: f('', []), next: f('문의가 오면 결제 정책 문서를 근거로 답해요', ['policy']),
    done: f('문의마다 그날 안에 답', [], 'me'), approver: f('', []),
    files: [{ name: '결제 정책 문서 v2', where: '컨플루언스/결제 개편', src: ['policy'] }], systems: [],
    contacts: [{ id: 'haeun', role: '주로 묻는 사람', src: ['refundSlack'] }],
    steps: ['에이전트가 결제 정책 문서에서 근거를 찾아 답해요', '예외 승인이 필요하면 승인하는 사람에게 넘겨요'],
    cautions: [], faq: [], approverHints: ['한지우 님', '박도윤 님 (복귀한 뒤 처리)'],
    required: ['next', 'done', 'approver'], hours: 2, external: false, approval: 'none', tags: ['상시 응대'],
  },
  {
    id: 'k3', cycle: '한 번, 12월 2일(수)까지', project: 'mobile', kind: 'deadline', from: ['doc', 'board'], short: '체크리스트 5개', early: true,
    title: '출시 체크리스트 남은 항목 챙기기',
    summary: '체크리스트 24개 가운데 19개를 마쳤어요. 남은 5개는 앱 결제 연동 항목이에요.',
    why: '남은 항목이 끝나야 12월 3일(목) 출시 점검을 할 수 있어요.',
    due: f('2026-12-02', ['checklist']), next: f('남은 5개의 담당자에게 12월 2일(수)까지 마쳐 달라고 알려요', ['checklist', 'mobileBoard']),
    done: f('체크리스트 24개 모두 완료', [], 'me'), approver: f('최민재 님', ['mobileBoard']),
    files: [{ name: '모바일 4.2 출시 체크리스트', where: '컨플루언스/모바일 앱', src: ['checklist'] }], systems: ['Jira APP 보드'],
    contacts: [{ id: 'minjae', role: '앱 리드' }, { id: 'harin', role: '남은 항목 담당' }],
    steps: ['체크리스트에서 남은 5개를 확인해요', '담당자에게 12월 2일(수)까지 마쳐 달라고 알려요'],
    cautions: ['제목이 비슷한 초안 문서가 있어요. 11월 26일에 고친 쪽이 최신이에요.'], faq: [],
    required: ['due', 'next', 'done', 'approver', 'files'], hours: 2, external: false, approval: 'none', tags: [],
  },
  {
    id: 'k4', cycle: '한 번, 12월 3일(목)', project: 'mobile', kind: 'deadline', from: ['doc', 'cal', 'chat'], short: '출시 결제 확인',
    title: '4.2 출시 점검에서 결제 확인하기',
    summary: '12월 3일(목) 15:00 출시 점검에서 앱 결제와 환불을 확인해요. 통과하면 최민재 님이 그날 스토어에 제출해요.',
    why: '결제 확인이 늦으면 스토어 제출이 하루 밀려 심사가 주말에 걸릴 수 있어요.',
    due: f('2026-12-03', ['harinCal', 'releaseSlack']), next: f('출시 점검이 끝나면 그날 스토어 제출 전에 결제 확인 결과를 알려요', ['releaseSlack']),
    done: f('결제 확인 결과를 최민재 님에게 전달', [], 'me'), approver: f('최민재 님', [], 'me'), rule: f('', []),
    files: [{ name: '모바일 4.2 출시 체크리스트', where: '컨플루언스/모바일 앱', src: ['checklist'] }, { name: '4.1 출시 회고', where: '컨플루언스/모바일 앱', src: ['retro41'] }], systems: ['스토어 관리 화면'],
    contacts: [{ id: 'minjae', role: '앱 리드' }, { id: 'harin', role: '출시 점검, 결제 QA와 겹침', src: ['harinCal'] }],
    steps: ['윤하린 님과 출시 점검에서 결제와 환불을 한 번씩 해 봐요', '결제 실패율과 남은 항목을 확인해요', '결과를 최민재 님에게 알려요'],
    cautions: ['같은 날 14:00에 결제 QA 최종 점검이 있어요. 윤하린 님이 둘 다 필요해요.'],
    faq: [{ id: 'hold', asker: 'minjae', q: '4.2 출시를 미룰 기준은 무엇인가요?', a: '', src: ['retro41'], field: 'rule', note: '4.1 때 기준은 찾았지만, 이번에도 같은지는 알 수 없어요.',
      options: ['결제 실패율이 0.5%를 넘으면 출시를 미뤄요. 판단은 최민재 님이 해요', '정해 둔 기준 없이 최민재 님이 판단해요'] }],
    required: ['due', 'next', 'done', 'approver', 'files', 'rule'], hours: 4, external: false, approval: 'none', tags: ['판단 필요'], dependsOn: ['harin'],
  },
  {
    id: 'k5', cycle: '요청이 올 때마다', project: 'pay', kind: 'skill', from: ['doc'], short: '변경 요청 조사',
    title: '고객 변경 요청 영향 조사하기',
    summary: '고객이 변경을 요청하면 접수만 하고, 관련 작업과 마감, 검증할 사람의 그 주 일정을 조사해 한지우 님에게 올려요.',
    why: '담당자가 없을 때 가장 곤란한 연락이에요. 약속부터 하면 일정이 무너져요.',
    due: f('', []), next: f('요청이 오면 접수했다고 답하고, 보드에서 관련 작업과 마감을 찾아요', ['changeGuide']),
    done: f('조사한 내용을 한지우 님에게 올림', ['changeGuide']), approver: f('한지우 님 (대안은 PM이 정해요)', [], 'me'),
    files: [{ name: '변경 요청 대장', where: '공유 드라이브/결제 개편', src: ['changeGuide'] }], systems: ['Jira PAY 보드', '팀 캘린더'],
    contacts: [{ id: 'jiwoo', role: '대안을 정하는 사람' }, { id: 'harin', role: '검증하는 사람' }],
    steps: ['접수했다고 답하고, 받을지와 일정은 약속하지 않아요', '보드에서 관련 작업과 마감을 찾아요', '검증할 사람의 그 주 일정을 확인해요', '조사한 내용을 정리해 한지우 님에게 올려요'],
    cautions: ['받을지와 일정은 약속하지 않아요. 정하는 사람은 한지우 님이에요.'],
    faq: [
      { id: 'effort', asker: 'jiwoo', q: '공수는 어떻게 가늠하나요?', a: '문구 변경은 반나절, 화면 추가는 3일로 봐요. 모르면 추정하지 않고 넘겨요', src: ['changeGuide'], found: true },
      { id: 'none', asker: 'jiwoo', q: '관련 작업을 못 찾으면 어떻게 하나요?', a: '추측하지 않고 한지우 님에게 넘겨요', src: ['changeGuide'], found: true },
      { id: 'clash', asker: 'jiwoo', q: '다른 프로젝트 일정과 부딪히면 어떻게 하나요?', a: '조사한 내용만 정리해서 한지우 님에게 올려요', src: ['changeGuide'], found: true },
    ],
    skill: { name: '변경 요청 영향 조사', grade: '조회', steps: 4, rehearsal: '통과', taught: '시연 한 번과 되묻기 세 번' },
    required: ['next', 'done', 'files'], hours: 1, external: true, approval: 'none', tags: ['반복 업무', '상시 응대'],
  },
  {
    id: 'k6', cycle: '매월, 이번에는 12월 8일(화)', project: 'partner', kind: 'deadline', from: ['doc', 'chat', 'board'], short: '결제 집계',
    title: '12월 리포트에 넣을 결제 집계 넘기기',
    summary: '12월 리포트에 넣을 11월 결제 집계를 이수아 님에게 넘겨요. 부분 환불도 매출에서 빼자는 제안이 있어요.',
    why: '12월 8일(화)에 파트너에게 나가는 리포트예요.',
    due: f('2026-12-08', ['reportPlan']), next: f('11월 결제 집계가 나오면 이수아 님에게 넘겨요', ['metricData']),
    done: f('이수아 님이 집계를 받았다고 답함', [], 'me'), approver: f('이수아 님', ['partnerBoard']), rule: f('', []),
    files: [{ name: '파트너 대시보드 지표 정의', where: '컨플루언스/파트너 대시보드', src: ['metricDef'] }, { name: '11월 결제 집계', where: '파트너 대시보드', src: ['metricData'] }], systems: ['파트너 대시보드'],
    contacts: [{ id: 'sua', role: '데이터 PM', src: ['metricThread'] }, { id: 'taeo', role: '집계 담당' }],
    steps: ['집계에서 환불된 주문을 확인해요', '리포트 양식의 결제 칸에 채워요', '기준이 바뀌면 리포트 맨 위에 적어요'],
    cautions: [],
    faq: [
      { id: 'def', asker: 'taeo', q: '집계에서 환불된 주문은 어떻게 세나요?', a: '환불된 주문은 주문 수에는 넣고 매출에서는 빼요', src: ['metricDef'], found: true },
      { id: 'active', asker: 'sua', q: '부분 환불도 12월 리포트부터 매출에서 뺄까요?', a: '', src: ['metricThread', 'metricDef'], field: 'rule', note: '이수아 님이 11월 20일에 부분 환불도 빼자고 했어요.',
        options: ['지금 기준 그대로 가요. 전액 환불만 매출에서 빼요', '복귀한 뒤에 정할게요. 그때까지는 지금 기준으로 준비해 주세요'] },
    ],
    required: ['due', 'next', 'done', 'approver', 'files', 'rule'], hours: 5, external: false, approval: 'none', tags: ['판단 필요'],
  },
  {
    id: 'k7', cycle: '상시', project: 'partner', kind: 'inbox', from: ['doc', 'mail'], short: '연동 문의',
    title: '파트너 결제 연동 문의에 답하기',
    summary: '파트너 영업과 파트너사에서 결제 연동 규격을 물어 와요. 오픈 뒤 규격은 문서에 없어요.',
    why: '고객이 기다리는 질문이에요.',
    due: f('', []), next: f('문의가 오면 연동 규격 문서를 확인하고, 없으면 한지우 님에게 넘겨요', ['contract']),
    done: f('문의마다 그날 안에 답', [], 'me'), approver: f('한지우 님', [], 'me'),
    files: [{ name: '파트너 결제 연동 규격', where: '컨플루언스/파트너 대시보드', src: ['contract'] }], systems: [],
    contacts: [{ id: 'haeun', role: '파트너 영업' }, { id: 'partnerb', role: '파트너사', src: ['contractMail'] }],
    steps: ['연동 규격 문서에서 답을 찾아요', '문서에 없으면 답하지 않고 한지우 님에게 넘겨요'],
    cautions: ['문서는 10월 버전이에요. 오픈 뒤 규격은 적혀 있지 않아요.', '회사 밖으로 나가는 답은 사람이 확인한 뒤에 보내요.'], faq: [],
    required: ['next', 'done', 'approver'], hours: 2, external: true, approval: 'none', tags: ['상시 응대'],
  },
  {
    id: 'k8', cycle: '매월 1일', project: 'partner', kind: 'skill', from: ['mail'], short: '정산 메일',
    title: '파트너 월간 정산 메일 보내기',
    summary: '정산 배치가 끝나면 정산 시트를 PDF로 만들어 파트너에게 보내요. 지난 5번 같은 양식이었어요.',
    why: '정산 안내가 늦으면 파트너 문의가 몰려요.',
    due: f('', []), next: f('받는 사람 목록이 지난달과 같으면 보내요', ['settleRoutine']),
    done: f('파트너에게 정산 메일 발송', ['settleRoutine']), approver: f('박도윤 님 (지난 5번 같은 양식)', [], 'me'),
    files: [{ name: '정산 시트', where: '구글 시트/파트너 정산', src: ['settleRoutine'] }], systems: ['회사 메일'],
    contacts: [{ id: 'sua', role: '목록이 다르면 넘길 사람' }, { id: 'haeun', role: '날짜를 바꿔 달라고 함', src: ['settleMail'] }],
    steps: ['정산 시트를 PDF로 만들어요', '받는 사람 목록이 지난달과 같은지 확인해요', '같으면 보내고, 다르면 멈추고 이수아 님에게 넘겨요'],
    cautions: ['받는 사람 목록이 지난달과 다르면 보내지 않아요.'], faq: [],
    conflicts: [{ id: 'sendday', field: 'due', label: '정산 메일 보내는 날', a: { v: '2026-12-01', src: 'settleRoutine' }, b: { v: '2026-12-02', src: 'settleMail' }, needs: ['mail'] }],
    skill: { name: '월간 정산 메일', grade: '정해진 수신자에게 발송', steps: 3, rehearsal: '통과', taught: '지난 5번 같은 양식' },
    required: ['due', 'next', 'done', 'files'], hours: 1, external: true, approval: 'none', tags: ['반복 업무'],
  },
  {
    id: 'k9', cycle: '매주 월요일 10:00', project: 'CM', kind: 'skill', from: ['chat', 'board'], short: '주간 현황',
    title: '주간 개발 현황 올리기',
    summary: '매주 월요일 10:00에 주간 개발 현황을 올려요. 지난주 배포와 장애, 막힌 일을 담아요.',
    why: '팀이 한 주를 시작할 때 보는 현황이에요.',
    due: f('2026-11-30', ['weeklySlack']), next: f('월요일 10:00에 #dev-weekly에 올려요', ['weeklySlack']),
    done: f('#dev-weekly에 현황이 올라감', ['weeklySlack']), approver: f('박도윤 님 (지난 8주 동안 같은 순서)', [], 'me'),
    files: [{ name: '주간 현황 양식', where: '컨플루언스/공통', src: [] }], systems: ['Jira', '슬랙'], contacts: [],
    steps: ['Jira에서 지난주 배포와 장애를 모아요', '현황 양식에 채우고, 막힌 일은 맨 위에 둬요', '#dev-weekly 채널에 올려요'],
    cautions: [], faq: [],
    skill: { name: '주간 개발 현황', grade: '사내 채널에 올리기', steps: 3, rehearsal: '통과', taught: '지난 8주 동안 같은 순서' },
    required: ['due', 'next', 'done', 'files'], hours: 1, external: false, approval: 'none', tags: ['반복 업무'],
  },
  {
    id: 'k10', cycle: 'QA가 끝날 때마다', project: 'pay', kind: 'skill', from: ['chat'], short: 'QA 결과 공유',
    title: 'QA 결과 정리해서 공유하기',
    summary: 'QA가 끝나면 실패한 항목만 심각도 순으로 표를 만들어 올려요.',
    why: '안정화 이틀 동안 고칠 순서가 이 표에서 정해져요.',
    due: f('2026-12-03', ['qaPlan']), next: f('QA가 끝나면 실패한 항목을 심각도 순으로 정리해요', ['qaSlack']),
    done: f('#payment-squad에 올리고 윤하린 님을 부름', ['qaSlack']), approver: f('박도윤 님 (지난 3번 같은 표)', [], 'me'),
    files: [{ name: 'QA 시트', where: '구글 시트/결제 개편', src: [] }], systems: ['슬랙'], contacts: [{ id: 'harin', role: '받는 사람' }],
    steps: ['QA 시트에서 실패한 항목만 골라요', '심각도 순으로 표를 만들어요', '#payment-squad에 올리고 윤하린 님을 불러요'],
    cautions: [], faq: [],
    skill: { name: 'QA 결과 정리', grade: '사내 채널에 올리기', steps: 3, rehearsal: '통과', taught: '지난 3번 같은 표' },
    required: ['due', 'next', 'done', 'files'], hours: 1, external: false, approval: 'none', tags: ['반복 업무'],
  },
];

const serinCards = [
  {
    id: 's1', cycle: '한 번, 12월 7일(월)까지', project: 'pay', kind: 'deadline', from: ['doc'], short: '완료 화면 확인',
    title: '결제 완료 화면 문구 반영 확인하기', summary: '오픈 전에 결제 완료 화면이 확정한 문구와 같은지 확인해요.',
    why: '12월 8일(화) 오픈 화면이 확정안과 다르면 다시 배포해야 해요.',
    due: f('2026-12-07', ['reviewNote']), next: f('스테이징 화면을 피그마 최종 화면과 견줘요', ['figma']), done: f('박도윤 님의 반영 확인', [], 'guess'),
    approver: f('', []), files: [{ name: '결제 완료 화면 최종', where: '피그마', src: ['figma'] }], systems: ['피그마'],
    contacts: [{ id: 'doyun', role: '구현' }], steps: ['스테이징에서 결제를 한 번 끝까지 해 봐요', '문구가 다르면 박도윤 님에게 알려요'],
    cautions: [], faq: [{ id: 'edit', asker: 'harin', q: '문구를 화면에 맞게 줄여야 하면 누구에게 물어보나요?', a: '', src: [], options: ['한지우 님에게 물어요', '오픈 뒤로 미루고 확정안대로 가요'] }],
    approverHints: ['한지우 님', '박도윤 님'], required: ['due', 'next', 'done', 'approver', 'files'],
    hours: 2, external: false, approval: 'none', tags: ['고객 오픈 선행'],
  },
  {
    id: 's2', cycle: '상시, 하루 두세 건', project: 'mobile', kind: 'inbox', from: ['doc'], short: '디자인 문의',
    title: '디자인 문의에 답하기', summary: '컴포넌트 규칙과 화면 문구를 묻는 질문이 하루 두세 건 와요.',
    why: '답이 늦으면 개발이 추측으로 구현해요.',
    due: f('', []), next: f('문의가 오면 디자인 가이드를 근거로 답해요', ['guideDoc']), done: f('문의마다 그날 안에 답', [], 'me'), approver: f('최민재 님', [], 'me'),
    files: [{ name: '디자인 가이드', where: '피그마', src: ['guideDoc'] }], systems: ['피그마'], contacts: [{ id: 'minjae', role: '주로 묻는 사람' }],
    steps: ['에이전트가 가이드에서 근거를 찾아 답해요', '가이드에 없으면 최민재 님에게 넘겨요'], cautions: [], faq: [],
    required: ['next', 'done', 'approver'], hours: 2, external: false, approval: 'none', tags: ['상시 응대'],
  },
  {
    id: 's3', cycle: '한 번, 12월 2일(수)까지', project: 'mobile', kind: 'deadline', from: ['chat'], short: '스크린샷 5장', early: true,
    title: '4.2 스토어 스크린샷 넘기기', summary: '스토어 제출에 쓸 스크린샷 5장을 만들어 넘겨요.',
    why: '스크린샷이 없으면 12월 3일(목) 스토어 제출을 못 해요.',
    due: f('2026-12-02', ['shotSlack']), next: f('스크린샷 5장을 만들어 최민재 님에게 넘겨요', ['shotSlack']), done: f('최민재 님이 받았다고 답함', [], 'me'), approver: f('최민재 님', [], 'me'),
    files: [{ name: '4.2 스토어 스크린샷', where: '피그마', src: [] }], systems: [], contacts: [{ id: 'minjae', role: '받는 사람', src: ['shotSlack'] }],
    steps: ['피그마에서 스크린샷 5장을 내보내요', '#mobile-release에 올려요'], cautions: [], faq: [],
    required: ['due', 'next', 'done', 'approver', 'files'], hours: 3, external: false, approval: 'none', tags: [],
  },
];

// 자료 묶음. auto 는 프로젝트 구성원이라서 따로 묻지 않고 읽는 자료, 나머지는 읽기 전에 확인을 받는 자료다.
const doyunSources = [
  { id: 'board', icon: 'square-kanban', name: '프로젝트 보드', auto: true, scope: 'Jira의 세 프로젝트. 진척과 내 담당 업무', on: true, items: ['payBoard', 'partnerBoard', 'mobileBoard'], skipped: '' },
  { id: 'doc', icon: 'file-text', name: '프로젝트 문서', auto: true, scope: '컨플루언스와 피그마의 프로젝트 폴더', on: true,
    items: ['qaPlan', 'paySchedule', 'policy', 'changeGuide', 'reviewNote', 'figma', 'checklist', 'checklistOld', 'retro41', 'metricDef', 'metricData', 'contract', 'reportPlan'], skipped: '' },
  { id: 'cal', icon: 'calendar-days', name: '팀 캘린더', auto: true, scope: '11월 23일부터 12월 11일까지', on: true, items: ['qaCal', 'harinCal'], skipped: '' },
  { id: 'chat', icon: 'message-square', name: '슬랙', auto: false, scope: '프로젝트 채널 다섯 곳', on: true, items: ['metricThread', 'qaSlack', 'refundSlack', 'weeklySlack', 'releaseSlack'], skipped: '개인 메시지 6개는 읽지 않았어요' },
  { id: 'mail', icon: 'mail', name: '회사 메일', auto: false, scope: '최근 4주, 프로젝트와 관련된 메일', on: true, items: ['settleRoutine', 'settleMail', 'contractMail'], skipped: '인사와 급여 메일 3개는 읽지 않았어요' },
  { id: 'local', icon: 'monitor', name: '내 PC의 허락한 폴더', auto: false, scope: '문서 폴더', on: true, items: ['localQa'], skipped: '허락하지 않은 폴더는 열지 않았어요' },
];
const serinSources = [
  { id: 'doc', icon: 'file-text', name: '프로젝트 문서', auto: true, scope: '피그마와 컨플루언스의 프로젝트 폴더', on: true, items: ['reviewNote', 'figma', 'guideDoc'], skipped: '' },
  { id: 'chat', icon: 'message-square', name: '슬랙', auto: false, scope: '#mobile-release, #payment-squad', on: true, items: ['shotSlack'], skipped: '개인 메시지 2개는 읽지 않았어요' },
];

// 부재. kind 는 자리를 비우는 까닭(휴가, 교육, 출장, 이동)이다. 휴가에만 쓰는 도구가 아니다. owner 는 자리를 비우는 사원, pm 은 그 인수인계를 보고 승인하는 PM, primary 는 카드에 받는 사람이 없을 때 대신 받는 사람이다.
export const absences = [
  {
    id: 'ab-doyun', kind: '휴가', owner: 'doyun', pm: 'jiwoo', start: '2026-11-30', end: '2026-12-04', back: '2026-12-07', primary: 'harin', preBudget: 4,
    candidates: {
      harin: { cap: 20, base: 12, note: 'QA 최종 점검 주간', can: ['내부 일정 결정', '외부 발송 확인'] },
      sua: { cap: 20, base: 8, note: '', can: ['내부 일정 결정', '외부 발송 확인'] },
      minjae: { cap: 20, base: 12, note: '4.2 출시 주간', can: ['내부 일정 결정'] },
    },
    unavailable: [{ id: 'serin', why: '12월 4일(금)부터 사외 교육이에요' }],
    wishes: [],
    sources: doyunSources,
    templates: doyunCards,
    seed: { collected: false, lastActive: '2026-11-27' },
    // 감지된 조건 변화 (실제 서비스에서는 모델이 메일, 슬랙, 캘린더에서 읽는다)
    events: [
      { id: 'ev1', text: '윤하린 님이 12월 1일(화)에 외부 교육이에요', src: '팀 캘린더에서 감지', change: { type: 'capacity', person: 'harin', cap: -8 } },
      { id: 'ev2', text: '남은 체크리스트 마감이 11월 30일(월)로 당겨졌어요', src: '#mobile-release에서 감지', change: { type: 'due', card: 'k3', to: '2026-11-30' } },
      { id: 'ev3', text: '이수아 님의 12월 2일(수) 회의가 취소됐어요', src: '팀 캘린더에서 감지', change: { type: 'capacity', person: 'sua', cap: 4 } },
    ],
  },
  {
    id: 'ab-serin', kind: '교육', owner: 'serin', pm: 'jiwoo', start: '2026-12-04', end: '2026-12-08', back: '2026-12-09', primary: 'minjae', preBudget: 4,
    candidates: {
      minjae: { cap: 16, base: 9, note: '', can: ['구현 범위 결정'] },
      harin: { cap: 16, base: 13, note: '결제 QA와 재시험', can: ['구현 범위 결정'] },
    },
    unavailable: [{ id: 'doyun', why: '12월 4일(금)에 휴가가 겹쳐요' }],
    wishes: [],
    sources: serinSources,
    templates: serinCards,
    seed: { collected: true, lastActive: '2026-11-24' },
    events: [],
  },
];

// 휴가 중 규칙의 기본값. 범위는 셋이다: 전체(키워드, 알림 방식, 에이전트에게 맡긴 일), 카드별, 사람별.
// 카드별, 사람별 값: delegate(받은 사람에게), call(나를 부름), hold(복귀 후에). 값이 없으면 전체 규칙을 따른다.
export const RULE_ACTIONS = [
  { id: 'auto', label: '에이전트가 답해요', hint: '카드에 근거가 있을 때만' },
  { id: 'delegate', label: '받은 사람에게 넘겨요', hint: '에이전트는 초안만 만들어요' },
  { id: 'call', label: '담당자를 불러요', hint: '자리를 비운 동안에도 알려요' },
  { id: 'hold', label: '복귀 후에 봐요', hint: '모아 두었다가 보여 줘요' },
];
export const DEFAULT_RULES = {
  keywords: ['결제 장애', '오픈 연기', '계약 해지'],
  mode: 'evening', // off | evening | open
  dailyLimit: 1,
  byCard: {},
  byPerson: { partnerb: 'delegate' }, // 회사 밖 사람에게는 사람이 확인하고 답한다
  auto: [
    { id: 'answer', on: true, grade: '조회', label: '카드에 근거가 있는 질문에 답하기', detail: '근거 카드와 부재 에이전트라는 사실을 함께 밝혀요' },
    { id: 'open', on: true, grade: '조회', label: '허락한 문서의 위치 알려 주기', detail: '프로젝트 폴더의 문서만 알려 줘요' },
    { id: 'skill', on: true, grade: '정해진 곳에만', label: '배운 반복 업무 실행하기', detail: '예행연습을 통과한 일만, 지난번과 같은 곳에만 보내요' },
    { id: 'external', on: false, grade: '되돌릴 수 없는 일', label: '고객사에 회신하거나 새 수신자에게 메일 보내기', detail: '보내지 않아요. 초안만 준비해 PM에게 넘겨요', locked: true },
  ],
};

// 휴가 중에 일어난 일 (시연 시나리오). 카드별 처리 결과가 여기서 만들어진다.
// 가운데 장면: 파트너 B가 변경을 요청하고, 에이전트는 약속하지 않고 접수한 뒤 배운 순서대로 조사해, 부딪히는 일정을 PM에게 대안 비교로 올린다.
export const timeline = [
  { at: '2026-11-30T10:02', card: 'k9', kind: 'executed', by: 'agent', title: '주간 개발 현황을 올림', who: '에이전트', detail: 'Jira에서 지난주 배포와 장애를 모아 #dev-weekly에 올렸어요.',
    access: { file: '주간 현황 양식', where: '컨플루언스/공통', ok: true, why: '배운 반복 업무가 쓰는 문서예요' } },
  { at: '2026-11-30T14:20', card: 'k2', kind: 'handed', by: 'jiwoo', title: '7일이 지난 환불을 받아도 되는지 물음', who: '정하은 님', detail: '판단이 필요한 요청이라 답하지 않고, 승인하는 한지우 님에게 넘겼어요.', src: ['policy', 'refundSlack'] },
  { at: '2026-12-01T09:00', card: 'k8', kind: 'handed', by: 'sua', title: '정산 메일을 보내지 않고 멈춤', who: '에이전트', detail: '받는 사람 목록이 지난달과 3명 달라서 보내지 않았어요. 이수아 님에게 넘겼어요.' },
  { at: '2026-12-01T10:20', card: 'k6', kind: 'answered', by: 'agent', title: '집계에서 환불된 주문을 어떻게 세는지 물음', who: '강태오 님', detail: '지표 정의 문서에 적힌 그대로 답했어요.', src: ['metricDef'] },
  { at: '2026-12-01T14:10', card: 'k8', kind: 'decided', by: 'sua', title: '목록을 확인하고 정산 메일을 보냄', who: '이수아 님', detail: '이수아 님이 받는 사람 목록을 확인하고 보냈어요.' },
  { at: '2026-12-01T16:05', card: 'k1', kind: 'answered', by: 'agent', title: '결제 완료 화면 문구가 확정됐는지 물음', who: '오세린 님', detail: '리뷰 회의록과 피그마 최종 화면의 문구가 같아서 확정이라고 답했어요.', src: ['reviewNote', 'figma'],
    access: { file: '결제 완료 화면 최종', where: '피그마', ok: true, why: '허락한 프로젝트 문서이고 같은 팀이에요' } },
  { at: '2026-12-02T08:30', card: 'k3', kind: 'answered', by: 'agent', title: '4.2 출시 체크리스트 최신본 위치를 물음', who: '최민재 님', detail: '제목이 비슷한 문서 2개 가운데 최근에 고친 쪽을 알려 줬어요.', src: ['checklist', 'checklistOld'],
    access: { file: '모바일 4.2 출시 체크리스트', where: '컨플루언스/모바일 앱', ok: true, why: '허락한 프로젝트 문서예요' } },
  { at: '2026-12-02T09:12', card: 'k1', kind: 'answered', by: 'agent', title: '결제 QA 최종 점검 시간을 물음', who: '윤하린 님', detail: 'QA 계획 문서와 팀 캘린더 일정이 같아서 그대로 답했어요.', src: ['qaPlan', 'qaCal'] },
  { at: '2026-12-02T10:05', card: 'k5', kind: 'received', by: 'agent', title: '영수증 재발송 버튼을 12월 8일 오픈에 넣어 달라고 요청', who: '파트너 B 담당자', detail: '박도윤 님의 부재 에이전트라고 밝히고 접수했다고 답했어요. 받을지와 일정은 약속하지 않았어요.' },
  { at: '2026-12-02T10:20', card: 'k5', kind: 'executed', by: 'agent', title: '변경 요청의 영향을 조사함', who: '에이전트', detail: '배운 순서대로 보드에서 관련 작업(QA 최종 점검, 안정화, 오픈 공지)과 마감을 찾고, 검증할 윤하린 님의 12월 3일(목) 일정을 확인했어요.', src: ['payBoard', 'harinCal'],
    access: { file: '변경 요청 대장', where: '공유 드라이브/결제 개편', ok: true, why: '배운 반복 업무가 한 줄을 남기는 문서예요' } },
  { at: '2026-12-02T11:40', card: 'k7', kind: 'handed', by: 'sua', title: '오픈 뒤 연동 규격이 바뀌는지 물음', who: '정하은 님', detail: '오픈 뒤 규격이 적힌 곳을 찾지 못해 답하지 않고 이수아 님에게 넘겼어요.',
    access: { file: '파트너 결제 연동 규격', where: '컨플루언스/파트너 대시보드', ok: true, why: '허락한 문서지만 10월 버전만 있어요' } },
  { at: '2026-12-02T13:20', card: 'k5', kind: 'conflict', by: 'agent', title: '변경을 받으면 12월 3일(목)에 윤하린 님이 모자라요', who: '에이전트', detail: '재발송 버튼을 넣으면 추가 QA가 필요해요. 그런데 윤하린 님의 12월 3일(목)은 결제 QA 최종 점검(14:00~17:00)과 모바일 4.2 출시 점검(15:00~16:00)으로 차 있어요. 방법 셋을 견줘 한지우 님에게 올렸어요.', src: ['harinCal', 'paySchedule'], decision: 'd1' },
  { at: '2026-12-02T15:10', card: 'k5', kind: 'decided', by: 'jiwoo', title: '재발송 버튼은 오픈 뒤 다음 배포에 넣기로 정함', who: '한지우 님', detail: '오픈일과 4.2 제출을 모두 지키는 방법이에요. 파트너 B 회신은 초안만 준비해 한지우 님에게 넘겼어요. 박도윤 님에게는 연락하지 않았어요.' },
  { at: '2026-12-03T13:05', card: 'k2', kind: 'handed', by: 'harin', title: '3분기 환불 내역 파일을 찾음', who: '강태오 님', detail: '열지 않고 윤하린 님에게 알렸어요.',
    access: { file: '3분기 환불 내역.xlsx', where: '내 PC/문서/정산', ok: false, why: '허락하지 않은 폴더예요' } },
  { at: '2026-12-03T17:40', card: 'k10', kind: 'executed', by: 'agent', title: 'QA 결과를 정리해 올림', who: '에이전트', detail: '실패한 항목을 심각도 순으로 정리해 #payment-squad에 올리고 윤하린 님을 불렀어요.' },
  { at: '2026-12-04T11:20', card: 'k1', kind: 'called', by: 'agent', title: '‘결제 장애’가 들어간 메시지', who: '윤하린 님', detail: '정한 키워드라 한 줄 요약과 선택지를 보냈어요. 박도윤 님이 ‘윤하린 님이 대응’을 골랐어요.' },
];

// PM이 정한 일. 조사 결과가 대안 비교의 입력이 된다.
export const decisions = {
  d1: {
    at: '12월 2일 15:10', trigger: '파트너 B의 변경 요청(영수증 재발송 버튼)을 받으면 추가 QA가 필요한데, 윤하린 님의 12월 3일(목)이 두 점검으로 차 있음',
    options: [
      { name: '이번 오픈에 넣기', note: '화면 추가라 3일이 필요해요. 12월 8일(화) 오픈이 밀리고 고객사와 다시 합의해야 해요' },
      { name: '오픈 뒤 다음 배포에 넣기', note: '오픈일과 4.2 스토어 제출을 모두 지켜요. 파트너 B에게 회신이 필요해요', chosen: true },
      { name: '안내 문구만 넣기', note: '문구 변경이라 반나절이면 돼요. 버튼은 없어서 요청을 다 들어주지는 못해요' },
    ],
    by: '한지우 님', approvedBy: '', reason: '공수는 박도윤 님이 알려 준 기준(화면 추가 3일)으로 봤어요. 오픈까지 남은 날로는 모자라요.',
  },
};
