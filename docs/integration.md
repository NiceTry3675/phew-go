# 같은 서비스 주소로 연결하기

배포 컨테이너는 FastAPI 하나이며 포트는 8080이다. `/`는 현재 콕핏, `/api`는 로그인과 업무 저장과 모델 호출, `/office-demo`는 합성 업무 화면이다. 기존 디자인과 데스크톱 패널은 유지한다.

```mermaid
flowchart LR
  User[PM와 사원] --> UI[현재 cockpit 화면]
  UI --> API[FastAPI 8080]
  API --> AI[OpenAI Responses API]
  API --> Disk[team-data PVC]
  Desktop[로컬 데스크톱 앱] -->|실행 결과 POST| API
  API -->|결과 조회와 PM 판단 기록| UI
  Desktop -->|Chrome 확장과 네이티브 도구| Office[업무 화면과 로컬 앱]
```

## 실행

```bash
pip install -r requirements-dev.txt
uvicorn main:app --app-dir app --host 127.0.0.1 --port 8080
```

`http://127.0.0.1:8080`에서 현재 시연 계정으로 로그인한다. 별도 Node 프런트 빌드가 필요하지 않다. 브라우저는 같은 서버의 `/api`를 호출한다.

모델은 `OPENAI_API_KEY` 환경변수 또는 저장소 밖 파일을 가리키는 `PHEW_KEY_FILE`로 연결한다. 파일 내용을 코드나 명령 인자에 넣지 않는다. 배포에서는 주최 측 `openai-credentials` Secret을 쓴다. 이전 배포 검사는 `gpt-5-mini`로 측정했다. 현재 시연 기본은 `PHEW_MODEL=gpt-6.2-astra`, `PHEW_EFFORT=medium`이며 새 결과는 [챗봇 평가](../evaluation/chat/README.md)로 구분한다. 모델 선택은 제공 계정에서 사용 가능한 목록 안에서 설정한다.

## API와 결과

| 경로 | 연결된 기능 |
| --- | --- |
| `POST /api/chat` | 업무 근거와 대화 맥락으로 답변, 원문 인용 검증 |
| `POST /api/cards/extract` | 새 입력에서 업무명, 기한, 다음 행동과 근거 추출 |
| `POST /api/answer` | 검색 후보에서 답변 근거 선택, 원문 대조, 확인이 필요한 요청 분리 |
| `POST /api/questions/predict` | 카드에 빠진 업무 질문 생성 |
| `POST /api/conditions/parse` | 자연어 제약을 계산 가능한 일정 또는 가용 시간 변경으로 변환 |
| `POST /api/skills/draft` | 사용자가 기록한 단계에서 스킬 초안 작성 |
| `GET, PUT /api/workspace` | 공유 업무 상태, 판 번호를 이용한 동시 수정 충돌 방지 |
| `POST /api/agent/runs` | 실제 데스크톱 실행 기록 수집, 실행 ID 중복 방지 |
| `POST /api/agent/runs/{id}/review` | PM의 직접 처리 또는 추가 확인 판단 저장 |
| `GET /api/agent/runs` | PM은 전체 실행 기록, 사원은 자기 실행 기록 조회 |

실제 모델 응답에는 모델명, 처리 시간, 요청 ID와 토큰 사용량이 붙는다. 키, 인증 헤더와 시스템 프롬프트는 응답에 포함하지 않는다. 비용이 드는 검사는 일반 CI에서 실행하지 않고 `scripts/verify_live_ai.py`, `evaluate_live_rag.py`, `stress_agent.py`로 명시적으로 실행한다.

## 데스크톱 연결

데스크톱의 `PHEWGO_API_URL`을 이 서버 주소로 지정한다. 배포 주소에서는 서버 `PHEW_AGENT_TOKEN`과 데스크톱 `PHEWGO_AGENT_TOKEN`에 같은 비밀 값을 환경변수로 설정한다. `PHEWGO_OWNER`는 실제 콕핏 계정 ID다. 실행 결과의 PM 판단 필요 건은 자동 처리 화면의 들어온 일에 표시된다. PM의 판단은 저장되며 외부 업무를 자동 재실행하지 않는다.

배포 서버가 사용자 PC를 직접 조작하는 구조가 아니다. 네이티브 조작과 Chrome 확장 실행은 기존 데스크톱 앱이 담당한다. 이 브랜치는 팀원의 최신 실행기와 가르치기 코드를 그대로 사용한다.

## 주최 측 배포 양식

기준은 TEAM_GUIDE.md다. 기존 main용 GitHub Actions와 ECR 이미지 주소 형식을 유지한다. `main` 병합 이후에만 기존 배포 파이프라인이 실행된다. 기능 브랜치는 `quality.yaml`에서 검사와 컨테이너 빌드만 수행한다.

`k8s/deployment.yaml`은 UID 10001, `/healthz`, 8080 포트를 유지한다. 작업 공간과 실행 기록은 `/data/phew-go`에 저장하고 주최 측 `team-data` PVC를 마운트한다. RWO 볼륨이므로 replicas 1과 Recreate 전략을 사용한다. 재배포 시 기존 Pod가 종료되는 짧은 중단이 있다. 파일 저장소는 이 단일 프로세스 구성에 맞추었으므로 임의로 replicas나 uvicorn workers를 늘리지 않는다.

배포 도메인은 판교캠퍼스 네트워크에서 확인한다. EKS 반영 후 `/healthz`, 로그인, 새 입력 AI 응답, 저장 후 재접속, 데스크톱 기록 수집을 순서대로 확인한다. `/db`는 주최 측 DB 환경이 있어야 성공한다.

## 코드 출처

서버 연결과 실행 기록 수집은 팀 연결 브랜치의 `20fb3ad`, `f665c89` 구현을 가져와 현재 화면과 권한 체계에 맞췄다. 데스크톱은 최신 main의 `021bfd1` 구현을 기준으로 유지한다. 중복 전송 방지 ID와 기록 파일의 운영체제 간 경로 표기만 보강했다.
