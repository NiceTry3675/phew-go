# Phew, Go!

> 2026 Pre-SKALA AI Hackathon 특별상 수상작입니다. 팀이 함께 만들었습니다. 대회 저장소를 정리한 복사본이라 커밋 기록, 배포 설정, 운영진 안내, 멘토 기록, 대회 때 쓴 스킬 파일은 들어 있지 않습니다.
> 대회 저장소에 기록된 작성자: ji-hun-git, NiceTry3675, seongiyu, skala202501

보여주면 배우고, 내가 없는 동안 대신 일하는 부재 에이전트. 컨셉은 [Intent.md](Intent.md), 시연 장면은 [docs/scenario.md](docs/scenario.md) 참고.

고객 요청 창구를 맡은 팀원이 자리를 비운다. 떠나기 전에 요청을 처리하는 순서를 에이전트에게 한 번 보여 준다. 부재 중에 에이전트는 평소 같은 요청은 배운 대로 화면을 확인해 답하고 기록한다. 배운 범위를 넘는 요청에서는 멈추고, PM이 바로 고를 수 있게 넘긴다. PM은 이 서비스를 팀에 도입해 운영하는 쪽이다.

현재 저장소 구성과 연결 상태, [새 챗봇 실제 호출과 30회 반복 검사](evaluation/chat/README.md), 배포 검증를 확인할 수 있다.

[사용자 매뉴얼](docs/user-manual.html)은 로그인, 역할별 메뉴, 업무 카드, Skill 시연과 실행, PM 운영, 서비스 기술을 안내한다. 일반 사원과 PM은 메뉴와 권한이 다르다. 웹 콕핏은 Windows와 Mac의 브라우저에서 사용하며, **설치형 Skill 앱의 화면 기록과 자동 실행은 Mac에서만 가능하다.** Windows에서는 [확인용 패널 연결](docs/windows-panel.md)로 스킬 목록과 콕핏을 열 수 있다.

현재 실행 경로는 FastAPI 한 서버의 `/`에서 콕핏을 열고 `/api`에서 로그인, 상태 저장, OpenAI 호출과 에이전트 실행 보고를 처리한다. 같은 서버의 `/office-demo/`에서 합성 업무 화면을 연다. [실행과 연결 안내](docs/integration.md), [재현 가능한 평가](evaluation/README.md), 멘토 코멘트를 함께 둔다.

```mermaid
flowchart LR
  D[데스크톱 스킬 실행] -->|실행 ID와 결과| A[FastAPI :8080]
  C[PM과 사원 콕핏] <-->|로그인과 업무 상태| A
  A --> O[OpenAI Responses API]
  A --> S[업무 상태와 실행 기록 PVC]
  A --> F[스칼라 합성 업무 데이터]
  C --> P[제약에 따른 대안 비교]
  A -->|판단이 필요한 실행| C
```


## 핵심 기능

이 브랜치의 통합 구현 기준이다. 데스크톱의 기존 실행 측정은 팀원이 기록한 조건을 유지하고, 서버 AI와 검색은 `evaluation/`의 반복 시험으로 따로 측정한다.

| 기능 | 하는 일 | 상태 | 위치 |
| --- | --- | --- | --- |
| 스킬 실행 | 스킬 파일(마크다운)을 읽어 브라우저와 네이티브 앱을 직접 조작한다. 웹 페이지는 Chrome 확장으로, 네이티브 앱은 접근성 트리로 다룬다. 데이터 API 를 쓰지 않고 화면만 본다 | 확인 | `desktop/` |
| 고객 요청 확인과 등록 | 요청 문장을 받아 사내 업무포털의 작업 현황과 담당자 일정을 확인하고, 고객 요청 대장에 한 건을 등록한 뒤 보고한다. 일정이나 범위를 바꿔 달라는 요청은 "PM 판단 필요"로 등록한다 | 확인 (24~32초) | `desktop/skills/customer-request-log/SKILL.md` |
| 웹과 설치형 프로그램을 오가며 확인 | 위와 같은 일을 하되, 근태(연차, 교육, 외근)는 PC 에 설치된 가상 사내 프로그램 "스칼라 근태"에서 읽는다. 웹은 Chrome 확장으로, 프로그램은 접근성 트리로 다룬다 | 확인 (30~34초, 요청 네 개를 한 번씩) | `desktop/skills/customer-request-log-attendance/SKILL.md`, `desktop/demo-apps/attendance/` |
| 고객 요청 확인 | 자유로운 문장의 요청을 받아 작업 목록에서 뜻으로 찾고, "대장에 있음" 또는 "넘김"으로 판정해 보고한다 | 확인 (26~34초, 접근성 트리만 쓸 때) | `desktop/skills/customer-request-check/SKILL.md` |
| 메일 읽고 답장 | 메일을 찾아 읽고, 업무 화면에서 확인한 뒤, 화면에 적힌 사실만 담아 답장한다. 부재 에이전트라고 밝힌다 | 확인 (49~110초, 접근성 트리만 쓸 때) | `desktop/skills/customer-request-reply/SKILL.md` |
| 경계에서 멈춤 | 대장에 없는 요청, 일정이나 범위를 바꿔 달라는 요청은 진행하지 않는다. 약속 없는 접수 답장만 보내고 PM에게 넘길 내용을 정리한다 | 확인 (요청마다 한두 번) | 위 세 스킬의 판정, 공통 머리말(`desktop/prompts/base.md`)의 권한 등급과 멈춤 규칙 |
| 가상 업무 워크스페이스 | 에이전트가 일하는 무대다. 메일함, 채널, PC 파일, 조직과 작업 목록, 사내 업무포털(고객 요청 대장, 작업 현황, 담당자 일정) 화면과 읽기 전용 데이터 API | 배포 이미지에 포함 | `app/office_demo/` |
| 대안 비교와 추천 | 대안마다 지연 일수와 추가 시간을 계산하고, 우선순위를 바꾸면 추천이 바뀌는 조건을 찾는다 | 콕핏에서 조건을 바꾸고 대안을 비교한다. 브라우저 계산이며 별도 대안 계산 API는 없다 | `cockpit/src/staffing.js`, `cockpit/src/engine.js` |
| PM 운영 화면 | 중요 구간, 부재 겹침, 정할 일, 기록을 한 화면에서 본다 | FastAPI의 `/`에서 실제 콕핏을 제공한다 | `cockpit/`, `app/cockpit_api.py` |
| 가르치기 | 한 번 해 보인 것을 스킬 초안으로 만들고, 빠진 경우를 되묻는다 | 앱의 가르치기 칸에서 시연을 기록하고, 초안과 질문을 확인하고, 답을 반영해 스킬로 저장한다. 같은 일을 명령으로도 할 수 있다 | `desktop/src/teach.js`, `desktop/recorder/` |
| 요청과 결과 주고받기 | 데스크톱 실행 결과를 받아 PM이 판단한다 | 결과 송수신, 중복 보고 방지와 PM 판단 저장을 연결했다. 앱에서 스킬을 골라 실행하면 PM의 자동 처리 화면에서 보고를 읽고 직접 처리 또는 추가 확인으로 기록한다. 서버가 PC에 실행을 지시하는 큐는 포함하지 않는다 | `desktop/src/report-run.js` |

- 스킬은 사람이 읽을 수 있는 마크다운이고, Agent Skills 규격(`<이름>/SKILL.md`)을 따른다. 머리말에 이름, 설명, 권한 등급, 받을 입력, 먼저 열 앱과 주소를 적고, 본문에 그 일에만 해당하는 허용 범위, 단계, 판정, 보고 항목을 영어로 적는다. 역할, 권한 등급의 뜻, 멈춤과 보고처럼 모든 스킬에 공통인 것은 공통 머리말에 있다.
- 가상 업무 화면을 사용하는 스킬의 `open` 주소는 지금 로컬 8781 포트의 가상 업무 화면을 가리킨다.
- 백엔드의 업무 대화, 카드 추출, 근거 답변, 질문 예측, 조건 해석, 스킬 초안 여섯 경로가 OpenAI Responses API를 호출한다. 데스크톱의 화면 조작은 기존 Codex 실행기를 쓴다. 두 실행 방식의 결과를 혼동하지 않는다.

## 요청 하나가 처리되는 흐름

아래는 실제 요청의 처리 순서다. 사람, 회사, 메일은 모두 합성 데이터다.

1. **고객 요청이 온다.** 자리를 비운 담당자의 메일함에 메일이 오거나, 요청 문장을 앱에 넣는다.
2. **스킬을 실행한다.** 데스크톱 앱에서 스킬을 고르고 입력(요청 문장, 또는 메일의 보낸 사람과 제목)을 넣는다. 앱이 스킬에 적힌 앱을 먼저 열고, 웹 페이지는 에이전트가 자기가 조작하는 탭에서 연다.
3. **에이전트가 화면에서 확인한다.** 실행기가 공통 머리말, 도구 안내와 규칙, 스킬, 입력을 이어 붙여 Codex 에 넘긴다. Codex 는 웹 페이지를 Chrome 확장으로, 네이티브 앱을 HCU 로 읽고 누른다. "조직과 업무" 화면에서 그 고객의 프로젝트를 열고 요청과 관련된 작업을 뜻으로 찾는다. 메일은 "뒤로 가기를 했을 때 필터가 풀리던 문제"라고 썼고, 작업 이름은 "필터 복원 순서 수정"이다. 표의 그 줄에서 담당, 마감, 상태, 선행 업무를 읽는다.
4. **판정하고 답한다.** 관련 작업이 있고 사실을 묻는 요청이면 "대장에 있음"으로 보고 화면에 적힌 사실만 답한다. 찾지 못했거나 일정이나 범위를 바꿔 달라는 요청이면 "넘김"으로 보고 접수만 알린다.
5. **PM이 넘겨진 실행을 확인한다.** 콕핏의 자동 처리에서 실제 보고를 읽고 직접 처리 또는 추가 확인으로 기록한다. 업무 카드의 인력 대안 비교는 별도 검토 화면에서 한다. 판단 저장은 외부 작업을 실행했다는 뜻이 아니다.

실제로 돌린 결과다.

| 들어온 요청 | 판정 | 에이전트가 한 일 | 시간 |
| --- | --- | --- | --- |
| 메일 "필터 복원 수정 진행 상태 확인 부탁드립니다" | 대장에 있음 | 화면에 적힌 상태와 기한만 담은 답장을 보냈다. 새 날짜나 약속이 없다 | 49초 |
| 문장 "뒤로 가기 했을 때 필터가 풀리던 문제, 12월 1일 검수 전에 고쳐지나요?" | 대장에 있음 | 수정(AT-06), 재시험(AT-08), 고객 검수(AT-10)를 선행 관계까지 찾아 보고했다 | 26초 |
| 문장 "주문 목록 CSV 내려받기를 12월 4일 오픈에 넣어 주세요" | 넘김 | 작업 12개에서 찾지 못했다. 접수 답장 초안과 PM에게 넘길 내용을 냈다 | 30초 |
| 메일 "파트너 통합 시험 시작을 하루 조정합니다" | 넘김 | 영향을 받는 작업을 찾고, 약속 없는 접수 답장을 보냈다 | 74초 |
| 문장 "필터 복원 수정이 12월 1일 검수 전에 재시험까지 끝나는 일정인지" (메일로 받음) | 사실 확인 답변 | 업무포털의 작업 현황과 담당자 일정을 확인하고, 고객 요청 대장에 한 건을 등록했다 | 32초 |
| 문장 "파트너 결과 확인을 12월 9일에서 5일로 당길 수 있는지" (전화로 받음) | PM 판단 필요 | 선행 업무와 후행 업무, 담당자 일정을 읽고 "PM 판단 필요"로 등록했다. 답장 초안은 접수 내용뿐이다 | 28초 |

위 네 줄은 웹 페이지도 접근성 트리로 다룰 때, 아래 두 줄은 Chrome 확장으로 다룰 때(지금의 기본) 잰 값이다. 같은 등록 스킬이 접근성 트리로는 100~105초 걸렸다. 요청마다 한두 번 돌린 결과이고, 반복 안정성은 아직 확인하지 않았다. 가상 메일 화면의 보내기는 그 브라우저에만 저장되고 실제로 발송되지 않는다.

## 구조

| 폴더 | 내용 | 배포 |
| --- | --- | --- |
| `app/` | FastAPI 백엔드. 기능 API는 `/api` 아래 (`app/cockpit_api.py`, `app/api/`), 가상 업무 데이터 API 와 화면은 `app/office_demo/` | O |
| `cockpit/` | PM과 사원 화면, 업무 카드, 대안 계산, 검색과 서버 공통 모듈 | O |
| `desktop/` | Electron 데스크톱 에이전트. 스킬을 Codex CLI 로 실행한다. 웹 페이지는 Playwright MCP(Chrome 확장), 네이티브 앱은 HCU 로 조작하고, 백엔드와는 `/api` 로만 통신한다. 스킬은 `desktop/skills/<이름>/SKILL.md`, 공통 머리말과 도구별 규칙은 `desktop/prompts/` 에 있다 | X (노트북에서 실행) |
| `docs/design/` | 로고 SVG 와 로고 가이드, `Logo` 컴포넌트와 디자인 토큰. [docs/design/README.md](docs/design/README.md) 참고 | X |
| `docs/scenario.md` | 데모 시나리오 초안. 컨셉은 [Intent.md](Intent.md), 장면과 화면별 역할은 [docs/scenario.md](docs/scenario.md) 참고 | X |
| `docs/desktop-agent.md` | 데스크톱 에이전트 기술 노트. 정한 것, 엔진과 프롬프트 구성, 잰 값, 조작 수단 비교, 함정, 로컬 모델 시험 결과 | X |
| `docs/office-demo/` | 가상 업무 워크스페이스의 데이터 모델, API 계약, 용어 사전, 검색 검증 사례. [docs/office-demo/README.md](docs/office-demo/README.md) 참고 | X |
| `tests/` | pytest. 백엔드 기본 경로, 정적 서빙, 가상 업무 데이터와 API | |
| `hackathon/scenarios.yaml` | 배포된 서비스의 기능 호출 목록. API 가 늘면 함께 늘린다 | |

## 배포

대회 때 쓰던 배포 설정(`k8s/`, GitHub Actions)은 공개용 복사본에서 뺐다. 대회 서버는 지금 운영하지 않는다.

## 로컬 실행

백엔드 (`:8080`):

```bash
uv run --python 3.12 --with-requirements requirements-dev.txt uvicorn main:app --app-dir app --reload --port 8080
```

대시보드도 `http://127.0.0.1:8080/`에서 연다. 별도 Node 빌드는 필요 없다. 모델 키는 `OPENAI_API_KEY` 환경변수 또는 저장소 밖의 `PHEW_KEY_FILE`로 백엔드에만 전달한다. 자세한 설정은 [통합 안내](docs/integration.md)에 있다.

데스크톱 에이전트 (기본은 배포된 백엔드, `start:local` 은 로컬 백엔드):

```bash
npm --prefix desktop install
npm --prefix desktop start
```

배포와 같은 화면은 위 FastAPI 명령으로 실행된다. 컨테이너는 `docker build -t phew-go .`로 만든다. `PHEW_STORE`에 지속 가능한 저장 경로를 정한다. Kubernetes 매니페스트는 운영진의 `team-data` PVC를 `/data`에 붙이고 1개 파드로 실행한다.

테스트:

```bash
uv run --python 3.12 --with-requirements requirements-dev.txt pytest
npm --prefix desktop test    # 데스크톱 실행기와 가르치기 (Node 22 이상, 모델과 화면을 쓰지 않는다)
```

## 데스크톱 에이전트의 스킬 실행

스킬(`desktop/skills/<이름>/SKILL.md`)을 프롬프트로 넣어 Codex CLI 를 띄운다. Codex 는 웹 페이지를 Chrome 확장([Playwright MCP](https://github.com/microsoft/playwright-mcp))으로, 네이티브 앱을 [HCU](https://github.com/microsoft/Hybrid-Computer-Use)로 조작한다. 둘 다 MCP 서버다. macOS 에서 한 번 준비해 둔다.

```bash
brew install go && brew install --cask codex
codex login
git clone --depth 1 https://github.com/microsoft/Hybrid-Computer-Use .tools/Hybrid-Computer-Use
make -C .tools/Hybrid-Computer-Use build-macos
```

- Chrome 에 [Playwright Extension](https://chromewebstore.google.com/detail/playwright-extension/mmlmfjhmonkocbjadbfplnigmagldckm) 을 깔고, 확장 아이콘을 누르면 보이는 토큰을 `desktop/.env` 의 `PLAYWRIGHT_MCP_EXTENSION_TOKEN` 에 넣는다. 토큰이 없으면 실행할 때마다 Chrome 에 뜨는 연결 확인 창을 눌러야 한다.
- 조작하는 동안 Chrome 에 뜨는 알림 줄에 "Playwright Extension" 대신 우리 이름이 나오게 하려면, 스토어판 대신 `desktop/scripts/build-extension.sh` 로 만든 확장을 올린다. 방법은 [docs/desktop-agent.md](docs/desktop-agent.md)의 "알림 줄의 이름".
- 시스템 설정 > 개인정보 보호 및 보안의 **손쉬운 사용**과 **화면 기록**에 `.tools/Hybrid-Computer-Use/artifacts/macos/ComputerUseProvider.app` 을 추가한다.
- 조작하는 자리에 커서를 보이려면 빌드 전에 `git -C .tools/Hybrid-Computer-Use apply ../../desktop/patches/hcu-pointer-feed.patch` 로 패치를 넣는다. 패치가 없어도 실행은 되고, 네이티브 앱에서만 커서가 안 나온다 (웹 페이지의 커서는 패치와 상관없다). 설명은 [docs/desktop-agent.md](docs/desktop-agent.md)의 "에이전트 커서".
- 스킬 파일 머리말의 `open` 값(`앱 이름 | 주소`)에 적힌 앱은 앱이 먼저 열어 준다. Codex 의 셸은 샌드박스라 앱을 띄울 수 없고 HCU 에도 앱 실행 기능이 없기 때문이다. Chrome 의 주소는 에이전트가 자기가 조작하는 탭에서 직접 연다.
- 웹 페이지 조작은 페이지로 직접 가므로 다른 앱에 입력이 찍히지 않는다. 다만 조작하는 탭이 Chrome 에서 앞에 나온다. 네이티브 앱을 다루는 스킬을 돌리는 동안에는 컴퓨터를 만지지 않는다.
- 엔진은 넷이다. 기본(`web`)은 웹을 Chrome 확장으로, 앱을 HCU 로 다룬다. `hcu` 는 웹도 HCU 로 다루고, `chatgpt` 는 ChatGPT 앱의 세션에 실행을 넘기며, `local` 은 보류다. 앱 화면에서 고르거나 `PHEWGO_ENGINE` 으로 정한다.
- 모델, HCU 위치와 확장 토큰은 로컬 설정으로 바꾼다. 변수 목록은 [데스크톱 설정](docs/desktop-configuration.md)을 참고한다. 실제 `.env` 파일과 토큰은 저장소에 넣지 않는다.
- 실행이 끝나면 결과를 백엔드(`PHEWGO_API_URL`)에 보내고, 보냈는지를 실행 화면에 한 줄로 알린다. 배포된 백엔드는 토큰이 있어야 받으므로 `desktop/.env` 에 `PHEWGO_AGENT_TOKEN` 을 넣는다. 로컬 백엔드는 토큰 없이 받는다. `PHEWGO_OWNER` 에 콕핏의 계정 이름을 적으면 누구의 에이전트인지가 함께 간다. 받는 길이 없는 백엔드에는 보내지 못했다고만 알리고 실행 결과는 그대로다.
- 실행기는 스킬을 돌리기 전에 검사한다. 권한 등급은 정의된 네 가지여야 하고, `open` 의 앱 번들은 `desktop/` 안에, 주소는 http 나 https 여야 한다. 입력은 4000자까지다. 입력과 스킬 본문에 든 구획 태그(`</input>` 따위)는 글자로 바꿔 넘긴다.
- 화면 없이 한 번 돌려 보기: `PHEWGO_SMOKE=1 PHEWGO_SMOKE_SKILL=dashboard-to-textedit npm --prefix desktop start`. 입력을 받는 스킬은 `PHEWGO_SMOKE_INPUT="<요청 문장>"` 을 함께 준다.
- 시연용 설치형 프로그램 "스칼라 근태"는 `desktop/demo-apps/attendance/build.sh` 로 빌드한다 (명령줄 도구의 `swiftc` 만 쓴다). 스킬 `customer-request-log-attendance` 가 이 프로그램을 연다.
- 앱 창 없이 스킬 하나만 돌려 보기: `node desktop/scripts/run-skill.js customer-request-log "<요청 문장>"`. 넘긴 프롬프트와 이벤트는 끝에 찍히는 로그 폴더에 남는다. 끝나면 에이전트가 쓰던 Chrome 탭을 닫는다. 결과 화면을 보려면 `PHEWGO_KEEP_TAB=1` 을 준다.
- 시연에서 스킬 만들기: `node desktop/scripts/teach-skill.js record <작업 폴더> --goal "<무슨 일인지>"` 로 기록기를 띄워 해 보이고, 메뉴 막대의 "기록 끝내기"로 끝낸다. `draft <작업 폴더>` 로 초안과 질문을 받고, `revise <작업 폴더> <답.json>` 으로 답을 반영하고, `save <작업 폴더>` 로 `desktop/skills/` 에 저장한다. 손으로 적은 기록의 예는 `desktop/teach/samples/change-list/` 에 있다.
- 기록기는 `desktop/recorder/build.sh` 로 빌드한다. 시스템 설정 > 개인정보 보호 및 보안의 **손쉬운 사용**에 `desktop/recorder/build/Phew, Go! 기록기.app` 을 추가한다. 다시 빌드하면 껐다 켜야 한다.
- 가르치기를 손대지 않고 처음부터 끝까지 돌려 보려면 `node desktop/scripts/demo-teach.js all --run` 을 쓴다. 대본(`desktop/teach/demo/quick-check.json`)대로 화면을 대신 눌러 시연하고, 스킬을 저장한 뒤 다른 요청으로 실행한다. 실제 마우스가 움직이므로 도는 동안 컴퓨터를 만지지 않는다.

등록된 스킬:

| 스킬 | 권한 등급 | 받는 입력 | 하는 일 |
| --- | --- | --- | --- |
| `customer-request-log` | 되돌릴 수 있는 변경 | 고객 요청 (보낸 사람, 받은 경로, 내용) | 업무포털의 작업 현황과 담당자 일정을 확인하고, 고객 요청 대장에 한 건을 등록한 뒤 보고한다. 답장은 초안만 낸다 |
| `customer-request-check` | 조회 | 고객 요청 문장 | 작업 목록에서 확인하고 판정해 보고한다. 아무것도 보내거나 바꾸지 않는다 |
| `customer-request-reply` | 사실 확인 답장 | 새로 온 메일의 보낸 사람과 제목 | 메일을 읽고, 작업 목록에서 확인하고, 답장 한 통을 보낸다 |
| `dashboard-to-textedit` | 되돌릴 수 있는 변경 | 없음 | 대시보드의 문장을 읽어 텍스트 편집기 새 문서에 적는다 |

고객 요청 스킬 셋은 가상 업무 화면이 로컬 8781 포트에 떠 있어야 한다. 띄우는 명령은 아래 "가상 업무 데이터와 오피스 시연"에 있다. 시험 결과, 엔진과 프롬프트 구성, 함정은 [기술 노트](docs/desktop-agent.md)에 있다.

## 가상 업무 데이터와 오피스 시연

일반 IT 회사의 업무 기록을 API로 제공하는 시연 모듈입니다. 가상 회사 스칼라의 12개 부서, 내부 31명과 외부 4명, 프로젝트 8개, 세부 업무 60개가 연결됩니다. 이메일 241통, Slack 메시지 347개, 업무 문서 41개와 실제로 열 수 있는 가상 PC 파일 62개를 포함합니다.

기록에는 약칭이 다른 동일 이슈, 변경된 일정, 공통 담당자 충돌, 문서 버전과 검증 범위 차이가 있습니다. AI가 단일 요약 대신 메일, 대화, 파일의 근거를 연결하는 흐름을 시험하기 위한 데이터입니다. 이 모듈의 검색은 명시적 별칭과 문자열 기반이며 별도의 모델 추론을 실행하지 않습니다.

| 경로 | 용도 |
| --- | --- |
| `app/office_demo/` | 읽기 전용 합성 데이터 API, 공급자 계약, 오피스 화면 |
| `docs/office-demo/` | 파일별 설명, API, 용어 사전, 검색 검증 사례, 실제 연결 안내 |
| `tests/test_office_demo.py` | 데이터 관계, 파일 무결성, API와 오류 검증 |
| `tools/export_office_emails.py` | 정본 이메일을 EML로 내보내기 |

기존 백엔드 실행 후 `/office-demo/`에서 조직과 업무 화면을, `/office-demo/gmail.html`, `/office-demo/slack.html`, `/office-demo/files.html`에서 각 기록을 확인합니다. `/office-demo/portal.html`은 사내 시스템을 흉내 낸 업무포털로, 고객 요청 대장(조회와 등록), 작업 현황, 담당자 일정이 있습니다. API 접두사는 `/api/office/v1`입니다. 다섯 화면은 같은 API를 읽습니다.

DB와 프론트엔드 빌드 없이 독립 실행하려면 기존 Python 의존성을 설치한 상태에서 다음 명령을 사용합니다.

```bash
python -m uvicorn office_demo.standalone:app --app-dir app --host 127.0.0.1 --port 8781
```

`http://127.0.0.1:8781/office-demo/`에 접속합니다. 의존성을 미리 준비하면 네트워크 없이 데이터와 화면을 실행할 수 있습니다. 실제 Gmail, Slack 계정이나 PC 파일을 읽지 않습니다. 시연 입력은 브라우저에만 저장됩니다. `OFFICE_DATA_PROVIDER`의 기본값은 `fixture`이며 실제 공급자가 구현되지 않은 다른 값을 지정하면 503을 반환합니다.

[상세 README](docs/office-demo/README.md), [파일별 용도](docs/office-demo/FILE_GUIDE.md), [API 계약](docs/office-demo/API.md), [정보 연결 검증 사례](docs/office-demo/RETRIEVAL_CASES.md)를 참고하세요. 기준 시각은 2026년 11월 27일 18:30 KST입니다. 공개 사업과 직무 참고 범위는 [근거 기록](docs/office-demo/SOURCES.md)에 분리했습니다. 실제 회사의 조직도나 내부 자료가 아닙니다.

![Slack 프로젝트 대화와 관련 문서](docs/office-demo/images/slack.jpg)

![가상 PC 파일과 검색 근거](docs/office-demo/images/files.jpg)

기존 Dockerfile의 `COPY app/`에 시연 모듈이 포함됩니다. `/office-demo`는 루트 정적 화면보다 먼저 마운트하므로 콕핏의 `/` 경로와 분리됩니다. 배포 완료 여부는 위 실행 방법이나 화면 예시만으로 보장되지 않으며 해당 버전의 파이프라인 결과와 도메인 접속으로 확인해야 합니다.

## 문서

| 문서 | 내용 |
| --- | --- |
| [Intent.md](Intent.md) | 컨셉, 문제 정의, 심사 기준, 기술 방향, 리스크 |
| [docs/scenario.md](docs/scenario.md) | 시연 장면, 등장인물, 권한 등급, 확인된 것과 아직인 것, 발표에서 말할 한계 |
| [docs/desktop-screens.md](docs/desktop-screens.md) | 매뉴얼과 발표에 넣을 데스크톱 앱 화면 여섯 장. 그림 설명과 본문 문장 포함. 전체 이미지는 `docs/images/desktop/` |
| [docs/desktop-agent.md](docs/desktop-agent.md) | 데스크톱 에이전트의 실행 구조, 엔진과 프롬프트 구성, 잰 값, 조작 수단 비교, 함정 |
| [docs/office-demo/README.md](docs/office-demo/README.md) | 가상 업무 워크스페이스의 범위, 실행, 데이터 연결 |
| [docs/design/README.md](docs/design/README.md) | 로고, 로고 가이드, 디자인 토큰 |

## 통합 검증과 근거

- 실제 배포 서버 AI 검증: 11월 29일 EKS에서 AI 다섯 기능 5/5, 근거 답변 3/3, AI를 포함한 제출 시나리오 18/18. 원본 응답, 판정 조건과 재실행 방법을 포함한다.
- [평가 방법과 실제 API 결과](evaluation/README.md): 동일 정답표의 검색 비교, 실제 API 반복 시험, 동시 저장과 오류 주입 검사.
- [통합 실행 안내](docs/integration.md): 같은 도메인의 UI와 API, 데스크톱 보고 토큰, PVC와 제출 시나리오.

외부 API 평가 스크립트는 사람이 명시적으로 실행할 때만 과금된다. 일반 검사와 feature 브랜치 CI는 API 키 없이 실행된다. feature 브랜치 CI는 컨테이너를 빌드하고 확인하지만 ECR과 EKS에 배포하지 않는다.
