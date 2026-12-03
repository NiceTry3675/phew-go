# 데스크톱 로컬 설정

선택 항목이다. 운영체제 환경 변수 또는 개인 PC의 `desktop/.env`에서 설정한다.
실제 설정 파일과 토큰은 커밋하거나 제출 압축 파일에 넣지 않는다.

| 변수 | 용도 |
| --- | --- |
| PHEWGO_API_URL | 콕핏 서버 주소. 기본은 배포된 서비스 |
| PHEWGO_AGENT_TOKEN | 실행 결과 전송용 토큰. 서버의 PHEW_AGENT_TOKEN과 맞춤 |
| PHEWGO_OWNER | 실행 주체의 콕핏 계정 ID |
| PHEWGO_HCU_DIR | 로컬 Hybrid-Computer-Use 설치 폴더 |
| PHEWGO_CODEX_BIN | Codex CLI 실행 파일 경로 |
| PHEWGO_MODEL | 클라우드 엔진 모델 |
| PHEWGO_EFFORT | 실행 추론 강도 |
| PHEWGO_TEACH_EFFORT | 시연 분석 추론 강도 |
| PHEWGO_LOCAL_MODEL | 로컬 엔진 모델. 로컬 엔진 선택 시 필요 |
| PHEWGO_RUN_TIMEOUT_MS | 스킬 실행 제한 시간. 기본 300000ms |
| PHEWGO_SKILLS_DIR | 로컬 스킬 폴더. 기본 desktop/skills |
| PHEWGO_CHATGPT_THREAD | ChatGPT 엔진에서 사용하는 전용 세션 ID |
| PLAYWRIGHT_MCP_EXTENSION_TOKEN | 개인 Chrome 확장 연결 토큰 |
| PHEWGO_CHROME_BIN | Chrome 실행 파일 경로 |

토큰은 관리자가 제공한 안전한 경로로 받는다. 문서, 테스트 픽스처와 화면 사진에 실제 값을 적지 않는다.
모델 및 실행 환경의 현재 기본값은 `desktop/src/config.js`와 앱 설정을 확인한다.
