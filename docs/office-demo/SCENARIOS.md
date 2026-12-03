# 시나리오와 데이터 확장

## 상태만 바꾸는 가정

`fixtures/scenarios.json`의 base는 원본입니다. atlas-qa-delay는 Atlas 재시험이 1일 늦는 가정에서 AT-08, AT-10, AT-11, AT-12와 목표일을 함께 조정합니다. 이 일정은 설명용 입력이며 최적화 알고리즘 결과가 아닙니다.

`/office-demo/index.html?scenario=atlas-qa-delay&project=atlas` 또는 `/api/office/v1/bootstrap?scenario=atlas-qa-delay`로 읽습니다. 화면에는 가정 배지가 표시됩니다. 메일과 문서를 고치지 않으므로 과거 기록에 가정이 실행된 것처럼 섞이지 않습니다. 브라우저 시연 입력 저장 영역도 scenario별로 구분됩니다.

허용 패치는 tasks의 end_date, status_at_baseline과 projects의 target_date입니다. 다른 필드와 알 수 없는 ID, 중복 시나리오 ID는 공급자 초기화에서 거부합니다. 새 가정에서는 선행 업무, 검수, 배포와 최종 목표일의 시간 순서를 함께 검토해야 합니다.

## 새 업무 사건 작성

1. dataset.json에 고유 ID를 추가합니다. 인물은 people의 ID, 프로젝트는 projects의 ID를 참조합니다. 사람의 직속 상관을 프로젝트 PM으로 임의 변경하지 않습니다.
2. 요청, 확인, 결정, 실행, 검증 중 해당 기록의 역할을 정하고 실제 시각을 부여합니다. 기존 baseline 뒤의 사건을 넣으면 baseline_at과 버전을 함께 올립니다.
3. 이메일은 thread_id와 in_reply_to, Slack은 channel_id와 thread_root_id를 연결합니다. 채널 발신자는 member_ids에 포함합니다.
4. 원문은 자연스러운 업무 문장으로 유지하고 retrieval의 keyword_ids와 task_ids는 별도 작성합니다. 용어 사전에 없는 새 ID를 사용하지 않습니다. 질문에 답하기 위한 정답 문장을 모든 채널에 반복해서 넣지 않습니다.
5. 새 파일은 fixtures/files/PC 아래에 실제로 만들고 path, folder, 크기, SHA-256, 검색용 content, 담당자와 관계를 등록합니다. 바이너리와 본문이 다른 경우 추출 범위를 기록합니다.
6. 문서와 파일의 관련 메일, 대화 ID를 갱신합니다. 과거 첨부 사본이 없으면 attachment_ids를 비워 두고 현재본 링크임을 유지합니다.
7. `python tools/export_office_emails.py`로 EML을 갱신합니다. `python -m pytest tests/test_office_demo.py -q`로 관계와 API를 검사합니다. 수량을 변경했다면 테스트의 예상 수량과 README, 색인을 의도적으로 함께 수정합니다.
8. 브라우저의 새 메시지, 스레드 답글, 관련 파일, 검색 별칭을 실제로 열어 봅니다. 문서와 검색 평가 기록이 API 원문에 정답으로 섞이지 않았는지도 확인합니다.

## 사람에게는 번거롭고 AI에게 연결 가능한 구조

약칭이 다르거나 프로젝트를 넘나드는 내용은 각 원문에 남겨 둡니다. 전역 업무 ID, 담당자 ID, 문서 ID, 출처 시각, 버전, 명시적 별칭은 검색 연결에 씁니다. 검색 결과 하나를 답으로 취급하지 않고 연관 스레드와 현재 문서까지 확인하는지 [검색 검증 사례](RETRIEVAL_CASES.md)로 평가합니다.
