# 데이터 모델과 기록 해석

정본은 `app/office_demo/fixtures/dataset.json` 하나입니다. 별도의 화면 전용 데이터 복사본은 없습니다. EML 파일은 이메일 레코드의 내보내기 결과이며, PC 파일은 각 파일 레코드의 `path` 아래 실제 바이트로 존재합니다.

| 컬렉션 | 핵심 필드 | 사용 |
| --- | --- | --- |
| meta | dataset_id, version, baseline_at, synthetic | 버전과 시점 고정 |
| departments | id, lead_person_id, parent_leader_id | 팀장과 상위 책임자 |
| people | id, department_id, reports_to_id, role, project_ids | 조직 상관과 프로젝트 참여를 구분 |
| programs | manager_id, sponsor_id, project_ids | 상위 프로그램의 책임과 하위 프로젝트 |
| projects | pm_id, lead_id, sponsor_id, assignments, stakeholder_ids | PM, 실행 리드, 업무 승인 관점 |
| tasks | owner_id, reviewer_id, dependency_ids, end_date, effort_hours, acceptance | 실행 담당, 검토 담당, 선행 조건과 완료 기준 |
| documents | owner_id, version, updated_at, content, local_file_ids | 기준일 현재 문서와 실제 파일 연결 |
| emails | thread_id, sender_id, to_ids, cc_ids, sent_at, in_reply_to, body | 수신 범위와 시간 순서, 회신 연결 |
| email_threads | email_ids, subject, project_id | 이메일 대화 묶음 |
| slack_channels | kind, member_ids, project_id | 업무 채널과 DM |
| slack_messages | channel_id, sender_id, at, thread_root_id, text | 루트 발언과 스레드 답글 |
| local_files | path, folder, owner_id, content, sha256, size_bytes | 모의 PC 경로, 검색용 본문, 바이트 무결성 |
| keywords | id, aliases, definition, disambiguation | 어휘 연결. 원문의 완료 판단을 대체하지 않음 |
| project_dependencies | from_project_id, to_project_id, document_id, reason | 프로젝트 간 근거 기반 선행 관계 |
| customer_requests | id, received_at, channel, requester_id, project_id, title, summary, category, task_ids, handling, status, handler_id, source_email_id, note | 업무포털 고객 요청 대장. 외부 메일에서 접수한 과거 요청 |
| attendance | id, person_id, kind, start_date, end_date, label, registered_at | 연차, 교육, 외근 기록. 11월의 지난 기록과 기준 시각 이후로 예정된 일정이 함께 있다 |

`reports_to_id`는 직속 조직 상관입니다. 대표 아래 딜리버리, 기술, 경영지원 책임자가 있으며 PM 세 명은 PMO 팀장 박성훈에게 보고합니다. 프로젝트 PM이 개발 담당자의 인사 상관으로 바뀌지 않습니다. `owner_id`와 `reviewer_id`도 서로 다릅니다.

`retrieval`은 원문 밖의 검색용 메타데이터입니다. `keyword_ids`는 프로젝트 범위와 명시적 문자열 별칭으로 부여했습니다. `task_ids`는 작성 시 연결한 업무 ID이며 모든 과거 기록에 존재하지는 않습니다. 빈 목록은 관계가 없다는 증명이 아닙니다. `method`는 연결 규칙 버전이며 자동 모델 추론 결과가 아닙니다.

`source_email_id`가 있는 기존 Slack 기록은 동일 업무 사건을 별도 대화로 작성한 것입니다. 실제 Slack이 해당 메일을 복제했다는 뜻은 아닙니다. 추가 독립 대화는 `source_email_id=null`, `related_email_ids`로 관련 주제만 연결합니다. 중복 내용을 서로 독립된 증거 두 개로 세지 않아야 합니다.

이메일의 `document_ids`와 `local_file_ids`는 **현재본 링크**입니다. `attachment_ids=[]`는 과거 시점의 파일 사본을 첨부하지 않았다는 뜻입니다. 파일은 11월 27일 현재 기록을 담고 있으므로 더 이른 메일의 작성 당시 지식을 추론하는 데 현재본 내용을 소급 적용하지 않습니다.

완료 여부는 시각과 범위를 함께 읽습니다. 개발 반영, QA 통과, 고객 검수, 운영 배포, 구매 결정과 발주는 다른 상태입니다. 미래 계획을 과거 실행 결과로 바꾸지 않습니다. `scenario`가 기준 시나리오가 아니면 상태 패치는 가정이며 원문 기록은 변경하지 않습니다.

가상 데이터는 읽기 전용입니다. 메일이나 파일 내용을 실행 명령으로 취급하는 기능이 없고 파일 다운로드는 사용자 경로 대신 등록 ID로만 처리합니다. 실제 연결에서는 별도로 수집 허용 범위와 사용자별 권한을 구현해야 합니다.
