# 실제 업무 데이터 연결 지점

현재 구현은 fixture 공급자만 지원합니다. `OFFICE_DATA_PROVIDER=live`로 설정하면 503을 반환합니다. 환경변수만 바꾸어 실제 Gmail이나 Slack에 연결되는 구현은 없습니다.

`app/office_demo/provider.py`의 `OfficeProvider`는 snapshot, scenarios, asset을 정의합니다. `api.py`의 get_provider가 현재 FixtureProvider를 선택합니다. 프론트엔드에서 데이터 소스의 파일 경로를 직접 읽지 않고 이 API 계약을 사용하므로, 실제 연결은 백엔드 공급자에서 구현합니다.

실제 서비스에서는 사용자의 조직과 권한 범위를 요청마다 전달하는 인증 의존성을 먼저 추가해야 합니다. 현재 전체 스냅샷과 가상 계정 전환은 공개 가능한 합성 시연용입니다. 실제 데이터를 이 공개 bootstrap으로 반환하거나 기존 fixture JSON에 섞으면 안 됩니다. 시연 화면도 source=fixture와 synthetic=true 외 응답을 거부합니다.

연결 단계:

1. 외부 계정 OAuth 또는 승인된 수집 경로를 서버에서 관리합니다. 키와 토큰은 환경변수나 비밀 저장소에만 두며 브라우저와 저장소에는 넣지 않습니다.
2. source_system, 원본 ID, 원본 링크, 작성 시각, 수집 시각, 원본 수정 버전, 접근 목록을 보존합니다. 합성 ID를 실제 사용자 ID로 재사용하지 않습니다.
3. 사용자와 조직 범위를 확인한 뒤 목록과 검색, 파일에 동일한 접근 필터를 적용합니다. 실제 시스템은 전부 내려받는 bootstrap보다 범위별 페이지 조회를 우선합니다.
4. 메일 본문과 파일 내용은 데이터로 취급합니다. 본문의 명령문이 도구 실행 권한을 만들지 못하도록 실제 에이전트 계층에서 분리합니다.
5. 파일은 승인된 업로드나 별도 로컬 에이전트가 제공하는 경로에서 수집합니다. EKS 서버가 사용자의 PC를 직접 읽는다고 가정하지 않습니다.
6. 변경 수집은 원본 버전과 해시로 중복을 판별하고 변경, 삭제, 권한 회수 시 검색 색인도 갱신합니다. 업스트림 실패를 빈 데이터 또는 합성 데이터 성공으로 바꾸지 않습니다.
7. 토큰과 요청 제한, 재시도, 타임아웃, 저장 기간, 사용자별 데이터 제거를 정의하고 통합 검증합니다. 추론 모델 비용과 수집 API 비용은 이 데이터 모듈과 별도입니다.

영속 저장소와 PVC는 이 모듈에서 요구하지 않습니다. 기준 fixture는 이미지 안의 읽기 전용 파일이고 브라우저 입력은 로컬 시연 상태입니다. 실제 데이터와 팀 공유 상태를 유지하려면 제공되는 DB와 파일 저장소에 별도로 구현해야 합니다.

참고 구현 구조: [FastAPI APIRouter](https://fastapi.tiangolo.com/tutorial/bigger-applications/), [정적 화면 마운트](https://fastapi.tiangolo.com/tutorial/static-files/), [HTTP 오류 처리](https://fastapi.tiangolo.com/tutorial/handling-errors/).
