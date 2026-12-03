# 파일별 용도와 데이터 색인

`app/office_demo/.gitattributes`는 등록된 파일의 바이트를 운영체제와 무관하게 보존합니다. PC 파일의 LF와 이메일 MIME의 CRLF를 자동 변환하지 않습니다. EML의 CR은 줄 끝 문자로 검사합니다. [Git 속성 문서](https://git-scm.com/docs/gitattributes)를 참고합니다.

모든 경로는 저장소 루트 기준입니다. fixtures의 PC 폴더는 작성한 가상 업무 파일이며 개발자의 실제 PC를 복제한 것이 아닙니다.

## 실행과 화면 파일

| 경로 | 용도 | 수정 시 확인 |
| --- | --- | --- |
| `app/office_demo/__init__.py` | 기존 FastAPI 앱에 API와 화면 마운트, 보안 헤더 등록 | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/api.py` | 조회, 필터, 검색, 등록 ID 다운로드 계약 | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/provider.py` | 읽기 전용 공급자, 가정 패치 격리, 경로와 해시 검증 | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/standalone.py` | DB 없이 독립 실행하는 시연 앱 | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/fixtures/dataset.json` | 조직, 업무, 대화, 문서, 검색 메타데이터, 고객 요청 대장과 근태 일정의 정본 | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/fixtures/scenarios.json` | 기준과 일정 변경 가정. 원문 기록을 수정하지 않는 패치 | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/ui/api-client.js` | 동일 출처 API와 10초 요청 타임아웃 | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/ui/api-boot.js` | 스냅샷 로드 후 화면 초기화, 실패 안내, 가정 배지 | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/ui/api-boot.css` | 로딩과 오류, 가정 배지 스타일 | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/ui/common.js` | 문서와 인물 상세, 안전한 텍스트 출력, 용어 별칭 연결 | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/ui/common.css` | 공유 글꼴, 모달, 버튼과 접근성 기본 스타일 | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/ui/index.html` | 조직과 업무 화면의 진입 HTML | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/ui/library.js` | 조직도, 프로젝트와 세부 업무, 문서 목록 동작 | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/ui/library.css` | 자료실 화면 배치와 스타일 | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/ui/hierarchy.css` | 상관과 팀 보고선, 프로젝트 계층 표시 | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/ui/gmail.html` | 가상 메일함 진입 HTML | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/ui/gmail.js` | 가상 계정, 검색, 스레드, 브라우저 로컬 초안 | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/ui/gmail.css` | 메일함 레이아웃과 반응형 화면 | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/ui/slack.html` | 가상 채널 진입 HTML | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/ui/slack.js` | 채널, 검색, 답글, 브라우저 로컬 시연 입력 | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/ui/slack.css` | 채널과 스레드 패널 레이아웃 | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/ui/files.html` | 가상 파일 탐색기 진입 HTML | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/ui/files.js` | 폴더, 검색, 본문 미리보기와 API 다운로드 링크 | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/ui/files.css` | 파일 목록과 상세 패널 스타일 | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/ui/portal.html` | 스칼라 업무포털 진입 HTML | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/ui/portal.js` | 고객 요청 대장, 작업 현황, 담당자 일정과 브라우저 로컬 대장 등록 | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/ui/portal.css` | 업무포털 표와 화면 배치 | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/ui/assets/PretendardVariable.woff2` | 오프라인 한국어 글꼴, 동봉 라이선스 유지 | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/ui/assets/lucide.min.js` | 오프라인 아이콘, 동봉 라이선스 유지 | 관련 API와 화면, 데이터 참조 검사 |
| `app/office_demo/ui/research/공식근거.md` | 시연 화면에서 여는 공개 자료 참고 목록 | 관련 API와 화면, 데이터 참조 검사 |
| `tests/test_office_demo.py` | 원문 관계, 날짜, EML, API 오류, 경로, 가정 격리 검사 | 관련 API와 화면, 데이터 참조 검사 |
| `tools/export_office_emails.py` | 정본의 이메일을 EML로 내보내고 해시 갱신 | 관련 API와 화면, 데이터 참조 검사 |

`ui/assets`의 LICENSE 파일은 글꼴과 아이콘 배포 조건입니다. 삭제하지 않습니다. `docs/office-demo/openapi.json`은 생성한 API 계약이며 `images/*.jpg`는 합성 데이터 화면 캡처입니다. 문서별 내용은 [문서 안내](README.md#문서-안내)를 참고합니다.

## 실제 PC 파일 62개

각 파일의 바이트 위치는 `app/office_demo/fixtures/files/`에 아래 path를 이어 붙인 것입니다. API는 경로가 아닌 FILE ID로 읽습니다. 문서 파일은 현재본이고 EML의 과거 첨부 사본이 아닙니다.

### FILE-AT01: AT01_포털_범위와_검수_기준.md

- 위치: `PC/정하늘/Documents/프로젝트/Atlas_고객포털개편/기획/AT01_포털_범위와_검수_기준.md`
- 형식과 크기: 업무 문서, md, 933 bytes
- 담당: 정하늘 / 프로젝트: atlas
- 사용: 1차 배포일은 12월 4일이다. 주문 조회와 필터, 문의 상태를 포함한다. 결제와 정산은 기존 시스템을 유지한다.
- 관련 문서: DOC-AT01
- 연결: 메일 9통, Slack 기록 2개
- 읽기: `/api/office/v1/files/FILE-AT01/content`
- 무결성: `7738c88cb2c8163ae933ddf18d9242694733e357358a1259fb0b7ef83c0a658f`

### FILE-AT02: AT02_주문_목록_화면_명세_v3.md

- 위치: `PC/정하늘/Documents/프로젝트/Atlas_고객포털개편/디자인/AT02_주문_목록_화면_명세_v3.md`
- 형식과 크기: 업무 문서, md, 940 bytes
- 담당: 김유나 / 프로젝트: atlas
- 사용: 화면 AT-LIST-03. 상단에는 고객명, 주문 상태, 기간 필터를 둔다. 기본 기간은 최근 30일이다.
- 관련 문서: DOC-AT02
- 연결: 메일 6통, Slack 기록 3개
- 읽기: `/api/office/v1/files/FILE-AT02/content`
- 무결성: `bb37f10f95f22a0ac04b5f7bb65e806823351754a92cc188ca1752ed2d9bf846`

### FILE-AT03: AT03_주문_API_계약.md

- 위치: `PC/정하늘/Documents/프로젝트/Atlas_고객포털개편/개발/AT03_주문_API_계약.md`
- 형식과 크기: 업무 문서, md, 858 bytes
- 담당: 박민준 / 프로젝트: atlas
- 사용: GET /api/orders?status=SHIPPED&page=1&pageSize=20
- 관련 문서: DOC-AT03
- 연결: 메일 15통, Slack 기록 4개
- 읽기: `/api/office/v1/files/FILE-AT03/content`
- 무결성: `383201ba1b5f5220222f92a399640a008e6d6dad279ed1cc0d62b782d5c135bc`

### FILE-AT04: AT04_고객_검수_케이스.md

- 위치: `PC/정하늘/Documents/프로젝트/Atlas_고객포털개편/품질/AT04_고객_검수_케이스.md`
- 형식과 크기: 업무 문서, md, 851 bytes
- 담당: 서지원 / 프로젝트: atlas
- 사용: AT-Q01 고객별 주문 격리: 서로 다른 고객 계정으로 같은 주문번호를 조회한다. 타 고객 주문 내용은 보이지 않아야 한다.
- 관련 문서: DOC-AT04
- 연결: 메일 28통, Slack 기록 6개
- 읽기: `/api/office/v1/files/FILE-AT04/content`
- 무결성: `b2ca993abf037ac127c9e41c7455626afb5ff2e9862c3f8f05e2aafd31d2150d`

### FILE-AT05: AT05_포털_고객_리뷰_회의록_1125.md

- 위치: `PC/정하늘/Documents/프로젝트/Atlas_고객포털개편/회의록/AT05_포털_고객_리뷰_회의록_1125.md`
- 형식과 크기: 업무 문서, md, 903 bytes
- 담당: 정하늘 / 프로젝트: atlas
- 사용: 11월 25일 15:30부터 16:00까지. 참석 정하늘, 고민아, 장동호, 김유나, 박민준.
- 관련 문서: DOC-AT05
- 연결: 메일 3통, Slack 기록 2개
- 읽기: `/api/office/v1/files/FILE-AT05/content`
- 무결성: `d11ee85c0ea0bf2411117a48c4b02217a053bf4a0477c94550a042e3be5f6522`

### FILE-AT06: AT06_필터_복원_오류_분석.md

- 위치: `PC/정하늘/Documents/프로젝트/Atlas_고객포털개편/개발/AT06_필터_복원_오류_분석.md`
- 형식과 크기: 업무 문서, md, 885 bytes
- 담당: 박민준 / 프로젝트: atlas
- 사용: 현상: 배송 중 필터에서 상세 화면을 열었다가 뒤로 이동하면 목록이 전체 상태로 바뀐다.
- 관련 문서: DOC-AT06
- 연결: 메일 7통, Slack 기록 2개
- 읽기: `/api/office/v1/files/FILE-AT06/content`
- 무결성: `721471af419855c103d7d8e1a2e405f9e6c71113614a6191df0512cf72d6facf`

### FILE-OR01: OR01_온보딩_업무_흐름.md

- 위치: `PC/정하늘/Documents/프로젝트/Orbit_온보딩허브/기획/OR01_온보딩_업무_흐름.md`
- 형식과 크기: 업무 문서, md, 933 bytes
- 담당: 정수진 / 프로젝트: orbit
- 사용: 입사 준비 요청을 등록하면 피플운영이 소속 부서와 시작일을 확인한다. 부서 담당자가 필요한 도구를 선택하고 정보보호 검토 후 계정을 준비한다.
- 관련 문서: DOC-OR01
- 연결: 메일 12통, Slack 기록 4개
- 읽기: `/api/office/v1/files/FILE-OR01/content`
- 무결성: `a414a79919bc083277cb19aecb7ff04998e305d621e72065ec9f9807e0714827`

### FILE-OR02: OR02_입사_준비_체크리스트.md

- 위치: `PC/정하늘/Documents/프로젝트/Orbit_온보딩허브/운영/OR02_입사_준비_체크리스트.md`
- 형식과 크기: 업무 문서, md, 736 bytes
- 담당: 이가을 / 프로젝트: orbit
- 사용: 소속 부서와 업무용 이름 확인: 피플운영
- 관련 문서: DOC-OR02
- 연결: 메일 12통, Slack 기록 2개
- 읽기: `/api/office/v1/files/FILE-OR02/content`
- 무결성: `bb6725873e78826bddb1683799b2a959c16de929afc9f4e0bf193b49dfb48ff8`

### FILE-OR03: OR03_온보딩_접근_권한_표.md

- 위치: `PC/정하늘/Documents/프로젝트/Orbit_온보딩허브/보안/OR03_온보딩_접근_권한_표.md`
- 형식과 크기: 업무 문서, md, 862 bytes
- 담당: 안유진 / 프로젝트: orbit
- 사용: 요청자: 자기 요청의 준비 상태만 조회한다. 팀장: 자기 팀의 준비 현황을 조회한다. 피플운영: 요청 확인과 교육 상태를 수정한다.
- 관련 문서: DOC-OR03
- 연결: 메일 12통, Slack 기록 4개
- 읽기: `/api/office/v1/files/FILE-OR03/content`
- 무결성: `2ee73978a2a769a62ead47a970366df28b0483e5c53a616e01ed64164fe25569`

### FILE-OR04: OR04_피플운영_화면_리뷰_메모.md

- 위치: `PC/정하늘/Documents/프로젝트/Orbit_온보딩허브/디자인/OR04_피플운영_화면_리뷰_메모.md`
- 형식과 크기: 업무 문서, md, 763 bytes
- 담당: 류서연 / 프로젝트: orbit
- 사용: 11월 24일 검토. 준비 완료 표시는 체크 아이콘과 텍스트를 같이 사용한다.
- 관련 문서: DOC-OR04
- 연결: 메일 9통, Slack 기록 5개
- 읽기: `/api/office/v1/files/FILE-OR04/content`
- 무결성: `a1c4499213ab7cdc7fd910cdcb447828aa91e7214b2daa70827746c4b8895bed`

### FILE-PU01: PU01_파트너_이벤트_연계_명세.md

- 위치: `PC/정하늘/Documents/프로젝트/Pulse_파트너API/개발/PU01_파트너_이벤트_연계_명세.md`
- 형식과 크기: 업무 문서, md, 895 bytes
- 담당: 배수민 / 프로젝트: pulse
- 사용: POST /partner/events로 배송 이벤트를 받는다. eventId, occurredAt, shipmentRef, status는 필수다.
- 관련 문서: DOC-PU01
- 연결: 메일 15통, Slack 기록 5개
- 읽기: `/api/office/v1/files/FILE-PU01/content`
- 무결성: `12d231fd2461c09bf9341e76e980abe558511173b1727d0f3871666f44f83f15`

### FILE-PU02: PU02_중복_수신_재현_기록.md

- 위치: `PC/정하늘/Documents/프로젝트/Pulse_파트너API/품질/PU02_중복_수신_재현_기록.md`
- 형식과 크기: 업무 문서, md, 830 bytes
- 담당: 배수민 / 프로젝트: pulse
- 사용: 사건 PULSE-17. 같은 eventId가 3초 간격으로 두 번 들어오면 처리 큐에 두 건이 적재된다.
- 관련 문서: DOC-PU02
- 연결: 메일 6통, Slack 기록 3개
- 읽기: `/api/office/v1/files/FILE-PU02/content`
- 무결성: `746a2cf9d01fde961ae33a9050212494e3997da2533e9817cec65a80468696b4`

### FILE-PU03: PU03_재시도와_오류_응답_기준.md

- 위치: `PC/정하늘/Documents/프로젝트/Pulse_파트너API/기획/PU03_재시도와_오류_응답_기준.md`
- 형식과 크기: 업무 문서, md, 831 bytes
- 담당: 이채은 / 프로젝트: pulse
- 사용: 연결 실패와 5xx는 재시도한다. 400은 입력을 수정하기 전 자동 반복하지 않는다. 401은 인증 설정을 확인한다.
- 관련 문서: DOC-PU03
- 연결: 메일 12통, Slack 기록 4개
- 읽기: `/api/office/v1/files/FILE-PU03/content`
- 무결성: `c58890d0afaf3251c8c35154b45190378c02398682de3cf03362829006ae4e93`

### FILE-PU04: PU04_파트너_통합_시험_일정.md

- 위치: `PC/정하늘/Documents/프로젝트/Pulse_파트너API/회의록/PU04_파트너_통합_시험_일정.md`
- 형식과 크기: 업무 문서, md, 752 bytes
- 담당: 정하늘 / 프로젝트: pulse
- 사용: 12월 3일 10:00 정상 수신과 필수값 누락, 14:00 중복 수신 시험.
- 관련 문서: DOC-PU04
- 연결: 메일 15통, Slack 기록 4개
- 읽기: `/api/office/v1/files/FILE-PU04/content`
- 무결성: `78e8cb26865cf3c6b997168dbeb85b29f84494282aa503baf869cafe70fadfb1`

### FILE-AU01: AU01_검색_PoC_범위.md

- 위치: `PC/정하늘/Documents/프로젝트/Aurora_지식검색PoC/기획/AU01_검색_PoC_범위.md`
- 형식과 크기: 업무 문서, md, 920 bytes
- 담당: 최혜진 / 프로젝트: aurora
- 사용: 대상은 프로젝트 템플릿과 업무 절차 문서 60개다. 개인 메일, 인사 평가, 계약 원본은 이번 평가에서 제외한다.
- 관련 문서: DOC-AU01
- 연결: 메일 12통, Slack 기록 4개
- 읽기: `/api/office/v1/files/FILE-AU01/content`
- 무결성: `9cf742a3705b14e71450268ce781b16f6a4166b81e527a9755bcc1fd774e24ad`

### FILE-AU02: AU02_검색_평가_질문과_결과.md

- 위치: `PC/정하늘/Documents/프로젝트/Aurora_지식검색PoC/품질/AU02_검색_평가_질문과_결과.md`
- 형식과 크기: 업무 문서, md, 901 bytes
- 담당: 문태오 / 프로젝트: aurora
- 사용: 평가 버전 eval-20261126. 문서 60개, 질문 20개. 정답 문서를 검색 결과 상위 3개에서 찾는 기준을 사용한다.
- 관련 문서: DOC-AU02
- 연결: 메일 9통, Slack 기록 4개
- 읽기: `/api/office/v1/files/FILE-AU02/content`
- 무결성: `3f743889b34dfee734428b1f7766389c24d725add0c671d7533d9c2dfb19b5cc`

### FILE-AU03: AU03_문서_정제_규칙.md

- 위치: `PC/정하늘/Documents/프로젝트/Aurora_지식검색PoC/개발/AU03_문서_정제_규칙.md`
- 형식과 크기: 업무 문서, md, 857 bytes
- 담당: 문태오 / 프로젝트: aurora
- 사용: 파일명만으로 문서 버전을 판단하지 않는다. 문서 본문 버전과 수정일을 함께 읽는다.
- 관련 문서: DOC-AU03
- 연결: 메일 15통, Slack 기록 5개
- 읽기: `/api/office/v1/files/FILE-AU03/content`
- 무결성: `9fc0130f8bf7a5fb55c905eb62d83378d4fd3159956df728448f55da91021d0c`

### FILE-BR01: BR01_구매_요청_입력_기준.md

- 위치: `PC/정하늘/Documents/프로젝트/Bridge_구매요청관리/운영/BR01_구매_요청_입력_기준.md`
- 형식과 크기: 업무 문서, md, 866 bytes
- 담당: 윤채원 / 프로젝트: bridge
- 사용: 구매 요청에는 용도, 수량, 예산 코드, 희망 납기, 견적서를 적는다. 견적서가 없으면 미첨부 사유를 작성한다.
- 관련 문서: DOC-BR01
- 연결: 메일 18통, Slack 기록 6개
- 읽기: `/api/office/v1/files/FILE-BR01/content`
- 무결성: `60d7d50a7dca03c51f85a7627290a1f910a9bc0eccd492291d408118dc6f9a3a`

### FILE-BR02: BR02_ERP_필드_매핑.md

- 위치: `PC/정하늘/Documents/프로젝트/Bridge_구매요청관리/개발/BR02_ERP_필드_매핑.md`
- 형식과 크기: 업무 문서, md, 900 bytes
- 담당: 조은서 / 프로젝트: bridge
- 사용: requestNo -> 요청번호, costCenter -> 비용센터, projectCode -> 프로젝트코드, supplyAmount -> 공급가액, taxAmount -> 부가세.
- 관련 문서: DOC-BR02
- 연결: 메일 15통, Slack 기록 5개
- 읽기: `/api/office/v1/files/FILE-BR02/content`
- 무결성: `9d162b10c2c22575d5a3acd78544a164eb5106a226883a9ca3aa4e5db126c3a7`

### FILE-BR03: BR03_장비_견적_비교_메모.md

- 위치: `PC/정하늘/Documents/프로젝트/Bridge_구매요청관리/구매/BR03_장비_견적_비교_메모.md`
- 형식과 크기: 업무 문서, md, 843 bytes
- 담당: 권태영 / 프로젝트: bridge
- 사용: 회의실 USB-C 허브 2개 구매 검토. 한빛솔루션 H7은 개당 공급가액 68,000원, S5는 55,000원이다.
- 관련 문서: DOC-BR03
- 연결: 메일 12통, Slack 기록 4개
- 읽기: `/api/office/v1/files/FILE-BR03/content`
- 무결성: `1a01f187d2a05e066670f2c03aa16b7302d62ad6fed2babae9c47fbec33278e7`

### FILE-BR04: BR04_구매_요청_검증_케이스.md

- 위치: `PC/정하늘/Documents/프로젝트/Bridge_구매요청관리/품질/BR04_구매_요청_검증_케이스.md`
- 형식과 크기: 업무 문서, md, 664 bytes
- 담당: 신재원 / 프로젝트: bridge
- 사용: BR-Q01 수량 0 -> 수량을 1 이상 입력해 주세요.
- 관련 문서: DOC-BR04
- 연결: 메일 18통, Slack 기록 6개
- 읽기: `/api/office/v1/files/FILE-BR04/content`
- 무결성: `f732cfe3c0fbaf1dbb6bc81381530bc89f3411a6b63589014b296a3fc2b20409`

### FILE-HB01: HB01_서비스_경보_기준.md

- 위치: `PC/정하늘/Documents/프로젝트/Harbor_클라우드운영/운영/HB01_서비스_경보_기준.md`
- 형식과 크기: 업무 문서, md, 881 bytes
- 담당: 오하나 / 프로젝트: harbor
- 사용: 서비스 오류율이 5분 동안 3%를 넘으면 경보 후보로 본다. 요청 수가 20건 미만인 구간은 저트래픽 참고 경보로 구분한다.
- 관련 문서: DOC-HB01
- 연결: 메일 9통, Slack 기록 4개
- 읽기: `/api/office/v1/files/FILE-HB01/content`
- 무결성: `d3bf905574b446ffad501e496b0c6d706bc783c5f30ea1a1ebc9b7e151cb51db`

### FILE-HB02: HB02_배포_점검표.md

- 위치: `PC/정하늘/Documents/프로젝트/Harbor_클라우드운영/운영/HB02_배포_점검표.md`
- 형식과 크기: 업무 문서, md, 779 bytes
- 담당: 이준호 / 프로젝트: harbor
- 사용: 배포 전: 변경 목록, 이미지 버전, 데이터 변경 유무, 되돌리기 방법, 확인 담당을 적는다.
- 관련 문서: DOC-HB02
- 연결: 메일 6통, Slack 기록 3개
- 읽기: `/api/office/v1/files/FILE-HB02/content`
- 무결성: `3f9065c40cd627278398d0735d88561559689514533c69c729ddd54ba995d5d8`

### FILE-HB03: HB03_개발_환경_비용_검토.md

- 위치: `PC/정하늘/Documents/프로젝트/Harbor_클라우드운영/운영/HB03_개발_환경_비용_검토.md`
- 형식과 크기: 업무 문서, md, 819 bytes
- 담당: 이도윤 / 프로젝트: harbor
- 사용: 11월 23일 기준 개발 환경 자원 목록 18개 중 소유 팀 태그가 없는 자원은 3개다.
- 관련 문서: DOC-HB03
- 연결: 메일 9통, Slack 기록 3개
- 읽기: `/api/office/v1/files/FILE-HB03/content`
- 무결성: `4901f3c37947003b93830cdc571d0a278db342bedb0dd15a4549299fc2edfa23`

### FILE-HB04: HB04_접근_로그_점검_결과.md

- 위치: `PC/정하늘/Documents/프로젝트/Harbor_클라우드운영/보안/HB04_접근_로그_점검_결과.md`
- 형식과 크기: 업무 문서, md, 839 bytes
- 담당: 차성민 / 프로젝트: harbor
- 사용: 점검 범위는 개발 환경 애플리케이션 로그다. 요청 경로, 응답 코드, 처리 시간, 추적 ID를 확인했다.
- 관련 문서: DOC-HB04
- 연결: 메일 12통, Slack 기록 5개
- 읽기: `/api/office/v1/files/FILE-HB04/content`
- 무결성: `343ce93181a70708fd1046343f714b31c861a1e0e5e66698e961f38fda2e8ca0`

### FILE-ST01: ST01_폼_컴포넌트_사용_기준.md

- 위치: `PC/정하늘/Documents/프로젝트/Studio_컴포넌트정리/디자인/ST01_폼_컴포넌트_사용_기준.md`
- 형식과 크기: 업무 문서, md, 834 bytes
- 담당: 류서연 / 프로젝트: studio
- 사용: 입력 상태는 기본, 포커스, 오류, 비활성으로 구분한다. 오류가 있어도 입력한 내용을 유지한다.
- 관련 문서: DOC-ST01
- 연결: 메일 12통, Slack 기록 4개
- 읽기: `/api/office/v1/files/FILE-ST01/content`
- 무결성: `2dd430033379cbf13683067d0bccdca543c535adc3d46a87de5048d669f6eee1`

### FILE-ST02: ST02_폼_문구_수정_목록.md

- 위치: `PC/정하늘/Documents/프로젝트/Studio_컴포넌트정리/디자인/ST02_폼_문구_수정_목록.md`
- 형식과 크기: 업무 문서, md, 742 bytes
- 담당: 김유나 / 프로젝트: studio
- 사용: 필수값 누락: 입력 오류 -> 이름을 입력해 주세요.
- 관련 문서: DOC-ST02
- 연결: 메일 15통, Slack 기록 4개
- 읽기: `/api/office/v1/files/FILE-ST02/content`
- 무결성: `5a4e17d8b0434d26395ca13ffd5bff6a8cd2b524e13972182f07e6be869b4a60`

### FILE-DE01: DE01_회의실_연결_점검.md

- 위치: `PC/정하늘/Documents/프로젝트/Desk_회의실개선/운영/DE01_회의실_연결_점검.md`
- 형식과 크기: 업무 문서, md, 810 bytes
- 담당: 이가을 / 프로젝트: desk
- 사용: 대상은 3층 301호와 302호 회의실이다. 301호에서 USB-C 연결 후 화면이 간헐적으로 끊기는 현상이 있었다.
- 관련 문서: DOC-DE01
- 연결: 메일 15통, Slack 기록 5개
- 읽기: `/api/office/v1/files/FILE-DE01/content`
- 무결성: `695e4818af094f69cfd39ac928f931dd6a48f14bd8d673f5397cae8c4e4882e4`

### FILE-DE02: DE02_회의실_화면_공유_안내.md

- 위치: `PC/정하늘/Documents/프로젝트/Desk_회의실개선/운영/DE02_회의실_화면_공유_안내.md`
- 형식과 크기: 업무 문서, md, 754 bytes
- 담당: 이가을 / 프로젝트: desk
- 사용: 1. 화면 입력을 HDMI 1로 선택합니다.
- 관련 문서: DOC-DE02
- 연결: 메일 12통, Slack 기록 4개
- 읽기: `/api/office/v1/files/FILE-DE02/content`
- 무결성: `1f1dbc9c06a744b0263c870e99746e871cc7524b4defe3c22974f789f2fd6bad`

### FILE-PM01: PM01_주간_프로젝트_현황_1127.md

- 위치: `PC/정하늘/Documents/PMO/PMO/PM01_주간_프로젝트_현황_1127.md`
- 형식과 크기: 업무 문서, md, 1002 bytes
- 담당: 정하늘 / 프로젝트: 프로젝트 공통
- 사용: 기준일 11월 27일. Atlas는 고객 검수 12월 1일을 준비한다. 필터 복원 오류는 개발 수정 후 재시험을 기다린다.
- 관련 문서: DOC-PM01
- 연결: 메일 12통, Slack 기록 3개
- 읽기: `/api/office/v1/files/FILE-PM01/content`
- 무결성: `5f58969cea24c28f61ddd0cce8db49a6c22cc3427e192839c751be37c256be2d`

### FILE-PM02: PM02_프로젝트_역할과_의사결정.md

- 위치: `PC/정하늘/Documents/PMO/PMO/PM02_프로젝트_역할과_의사결정.md`
- 형식과 크기: 업무 문서, md, 1132 bytes
- 담당: 박성훈 / 프로젝트: 프로젝트 공통
- 사용: 김도진 대표는 사업 목표와 주요 투자 방향을 결정한다. 송예준 딜리버리 책임자는 고객 프로젝트 성과와 팀 간 자원 조정을 맡는다.
- 관련 문서: DOC-PM02
- 연결: 메일 9통, Slack 기록 4개
- 읽기: `/api/office/v1/files/FILE-PM02/content`
- 무결성: `5dc2e0babcff3e5160b60a50488a454ffd4ed5e14528c9fb9abd892d1d50af90`

### FILE-PM03: PM03_전사_업무_플랫폼_프로그램_개요.md

- 위치: `PC/정하늘/Documents/PMO/PMO/PM03_전사_업무_플랫폼_프로그램_개요.md`
- 형식과 크기: 업무 문서, md, 1100 bytes
- 담당: 최혜진 / 프로젝트: 프로젝트 공통
- 사용: 기간 10월 19일부터 12월 18일까지. 책임자 이정우, 프로그램 조율 최혜진. 반복되는 내부 요청을 표준화하고 검색 가능한 업무 자료를 만든다.
- 관련 문서: DOC-PM03
- 연결: 메일 12통, Slack 기록 2개
- 읽기: `/api/office/v1/files/FILE-PM03/content`
- 무결성: `4e9b523ef5fb975ccceef58e3d6e65939072ea0a6cbbb8cb04323b4479cdaef3`

### FILE-PM04: PM04_11월_30일_테스트_일정_조율.md

- 위치: `PC/정하늘/Documents/PMO/PMO/PM04_11월_30일_테스트_일정_조율.md`
- 형식과 크기: 업무 문서, md, 880 bytes
- 담당: 정하늘 / 프로젝트: 프로젝트 공통
- 사용: 노서현의 월요일 계획: 09:30부터 12:00까지 Atlas 필터 복원 재시험, 14:00부터 16:00까지 Orbit 권한 시험, 16:00부터 17:00까지 결과 정리.
- 관련 문서: DOC-PM04
- 연결: 메일 6통, Slack 기록 3개
- 읽기: `/api/office/v1/files/FILE-PM04/content`
- 무결성: `e5ba19eb5d753419d69cd255cfb2951765dae6b2cba3d5fbda8e6ae9d01e690b`

### FILE-HR01: HR01_교육_안내_링크_점검.md

- 위치: `PC/정하늘/Documents/공통업무/피플운영/HR01_교육_안내_링크_점검.md`
- 형식과 크기: 업무 문서, md, 863 bytes
- 담당: 이가을 / 프로젝트: 프로젝트 공통
- 사용: 11월 교육 안내의 클라우드 기초 링크가 이전 게시물로 연결되고 있었다. 최신 과정 안내 페이지로 수정했다.
- 관련 문서: DOC-HR01
- 연결: 메일 9통, Slack 기록 4개
- 읽기: `/api/office/v1/files/FILE-HR01/content`
- 무결성: `1acaa7dca63c00162f8f20125297fc6c19fe8bb8b830a6e65dae1f490355fce9`

### FILE-OFF01: OFF01_회의실_예약과_공용_장비_메모.md

- 위치: `PC/정하늘/Documents/공통업무/오피스/OFF01_회의실_예약과_공용_장비_메모.md`
- 형식과 크기: 업무 문서, md, 810 bytes
- 담당: 이가을 / 프로젝트: 프로젝트 공통
- 사용: 301호는 11월 27일 14:00부터 14:30까지 화면 연결 점검으로 예약했다. 회의가 필요한 경우 302호를 이용한다.
- 관련 문서: DOC-OFF01
- 연결: 메일 6통, Slack 기록 1개
- 읽기: `/api/office/v1/files/FILE-OFF01/content`
- 무결성: `9deb5d1336f413c1b4ddc727495a04d72b4396d8e25d9f21d0119e3defbc4a22`

### FILE-BIZ01: BIZ01_고객_요청_분류표.md

- 위치: `PC/정하늘/Documents/프로젝트/Atlas_고객포털개편/기획/BIZ01_고객_요청_분류표.md`
- 형식과 크기: 업무 문서, md, 838 bytes
- 담당: 서윤지 / 프로젝트: atlas
- 사용: 요청 01 배송완료 표기 통일: 이번 차수, 화면 문구 변경, 담당 김유나.
- 관련 문서: DOC-BIZ01
- 연결: 메일 3통, Slack 기록 2개
- 읽기: `/api/office/v1/files/FILE-BIZ01/content`
- 무결성: `57571587c11d3b3c5b574de333366eff90d6fa3dba4033f7b86f06989df071b4`

### FILE-STR01: STR01_월간_보고_지표_정의.md

- 위치: `PC/정하늘/Documents/공통업무/전략/STR01_월간_보고_지표_정의.md`
- 형식과 크기: 업무 문서, md, 884 bytes
- 담당: 한보람 / 프로젝트: 프로젝트 공통
- 사용: 프로젝트 수는 진행 중인 프로젝트 ID의 개수다. 프로그램과 하위 프로젝트를 함께 더하지 않는다.
- 관련 문서: DOC-STR01
- 연결: 메일 6통, Slack 기록 2개
- 읽기: `/api/office/v1/files/FILE-STR01/content`
- 무결성: `3b3051d7ff1ab6ef647291943ff5f75a57832fe7b4b0211b544e7716559fa7b4`

### FILE-SEC01: SEC01_문서_공유_점검_메모.md

- 위치: `PC/정하늘/Documents/공통업무/보안/SEC01_문서_공유_점검_메모.md`
- 형식과 크기: 업무 문서, md, 914 bytes
- 담당: 안유진 / 프로젝트: 프로젝트 공통
- 사용: 외부 협업 문서는 필요한 프로젝트 폴더만 공유한다. 회사 전체 자료 폴더를 공유하지 않는다.
- 관련 문서: DOC-SEC01
- 연결: 메일 9통, Slack 기록 2개
- 읽기: `/api/office/v1/files/FILE-SEC01/content`
- 무결성: `2b2302cf2bca82f41d5cef14b4081886b5bc9685cd69c598b148fc87fb00e74e`

### FILE-UX01: UX01_아이콘_내보내기_규칙.md

- 위치: `PC/정하늘/Documents/프로젝트/Studio_컴포넌트정리/디자인/UX01_아이콘_내보내기_규칙.md`
- 형식과 크기: 업무 문서, md, 797 bytes
- 담당: 류서연 / 프로젝트: studio
- 사용: SVG 아이콘의 viewBox는 0 0 24 24로 통일한다. 화면에서는 16px 또는 20px로 축소해 사용한다.
- 관련 문서: DOC-UX01
- 연결: 메일 12통, Slack 기록 4개
- 읽기: `/api/office/v1/files/FILE-UX01/content`
- 무결성: `16cc266aadb706c7c470a34793a21653b348cd23d8a771d6785bfcf816283e03`

### FILE-PM05: PM05_고객_리뷰_일정표.md

- 위치: `PC/정하늘/Documents/PMO/PMO/PM05_고객_리뷰_일정표.md`
- 형식과 크기: 업무 문서, md, 855 bytes
- 담당: 강지석 / 프로젝트: 프로젝트 공통
- 사용: Atlas 고객 검수는 12월 1일 10:00부터 11:00까지다. 고민아, 장동호, 정하늘, 김유나, 박민준, 서지원이 참석한다.
- 관련 문서: DOC-PM05
- 연결: 메일 12통, Slack 기록 2개
- 읽기: `/api/office/v1/files/FILE-PM05/content`
- 무결성: `013ced898fb9224dfec56bb64c665f6ecc4735f22733acddd7531d50c034e07e`

### FILE-PM06: PM06_금요일_PMO_체크인_기록.md

- 위치: `PC/정하늘/Documents/PMO/회의록/PM06_금요일_PMO_체크인_기록.md`
- 형식과 크기: 업무 문서, md, 900 bytes
- 담당: 박성훈 / 프로젝트: 프로젝트 공통
- 사용: 11월 27일 17:00. 참석 박성훈, 정하늘, 최혜진, 이준호.
- 관련 문서: DOC-PM06
- 연결: 메일 6통, Slack 기록 2개
- 읽기: `/api/office/v1/files/FILE-PM06/content`
- 무결성: `7b5b814899a3bb755c69e35494ad01d02a9ce5553d127a65a0d57d62fda1a9bd`

### FILE-DESKTOP-NOTE: 월요일_확인할_일.txt

- 위치: `PC/정하늘/Desktop/월요일_확인할_일.txt`
- 형식과 크기: 작업 파일, txt, 291 bytes
- 담당: 정하늘 / 프로젝트: 프로젝트 공통
- 사용: 11월 30일 월요일
- 관련 문서: DOC-PM04
- 연결: 메일 6통, Slack 기록 3개
- 읽기: `/api/office/v1/files/FILE-DESKTOP-NOTE/content`
- 무결성: `988313df40abaa3f8837714152155789581e3db2e7f92287564f4fec10763e00`

### FILE-REVIEW-NOTE: 보고_메모.txt

- 위치: `PC/정하늘/Desktop/보고_메모.txt`
- 형식과 크기: 작업 파일, txt, 157 bytes
- 담당: 정하늘 / 프로젝트: 프로젝트 공통
- 사용: 보고 순서
- 관련 문서: DOC-PM01, DOC-STR01
- 연결: 메일 15통, Slack 기록 5개
- 읽기: `/api/office/v1/files/FILE-REVIEW-NOTE/content`
- 무결성: `7cc938f6b58019d14bb4fcabbbef39c9fc346eefe0969931d77f0f8110ea7141`

### FILE-EVENT: partner_event_sample.json

- 위치: `PC/정하늘/Documents/프로젝트/Pulse_파트너API/개발/partner_event_sample.json`
- 형식과 크기: 작업 파일, json, 131 bytes
- 담당: 배수민 / 프로젝트: pulse
- 사용: {
- 관련 문서: DOC-PU01
- 연결: 메일 15통, Slack 기록 5개
- 읽기: `/api/office/v1/files/FILE-EVENT/content`
- 무결성: `cc5e096d0b9f1886fb00b2b8c03520e41df68f56689a2fb01e6a6fdb78c122c8`

### FILE-ORDER: order_list_response.json

- 위치: `PC/정하늘/Documents/프로젝트/Atlas_고객포털개편/개발/order_list_response.json`
- 형식과 크기: 작업 파일, json, 183 bytes
- 담당: 박민준 / 프로젝트: atlas
- 사용: {
- 관련 문서: DOC-AT03
- 연결: 메일 15통, Slack 기록 4개
- 읽기: `/api/office/v1/files/FILE-ORDER/content`
- 무결성: `c1c3187bca11a6b8856311c7801717b7dad2b1b9789be9b9c09e8f6bdc715ead`

### FILE-QUERY: duplicate_check.sql

- 위치: `PC/정하늘/Documents/프로젝트/Pulse_파트너API/개발/duplicate_check.sql`
- 형식과 크기: 작업 파일, sql, 167 bytes
- 담당: 배수민 / 프로젝트: pulse
- 사용: -- 중복 접수 조사용 읽기 쿼리
- 관련 문서: DOC-PU02
- 연결: 메일 6통, Slack 기록 3개
- 읽기: `/api/office/v1/files/FILE-QUERY/content`
- 무결성: `ef330b78edf91d111ef47eb8b3f058b58b04ebdf27f9a28983c8bf5547da6656`

### FILE-LOG: access_log_redacted.log

- 위치: `PC/정하늘/Documents/프로젝트/Harbor_클라우드운영/보안/access_log_redacted.log`
- 형식과 크기: 작업 파일, log, 291 bytes
- 담당: 차성민 / 프로젝트: harbor
- 사용: 2026-11-25T06:20:01Z service=atlas path=/api/orders status=200 duration_ms=42 trace_id=demo-001
- 관련 문서: DOC-HB04
- 연결: 메일 12통, Slack 기록 5개
- 읽기: `/api/office/v1/files/FILE-LOG/content`
- 무결성: `c0aba3562ea097d781460bfd23abcb7b68c5c01ed2ab185937a6c4c11d66f42e`

### FILE-RESOURCE: resource_inventory.json

- 위치: `PC/정하늘/Documents/프로젝트/Harbor_클라우드운영/운영/resource_inventory.json`
- 형식과 크기: 작업 파일, json, 414 bytes
- 담당: 이도윤 / 프로젝트: harbor
- 사용: {
- 관련 문서: DOC-HB03
- 연결: 메일 9통, Slack 기록 3개
- 읽기: `/api/office/v1/files/FILE-RESOURCE/content`
- 무결성: `524e6564d55b5ae4fdcaaa349e81013606af6b32f7a5abe49511091c53b9ea74`

### FILE-INGEST: ingestion_manifest.json

- 위치: `PC/정하늘/Documents/프로젝트/Aurora_지식검색PoC/개발/ingestion_manifest.json`
- 형식과 크기: 작업 파일, json, 239 bytes
- 담당: 문태오 / 프로젝트: aurora
- 사용: {
- 관련 문서: DOC-AU03
- 연결: 메일 15통, Slack 기록 5개
- 읽기: `/api/office/v1/files/FILE-INGEST/content`
- 무결성: `5af14f474c5f1fb6cc1fabbc00ff964e32c336a2aad9320289779b801f3bf29d`

### FILE-EVAL: evaluation_result.json

- 위치: `PC/정하늘/Documents/프로젝트/Aurora_지식검색PoC/품질/evaluation_result.json`
- 형식과 크기: 작업 파일, json, 319 bytes
- 담당: 문태오 / 프로젝트: aurora
- 사용: {
- 관련 문서: DOC-AU02
- 연결: 메일 9통, Slack 기록 4개
- 읽기: `/api/office/v1/files/FILE-EVAL/content`
- 무결성: `562cf10ffa2bab322f4b29253190b80fb3d35748848ee0f3aa988cbefc0d4a9a`

### FILE-ROOM: 회의실_시험기록.txt

- 위치: `PC/정하늘/Documents/프로젝트/Desk_회의실개선/운영/회의실_시험기록.txt`
- 형식과 크기: 작업 파일, txt, 414 bytes
- 담당: 이가을 / 프로젝트: desk
- 사용: 11월 27일 14:00 / 301호
- 관련 문서: DOC-DE01
- 연결: 메일 15통, Slack 기록 5개
- 읽기: `/api/office/v1/files/FILE-ROOM/content`
- 무결성: `10beb604dac7384dcfe0a559c33b3a36004538e20087379e251b63aa2c789526`

### FILE-LINKS: 교육_링크_점검.txt

- 위치: `PC/정하늘/Documents/공통업무/피플운영/교육_링크_점검.txt`
- 형식과 크기: 작업 파일, txt, 318 bytes
- 담당: 이가을 / 프로젝트: orbit
- 사용: 11월 27일 확인 / 이가을
- 관련 문서: DOC-HR01
- 연결: 메일 9통, Slack 기록 4개
- 읽기: `/api/office/v1/files/FILE-LINKS/content`
- 무결성: `48dd6ec11150ea2bea08243ff2b44f140b63353f171cf04396b0bd5cc94a8e74`

### FILE-DESIGN: search.svg

- 위치: `PC/정하늘/Documents/프로젝트/Studio_컴포넌트정리/디자인/search.svg`
- 형식과 크기: 작업 파일, svg, 270 bytes
- 담당: 류서연 / 프로젝트: studio
- 사용: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="96" height="96" fill="none" stroke="#374151" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><title>검색</title><cir
- 관련 문서: DOC-UX01
- 연결: 메일 12통, Slack 기록 4개
- 읽기: `/api/office/v1/files/FILE-DESIGN/content`
- 무결성: `226b5a178c7578a391f15c76153440fa8db7a062adf2a3d9d7b3d9f83c4c466c`

### FILE-COPY: form_copy.json

- 위치: `PC/정하늘/Documents/프로젝트/Studio_컴포넌트정리/개발/form_copy.json`
- 형식과 크기: 작업 파일, json, 246 bytes
- 담당: 한지호 / 프로젝트: studio
- 사용: {
- 관련 문서: DOC-ST02
- 연결: 메일 15통, Slack 기록 4개
- 읽기: `/api/office/v1/files/FILE-COPY/content`
- 무결성: `77b298a892432e0e290e08b509530b49919381e93f8893f64d9405b8ce869cb3`

### FILE-ISSUES: 남은_확인사항.txt

- 위치: `PC/정하늘/Documents/PMO/주간업무/남은_확인사항.txt`
- 형식과 크기: 작업 파일, txt, 378 bytes
- 담당: 정하늘 / 프로젝트: 프로젝트 공통
- 사용: 11월 27일 18:30 기준
- 관련 문서: DOC-PM01, DOC-PM06
- 연결: 메일 12통, Slack 기록 5개
- 읽기: `/api/office/v1/files/FILE-ISSUES/content`
- 무결성: `281cce32741fc213ab5d87fd7720adbf727d92a8571cc47e2271e29cb00bdd0c`

### FILE-CAL-1: atlas_리뷰_일정.ics

- 위치: `PC/정하늘/Downloads/atlas_리뷰_일정.ics`
- 형식과 크기: 일정 파일, ics, 306 bytes
- 담당: 정하늘 / 프로젝트: atlas
- 사용: BEGIN:VCALENDAR
- 관련 문서: DOC-PM05
- 연결: 메일 12통, Slack 기록 2개
- 읽기: `/api/office/v1/files/FILE-CAL-1/content`
- 무결성: `789683e2a310b23246b0dcd20bd53dcaf930da07e40a7525cd4b2b48ab379b5b`

### FILE-CAL-2: orbit_리뷰_일정.ics

- 위치: `PC/정하늘/Downloads/orbit_리뷰_일정.ics`
- 형식과 크기: 일정 파일, ics, 315 bytes
- 담당: 정하늘 / 프로젝트: orbit
- 사용: BEGIN:VCALENDAR
- 관련 문서: DOC-PM05
- 연결: 메일 12통, Slack 기록 2개
- 읽기: `/api/office/v1/files/FILE-CAL-2/content`
- 무결성: `846c778be00d326190ee9741c0d75dedab7eccc4aa5e1021c0d311cb0d6f1b8b`

### FILE-CAL-3: pulse_리뷰_일정.ics

- 위치: `PC/정하늘/Downloads/pulse_리뷰_일정.ics`
- 형식과 크기: 일정 파일, ics, 306 bytes
- 담당: 정하늘 / 프로젝트: pulse
- 사용: BEGIN:VCALENDAR
- 관련 문서: DOC-PM05
- 연결: 메일 12통, Slack 기록 2개
- 읽기: `/api/office/v1/files/FILE-CAL-3/content`
- 무결성: `2bd3cda0472abb2fa90d299a566d3d0c3c9460ed627d07f96b20aa59317148e6`

### FILE-PDF-PM01: PM01_주간_프로젝트_현황_1127.pdf

- 위치: `PC/정하늘/Documents/보고서/PM01_주간_프로젝트_현황_1127.pdf`
- 형식과 크기: 보고서 PDF, pdf, 45312 bytes
- 담당: 정하늘 / 프로젝트: 프로젝트 공통
- 사용: 기준일 11월 27일. Atlas는 고객 검수 12월 1일을 준비한다. 필터 복원 오류는 개발 수정 후 재시험을 기다린다.
- 관련 문서: DOC-PM01
- 연결: 메일 12통, Slack 기록 3개
- 읽기: `/api/office/v1/files/FILE-PDF-PM01/content`
- 무결성: `0469b637b320cc3351e7fb879ad5879fccf1543b74d107ed630549282e6511ac`

### FILE-PDF-PM03: PM03_전사_업무_플랫폼_프로그램_개요.pdf

- 위치: `PC/정하늘/Documents/보고서/PM03_전사_업무_플랫폼_프로그램_개요.pdf`
- 형식과 크기: 보고서 PDF, pdf, 47458 bytes
- 담당: 최혜진 / 프로젝트: 프로젝트 공통
- 사용: 기간 10월 19일부터 12월 18일까지. 책임자 이정우, 프로그램 조율 최혜진. 반복되는 내부 요청을 표준화하고 검색 가능한 업무 자료를 만든다.
- 관련 문서: DOC-PM03
- 연결: 메일 12통, Slack 기록 2개
- 읽기: `/api/office/v1/files/FILE-PDF-PM03/content`
- 무결성: `5b0102f70362b8130cb57c5f8a237f120a67c41072d8a83d1c7e6c34474ce37f`

### FILE-PDF-AT01: AT01_포털_범위와_검수_기준.pdf

- 위치: `PC/정하늘/Documents/보고서/AT01_포털_범위와_검수_기준.pdf`
- 형식과 크기: 보고서 PDF, pdf, 43203 bytes
- 담당: 정하늘 / 프로젝트: atlas
- 사용: 1차 배포일은 12월 4일이다. 주문 조회와 필터, 문의 상태를 포함한다. 결제와 정산은 기존 시스템을 유지한다.
- 관련 문서: DOC-AT01
- 연결: 메일 9통, Slack 기록 2개
- 읽기: `/api/office/v1/files/FILE-PDF-AT01/content`
- 무결성: `8222fd87ea899e7d95667418915ca0fd54268eb526959878261b818d735be9b2`

### FILE-PDF-BR03: BR03_장비_견적_비교_메모.pdf

- 위치: `PC/정하늘/Downloads/BR03_장비_견적_비교_메모.pdf`
- 형식과 크기: 보고서 PDF, pdf, 39469 bytes
- 담당: 권태영 / 프로젝트: bridge
- 사용: 회의실 USB-C 허브 2개 구매 검토. 한빛솔루션 H7은 개당 공급가액 68,000원, S5는 55,000원이다.
- 관련 문서: DOC-BR03
- 연결: 메일 12통, Slack 기록 4개
- 읽기: `/api/office/v1/files/FILE-PDF-BR03/content`
- 무결성: `aff21eb4c2ecf7f1853342287918b2805314d5a8b54ad8340af3285dcdb7aaf3`

## 이메일 EML 색인

`app/office_demo/fixtures/emails/{ID}.eml`은 각각 한 통의 이메일입니다. 제목, From, To, Cc, Date, Message-ID, In-Reply-To, 본문을 보존합니다. 첨부를 가장하지 않으며 실제 주소로 전송하지 않습니다. 아래 범위에 241개 파일이 모두 포함됩니다.

| 스레드 | 파일 ID | 주제 | 프로젝트 |
| --- | --- | --- | --- |
| WT01 | W001, W002, W003 | 주문 목록 totalCount 필드 확인 부탁드립니다 | atlas |
| WT02 | W004, W005, W006 | 고객별 주문 조회 조건 검토 | atlas |
| WT03 | W007, W008, W009 | 빈 화면 문구 두 가지로 나눠 주세요 | atlas |
| WT04 | W010, W011, W012 | 포털 리뷰 시간을 15:30으로 변경할 수 있을까요 | atlas |
| WT05 | W013, W014, W015 | 주문 날짜가 하루 다르게 보이는 건 | atlas |
| WT06 | W016, W017, W018 | CSV 내려받기 요청은 다음 차수로 정리하겠습니다 | atlas |
| WT07 | W019, W020, W021 | AT-Q02 필터 복원 오류 재현 자료 | atlas |
| WT08 | W022, W023, W024 | 12월 1일 고객 검수 참석자 확인 | atlas |
| WT09 | W025, W026, W027 | 장비와 계정 준비 상태를 분리해 주세요 | orbit |
| WT10 | W028, W029, W030 | 교육 안내 링크가 예전 게시물로 열립니다 | orbit |
| WT11 | W031, W032, W033 | 팀장 조회 권한 시험 범위 | orbit |
| WT12 | W034, W035, W036 | 준비중 띄어쓰기와 도움말 위치 | orbit |
| WT13 | W037, W038, W039 | 피플운영 리뷰 전 예시 화면 준비 | orbit |
| WT14 | W040, W041, W042 | eventId가 같은 요청이 두 번 적재됩니다 | pulse |
| WT15 | W043, W044, W045 | 파트너 예시 파일의 시간대 기준 | pulse |
| WT16 | W046, W047, W048 | 429 재시도 기준 확인 요청 | pulse |
| WT17 | W049, W050, W051 | 오래된 배송 이벤트 처리 순서 | pulse |
| WT18 | W052, W053, W054 | 파트너 통합 시험 시작을 하루 조정합니다 | pulse |
| WT19 | W055, W056, W057 | 검색 평가 대상 문서 범위 확인 | aurora |
| WT20 | W058, W059, W060 | 병합 셀 문서의 항목명이 빠집니다 | aurora |
| WT21 | W061, W062, W063 | 검색 평가 15개 통과와 실패 유형 | aurora |
| WT22 | W064, W065, W066 | 검색 결과에서 이전 버전 배지 표시 | aurora |
| WT23 | W067, W068, W069 | 견적서 공급가액과 부가세를 나눠 주세요 | bridge |
| WT24 | W070, W071, W072 | 비활성 예산 코드의 이전 내역 표시 | bridge |
| WT25 | W073, W074, W075 | 견적서가 없는 구매 요청 처리 | bridge |
| WT26 | W076, W077, W078 | 금액 합계 시험 결과 공유 | bridge |
| WT27 | W079, W080, W081 | 개발 환경 경보가 반복됩니다 | harbor |
| WT28 | W082, W083, W084 | 금요일 개발 환경 배포 묶음 | harbor |
| WT29 | W085, W086, W087 | 소유 팀 태그가 없는 개발 자원 | harbor |
| WT30 | W088, W089, W090 | 오류 로그에서 전체 헤더 출력을 제거해 주세요 | harbor |
| WT31 | W091, W092, W093 | 공통 입력창 예시 정리 범위 | studio |
| WT32 | W094, W095, W096 | 검색 아이콘 오른쪽 여백 1px | studio |
| WT33 | W097, W098, W099 | 날짜 오류 예시 문장 마침표 | studio |
| WT34 | W100, W101, W102 | 301호 화면 끊김 확인 요청 | desk |
| WT35 | W103, W104, W105 | 허브 견적 모델명 오기와 재고 | desk |
| WT36 | W106, W107, W108 | 회의실 검은 어댑터 위치 확인 | desk |
| WT37 | W109, W110, W111 | 세 프로젝트 주간 현황 업데이트 요청 | 공통 |
| WT38 | W112, W113, W114 | 월요일 QA 시간이 겹칩니다 | 공통 |
| WT39 | W115, W116, W117 | PMO 보고선과 프로젝트 협업 담당 확인 | 공통 |
| WT40 | W118, W119, W120 | 전사 업무 플랫폼 하위 프로젝트 연결 | 공통 |
| WT41 | W121, W122, W123 | 주간 보고 PDF 표 오른쪽이 잘립니다 | 공통 |
| WT42 | W124, W125, W126 | 월간 지표에서 프로그램 중복 집계 | 공통 |
| WT43 | W127, W128, W129 | 교육 설문 링크 열람 확인 | 공통 |
| WT44 | W130, W131, W132 | 외부 검수 자료 공유 범위 확인 | 공통 |
| WT45 | W133, W134, W135 | 회의실 프린터 양면 기본 설정 | 공통 |
| WT46 | W136, W137, W138 | 다음 주 고객 일정과 결정 요청 요약 | 공통 |
| WT47 | W139, W140, W141 | 프로젝트 자료 폴더 이름 정리 | 공통 |
| WT48 | W142, W143, W144 | 12월 프로젝트 점검 방식 안내 | 공통 |
| WT49 | W145, W146, W147 | Atlas 1차 범위와 부서별 완료 기준 확인 | atlas |
| WT50 | W148, W149, W150 | Orbit 장비 준비와 계정 준비의 책임 구분 | orbit |
| WT51 | W151, W152, W153 | Pulse 이벤트 수신과 최종 반영 단계 구분 | pulse |
| WT52 | W154, W155, W156 | Aurora 평가 대상과 성공 지표 고정 | aurora |
| WT53 | W157, W158, W159 | Bridge 구매 요청 양식과 검토 담당 확인 | bridge |
| WT54 | W160, W161, W162 | Harbor 공통 운영 기준의 적용 범위 | harbor |
| WT55 | W163, W164, W165 | Studio 폼 예시 정리의 완료 범위 | studio |
| WT56 | W166, W167, W168 | 301호 연결 문제 조사와 구매 비교 범위 | desk |
| WT57 | W169, W170, W171 | 주문 목록 마지막 페이지와 0건 표시 확인 | atlas |
| WT58 | W172, W173, W174 | 고객 검수용 주문 계정과 증빙 범위 | atlas |
| WT59 | W175, W176, W177 | AT-Q02 재시험 전에 확인할 브라우저 이동 조합 | atlas |
| WT60 | W178, W179, W180 | 팀장 조회 권한의 직접 URL 시험 계정 | orbit |
| WT61 | W181, W182, W183 | 교육 선택 과정 표시와 지난 링크 점검 | orbit |
| WT62 | W184, W185, W186 | 리뷰 예시의 장비 완료와 계정 준비 중 조합 | orbit |
| WT63 | W187, W188, W189 | P17 단일 프로세스 결과와 병렬 시험은 별도입니다 | pulse |
| WT64 | W190, W191, W192 | R/A 확인 회신은 월요일까지 대기합니다 | pulse |
| WT65 | W193, W194, W195 | 늦게 도착한 배송 이벤트의 기록과 현재 상태 | pulse |
| WT66 | W196, W197, W198 | 15/20 수치의 분모와 별도 질문 3개 | aurora |
| WT67 | W199, W200, W201 | 구매 양식 현행본과 예전 파일 이름 충돌 | aurora |
| WT68 | W202, W203, W204 | ACL 검사에서 제목과 검색 건수 노출 범위 | aurora |
| WT69 | W205, W206, W207 | 비활성 예산 코드의 과거 요청 표시 오류 | bridge |
| WT70 | W208, W209, W210 | 금액 쉼표 입력과 빈 입력의 저장 차이 | bridge |
| WT71 | W211, W212, W213 | 견적 미첨부 사유와 재검토 기록 보존 | bridge |
| WT72 | W214, W215, W216 | 저트래픽 경보의 개발 환경 확인 범위 | harbor |
| WT73 | W217, W218, W219 | dev-c 소유 팀 확인 전 야간 정지 보류 | harbor |
| WT74 | W220, W221, W222 | 로그 샘플과 서비스별 전체 점검 결과 구분 | harbor |
| WT75 | W223, W224, W225 | 검색 아이콘 변경의 대상 파일과 적용 화면 | studio |
| WT76 | W226, W227, W228 | 50자 제한에서 입력 유지와 오류 해제 시점 | studio |
| WT77 | W229, W230, W231 | 공통 폼 검토와 고객 화면 재시험의 담당 충돌 | studio |
| WT78 | W232, W233, W234 | H7 두 대 견적의 단가와 총액 표기 확인 | desk |
| WT79 | W235, W236, W237 | 301호 임시 안내문의 연결 순서 | desk |
| WT80 | W238, W239, W240 | 회의실 케이블 보관 위치와 대여 확인 | desk |
| WT81 | W241 | 필터 복원 수정 진행 상태 확인 부탁드립니다 | atlas |
