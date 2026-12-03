// 시연 세계의 핵심 이야기를 담은 자료 묶음(pharma). 사람, 일정, 문서는 모두 예시다.
// 팀의 시연 시나리오(docs/scenario-employee-offboarding.md)를 따른다. 제약 의약품 보고서 자동화 프로젝트에서 문헌 스크리닝을 맡은 문태오 님이 퇴사하고,
// PM 박성훈 님이 업무마다 어떻게 처리하고 누가 받을지 정하고, 밖에서 오는 유하람 님이 넘겨받는다.
// 내보내는 이름과 모양은 data.story.js 와 같다. 처음의 이야기에 나온 사람과 프로젝트는 이 세계에 없다.
// 같은 PM이 운영하는 다른 프로젝트와 그 사람들은 data.team.js 가 이 위에 얹는다. 번호가 겹치지 않게 근거 원문은 ph 로, 평소 업무 카드는 p 로, 인수인계 카드는 a 로 시작한다.
import { DEMO_PASS, RULE_ACTIONS, DEFAULT_RULES as BASE_RULES } from './data.story.js';

export { DEMO_PASS, RULE_ACTIONS };

export const CLOCKS = [
  { id: 'pre', label: '변동 전', day: '2026-11-27', time: '10:00' },
  { id: 'during', label: '변동 중', day: '2026-12-02', time: '16:00' },
  { id: 'post', label: '변동 후', day: '2026-12-11', time: '09:00' },
];

export const people = {
  sunghun: { name: '박성훈', title: '님', role: 'PM', desc: '세 프로젝트를 운영' },
  taeoh: { name: '문태오', title: '님', role: 'AI 개발자, 문헌 스크리닝 담당' },
  haram: { name: '유하람', title: '님', role: 'AI 개발자, 외부에서 오는 후임' },
  soomin: { name: '배수민', title: '님', role: '데이터 연계 선임, 파트너 API 리드' },
  sejin: { name: '임세진', title: '님', role: '문헌 요약 리드' },
  jian: { name: '천지안', title: '님', role: '문헌 요약 담당' },
  jimin: { name: '황지민', title: '님', role: '보고서 자동 작성 리드' },
  eunho: { name: '표은호', title: '님', role: '보고서 자동 작성 담당' },
  doyun: { name: '이도윤', title: '님', role: '클라우드 엔지니어' },
  seongmin: { name: '차성민', title: '님', role: '보안 아키텍트' },
  seohyun: { name: '노서현', title: '님', role: '서비스 품질 담당' },
  seoyeon: { name: '류서연', title: '님', role: 'UX 리서치, 콘텐츠 디자이너' },
  boram: { name: '한보람', title: '님', role: '사업관리 분석가' },
  pv: { name: '제약 PV팀 담당자', title: '', role: '고객사', external: true },
};

// 시연용 로그인. 비밀번호는 data.story.js 의 시연 전용 값을 그대로 쓴다 (위에서 다시 내보낸다).
export const accounts = [
  { id: 'sunghun', user: 'sunghun', note: '세 프로젝트를 운영하는 PM' },
  { id: 'taeoh', user: 'taeoh', note: '퇴사를 앞둔 사원' },
  { id: 'haram', user: 'haram', note: '일을 넘겨받는 후임' },
];

// 얼굴 아이콘의 생김새 (src/ui.js 의 face). 사람마다 다르게 그린다.
export const faces = {
  sunghun: { hair: 'short', eyes: 'dot', mouth: 'smile', glasses: true },
  taeoh: { hair: 'crop', eyes: 'arc', mouth: 'flat' },
  haram: { hair: 'swoop', eyes: 'dot', mouth: 'smile' },
  soomin: { hair: 'bob', eyes: 'dot', mouth: 'grin' },
  sejin: { hair: 'bob', eyes: 'arc', mouth: 'grin' },
  jian: { hair: 'long', eyes: 'arc', mouth: 'flat' },
  jimin: { hair: 'bun', eyes: 'dot', mouth: 'smile' },
  eunho: { hair: 'part', eyes: 'arc', mouth: 'grin' },
  doyun: { hair: 'short', eyes: 'dot', mouth: 'grin' },
  seongmin: { hair: 'short', eyes: 'arc', mouth: 'flat' },
  seohyun: { hair: 'curly', eyes: 'arc', mouth: 'flat', glasses: true },
  seoyeon: { hair: 'curly', eyes: 'dot', mouth: 'grin' },
  boram: { hair: 'bun', eyes: 'arc', mouth: 'round' },
  pv: { hair: 'part', eyes: 'arc', mouth: 'round' },
};

// 자료 넣기 화면의 예시 글 (시연에서 직접 타이핑하지 않아도 되게)
export const samples = [
  { name: '메일: 새 저널 포맷 확인 요청', text: '제목: 새 저널 포맷 확인 요청\n보낸 사람: 임세진\nM의학저널이 12월호부터 초록 양식을 바꾼다고 해요. 문헌 스크리닝 파서가 새 포맷을 읽는지 12월 4일(금)까지 확인해 주시면 감사하겠습니다.\n필요한 파일: 새 포맷 견본 3편.pdf, 저널 포맷 목록.xlsx\n황지민 님과 같이 봐 주시면 좋겠어요.' },
  { name: '메모: 검수 표본 기록', text: '스크리닝 검수 표본 기록 정리하기\n12월 7일(월)까지 지난주 검수 표본 기록을 정리해 박성훈 님에게 보여 주세요.' },
  // 노하우를 이름표와 번호로 적은 예시. 적는 틀을 쓰면 이런 모양이 된다
  { name: '노하우: 수집 배치 실패 첫 대응', text: '제목: 수집 배치 실패 첫 대응하기\n왜: 수집이 하루 빠지면 그날 문헌이 PV팀 검토에 들어가지 못해요\n1. 배치 기록에서 실패한 단계를 확인해요\n2. 같은 날짜로 한 번 다시 돌려요\n3. 또 실패하면 이도윤 님에게 알리고 박성훈 님을 불러요\n조심: 원인을 모를 때는 PV팀에 문헌이 들어오는 시간을 약속하지 않아요\n물으면: 오늘 문헌이 안 들어왔나요?\n답: 확인하고 있다고 답하고, 들어오는 시간은 박성훈 님이 알려요\n누가: 박성훈 님\n자료: 수집 배치 대응 순서.docx' },
];

// 프로젝트. events 는 캘린더에 찍히는 날, progress 는 보드에서 읽은 진척이다. delegate 는 그 프로젝트에서 판단을 맡는 사람이다.
// 제약 보고서 자동화는 문헌 스크리닝, 문헌 요약, 의약품 보고서 자동 작성 세 파트다. 고객의 최종 마감은 2027년 1월 8일로, 오늘부터 여섯 주 뒤다.
export const projects = [
  { id: 'pharma', name: '제약 의약품 보고서 자동화', short: '제약 보고서', delegate: 'sunghun', folder: '컨플루언스/제약 보고서 자동화', progress: 0.62, left: '과업 21개 중 13개 완료', board: 'phBoard',
    events: [{ day: '2026-12-03', label: 'PV팀 주간 검토', time: '15:00' }, { day: '2026-12-10', label: 'PV팀 주간 검토', time: '15:00' }, { day: '2026-12-11', label: '2차 중간 납품', key: true }], aliases: ['제약', 'I제약', '문헌', '스크리닝', 'PV', '임계값', '보고서 자동화', '파서'] },
  { id: 'CM', name: '공통 업무', short: '공통', delegate: null, folder: '컨플루언스/공통', progress: null, left: '', board: null, events: [], aliases: ['주간', '개발 현황'] },
];

// 누가 어떤 프로젝트에서 무슨 일을 하는지 (전체 프로젝트 화면과 업무 그래프에 쓴다). 유하람 님은 아직 프로젝트에 들어오지 않았다.
export const org = { team: 'AI서비스팀', members: ['sunghun', 'taeoh', 'soomin', 'sejin', 'jian', 'jimin', 'eunho', 'doyun', 'seongmin', 'seohyun', 'seoyeon', 'boram', 'haram'], partners: ['pv'] };
export const work = [
  { who: 'sunghun', p: 'pharma', task: '일정과 범위 결정' }, { who: 'taeoh', p: 'pharma', task: '문헌 스크리닝' }, { who: 'soomin', p: 'pharma', task: '데이터 연계 자문, 파트너 API로 차출' },
  { who: 'sejin', p: 'pharma', task: '문헌 요약 리드' }, { who: 'jian', p: 'pharma', task: '요약 모델 재학습' }, { who: 'jimin', p: 'pharma', task: '보고서 자동 작성 리드' }, { who: 'eunho', p: 'pharma', task: '보고서 초안 검증' },
  { who: 'doyun', p: 'pharma', task: '배치와 학습 서버' }, { who: 'seongmin', p: 'pharma', task: '고객 데이터 접근 점검' }, { who: 'seohyun', p: 'pharma', task: '납품 품질 점검' }, { who: 'seoyeon', p: 'pharma', task: '보고서 양식과 문구' }, { who: 'boram', p: 'pharma', task: '진척과 통계 보고' },
  { who: 'pv', p: 'pharma', task: '고객사' },
  { who: 'sunghun', p: 'CM', task: '주간 인력 현황 보고' }, { who: 'boram', p: 'CM', task: '월간 보고 지표' },
];
// 사람마다 캘린더에 잡힌 일 (팀 캘린더에서 읽는다). 12월 3일(목) 15:00 PV팀 주간 검토에 누가 들어갈지는 인수인계에서 정해지므로 여기에 넣지 않았다.
export const calendar = [
  { who: 'taeoh', p: 'pharma', day: '2026-11-30', label: '마지막 근무일' },
  { who: 'sejin', p: 'CM', day: '2026-12-03', label: '사외 발표' },
  { who: 'jimin', p: 'pharma', day: '2026-12-04', label: '초안 리뷰', time: '10:00' }, { who: 'eunho', p: 'pharma', day: '2026-12-04', label: '초안 리뷰', time: '10:00' },
  { who: 'sunghun', p: 'CM', day: '2026-12-04', label: '주간 인력 현황 보고' },
  { who: 'jian', p: 'pharma', day: '2026-12-08', label: '재학습 마감' },
  { who: 'seohyun', p: 'pharma', day: '2026-12-09', label: '품질 점검', time: '14:00' }, { who: 'sejin', p: 'pharma', day: '2026-12-09', label: '품질 점검', time: '14:00' }, { who: 'jimin', p: 'pharma', day: '2026-12-09', label: '품질 점검', time: '14:00' },
  { who: 'eunho', p: 'pharma', day: '2026-12-10', label: '검증 케이스 마감' },
  { who: 'sejin', p: 'pharma', day: '2026-12-10', label: 'PV팀 주간 검토', time: '15:00' },
  { who: 'sunghun', p: 'pharma', day: '2026-12-11', label: '2차 중간 납품' },
];

// 평소에 AI가 보드, 문서, 메신저에서 모아 둔 업무 카드 (자리를 비우지 않는 사람의 것).
// backup 은 대무자, auto 는 에이전트가 맡는 반복 업무다. src 는 그 카드가 가리키는 근거 원문의 수다.
export const workCards = [
  { id: 'p1', p: 'pharma', who: 'sunghun', title: '2차 중간 납품 일정과 범위 정하기', cycle: '납품까지 매일', due: '2026-12-11', updated: '2026-11-27', src: 5, checked: true, backup: 'sejin', summary: '12월 11일(금) 2차 중간 납품에 나갈 범위와 순서를 정해요. 문태오 님의 문헌 스크리닝을 누가 이어받을지도 함께 정해요.' },
  { id: 'p2', p: 'CM', who: 'sunghun', title: '주간 인력 현황 보고 쓰기', cycle: '매주 금요일', due: '2026-11-27', updated: '2026-11-20', src: 3, checked: true, backup: 'boram', auto: true, summary: '세 프로젝트의 인력 변동, 인수인계 진행, 위험을 정리해요. 초안은 에이전트가 업무 카드와 일정에서 만들어요.' },
  { id: 'p3', p: 'pharma', who: 'sejin', title: '문헌 요약 2차 납품 준비하기', cycle: '한 번, 12월 11일(금)', due: '2026-12-11', updated: '2026-11-24', src: 4, checked: true, backup: 'jian', summary: '2차 중간 납품에 나갈 문헌 요약과 이상사례 문장 표시를 준비해요. 요약 모델 재학습이 12월 8일(화)까지 끝나야 해요.' },
  { id: 'p4', p: 'pharma', who: 'sejin', title: '문헌 요약 기준 관리하기', cycle: '상시', due: '', updated: '2026-11-06', src: 2, checked: false, backup: 'jian', summary: '요약의 길이와 원문에서 옮겨 적는 기준을 문서로 관리해요. 11월 6일 뒤로 바뀐 적이 없어요.' },
  { id: 'p5', p: 'pharma', who: 'jimin', title: '보고서 초안 2차 납품 준비하기', cycle: '한 번, 12월 11일(금)', due: '2026-12-11', updated: '2026-11-25', src: 3, checked: true, backup: 'eunho', summary: '2차 중간 납품에 나갈 의약품 보고서 초안 3종을 준비해요. 12월 4일(금) 10:00에 초안 리뷰를 해요.' },
  { id: 'p6', p: 'pharma', who: 'jian', title: '요약 모델 재학습 돌리기', cycle: '한 번, 12월 8일(화)까지', due: '2026-12-08', updated: '2026-11-26', src: 2, checked: false, backup: null, summary: '2차 중간 납품에 쓸 요약 모델을 다시 학습해요. 재학습 설정 파일은 천지안 님 PC에만 있어요.' },
  { id: 'p7', p: 'pharma', who: 'eunho', title: '보고서 초안 검증 케이스 돌리기', cycle: '납품 전까지 매일', due: '2026-12-10', updated: '2026-11-26', src: 3, checked: true, backup: 'jimin', summary: '보고서 초안이 새 규제 양식과 맞는지 검증 케이스로 확인해요. 검증 케이스 24개 가운데 15개가 통과했어요. 남은 9개는 12월 10일(목)까지예요.' },
  { id: 'p8', p: 'pharma', who: 'seohyun', title: '2차 중간 납품 품질 점검하기', cycle: '한 번, 12월 9일(수)', due: '2026-12-09', updated: '2026-11-25', src: 4, checked: true, backup: null, summary: '12월 9일(수) 14:00부터 17:00까지 스크리닝 검수 표본, 요약 표본, 보고서 초안을 차례로 점검해요. 통과 기준은 아직 PV팀과 맞추지 않았어요.' },
];
// 다음 주(11월 30일 ~ 12월 4일)에 더 받을 수 있는 시간. 받을 사람 후보의 값(가용 시간에서 하던 일을 뺀 것)과 같다.
export const spare = { sunghun: 4, taeoh: 0, soomin: 8, haram: 40, sejin: 9, jian: 6, jimin: 9, eunho: 8, doyun: 6, seongmin: 6, seohyun: 8, seoyeon: 6, boram: 8 };

// 업무 그래프의 사실. 관련도와 겹침은 여기서 계산한다 (실제 서비스에서는 메일, 메신저 참여 기록에서 뽑는다). 유하람 님은 참여한 기록이 없다.
export const facts = [
  { s: 'taeoh', p: 'participated', o: 'pharma', n: 16 }, { s: 'soomin', p: 'participated', o: 'pharma', n: 14 }, { s: 'sejin', p: 'participated', o: 'pharma', n: 15 }, { s: 'jimin', p: 'participated', o: 'pharma', n: 12 },
  { s: 'jian', p: 'participated', o: 'pharma', n: 9 }, { s: 'eunho', p: 'participated', o: 'pharma', n: 8 }, { s: 'seohyun', p: 'participated', o: 'pharma', n: 5 }, { s: 'boram', p: 'participated', o: 'pharma', n: 3 },
  { s: 'doyun', p: 'participated', o: 'pharma', n: 2 }, { s: 'seongmin', p: 'participated', o: 'pharma', n: 2 }, { s: 'seoyeon', p: 'participated', o: 'pharma', n: 3 },
  { s: 'sejin', p: 'knows', o: 'a2', why: '매주 임계값 검토에 같이 들어감' },
  { s: 'sejin', p: 'worked', o: 'a3', why: 'PV팀 주간 검토에 같이 들어감' },
  { s: 'jimin', p: 'worked', o: 'a4', why: '검수 표본을 같이 봄' },
  { s: 'jimin', p: 'knows', o: 'a7', why: '파서 코드를 리뷰함' },
  { s: 'soomin', p: 'worked', o: 'a1', why: '수집 배치의 데이터 연계를 만듦' },
  { s: 'soomin', p: 'knows', o: 'a2', why: '임계값을 바꿀 때 같이 검토함' },
  { s: 'soomin', p: 'worked', o: 'a3', why: '8개월 동안 PV팀 주간 검토에 같이 들어감' },
  { s: 'soomin', p: 'knows', o: 'a4' }, { s: 'soomin', p: 'knows', o: 'a7' },
  { s: 'sunghun', p: 'approves', o: 'pharma' },
];

// 근거 원문. ch 는 자료 종류다 (허락을 끄거나 한 건을 빼면 그 근거로 채운 칸이 비게 된다).
// 문태오 님의 자료 묶음은 깃 저장소(git), 이슈 트래커(issue), 회의록(note), 회사 메일(mail), 프로젝트 문서(doc)다.
export const messages = {
  phBoard: { ch: 'board', from: 'Jira', at: '11월 27일', title: '제약 보고서 보드, 2차 중간 납품', where: 'Jira', text: '과업 21개 중 13개 완료. 요약 모델 재학습은 12월 8일(화)까지, 납품 품질 점검은 12월 9일(수), 2차 중간 납품은 12월 11일(금)이에요. 담당은 박성훈, 임세진, 황지민.', marks: ['21개 중 13개 완료', '12월 8일(화)까지', '12월 11일(금)'] },
  // 깃 저장소
  phGitThreshold: { ch: 'git', from: '문태오 님', at: '3월 12일', title: '관련성 임계값을 0.7에서 0.73으로 바꿈', where: '깃 저장소', text: '스크리닝 설정 파일에서 관련성 임계값을 0.7에서 0.73으로 바꿨어요. 0.7은 처음에 넣은 기본값이에요. 바꾼 까닭은 커밋 글에 적혀 있지 않아요. 그 뒤로 임계값을 바꾼 커밋은 없어요.', marks: ['0.7에서 0.73으로', '기본값', '적혀 있지 않아요'] },
  phGitBatch: { ch: 'git', from: '문태오 님', at: '10월 5일', title: '일일 수집 배치 안내', where: '깃 저장소', text: '수집 배치는 평일 07:00에 PubMed, Embase, KoreaMed에서 새로 등록된 문헌을 받아요. 월요일에는 주말 치까지 함께 받아요. 받은 문헌은 중복을 걸러 낸 뒤 스크리닝 대기열에 올려요. 실패하면 배치 기록에서 실패한 단계를 보고 같은 날짜로 다시 돌려요. 같은 날짜로 다시 돌려도 문헌이 두 번 들어가지 않아요.', marks: ['평일 07:00', '같은 날짜로 다시 돌려요', '두 번 들어가지 않아요'] },
  phGitDedup: { ch: 'git', from: '문태오 님', at: '4월 20일', title: '중복 제거 규칙', where: '깃 저장소', text: 'DOI가 같거나 제목 유사도가 0.9 이상이면 같은 문헌으로 봐요. 걸러 낸 문헌은 지우지 않고 중복 목록에 남겨요.', marks: ['DOI가 같거나', '제목 유사도가 0.9 이상', '중복 목록에 남겨요'] },
  phGitParser: { ch: 'git', from: '문태오 님', at: '11월 12일', title: '저널 포맷 파서 안내', where: '깃 저장소', text: '새 포맷이 들어오면 그 저널의 문헌 3편을 표본으로 뽑아 구조를 봐요. 파서 템플릿을 복사해 파서 모듈을 더하고, 회귀 세트 문헌 40편을 돌려 예전 포맷이 그대로 읽히는지 확인해요. 통과하면 저널 포맷 목록에 올려요.', marks: ['문헌 3편을 표본으로', '회귀 세트 문헌 40편', '저널 포맷 목록에 올려요'] },
  phGitLegacy: { ch: 'git', from: '문태오 님', at: '8월 21일', title: '구버전 규제 양식 변환 스크립트', where: '깃 저장소', text: '스크리닝 결과를 옛 규제 양식의 문헌 목록으로 바꾸는 스크립트예요. legacy 폴더에서 보고서 번호를 넣어 변환 명령을 돌리면 결과가 legacy_out 폴더에 생겨요. 8월 21일 뒤로 돌린 기록이 없어요.', marks: ['보고서 번호를 넣어', 'legacy_out 폴더', '8월 21일 뒤로 돌린 기록이 없어요'] },
  // 이슈 트래커
  phIssueJournal: { ch: 'issue', from: '천지안 님', at: '11월 10일', title: 'K약학회지 새 포맷이 읽히지 않음', where: 'Jira', text: 'K약학회지가 11월호부터 초록 양식을 바꿔서 파서가 제목과 초록을 읽지 못해요. 문태오 님이 문헌 3편을 표본으로 파서 모듈을 더했고, 황지민 님이 코드를 리뷰했어요. 11월 12일에 회귀 세트를 통과해 닫았어요.', marks: ['K약학회지', '문헌 3편을 표본으로', '황지민 님이 코드를 리뷰했어요', '11월 12일'] },
  phIssueNewFormat: { ch: 'issue', from: '천지안 님', at: '11월 26일', title: '포맷 목록에 없는 저널의 문헌 1건', where: 'Jira', text: '11월 26일 수집분에 저널 포맷 목록에 없는 저널의 문헌이 1건 있어요. 파서가 읽지 못해 수집 대기열에 남아 있어요. 12월 11일(금) 2차 중간 납품 전에 처리할지는 아직 정하지 않았어요.', marks: ['문헌이 1건', '수집 대기열에 남아 있어요', '12월 11일(금)'] },
  phIssueBatch: { ch: 'issue', from: '이도윤 님', at: '11월 17일', title: '수집 배치가 07:00에 멈춤', where: 'Jira', text: '11월 17일(화) 07:00 수집 배치가 Embase 연결에서 멈췄어요. 문태오 님이 같은 날짜로 다시 돌려 08:10에 끝났어요. 같은 날 두 번 실패하면 서버를 봐야 하니 저를 불러 주세요.', marks: ['같은 날짜로 다시 돌려', '같은 날 두 번 실패하면'] },
  phIssueStat: { ch: 'issue', from: '문태오 님', at: '11월 2일', title: '월간 스크리닝 통계 수동 추출', where: 'Jira', text: '매월 첫 평일에 통계 쿼리로 지난달 수집 건수, 중복 건수, 검토로 넘긴 건수를 뽑아 한보람 님에게 표로 보내요. 11월에는 11월 2일(월)에 보냈어요. 다음은 12월 1일(화)이에요. 9월, 10월, 11월에 보낸 표 3개는 공유 드라이브에서 연 기록이 없어요.', marks: ['매월 첫 평일', '한보람 님에게 표로', '12월 1일(화)', '연 기록이 없어요'] },
  // 회의록
  phNoteFriday: { ch: 'note', from: '문태오 님', at: '11월 20일', title: '금요일 임계값 점검 기록', where: '컨플루언스 회의록', text: '매주 금요일에 그 주 검토 물량과 놓친 문헌을 보고 임계값을 살펴요. 11월 20일(금)에는 검토로 넘긴 문헌이 187건, 검수 표본에서 찾은 놓친 문헌이 0건이었어요. 바꿀 까닭이 없어 임계값은 0.73 그대로 뒀어요. 임계값을 바꾸는 날에는 박성훈 님의 확인을 받아요. 임세진 님이 같이 봤어요.', marks: ['매주 금요일', '그 주 검토 물량과 놓친 문헌', '0.73 그대로', '박성훈 님의 확인'] },
  phNotePv1119: { ch: 'note', from: '문태오 님', at: '11월 19일', title: 'PV팀 주간 검토 회의록, 11월 19일', where: '컨플루언스 회의록', text: 'PV팀과 그 주 검토 물량과 놓친 문헌 수를 같이 봤어요. PV팀이 학회 초록을 검토 대상에서 뺄 수 있는지 물었어요. 그 자리에서는 정하지 않았어요. 임세진 님과 배수민 님이 함께 들어갔어요.', marks: ['학회 초록을 검토 대상에서 뺄 수 있는지', '그 자리에서는 정하지 않았어요'] },
  phNotePv1126: { ch: 'note', from: '문태오 님', at: '11월 26일', title: 'PV팀 주간 검토 회의록, 11월 26일', where: '컨플루언스 회의록', text: 'PV팀이 11월 23일(월)에 검토 물량이 많았다고 했어요. 임계값은 0.73 그대로였어요. 그날 한 학회의 초록 28건이 한꺼번에 수집돼 검토 물량이 늘었어요. 다음 주간 검토는 12월 3일(목) 15:00이에요. 임세진 님이 함께 들어갔어요.', marks: ['임계값은 0.73 그대로였어요', '초록 28건', '12월 3일(목) 15:00'] },
  // 회사 메일
  phMailVolume: { ch: 'mail', from: '제약 PV팀 담당자', at: '11월 24일', title: '검토 물량 문의', where: '받은 메일', text: '어제 검토할 문헌이 한꺼번에 많이 넘어왔어요. 검토 물량이 다시 늘어난 까닭을 목요일 주간 검토에서 알려 주세요.', marks: ['한꺼번에 많이 넘어왔어요', '검토 물량이 다시 늘어난 까닭'] },
  phMailHandover: { ch: 'mail', from: '한보람 님', at: '11월 23일', title: '[긴급] 문태오 책임 인수인계서 제출 요청, 금요일까지', where: '받은 메일', text: '문태오 책임의 마지막 근무일은 11월 30일(월)이에요. 맡은 업무의 인수인계서를 11월 27일(금)까지 박성훈 님에게 내 주세요. 정해진 양식은 없어요.', marks: ['11월 30일(월)', '11월 27일(금)까지', '정해진 양식은 없어요'] },
  phMailSoomin: { ch: 'mail', from: '한보람 님', at: '11월 20일', title: '[인력 변경] 데이터 연계 파트 배수민 선임, 파트너 API로 차출', where: '받은 메일', text: '배수민 선임이 11월 23일(월)부터 파트너 API 프로젝트의 리드를 맡아요. 제약 보고서 자동화에서는 데이터 연계 자문만 해요.', marks: ['11월 23일(월)부터', '데이터 연계 자문만'] },
  phMailQuality: { ch: 'mail', from: '제약 PV팀 담당자', at: '11월 27일', title: '검토 품질을 가장 먼저 봐 주세요', where: '받은 메일', text: '스크리닝 담당자가 바뀐다고 들었어요. 담당자가 바뀌어도 검토 품질을 가장 먼저 봐 주세요. 놓치는 문헌이 없어야 해요.', marks: ['검토 품질을 가장 먼저', '놓치는 문헌이 없어야 해요'] },
  // 프로젝트 문서
  phDocSample: { ch: 'doc', from: '문태오 님', at: '10월 30일', title: '1차 분류 검수 기준', where: '컨플루언스', text: '날마다 1차 분류 결과에서 20건을 표본으로 뽑아 사람이 다시 봐요. 임계값 아래에서 10건, 위에서 10건을 무작위로 뽑아요. 점수가 0.70에서 0.76 사이인 문헌은 제목과 초록에 약물 이름과 이상사례가 함께 나오면 관련 있음으로 판정해요. 하나만 나오면 관련 없음으로 두고 표본 기록에 적어요. 10월 30일에 고친 뒤로 기준은 그대로예요.', marks: ['20건을 표본으로', '임계값 아래에서 10건, 위에서 10건', '0.70에서 0.76 사이', '10월 30일에 고친 뒤로'] },
  phDocDash: { ch: 'doc', from: '한보람 님', at: '9월 1일', title: '스크리닝 대시보드 안내', where: '컨플루언스', text: '9월 1일부터 스크리닝 대시보드가 수집 건수, 중복 건수, 검토로 넘긴 건수, 놓친 문헌 수를 날마다 보여 줘요. 손으로 뽑던 월간 스크리닝 통계와 같은 수치예요.', marks: ['9월 1일부터', '월간 스크리닝 통계와 같은 수치'] },
  phDocForm: { ch: 'doc', from: '표은호 님', at: '9월 4일', title: '규제 양식 전환 기록', where: '컨플루언스', text: '9월 4일에 보고서 양식을 모두 새 규제 양식으로 옮겼어요. 그 뒤로 옛 양식으로 낸 보고서는 없어요. 옛 양식 변환 스크립트는 문헌 스크리닝 저장소에 그대로 있어요.', marks: ['9월 4일', '모두 새 규제 양식으로 옮겼어요', '옛 양식으로 낸 보고서는 없어요'] },
  phDocFormats: { ch: 'doc', from: '문태오 님', at: '11월 12일', title: '저널 포맷 목록', where: '컨플루언스', text: '파서가 읽는 저널 포맷 17개와 포맷마다 쓰는 파서 모듈을 적은 목록이에요. 11월 12일에 K약학회지 새 포맷을 더했어요. 목록에 없는 포맷의 문헌은 수집 대기열에 남아요.', marks: ['저널 포맷 17개', 'K약학회지 새 포맷', '수집 대기열에 남아요'] },
  phDocMeeting: { ch: 'doc', from: '문태오 님', at: '11월 18일', title: 'PV팀 주간 검토 준비 메모', where: '컨플루언스', text: '주간 검토 전에 스크리닝 대시보드에서 그 주 검토 물량, 놓친 문헌 수, 지금 임계값을 뽑아 가요. 대시보드에 있는 수치는 그 자리에서 답해요. 기준이나 일정을 바꾸는 이야기는 그 자리에서 답하지 않아요. 미팅이 끝나면 그날 회의록을 올려요.', marks: ['대시보드에 있는 수치는 그 자리에서 답해요', '그 자리에서 답하지 않아요', '그날 회의록을 올려요'] },
  phDocSchedule: { ch: 'doc', from: '박성훈 님', at: '11월 23일', title: '제약 보고서 자동화 일정표', where: '컨플루언스', text: '2차 중간 납품은 12월 11일(금), 최종 납품은 2027년 1월 8일이에요. 2차 중간 납품에는 문헌 스크리닝, 문헌 요약, 보고서 초안이 함께 나가요. PV팀 주간 검토는 매주 목요일 15:00이에요. 고객사에 나가는 약속은 박성훈 님이 확인해요.', marks: ['12월 11일(금)', '2027년 1월 8일', '매주 목요일 15:00', '박성훈 님이 확인해요'] },
  phDocSummary: { ch: 'doc', from: '임세진 님', at: '11월 24일', title: '문헌 요약 2차 납품 범위', where: '컨플루언스', text: '2차 중간 납품에는 검토로 넘긴 문헌의 요약과 이상사례 문장 표시가 들어가요. 요약 모델 재학습이 12월 8일(화)까지 끝나야 12월 9일(수) 품질 점검에 새 모델로 들어가요. 재학습은 천지안 님이 맡아요.', marks: ['이상사례 문장 표시', '12월 8일(화)까지', '천지안 님이 맡아요'] },
  phDocSumRule: { ch: 'doc', from: '임세진 님', at: '11월 6일', title: '문헌 요약 기준', where: '컨플루언스', text: '요약은 다섯 문장 안으로 써요. 약물 이름, 이상사례, 환자 수는 원문에 적힌 그대로 옮기고, 원문에 없는 수치는 넣지 않아요. 11월 6일 뒤로 고친 적이 없어요.', marks: ['다섯 문장 안으로', '원문에 없는 수치는 넣지 않아요', '11월 6일'] },
  phDocReport: { ch: 'doc', from: '황지민 님', at: '11월 25일', title: '보고서 초안 2차 납품 계획', where: '컨플루언스', text: '2차 중간 납품에는 의약품 보고서 초안 3종이 들어가요. 12월 4일(금) 10:00에 초안 리뷰를 하고, 12월 10일(목)까지 검증 케이스 24개를 모두 통과시켜요. 새 규제 양식의 표 번호와 문구는 류서연 님이 문구표에서 맞춰요.', marks: ['초안 3종', '12월 4일(금) 10:00', '12월 10일(목)까지', '류서연 님이 문구표에서'] },
  phDocQa: { ch: 'doc', from: '노서현 님', at: '11월 25일', title: '2차 중간 납품 품질 점검 계획', where: '컨플루언스', text: '품질 점검은 12월 9일(수) 14:00부터 17:00까지예요. 스크리닝 검수 표본, 요약 표본, 보고서 초안을 차례로 봐요. 통과 기준은 아직 PV팀과 맞추지 않았어요.', marks: ['12월 9일(수) 14:00부터 17:00까지', '통과 기준은 아직 PV팀과 맞추지 않았어요'] },
  // 메신저와 팀 캘린더
  phChatRetrain: { ch: 'chat', from: '천지안 님', at: '11월 26일', title: '재학습은 12월 8일(화)까지', where: '#pharma-summary', text: '요약 모델 재학습을 12월 8일(화)까지 끝낼게요. 재학습 설정 파일은 아직 제 PC에만 있어요. 끝나면 저장소에 올릴게요.', marks: ['12월 8일(화)까지', '제 PC에만 있어요'] },
  phChatCases: { ch: 'chat', from: '표은호 님', at: '11월 26일', title: '검증 케이스 24개 가운데 15개 통과', where: '#pharma-report', text: '검증 케이스 24개 가운데 15개가 통과했어요. 남은 9개는 표 번호와 약물 이름 표기에서 걸려요. 12월 10일(목)까지 모두 통과시킬게요.', marks: ['24개 가운데 15개', '남은 9개', '12월 10일(목)까지'] },
  phCalSejin: { ch: 'cal', from: '임세진 님', at: '11월 25일', title: '임세진 님 12월 3일(목) 사외 발표', where: '팀 캘린더', text: '12월 3일(목)은 하루 종일 사외 발표예요. 그날 15:00 PV팀 주간 검토에는 들어가지 못해요.', marks: ['12월 3일(목)', '사외 발표', '들어가지 못해요'] },
};

const f = (v, src = [], by = 'ai') => ({ v, src, by });

// 팀 카드의 육하원칙과 노하우. 카드 번호로 찾는다. 자료에서 읽지 못한 칸은 비워 둔다: 담당자가 채우거나, 다른 사람이 채워 달라고 요청한다.
export const workDetail = {
  p1: {
    short: '납품 범위 결정', kind: 'deadline', why: '범위와 이어받을 사람을 늦게 정하면 12월 11일(금) 2차 중간 납품에서 문헌 스크리닝이 빠져요.',
    due: f('2026-12-11', ['phDocSchedule']), next: f('문태오 님의 마지막 근무일인 11월 30일(월) 전에 문헌 스크리닝을 이어받을 사람부터 정해요', ['phMailHandover']),
    done: f('문헌 스크리닝, 문헌 요약, 보고서 초안을 12월 11일(금)에 함께 납품', ['phDocSchedule', 'phBoard']), approver: f('박성훈 님', ['phDocSchedule']), rule: f('고객사에 나가는 약속은 박성훈 님이 확인한 뒤에 해요', ['phDocSchedule']),
    files: [{ name: '제약 보고서 자동화 일정표', where: '컨플루언스/제약 보고서 자동화', src: ['phDocSchedule'] }, { name: '2차 중간 납품 품질 점검 계획', where: '컨플루언스/제약 보고서 자동화', src: ['phDocQa'] }],
    systems: ['Jira 제약 보고서 보드', '팀 캘린더'],
    contacts: [{ id: 'taeoh', role: '문헌 스크리닝 담당, 11월 30일(월)까지 근무' }, { id: 'sejin', role: '문헌 요약 리드, 대무자' }, { id: 'jimin', role: '보고서 자동 작성 리드' }, { id: 'pv', role: '납품을 받는 고객사, 검토 품질을 먼저 봐 달라고 함', src: ['phMailQuality'] }],
    steps: ['보드에서 남은 과업 8개의 상태를 매일 확인해요', '일정표와 견줘 요약 모델 재학습과 품질 점검이 밀리지 않았는지 봐요', '문헌 스크리닝을 누가 어떻게 이어받을지 대안을 견줘 정해요', 'PV팀에 나갈 범위는 12월 9일(수) 품질 점검 결과를 본 뒤에 정해요'],
    cautions: ['문태오 님이 11월 30일(월)까지 근무해요. 12월 3일(목) PV팀 주간 검토부터 문헌 스크리닝 담당이 자리에 없어요.', '배수민 님은 11월 23일(월)부터 파트너 API를 맡아 데이터 연계는 자문만 해요.'],
    faq: [{ id: 'p1q1', asker: 'jimin', q: '2차 중간 납품은 언제인가요?', a: '12월 11일(금)이에요. 최종 납품은 2027년 1월 8일이에요', src: ['phDocSchedule'], found: true }, { id: 'p1q2', asker: 'seohyun', q: '2차 중간 납품에는 무엇이 나가나요?', a: '문헌 스크리닝, 문헌 요약, 보고서 초안이 함께 나가요', src: ['phDocSchedule'], found: true }],
    required: ['due', 'next', 'done', 'files', 'rule'], hours: 5, external: true, tags: ['계약 조건', '판단 필요'],
  },
  p2: {
    short: '주간 인력 보고', kind: 'skill', why: '보고가 늦으면 사람이 바뀐 프로젝트의 위험을 다음 주가 시작된 뒤에야 알게 돼요.',
    due: f('2026-11-27', [], 'guess'), next: f('초안의 제약 줄에 문태오 님 퇴사와 배수민 님 차출이 들어갔는지 메일과 보드에 맞춰 봐요', ['phBoard', 'phMailHandover', 'phMailSoomin']),
    done: f('세 프로젝트의 인력 변동, 인수인계 진행, 위험이 모두 담긴 보고를 금요일에 마침', [], 'guess'), approver: f('박성훈 님', [], 'guess'),
    files: [],
    systems: ['업무 카드', '팀 캘린더', 'Jira'],
    contacts: [{ id: 'boram', role: '보고를 모아 받는 사람, 대무자' }, { id: 'sejin', role: '문헌 요약 진척 확인' }, { id: 'jimin', role: '보고서 자동 작성 진척 확인' }],
    steps: ['에이전트가 업무 카드와 일정에서 초안을 만들어요', '초안의 인력 변동을 메일과 보드에 맞춰 봐요', '아직 넘기지 못한 스킬과 받을 사람이 없는 업무를 위험에 적어요', '세 프로젝트를 한 장으로 묶어 보고를 마쳐요'],
    cautions: ['에이전트가 만드는 것은 초안이에요. 보드와 다른 곳이 없는지 읽어 본 뒤에 내보내요.', '문태오 님이 11월 30일(월)까지 근무해요. 다음 보고부터는 누가 이어받았는지 적어요.'],
    faq: [{ id: 'p2q1', asker: 'boram', q: '보고의 인력 변동은 어디에서 가져오나요?', a: '인력 변경 메일과 Jira 보드에서 읽어요. 제약은 문태오 님 퇴사와 배수민 님 차출이에요', src: ['phMailHandover', 'phMailSoomin', 'phBoard'], found: true }, { id: 'p2q2', asker: 'sejin', q: '다음 주에 자리를 비우는 사람이 있나요?', a: '문태오 님이 11월 30일(월)까지 근무하고 퇴사해요', src: ['phMailHandover'], found: true }],
    required: ['due', 'next', 'done'], hours: 1, external: false, tags: ['반복 업무'],
  },
  p3: {
    short: '요약 납품', kind: 'deadline', why: '재학습이 밀리면 12월 9일(수) 품질 점검에 새 모델로 들어가지 못해요.',
    due: f('2026-12-11', ['phDocSchedule']), next: f('12월 3일(목) 사외 발표 전에 요약 표본을 천지안 님과 한 번 더 봐요', ['phCalSejin', 'phDocSummary']),
    done: f('검토로 넘긴 문헌의 요약과 이상사례 문장 표시가 2차 중간 납품에 들어감', ['phDocSummary']), approver: f('박성훈 님', ['phDocSchedule']), rule: f('요약은 다섯 문장 안으로 쓰고, 원문에 없는 수치는 넣지 않아요', ['phDocSumRule']),
    files: [{ name: '문헌 요약 2차 납품 범위', where: '컨플루언스/제약 보고서 자동화', src: ['phDocSummary'] }, { name: '문헌 요약 기준', where: '컨플루언스/제약 보고서 자동화', src: ['phDocSumRule'] }, { name: '제약 보고서 자동화 일정표', where: '컨플루언스/제약 보고서 자동화', src: ['phDocSchedule'] }],
    systems: ['Jira 제약 보고서 보드', '팀 캘린더'],
    contacts: [{ id: 'jian', role: '요약 모델 재학습 담당, 대무자' }, { id: 'taeoh', role: '검토로 넘길 문헌을 주는 사람, 11월 30일(월)까지 근무' }, { id: 'seohyun', role: '12월 9일(수) 품질 점검 진행' }],
    steps: ['검토로 넘긴 문헌이 요약 대기열에 들어왔는지 날마다 확인해요', '12월 8일(화)에 재학습이 끝나면 새 모델로 요약 표본을 다시 뽑아요', '12월 9일(수) 품질 점검에 요약 표본을 가져가요', '점검에서 나온 것을 고친 뒤 12월 11일(금) 납품 묶음에 넣어요'],
    cautions: ['12월 3일(목)은 임세진 님이 하루 종일 사외 발표예요. 그날 PV팀 주간 검토에 들어가지 못해요.', '문헌 스크리닝을 맡은 문태오 님이 11월 30일(월)까지 근무해요. 검토로 넘어오는 문헌이 끊기면 요약도 멈춰요.'],
    faq: [{ id: 'p3q1', asker: 'jian', q: '재학습은 언제까지 끝나야 하나요?', a: '12월 8일(화)까지예요. 그래야 12월 9일(수) 품질 점검에 새 모델로 들어가요', src: ['phDocSummary'], found: true }, { id: 'p3q2', asker: 'jimin', q: '2차 중간 납품의 요약에는 무엇이 들어가나요?', a: '검토로 넘긴 문헌의 요약과 이상사례 문장 표시가 들어가요', src: ['phDocSummary'], found: true }],
    required: ['due', 'next', 'done', 'approver', 'files', 'rule'], hours: 5, external: true, tags: ['계약 조건'],
  },
  p4: {
    short: '요약 기준 관리', kind: 'inbox', why: '기준이 문서와 어긋나면 요약마다 길이와 표기가 달라져 품질 점검에서 다시 고쳐야 해요.',
    due: f(''), next: f('재학습이 끝나면 새 모델의 요약이 기준과 맞는지 표본으로 확인해요', ['phDocSummary']),
    done: f('바뀐 기준을 문헌 요약 기준 문서에 반영', [], 'guess'), approver: f('박성훈 님', [], 'guess'), rule: f(''),
    files: [{ name: '문헌 요약 기준', where: '컨플루언스/제약 보고서 자동화', src: ['phDocSumRule'] }],
    systems: ['컨플루언스', '슬랙'],
    contacts: [{ id: 'jian', role: '요약 모델 재학습 담당, 대무자' }, { id: 'eunho', role: '요약을 보고서 초안에 넣는 사람' }],
    steps: ['요약 기준을 묻는 말이 오면 문헌 요약 기준 문서에서 찾아 답해요', '기준을 바꾸자는 말이 오면 요약 표본으로 먼저 견줘 봐요', '정해지면 문서를 고치고 언제부터 쓰는 기준인지 적어요'],
    cautions: ['문헌 요약 기준 문서는 11월 6일 뒤로 바뀐 적이 없어요.', '재학습한 모델이 지금 기준대로 쓰는지는 12월 8일(화) 뒤에 확인할 수 있어요.'],
    faq: [{ id: 'p4q1', asker: 'eunho', q: '요약은 몇 문장으로 쓰나요?', a: '다섯 문장 안으로 써요', src: ['phDocSumRule'], found: true }, { id: 'p4q2', asker: 'jian', q: '기준을 바꾸자는 말이 오면 어떤 기준으로 정하나요?', a: '', src: ['phDocSumRule'] }],
    required: ['next', 'done', 'approver', 'files', 'rule'], hours: 1, external: false, tags: ['판단 필요'],
  },
  p5: {
    short: '초안 납품', kind: 'deadline', why: '초안 리뷰에서 나온 것을 늦게 고치면 12월 10일(목)까지 검증 케이스를 통과시키지 못해요.',
    due: f('2026-12-11', ['phDocSchedule']), next: f('12월 4일(금) 10:00 초안 리뷰에 보고서 초안 3종을 가져가요', ['phDocReport']),
    done: f('검증 케이스 24개를 모두 통과한 보고서 초안 3종이 2차 중간 납품에 들어감', ['phDocReport']), approver: f('박성훈 님', ['phDocSchedule']), rule: f(''),
    files: [{ name: '보고서 초안 2차 납품 계획', where: '컨플루언스/제약 보고서 자동화', src: ['phDocReport'] }, { name: '제약 보고서 자동화 일정표', where: '컨플루언스/제약 보고서 자동화', src: ['phDocSchedule'] }, { name: '규제 양식 문구표', where: '', src: ['phDocReport'] }],
    systems: ['Jira 제약 보고서 보드', '깃 저장소'],
    contacts: [{ id: 'eunho', role: '검증 케이스 담당, 대무자', src: ['phChatCases'] }, { id: 'seoyeon', role: '새 규제 양식의 표 번호와 문구를 맞추는 사람' }, { id: 'sejin', role: '초안에 들어갈 문헌 요약을 주는 사람' }],
    steps: ['12월 4일(금) 10:00 초안 리뷰에서 보고서 초안 3종을 같이 봐요', '리뷰에서 나온 것을 표은호 님과 나눠 고쳐요', '12월 10일(목)까지 검증 케이스 24개가 모두 통과했는지 확인해요', '통과한 초안을 12월 11일(금) 납품 묶음에 넣어요'],
    cautions: ['검증 케이스 24개 가운데 9개가 아직 통과하지 못했어요.', '표 번호와 문구는 류서연 님의 문구표와 맞아야 해요. 문구표가 어디에 있는지는 자료에 없어요.'],
    faq: [{ id: 'p5q1', asker: 'eunho', q: '초안 리뷰는 언제 하나요?', a: '12월 4일(금) 10:00에 해요', src: ['phDocReport'], found: true }, { id: 'p5q2', asker: 'sunghun', q: '무엇이 남으면 초안을 납품에서 빼나요?', a: '', src: ['phDocReport'] }],
    required: ['due', 'next', 'done', 'approver', 'files', 'rule'], hours: 5, external: true, tags: ['계약 조건', '판단 필요'],
  },
  p6: {
    short: '모델 재학습', kind: 'deadline', why: '재학습이 12월 8일(화)을 넘기면 12월 9일(수) 품질 점검에 새 모델로 들어가지 못해요.',
    due: f('2026-12-08', ['phChatRetrain', 'phDocSummary']), next: f('재학습을 돌리면서 날마다 요약 표본으로 결과를 확인해요', [], 'guess'),
    done: f('새 모델과 재학습 설정 파일을 저장소에 올림', ['phChatRetrain']), approver: f('임세진 님', [], 'guess'), rule: f(''),
    files: [{ name: '재학습 설정 파일', where: '내 PC', local: true, src: ['phChatRetrain'] }, { name: '문헌 요약 2차 납품 범위', where: '컨플루언스/제약 보고서 자동화', src: ['phDocSummary'] }],
    systems: ['학습 서버', '깃 저장소'],
    contacts: [{ id: 'sejin', role: '문헌 요약 리드, 결과를 확인하는 사람' }, { id: 'doyun', role: '학습 서버 담당' }],
    steps: ['학습 서버에서 재학습을 돌려요', '날마다 요약 표본을 뽑아 문헌 요약 기준과 맞는지 봐요', '12월 8일(화)까지 끝나면 새 모델과 설정 파일을 저장소에 올려요', '임세진 님에게 알려 12월 9일(수) 품질 점검에 넘겨요'],
    cautions: ['재학습 설정 파일이 천지안 님 PC에만 있고 대무자가 없어요. 천지안 님이 자리를 비우면 재학습이 멈춰요.', '12월 둘째 주까지 재학습에 묶여 있어 다른 일을 더 받기 어려워요.'],
    faq: [{ id: 'p6q1', asker: 'sejin', q: '재학습은 언제 끝나나요?', a: '12월 8일(화)까지 끝내요', src: ['phChatRetrain'], found: true }, { id: 'p6q2', asker: 'seohyun', q: '재학습한 모델이 기준에 못 미치면 어떻게 하나요?', a: '', src: [] }],
    required: ['due', 'next', 'done', 'approver', 'files', 'rule'], hours: 5, external: false, tags: ['판단 필요'],
  },
  p7: {
    short: '검증 케이스', kind: 'deadline', why: '남은 9개가 12월 10일(목)까지 통과하지 못하면 보고서 초안이 2차 중간 납품에서 빠져요.',
    due: f('2026-12-10', ['phChatCases', 'phDocReport']), next: f('남은 9개를 표 번호와 약물 이름 표기부터 고쳐 다시 돌려요', ['phChatCases']),
    done: f('검증 케이스 24개를 모두 통과', ['phDocReport']), approver: f('황지민 님', [], 'guess'),
    files: [{ name: '보고서 초안 2차 납품 계획', where: '컨플루언스/제약 보고서 자동화', src: ['phDocReport'] }, { name: '규제 양식 전환 기록', where: '컨플루언스/제약 보고서 자동화', src: ['phDocForm'] }],
    systems: ['깃 저장소', 'Jira 제약 보고서 보드'],
    contacts: [{ id: 'jimin', role: '보고서 자동 작성 리드, 대무자' }, { id: 'seoyeon', role: '표 번호와 문구를 맞추는 사람' }],
    steps: ['날마다 검증 케이스 24개를 돌려요', '통과하지 못한 케이스가 어디에서 걸리는지 나눠 적어요', '표 번호와 문구는 류서연 님의 문구표에 맞춰 고쳐요', '모두 통과하면 황지민 님에게 알려요'],
    cautions: ['남은 9개는 표 번호와 약물 이름 표기에서 걸려요.', '9월 4일에 새 규제 양식으로 모두 옮겼어요. 옛 양식의 케이스는 돌리지 않아요.'],
    faq: [{ id: 'p7q1', asker: 'jimin', q: '검증 케이스는 몇 개가 남았나요?', a: '24개 가운데 15개가 통과했고 9개가 남았어요', src: ['phChatCases'], found: true }, { id: 'p7q2', asker: 'seoyeon', q: '남은 케이스는 어디에서 걸리나요?', a: '표 번호와 약물 이름 표기에서 걸려요', src: ['phChatCases'], found: true }],
    required: ['due', 'next', 'done', 'files'], hours: 4, external: false, tags: [],
  },
  p8: {
    short: '품질 점검', kind: 'deadline', why: '품질 점검이 밀리면 고칠 날이 모자라 12월 11일(금) 2차 중간 납품이 밀려요.',
    due: f('2026-12-09', ['phDocQa', 'phBoard']), next: f('통과 기준을 PV팀과 맞출 수 있게 박성훈 님에게 기준 초안을 보내요', ['phDocQa']),
    done: f('14:00부터 17:00까지 세 가지를 점검하고 고칠 것을 파트마다 나눠 적음', ['phDocQa']), approver: f('박성훈 님', ['phDocSchedule']), rule: f(''),
    files: [{ name: '2차 중간 납품 품질 점검 계획', where: '컨플루언스/제약 보고서 자동화', src: ['phDocQa'] }, { name: '1차 분류 검수 기준', where: '컨플루언스/제약 보고서 자동화', src: ['phDocSample'] }],
    systems: ['Jira 제약 보고서 보드', '팀 캘린더'],
    contacts: [{ id: 'taeoh', role: '스크리닝 검수 표본을 주는 사람, 11월 30일(월)까지 근무' }, { id: 'sejin', role: '요약 표본을 주는 사람' }, { id: 'jimin', role: '보고서 초안을 주는 사람' }, { id: 'sunghun', role: '통과 기준을 PV팀과 맞추는 사람' }],
    steps: ['점검 전날까지 스크리닝 검수 표본, 요약 표본, 보고서 초안을 받아요', '12월 9일(수) 14:00에 점검을 시작해 세 가지를 차례로 봐요', '고칠 것을 파트마다 나눠 적어요', '17:00에 마치면 결과를 박성훈 님에게 알려요'],
    cautions: ['통과 기준을 아직 PV팀과 맞추지 않았어요.', '스크리닝 검수 표본을 주던 문태오 님이 11월 30일(월)까지 근무해요. 점검 날에는 이어받은 사람에게 받아야 해요.', '대무자가 정해져 있지 않아요. 노서현 님이 자리를 비우면 점검할 사람부터 정해야 해요.'],
    faq: [{ id: 'p8q1', asker: 'jimin', q: '품질 점검은 몇 시에 끝나나요?', a: '12월 9일(수) 14:00에 시작해 17:00에 끝나요', src: ['phDocQa'], found: true }, { id: 'p8q2', asker: 'sunghun', q: '무엇이 나오면 납품을 미루나요?', a: '', src: ['phDocQa'] }],
    required: ['due', 'next', 'done', 'approver', 'files', 'rule'], hours: 4, external: false, tags: ['계약 조건', '판단 필요'],
  },
};

// 문태오 님의 인수인계 카드 원형. 허락한 자료에 따라 만들어진다. short 는 캘린더에 쓰는 짧은 이름이다.
// no 는 시나리오의 카드 번호, runs 는 지난 30일에 한 횟수, used90 은 지난 90일에 결과를 연 횟수, learn 은 넘겨받은 사람이 혼자 하게 되기까지 익히는 시간이다.
// period 는 일의 주기다 (day, week, month, quarter, half, year). 주기가 길면 90일 기록만으로 쓰이지 않는다고 보지 않는다. learn 과 대안의 join, pull.days 는 PM이 적어 둔 어림값이다.
// customer 는 고객 영향이다: 0 은 내부 일, 1 은 고객이 받는 결과에 영향, 2 는 고객에게 바로 나가는 일.
// faq 하나가 스킬 하나다 (순서, 판단 기준, 예외 처리). 답이 비어 있는 다섯 개는 자료에서 읽지 못해 문태오 님에게 묻는다. lead 와 ask 가 있는 것은 자료에서 찾은 사실로 먼저 묻는다.
const taeohCards = [
  {
    id: 'a1', no: 1, cycle: '매일 07:00', project: 'pharma', kind: 'skill', from: ['git', 'issue', 'mail'], short: '문헌 수집',
    title: '일일 신규 문헌 수집과 중복 제거하기',
    summary: '평일 07:00에 수집 배치가 새 문헌을 받아 중복을 걸러 내요. 지난 30일 동안 22번 같은 순서로 확인했어요.',
    why: '수집이 하루 빠지면 그날 문헌이 스크리닝과 PV팀 검토에 들어가지 못해요.',
    due: f('', []), next: f('07:00 배치가 끝나면 배치 기록을 보고, 실패했으면 같은 날짜로 다시 돌려요', ['phGitBatch']),
    done: f('그날 받은 문헌이 중복을 걸러 낸 뒤 스크리닝 대기열에 올라감', ['phGitBatch']), approver: f('', []),
    files: [{ name: '일일 수집 배치 안내', where: '깃 저장소/screening', src: ['phGitBatch'] }, { name: '중복 제거 규칙', where: '깃 저장소/screening', src: ['phGitDedup'] }],
    systems: ['수집 배치 서버', '스크리닝 대시보드'],
    contacts: [{ id: 'doyun', role: '배치 서버 담당, 같은 날 두 번 실패하면 부를 사람', src: ['phIssueBatch'] }, { id: 'soomin', role: '수집 배치의 데이터 연계를 만든 사람, 지금은 자문만', src: ['phMailSoomin'] }],
    steps: ['07:00 배치가 끝났는지 배치 기록에서 확인해요', '실패했으면 실패한 단계를 보고 같은 날짜로 다시 돌려요', '수집 건수와 중복 건수를 스크리닝 대시보드에서 확인해요', '저널 포맷 목록에 없는 문헌이 수집 대기열에 남았으면 이슈로 올려요'],
    cautions: ['같은 날 두 번 실패하면 더 돌리지 않고 이도윤 님을 불러요.', '걸러 낸 중복 문헌은 지우지 않아요. 중복 목록에 남겨요.', '월요일에는 주말 치까지 함께 들어와 수집 건수가 많아요.'],
    faq: [
      { id: 'rerun', type: '순서', asker: 'haram', q: '수집 배치가 실패하면 어떻게 다시 돌리나요?', a: '배치 기록에서 실패한 단계를 보고 같은 날짜로 다시 돌려요. 같은 날짜로 다시 돌려도 문헌이 두 번 들어가지 않아요. 같은 날 두 번 실패하면 이도윤 님을 불러요', src: ['phGitBatch', 'phIssueBatch'], found: true },
      { id: 'dup', type: '순서', asker: 'sejin', q: '중복은 어떤 기준으로 걸러요?', a: 'DOI가 같거나 제목 유사도가 0.9 이상이면 같은 문헌으로 봐요. 걸러 낸 문헌은 지우지 않고 중복 목록에 남겨요', src: ['phGitDedup'], found: true },
    ],
    skill: { name: '일일 문헌 수집', grade: '정해진 곳에만', steps: 4, rehearsal: '통과', taught: '지난 30일 같은 순서' },
    required: ['next', 'done', 'files'], hours: 5, external: false, approval: 'none', tags: ['반복 업무'],
    runs: 22, used90: 66, customer: 0, learn: 4, period: 'day',
  },
  {
    id: 'a2', no: 2, cycle: '매주 금요일', project: 'pharma', kind: 'inbox', from: ['git', 'note'], short: '임계값 점검',
    title: '스크리닝 임계값 살피고 조정하기',
    summary: '매주 금요일에 그 주 검토 물량과 놓친 문헌을 보고 관련성 임계값을 살펴요. 지금 임계값은 0.73이에요.',
    why: '임계값이 낮으면 PV팀의 검토 물량이 늘고, 높으면 봐야 할 문헌을 놓쳐요.',
    due: f('', []), next: f('금요일에 그 주 검토 물량과 놓친 문헌을 보고, 바꿀 까닭이 없으면 임계값을 0.73 그대로 둬요', ['phNoteFriday']),
    done: f('그 주 검토 물량, 놓친 문헌, 임계값을 점검 기록에 남김', ['phNoteFriday']), approver: f('박성훈 님', ['phNoteFriday']), rule: f(''),
    files: [{ name: '스크리닝 설정 파일', where: '깃 저장소/screening', src: ['phGitThreshold'] }, { name: '금요일 임계값 점검 기록', where: '컨플루언스/제약 보고서 자동화', src: ['phNoteFriday'] }],
    systems: ['스크리닝 대시보드', '깃 저장소'],
    contacts: [{ id: 'sejin', role: '금요일 점검을 같이 보는 사람', src: ['phNoteFriday'] }, { id: 'sunghun', role: '임계값을 바꿀 때 확인하는 사람', src: ['phNoteFriday'] }],
    steps: ['스크리닝 대시보드에서 그 주 검토로 넘긴 문헌 수를 확인해요', '검수 표본에서 찾은 놓친 문헌 수를 확인해요', '두 수를 지난주와 견줘 임계값을 바꿀 까닭이 있는지 봐요', '그 주 수치와 임계값을 점검 기록에 남겨요'],
    cautions: ['임계값을 바꾸면 PV팀이 받는 검토 물량이 바로 달라져요.', '3월 12일에 0.7에서 0.73으로 바꾼 뒤로 임계값을 바꾼 기록이 없어요.', '임계값을 바꾸는 날에는 박성훈 님의 확인을 받아요.'],
    faq: [
      { id: 'why73', type: '판단 기준', lead: 1, asker: 'haram', q: '임계값이 왜 0.73인가요?', a: '', src: ['phGitThreshold'], field: 'rule', ask: '3월 12일에 임계값을 0.7에서 0.73으로 바꾸셨네요. 까닭이 있나요?', note: '깃 기록에서 3월 12일의 변경을 찾았어요. 까닭은 적혀 있지 않아요.',
        options: ['고객사 PV팀이 검토 물량이 너무 많다고 해서 올렸어요. 물량이 줄어도 놓친 문헌이 늘지 않는지 같이 봐요', '관련 없는 문헌이 많이 섞여서 올렸어요'] },
      { id: 'when', type: '판단 기준', asker: 'sunghun', q: '임계값은 언제 다시 보나요?', a: '매주 금요일에 다시 봐요. 그 주 검토 물량과 놓친 문헌을 같이 보고, 바꿀 까닭이 없으면 그대로 둬요', src: ['phNoteFriday'], found: true },
      { id: 'default', type: '예외 처리', asker: 'haram', q: '임계값을 기본값 0.7로 돌려도 되나요?', a: '', src: ['phGitThreshold'], note: '설정 파일의 기본값은 0.7이에요. 돌려도 되는지는 자료에 없어요.',
        options: ['돌리지 않아요. 돌리면 PV팀 검토 물량이 다시 늘어요. 바꾸려면 박성훈 님과 PV팀에 먼저 알려요', '시험 환경에서만 돌려요'] },
    ],
    required: ['next', 'done', 'approver', 'files', 'rule'], hours: 4, external: false, approval: 'none', tags: ['판단 필요'],
    runs: 4, used90: 13, customer: 1, learn: 12, period: 'week',
  },
  {
    id: 'a3', no: 3, cycle: '매주 목요일 15:00', project: 'pharma', kind: 'deadline', from: ['note', 'mail', 'doc'], short: 'PV팀 미팅',
    title: '고객사 PV팀 주간 검토 미팅 대응하기',
    summary: '매주 목요일 15:00에 제약 PV팀과 그 주 검토 물량과 놓친 문헌을 같이 봐요. 대시보드에 있는 수치는 그 자리에서 답하고, 나머지는 받아 와요.',
    why: 'PV팀이 스크리닝 결과를 놓고 직접 묻는 자리예요. 답이 틀리거나 약속이 앞서면 고객의 믿음이 흔들려요.',
    due: f('2026-12-03', ['phNotePv1126']), next: f('12월 3일(목) 15:00 주간 검토 전에 대시보드에서 그 주 검토 물량, 놓친 문헌 수, 지금 임계값을 뽑아 가요', ['phNotePv1126', 'phDocMeeting']),
    done: f('미팅이 끝난 그날 회의록을 올림', ['phDocMeeting']), approver: f('박성훈 님', ['phDocSchedule']),
    files: [{ name: 'PV팀 주간 검토 준비 메모', where: '컨플루언스/제약 보고서 자동화', src: ['phDocMeeting'] }, { name: 'PV팀 주간 검토 회의록', where: '컨플루언스/제약 보고서 자동화', src: ['phNotePv1119', 'phNotePv1126'] }],
    systems: ['스크리닝 대시보드', '화상 회의'],
    contacts: [{ id: 'pv', role: '주간 검토 상대, 검토 물량을 물음', src: ['phMailVolume'] }, { id: 'sejin', role: '주간 검토에 같이 들어가는 사람', src: ['phNotePv1126'] }, { id: 'sunghun', role: '고객사에 나가는 약속을 확인하는 사람', src: ['phDocSchedule'] }],
    steps: ['미팅 전에 스크리닝 대시보드에서 그 주 검토 물량, 놓친 문헌 수, 지금 임계값을 뽑아요', '지난 회의록에서 답하기로 한 것이 있는지 확인해요', '대시보드에 있는 수치는 그 자리에서 답해요', '기준이나 일정을 바꾸는 이야기는 그 자리에서 답하지 않아요', '미팅이 끝나면 그날 회의록을 올려요'],
    cautions: ['회사 밖으로 나가는 약속은 박성훈 님이 확인한 뒤에 해요.', '11월 19일에 PV팀이 학회 초록을 검토 대상에서 뺄 수 있는지 물었어요. 그 자리에서는 정하지 않았어요.'],
    faq: [
      { id: 'volume', type: '판단 기준', lead: 2, asker: 'haram', q: 'PV팀이 검토 물량이 많다고 하면 무엇부터 보나요?', a: '', src: ['phMailVolume', 'phNotePv1126'], ask: '그럼 검토 물량이 많다는 말이 나오면 임계값부터 확인하면 될까요?', note: '11월 24일 메일과 11월 26일 회의록에 검토 물량 이야기가 있어요. 무엇부터 보는지는 적혀 있지 않아요.',
        options: ['네, 임계값과 그 주 수집량부터 확인해요', '아니요, PV팀과 먼저 통화해요'] },
      { id: 'spot', type: '판단 기준', asker: 'haram', q: '미팅에서 그 자리에서 답해도 되는 것은 무엇인가요?', a: '그 주 검토 물량, 놓친 문헌 수, 지금 임계값처럼 대시보드에 있는 수치는 그 자리에서 답해요. 기준이나 일정을 바꾸는 이야기는 그 자리에서 답하지 않아요', src: ['phDocMeeting'], found: true },
      { id: 'criteria', type: '예외 처리', asker: 'haram', q: 'PV팀이 분류 기준을 바꿔 달라고 하면 어떻게 하나요?', a: '', src: ['phNotePv1119'], note: '11월 19일 회의록에 기준을 바꿔 달라는 말이 있어요. 어떻게 받았는지는 적혀 있지 않아요.',
        options: ['접수만 하고 약속하지 않아요. 영향을 정리해 박성훈 님에게 올려요', '다음 주 미팅에서 답한다고 해요'] },
    ],
    required: ['due', 'next', 'done', 'approver', 'files'], hours: 4, external: true, approval: 'none', tags: ['판단 필요', '상시 응대'],
    runs: 4, used90: 12, customer: 2, learn: 12, period: 'week',
  },
  {
    id: 'a4', no: 4, cycle: '매일', project: 'pharma', kind: 'skill', from: ['doc'], short: '분류 검수',
    title: '1차 관련성 분류 결과 검수하기',
    summary: '날마다 1차 분류 결과를 검수해요. 점수가 경계에 있는 문헌을 다시 판정하고, 표본 20건으로 놓친 문헌이 없는지 봐요.',
    why: '검수를 거르면 놓친 문헌을 세지 못해 임계값이 맞는지 알 수 없어요.',
    due: f('', []), next: f('그날 분류 결과에서 임계값 아래 10건, 위 10건을 표본으로 뽑아 다시 봐요', ['phDocSample']),
    done: f('표본 20건의 판정과 놓친 문헌 수를 표본 기록에 적음', ['phDocSample']), approver: f('', []),
    files: [{ name: '1차 분류 검수 기준', where: '컨플루언스/제약 보고서 자동화', src: ['phDocSample'] }, { name: '검수 표본 기록', where: '컨플루언스/제약 보고서 자동화', src: ['phDocSample'] }],
    systems: ['스크리닝 대시보드'],
    contacts: [{ id: 'jimin', role: '검수 표본을 같이 본 사람' }, { id: 'seohyun', role: '납품 품질 점검에서 검수 표본을 보는 사람' }],
    steps: ['그날 분류 결과에서 점수가 0.70에서 0.76 사이인 문헌을 기준대로 다시 판정해요', '임계값 아래에서 10건, 위에서 10건을 표본으로 뽑아 분류가 맞는지 봐요', '바뀐 판정과 놓친 문헌 수를 표본 기록에 적어요'],
    cautions: ['점수가 0.70에서 0.76 사이인 문헌은 점수만 보고 판정하지 않아요.', '놓친 문헌이 나오면 그날 표본 기록에 적고 금요일 임계값 점검에 넘겨요.'],
    faq: [
      { id: 'sample', type: '순서', asker: 'seohyun', q: '검수 표본은 어떻게 뽑나요?', a: '날마다 임계값 아래에서 10건, 위에서 10건을 무작위로 뽑아요. 모두 20건이에요', src: ['phDocSample'], found: true },
      { id: 'gray', type: '판단 기준', asker: 'haram', q: '점수가 0.70에서 0.76 사이인 문헌은 어떻게 판정하나요?', a: '제목과 초록에 약물 이름과 이상사례가 함께 나오면 관련 있음으로 판정해요. 하나만 나오면 관련 없음으로 두고 표본 기록에 적어요', src: ['phDocSample'], found: true },
    ],
    skill: { name: '1차 분류 결과 검수', grade: '조회', steps: 3, rehearsal: '통과', taught: '지난 4주 같은 기준' },
    sample: '하루 20건을 사람이 표본으로 봐요',
    required: ['next', 'done', 'files'], hours: 5, external: false, approval: 'none', tags: ['반복 업무'],
    runs: 22, used90: 61, customer: 1, learn: 8, period: 'day',
  },
  {
    id: 'a5', no: 5, cycle: '매월 첫 평일', project: 'pharma', kind: 'deadline', from: ['issue', 'doc'], short: '월간 통계',
    title: '월간 스크리닝 통계 손으로 뽑기',
    summary: '매월 첫 평일에 지난달 수집 건수, 중복 건수, 검토로 넘긴 건수를 손으로 뽑아 한보람 님에게 보내요. 9월부터 스크리닝 대시보드에 같은 수치가 있어요.',
    why: '사업관리의 월간 보고에 스크리닝 수치를 넣으려고 시작한 일이에요.',
    due: f('2026-12-01', ['phIssueStat']), next: f('12월 1일(화)에 통계 쿼리로 11월 수치를 뽑아 한보람 님에게 표로 보내요', ['phIssueStat']),
    done: f('지난달 통계 표를 한보람 님에게 보냄', ['phIssueStat']), approver: f('한보람 님', ['phIssueStat']),
    files: [{ name: '월간 통계 쿼리', where: '깃 저장소/screening', src: ['phIssueStat'] }, { name: '스크리닝 대시보드 안내', where: '컨플루언스/제약 보고서 자동화', src: ['phDocDash'] }],
    systems: ['스크리닝 대시보드', '공유 드라이브'],
    contacts: [{ id: 'boram', role: '통계 표를 받는 사람', src: ['phIssueStat'] }],
    steps: ['매월 첫 평일에 통계 쿼리를 돌려요', '지난달 수집 건수, 중복 건수, 검토로 넘긴 건수를 표로 옮겨요', '스크리닝 대시보드의 수치와 같은지 견줘요', '한보람 님에게 표를 보내요'],
    cautions: ['9월, 10월, 11월에 보낸 표 3개는 공유 드라이브에서 연 기록이 없어요.', '대시보드와 수치가 다르면 보내지 않고 쿼리의 기간부터 확인해요.'],
    faq: [
      { id: 'query', type: '순서', asker: 'haram', q: '통계는 어디에서 뽑아 누구에게 보내나요?', a: '깃 저장소의 통계 쿼리로 지난달 수집 건수, 중복 건수, 검토로 넘긴 건수를 뽑아요. 표로 만들어 한보람 님에게 보내요', src: ['phIssueStat'], found: true },
    ],
    replaced: '9월부터 스크리닝 대시보드가 같은 수치를 보여 줘요',
    required: ['due', 'next', 'done', 'files'], hours: 1, external: false, approval: 'none', tags: ['반복 업무'],
    runs: 1, used90: 0, customer: 0, learn: 2, period: 'month',
  },
  {
    id: 'a6', no: 6, cycle: '요청이 올 때', project: 'pharma', kind: 'inbox', from: ['git', 'doc'], short: '양식 변환',
    title: '구버전 규제 양식 변환 스크립트 관리하기',
    summary: '스크리닝 결과를 옛 규제 양식의 문헌 목록으로 바꾸는 스크립트를 관리해요. 8월 21일 뒤로 돌린 기록이 없어요.',
    why: '옛 양식으로 문헌 목록을 다시 뽑을 일이 생기면 이 스크립트를 써야 해요.',
    due: f('', []), next: f('옛 양식으로 다시 뽑아 달라는 요청이 오면 보고서 번호를 받아 변환 명령을 돌려요', ['phGitLegacy']),
    done: f('legacy_out 폴더에 변환 결과가 생긴 것을 확인하고 요청한 사람에게 알림', ['phGitLegacy']), approver: f('', []),
    files: [{ name: '구버전 규제 양식 변환 스크립트', where: '깃 저장소/screening/legacy', src: ['phGitLegacy'] }, { name: '규제 양식 전환 기록', where: '컨플루언스/제약 보고서 자동화', src: ['phDocForm'] }],
    systems: ['깃 저장소'],
    contacts: [{ id: 'eunho', role: '새 규제 양식으로 옮긴 사람', src: ['phDocForm'] }],
    steps: ['요청한 사람에게 다시 뽑을 보고서 번호를 받아요', 'legacy 폴더에서 보고서 번호를 넣어 변환 명령을 돌려요', 'legacy_out 폴더에 결과가 생겼는지 확인해요', '결과를 요청한 사람에게 알려요'],
    cautions: ['9월 4일에 양식을 모두 새 규제 양식으로 옮겼어요. 새 보고서에는 이 스크립트를 쓰지 않아요.', '8월 21일 뒤로 돌린 적이 없어요. 돌리기 전에 지금 환경에서 그대로 도는지부터 확인해요.'],
    faq: [
      { id: 'run', type: '순서', asker: 'eunho', q: '변환 스크립트는 어떻게 돌리나요?', a: 'legacy 폴더에서 보고서 번호를 넣어 변환 명령을 돌려요. 결과는 legacy_out 폴더에 생겨요', src: ['phGitLegacy'], found: true },
    ],
    replaced: '9월에 새 양식으로 모두 옮겼어요', audit: '감사 때 옛 양식 보고서를 다시 뽑아야 할 수 있어요',
    required: ['next', 'done', 'files'], hours: 1, external: false, approval: 'none', tags: [],
    runs: 0, used90: 0, customer: 0, learn: 2,
  },
  {
    id: 'a7', no: 7, cycle: '새 포맷이 들어올 때', project: 'pharma', kind: 'inbox', from: ['git', 'issue', 'doc'], short: '포맷 파서',
    title: '신규 저널 포맷 파서 더하기',
    summary: '파서가 읽지 못하는 새 저널 포맷이 들어오면 파서 모듈을 더해요. 11월에는 K약학회지 새 포맷을 더했고, 지금 수집 대기열에 처음 보는 포맷의 문헌이 1건 남아 있어요.',
    why: '파서가 없으면 그 저널의 문헌이 수집 대기열에 남아 스크리닝과 요약에 들어가지 못해요.',
    due: f('', []), next: f('새 포맷의 문헌이 수집 대기열에 남으면 그 저널의 문헌 3편을 표본으로 뽑아 구조부터 봐요', ['phGitParser', 'phDocFormats']),
    done: f('회귀 세트 문헌 40편을 통과하고 새 포맷을 저널 포맷 목록에 올림', ['phGitParser']), approver: f('황지민 님', ['phIssueJournal']),
    files: [{ name: '저널 포맷 파서 안내', where: '깃 저장소/screening/parsers', src: ['phGitParser'] }, { name: '저널 포맷 목록', where: '컨플루언스/제약 보고서 자동화', src: ['phDocFormats'] }],
    systems: ['깃 저장소', 'Jira'],
    contacts: [{ id: 'jimin', role: '파서 코드를 리뷰하는 사람', src: ['phIssueJournal'] }, { id: 'jian', role: '읽히지 않는 포맷을 이슈로 올리는 사람', src: ['phIssueNewFormat'] }],
    steps: ['그 저널의 문헌 3편을 표본으로 뽑아 구조를 봐요', '파서 템플릿을 복사해 파서 모듈을 더해요', '회귀 세트 문헌 40편을 돌려 예전 포맷이 그대로 읽히는지 확인해요', '황지민 님의 코드 리뷰를 받아요', '통과하면 저널 포맷 목록에 올리고 대기열의 문헌을 다시 넣어요'],
    cautions: ['회귀 세트를 통과하기 전에는 운영 환경에 올리지 않아요.', '목록에 없는 포맷의 문헌은 버려지지 않고 수집 대기열에 남아요.'],
    faq: [
      { id: 'add', type: '순서', asker: 'haram', q: '새 저널 포맷은 어떻게 처리하나요?', a: '그 저널의 문헌 3편을 표본으로 뽑아 구조를 봐요. 파서 템플릿을 복사해 파서 모듈을 더하고, 회귀 세트 문헌 40편을 돌려요. 통과하면 저널 포맷 목록에 올려요', src: ['phGitParser', 'phDocFormats'], found: true },
      { id: 'rush', type: '예외 처리', asker: 'haram', q: '처음 보는 포맷이 납품 직전에 들어오면 어떻게 하나요?', a: '', src: ['phIssueNewFormat'], note: '11월 26일에 처음 보는 포맷의 문헌 1건이 들어왔어요. 납품 직전이면 어떻게 하는지는 자료에 없어요.',
        options: ['그 문헌은 손으로 넣고, 파서는 납품 뒤에 더해요', '납품을 미루고 파서부터 더해요'] },
    ],
    required: ['next', 'done', 'approver', 'files'], hours: 4, external: false, approval: 'none', tags: ['판단 필요'],
    runs: 1, used90: 2, customer: 0, learn: 8,
  },
];

// 자료 묶음. 번호는 그 묶음에 든 근거 원문의 ch 와 같다. auto 는 프로젝트 구성원이라서 따로 묻지 않고 읽는 자료, 나머지는 읽기 전에 확인을 받는 자료다.
const taeohSources = [
  { id: 'git', icon: 'git-branch', name: '깃 저장소', auto: true, scope: '제약 스크리닝 저장소. 3월부터의 커밋과 안내 글', on: true, items: ['phGitThreshold', 'phGitBatch', 'phGitDedup', 'phGitParser', 'phGitLegacy'], skipped: '' },
  { id: 'issue', icon: 'circle-dot', name: '이슈 트래커', auto: true, scope: 'Jira의 제약 보고서 자동화. 내가 올리거나 맡은 이슈', on: true, items: ['phIssueJournal', 'phIssueNewFormat', 'phIssueBatch', 'phIssueStat'], skipped: '' },
  { id: 'note', icon: 'notebook-pen', name: '회의록', auto: true, scope: '컨플루언스의 회의록. 내가 쓰거나 들어간 회의', on: true, items: ['phNoteFriday', 'phNotePv1119', 'phNotePv1126'], skipped: '' },
  { id: 'mail', icon: 'mail', name: '회사 메일', auto: false, scope: '최근 4주, 프로젝트와 관련된 메일', on: true, items: ['phMailVolume', 'phMailHandover', 'phMailSoomin', 'phMailQuality'], skipped: '인사와 급여 메일 4개는 읽지 않았어요' },
  { id: 'doc', icon: 'file-text', name: '프로젝트 문서', auto: true, scope: '컨플루언스의 제약 보고서 자동화 폴더', on: true, items: ['phDocSample', 'phDocDash', 'phDocForm', 'phDocFormats', 'phDocMeeting', 'phDocSchedule'], skipped: '' },
];

// 인력 변동. 이 세계의 핵심은 퇴사 한 건이다. term 이 long 이면 돌아오지 않는 변동이라, 화면과 계산이 날짜를 견줄 수 있게 end 와 back 에 먼 날짜를 넣어 둔다.
// lastDay 는 마지막 근무일, requested 는 퇴사가 등록된 날이다. staffing 은 PM이 정한 조건과 인력 대안, seed.answers 는 문태오 님이 이미 답해 둔 질문이다.
export const absences = [
  {
    id: 'ab-taeoh', kind: '퇴사', term: 'long', owner: 'taeoh', pm: 'sunghun', start: '2026-12-01', end: '2027-02-26', back: '2027-03-01', lastDay: '2026-11-30', requested: '2026-11-09', primary: 'sejin', preBudget: 4,
    candidates: {
      haram: { cap: 40, base: 0, note: '12월 2일(수)부터 투입, 제약 도메인은 처음', can: ['구현 범위 결정'], newcomer: true },
      soomin: { cap: 40, base: 0, note: '옮기면 제약 일만 해요', can: ['구현 범위 결정', '외부 발송 확인', '내부 일정 결정'] },
      sejin: { cap: 40, base: 31, note: '문헌 요약 2차 납품', can: ['외부 발송 확인', '내부 일정 결정'] },
      jimin: { cap: 40, base: 31, note: '보고서 자동 작성 2차 납품', can: ['구현 범위 결정'] },
    },
    unavailable: [{ id: 'jian', why: '12월 둘째 주까지 요약 모델 재학습에 묶여 있어요' }],
    wishes: [],
    staffing: {
      goal: '빠른 안정화', prefer: ['고객 대응 품질 유지', '도메인 이해도 우선'], preferAim: 'quality', maxHires: 1, deadline: '2027-01-08', domainDays: 3, domainNote: '제약 PV 기초 교육 3일',
      options: [
        { id: 'hire', tag: '플랜 A', name: '외부 인력 투입', who: ['haram'], join: 3, hires: 1, note: '계약과 계정 발급에 평일 3일' },
        { id: 'move', tag: '플랜 B', name: '내부 이동', who: ['soomin'], join: 0, hires: 0, pull: { who: 'soomin', from: 'pulse', days: 10, note: '파트너 API 리드 자리를 다시 채우는 데 평일 10일' } },
        { id: 'spread', tag: '플랜 C', name: '기존 팀원 분산', who: ['sejin', 'jimin'], join: 0, hires: 0 },
      ],
      review: { hours: 2, weeks: 2 }, // 리뷰를 붙인 대안의 리뷰 시간. 누가 리뷰할지는 규칙으로 고른다 (staffing.js 의 reviewerFor)
    },
    sources: taeohSources, templates: taeohCards,
    seed: { collected: true, lastActive: '2026-11-27', answers: [['a2', 'why73', '고객사 PV팀이 검토 물량이 너무 많다고 해서 올렸어요. 물량이 줄어도 놓친 문헌이 늘지 않는지 같이 봐요'], ['a3', 'volume', '네, 임계값과 그 주 수집량부터 확인해요']] },
    events: [
      { id: 'evq', text: '제약 PV팀이 검토 품질을 가장 먼저 봐 달라고 했어요', src: '고객사 메일에서 감지', change: { type: 'prefer', aim: 'quality' } },
      { id: 'evl', text: '배수민 님의 파트너 API 일정은 바꿀 수 없어요', src: 'PM이 넣은 제약', change: { type: 'lock', project: 'pulse' } },
      { id: 'evc', text: '임세진 님이 12월 3일(목)에 사외 발표예요', src: '팀 캘린더에서 감지', change: { type: 'capacity', person: 'sejin', cap: -8 } },
    ],
  },
];

// 자리를 비운 동안의 규칙. 범위와 값의 뜻은 data.story.js 와 같고, 부르는 키워드와 회사 밖 사람만 이 세계에 맞췄다.
export const DEFAULT_RULES = {
  ...BASE_RULES,
  keywords: ['고객 항의', '납품 연기', '계약 해지'],
  byCard: {},
  byPerson: { pv: 'delegate' }, // 회사 밖 사람에게는 사람이 확인하고 답한다
  auto: BASE_RULES.auto.map((a) => ({ ...a })),
};

// 문태오 님이 떠난 뒤에 일어난 일 (시연 시나리오). 카드별 처리 결과가 여기서 만들어진다.
// PM이 정한 대로다: 1번은 에이전트가 날마다 하고, 5번은 끝내고, 6번은 지우지 않고 보관하고, 2번 3번 4번 7번은 유하람 님이 넘겨받고 배수민 님이 한 주에 한 번 같이 본다.
// 가운데 장면: PV팀이 분류 기준을 바꿔 달라고 하고, 에이전트는 약속하지 않고 접수한 뒤 방법을 견줘 PM에게 올린다. 떠난 사람에게는 묻지 않고 남겨 둔 스킬에서 답한다.
export const timeline = [
  { at: '2026-12-01T07:20', card: 'a1', kind: 'executed', by: 'agent', title: '일일 문헌 수집을 확인함', who: '에이전트', detail: '07:00 배치가 끝난 것을 확인했어요. 받은 문헌은 중복을 걸러 낸 뒤 스크리닝 대기열에 올렸어요. 문태오 님이 하던 순서 그대로예요.', src: ['phGitBatch'],
    access: { file: '일일 수집 배치 안내', where: '깃 저장소/screening', ok: true, why: '배운 반복 업무가 쓰는 문서예요' } },
  { at: '2026-12-01T09:30', card: 'a5', kind: 'answered', by: 'agent', title: '12월 스크리닝 통계를 언제 받는지 물음', who: '한보람 님', detail: '손으로 뽑던 월간 통계는 박성훈 님이 끝내기로 정했다고 답했어요. 같은 수치는 스크리닝 대시보드에서 날마다 볼 수 있어요.', src: ['phDocDash'] },
  { at: '2026-12-02T09:30', card: 'a2', kind: 'handed', by: 'haram', title: '임계값 판단 기준부터 넘김', who: '에이전트', detail: '유하람 님은 제약 도메인이 처음이에요. 임계값 판단 기준, PV팀 조율 방법, 고객 응대의 예외 상황부터 먼저 넘겼어요.' },
  { at: '2026-12-02T14:10', card: 'a7', kind: 'answered', by: 'agent', title: '처음 보는 저널 포맷을 어떻게 처리하는지 물음', who: '유하람 님', detail: '“이 저널 포맷은 어떻게 처리해요?”라고 물었어요. 문태오 님의 스킬에 있는 순서로 답했어요. 문헌 3편을 표본으로 뽑고, 파서 템플릿으로 모듈을 더하고, 회귀 세트 40편을 돌린 뒤 포맷 목록에 올려요. 처음 보는 포맷이라 처리한 뒤 스킬에 더하기로 했어요.', src: ['phGitParser', 'phDocFormats'],
    access: { file: '저널 포맷 목록', where: '컨플루언스/제약 보고서 자동화', ok: true, why: '허락한 프로젝트 문서예요' } },
  { at: '2026-12-03T07:25', card: 'a1', kind: 'executed', by: 'agent', title: '멈춘 수집 배치를 다시 돌림', who: '에이전트', detail: '07:00 배치가 한 번 멈췄어요. 스킬에 있는 대로 같은 날짜로 다시 돌렸고, 문헌이 두 번 들어가지 않은 것을 확인했어요.', src: ['phGitBatch', 'phIssueBatch'] },
  { at: '2026-12-03T10:40', card: 'a3', kind: 'handed', by: 'haram', title: '검토 물량이 늘었다고 알려 옴', who: '제약 PV팀 담당자', detail: '회사 밖에서 온 연락이라 답하지 않고 유하람 님에게 넘겼어요. 문태오 님의 스킬에 있는 대로 임계값과 그 주 수집량부터 확인하라고 함께 알렸어요.', src: ['phNotePv1126'] },
  { at: '2026-12-03T13:30', card: 'a3', kind: 'decided', by: 'haram', title: '임계값은 그대로 두고 까닭을 설명하기로 함', who: '유하람 님', detail: '임계값은 0.73 그대로였어요. 11월 30일(월)에 학회 초록이 한꺼번에 들어와 그 주 수집량이 늘어난 것을 확인했어요. 15:00 주간 검토에서 PV팀에 설명하기로 했어요.' },
  { at: '2026-12-03T16:30', card: 'a3', kind: 'conflict', by: 'agent', title: '학회 초록을 검토 대상에서 빼 달라고 요청', who: '제약 PV팀 담당자', detail: '접수했다고만 답하고, 받을지와 일정은 약속하지 않았어요. 분류 기준을 바꾸면 분류 결과를 다시 검수해야 하는데 12월 11일(금) 2차 중간 납품까지 평일 6일이 남았어요. 방법 셋을 견줘 박성훈 님에게 올렸어요.', src: ['phNotePv1119', 'phDocSchedule'], decision: 'd1' },
  { at: '2026-12-03T17:30', card: 'a3', kind: 'decided', by: 'sunghun', title: '납품 뒤에 세어 보고 정하기로 함', who: '박성훈 님', detail: '2차 중간 납품은 지금 기준으로 내요. 그 뒤에 지난 4주 문헌으로 검토 물량과 놓친 문헌이 어떻게 달라지는지 세어 보고 정해요. PV팀 회신은 초안만 준비해 박성훈 님에게 넘겼어요.' },
  { at: '2026-12-04T14:00', card: 'a2', kind: 'executed', by: 'soomin', title: '첫 주간 리뷰에서 금요일 임계값 점검을 같이 봄', who: '배수민 님', detail: '2시간 동안 유하람 님의 첫 금요일 점검을 같이 봤어요. 그 주 검토 물량과 놓친 문헌을 보고 임계값은 0.73 그대로 두기로 했어요.' },
  { at: '2026-12-07T10:15', card: 'a4', kind: 'answered', by: 'agent', title: '점수가 경계에 있는 문헌을 어떻게 판정하는지 물음', who: '유하람 님', detail: '검수 표본에 점수가 0.70에서 0.76 사이인 문헌이 3건 있었어요. 문태오 님의 스킬에 있는 기준으로 답했어요. 약물 이름과 이상사례가 함께 나오면 관련 있음으로 판정해요.', src: ['phDocSample'],
    access: { file: '1차 분류 검수 기준', where: '컨플루언스/제약 보고서 자동화', ok: true, why: '허락한 프로젝트 문서예요' } },
  { at: '2026-12-08T15:20', card: 'a7', kind: 'executed', by: 'agent', title: '새 저널 포맷을 스킬에 더함', who: '유하람 님', detail: '새 포맷의 파서가 회귀 세트 40편을 통과했다고 알려 왔어요. 이번에 처리한 순서를 문태오 님의 스킬에 새 예외로 더했어요. 다음에 같은 포맷이 오면 여기에서 답해요.' },
  { at: '2026-12-09T10:30', card: 'a6', kind: 'answered', by: 'agent', title: '옛 양식 변환 스크립트가 남아 있는지 물음', who: '노서현 님', detail: '지우지 않고 보관해 두었다고 답했어요. 9월에 새 규제 양식으로 모두 옮긴 뒤로 쓰지 않지만, 이력과 스킬이 그대로 있어 필요하면 다시 살릴 수 있어요.', src: ['phGitLegacy', 'phDocForm'] },
  { at: '2026-12-10T11:00', card: 'a3', kind: 'executed', by: 'soomin', title: '둘째 주간 리뷰에서 PV팀 답변을 같이 봄', who: '배수민 님', detail: '2시간 동안 15:00 PV팀 주간 검토에 가져갈 답변을 유하람 님과 같이 봤어요. 정해 둔 2주 리뷰는 이것으로 끝났어요.' },
];

// PM이 정한 일. 에이전트가 견준 방법이 PM의 결정에 입력이 된다.
export const decisions = {
  d1: {
    at: '12월 3일 17:30', trigger: '제약 PV팀이 학회 초록을 검토 대상에서 빼 달라고 했는데, 분류 기준을 바꾸면 분류 결과를 다시 검수해야 하고 12월 11일(금) 2차 중간 납품까지 평일 6일이 남음',
    options: [
      { name: '이번 납품 전에 빼기', note: '검토 물량은 바로 줄어요. 분류 결과를 다시 검수할 날이 모자라고, 초록에만 실린 이상사례를 놓칠 수 있어요' },
      { name: '납품 뒤에 세어 보고 정하기', note: '2차 중간 납품은 지금 기준으로 내요. 지난 4주 문헌으로 검토 물량과 놓친 문헌을 먼저 세어요. PV팀에 회신이 필요해요', chosen: true },
      { name: '지금 기준 그대로 두기', note: '놓치는 문헌은 늘지 않아요. PV팀의 검토 물량은 줄지 않아요' },
    ],
    by: '박성훈 님', approvedBy: '', reason: 'PV팀은 검토 품질을 가장 먼저 봐 달라고 했어요. 문태오 님의 스킬에 있는 기준대로 물량과 놓친 문헌을 함께 센 뒤에 정해요.',
  },
};

// 시연 저장소의 파일 내용. 실제 제품 저장소는 별도의 파일 목록에서 읽는다.
const sourceFiles = {
  phGitThreshold: [{ path: 'screening/config.yaml', beforeText: '# 변경일 2026-03-12\n# 이전 기본값 0.7\nrelevance_threshold: 0.7\n', text: '# 변경일 2026-03-12\n# 이전 기본값 0.7\nrelevance_threshold: 0.73\n' }],
  phGitBatch: [{ path: 'screening/daily_batch.sql', text: '-- 수집 날짜로 다시 돌려도 같은 문헌은 한 번만 넣음\nINSERT INTO screening_queue (literature_id, collected_date)\nSELECT literature_id, :run_date FROM imported_literature\nON CONFLICT (literature_id) DO NOTHING;\n' }],
  phGitDedup: [{ path: 'screening/dedup.yaml', text: 'match_doi: true\ntitle_similarity_threshold: 0.9\nkeep_duplicates: true\n' }],
  phGitParser: [{ path: 'screening/parsers/template.py', text: 'def parse(record):\n    return {"title": record["title"], "abstract": record["abstract"], "doi": record.get("doi")}\n' },
    { path: 'screening/tests/regression.json', text: JSON.stringify({ samples: Array.from({ length: 40 }, (_, i) => `literature-${String(i + 1).padStart(2, '0')}`), expected_pass: 40 }, null, 2) }],
  phIssueStat: [{ path: 'screening/reports/monthly.sql', text: 'SELECT COUNT(*) AS collected,\n       SUM(CASE WHEN duplicate THEN 1 ELSE 0 END) AS duplicates,\n       SUM(CASE WHEN needs_review THEN 1 ELSE 0 END) AS review_count\nFROM literature\nWHERE collected_at >= :month_start AND collected_at < :next_month;\n' }],
};
for (const [id, files] of Object.entries(sourceFiles)) if (messages[id]) messages[id].files = files.map((file) => ({ ...file, lines: file.text.trimEnd().split('\n').length }));
