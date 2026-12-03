# 업무 데이터 API

접두사: `/api/office/v1`. 현재 공급자는 `fixture` 하나이며 모든 데이터는 합성입니다. 모든 엔드포인트는 GET입니다. 데이터 생성, 메일 발송, Slack 게시와 실제 PC 탐색 API는 제공하지 않습니다.

## 응답 계약

```json
{"data":[],"meta":{"dataset_id":"skala-office-work-v3","version":"3.1.0","baseline_at":"2026-11-27T18:30:00+09:00","source":"fixture","synthetic":true,"read_only":true,"scenario":"base","scenario_label":"11월 27일 업무 기록","hypothetical":false,"total":241,"limit":50,"offset":0,"next_offset":50}}
```

`total`, `limit`, `offset`, `next_offset`는 목록과 검색 응답에 있습니다. 결과가 없으면 `data=[]`, `total=0`이며 오류가 아닙니다. 실제 원문은 개별 레코드 API로 읽습니다.

| 경로 | 동작 |
| --- | --- |
| `/health` | 공급자와 기준 스냅샷 확인 |
| `/catalog` | 컬렉션별 수량 |
| `/bootstrap?scenario=base` | 시연 화면의 전체 합성 스냅샷 |
| `/scenarios` | 기준과 가정 시나리오 정의 및 변경 사항 |
| `/entities/{resource}` | 필터와 페이지가 있는 목록 |
| `/entities/{resource}/{id}` | 원문 한 건 |
| `/search?q=P17` | 원문 필드와 명시적 별칭을 이용한 통합 검색 |
| `/files/{id}/content` | 등록된 파일의 다운로드, SHA-256 확인 |
| `/emails/{id}/download` | EML 다운로드, SHA-256 확인 |

resource: `departments`, `people`, `programs`, `projects`, `tasks`, `documents`, `emails`, `email-threads`, `slack-channels`, `slack-messages`, `files`, `keywords`, `customer-requests`, `attendance`.

`customer-requests`는 업무포털의 고객 요청 대장입니다. 필드는 id, received_at, channel, requester_id, project_id, title, summary, category, task_ids, handling, status, handler_id, source_email_id, note, synthetic입니다. category는 진행 확인, 자료 요청, 일정 변경, 범위 변경, 결함 신고 중 하나이고 handling은 사실 확인 답변 또는 PM 판단 필요, status는 접수, 확인 완료, PM 검토 중, 종결 중 하나입니다. 일정 변경과 범위 변경은 항상 PM 판단 필요입니다.

`attendance`는 담당자 근태 일정입니다. 필드는 id, person_id, kind(연차, 교육, 외근), start_date, end_date, label, registered_at, synthetic입니다.

두 컬렉션도 읽기 전용입니다. 업무포털에서 새로 등록한 대장 항목은 서버에 저장되지 않고 브라우저 localStorage에만 남습니다. `/search` 대상에는 포함하지 않습니다.

## 목록 필터

`q`는 레코드의 JSON 텍스트에서 연속 부분 문자열을 찾습니다. 동의어 확장이 필요한 통합 검색은 `/search`를 사용합니다. `project_id`는 연결된 프로젝트를, `person_id`는 발신자, 수신자, 담당자, 검토자, 참여자, 요청자(requester_id), 처리자(handler_id), 근태 대상자(person_id) 등 레코드가 가진 사람 관계를 확인합니다. 관계가 없는 종류에는 빈 결과가 나올 수 있습니다.

`channel_id`는 Slack 메시지에만, `thread_id`는 이메일 또는 Slack 메시지에만 사용합니다. Slack 스레드 조회는 루트 발언도 포함합니다. `department_id`는 people, projects에만 사용합니다. 다른 종류에서 전용 필터를 사용하면 422입니다.

목록 `limit`는 1~200, 기본 50, `offset`은 0 이상입니다. 원본 순서를 유지합니다. `scenario`는 기준 `base` 또는 `/scenarios`가 반환하는 ID입니다. 지원하지 않는 매개변수와 중복 매개변수는 목록, 검색, 개별 조회, bootstrap에서 거부합니다.

## 검색과 원문 확장

검색 `limit`는 1~100, 기본 30입니다. `source`는 emails, slack-messages, documents, files, tasks 중 하나로 제한할 수 있습니다. `project_id`와 `offset`을 함께 사용할 수 있습니다.

점수는 제목의 전체 검색 문자열 일치 30점, 직접 일치하는 필드당 10점, 확장된 용어 ID 일치당 4점입니다. 공백과 구분자로 나눈 검색 토큰 중 하나가 들어가는 필드를 찾습니다. 점수 내림차순, source, ID 순서로 고정합니다. 자연어 의도 이해, 벡터 검색, 의미 재순위화, 사실 판정 모델은 아닙니다.

`matched_fields`는 실제 문자열을 찾은 필드이고 `matched_keyword_ids`는 별칭으로 연결된 용어입니다. 별칭으로 찾은 문서에 검색어가 문자 그대로 들어 있지 않을 수 있습니다. 검색 결과의 `record_url`에서 원문을 읽고 thread_id, document_ids, task_ids로 맥락을 확장합니다. 검색 점수는 업무 중요도나 사실 확률이 아닙니다.

```bash
curl "http://127.0.0.1:8781/api/office/v1/search?q=P17&limit=100"
curl "http://127.0.0.1:8781/api/office/v1/entities/slack-messages?thread_id=SL-D15-1"
curl "http://127.0.0.1:8781/api/office/v1/entities/documents/DOC-PU02"
curl "http://127.0.0.1:8781/api/office/v1/entities/tasks?person_id=seohyun&limit=100"
curl "http://127.0.0.1:8781/api/office/v1/entities/customer-requests?project_id=atlas"
curl "http://127.0.0.1:8781/api/office/v1/entities/attendance?person_id=seohyun"
```

React에서도 같은 출처를 호출하면 됩니다. 기존 web 개발 서버가 `/api`를 백엔드로 프록시합니다.

```typescript
const res = await fetch('/api/office/v1/entities/tasks?person_id=seohyun');
if (!res.ok) throw new Error(`업무 조회 실패: ${res.status}`);
const { data, meta } = await res.json();
// meta.source, synthetic, hypothetical을 화면 상태와 함께 유지합니다.
```

시연 화면의 `ui/api-client.js`는 10초 타임아웃, HTTP 오류 처리, 동일 출처 호출을 제공합니다. API 실패를 저장된 더미 화면으로 몰래 바꾸지 않습니다.

## 오류와 파일

| 상태 | 예 |
| --- | --- |
| 404 | 알 수 없는 리소스, 레코드, 파일 또는 시나리오 |
| 405 | 읽기 전용 경로에 POST 요청 |
| 409 | 등록된 파일이 없거나 해시가 다름 |
| 422 | 잘못된 페이지 범위, 빈 검색어, 지원하지 않는 필터 |
| 503 | 실제 공급자가 설정되지 않았는데 fixture 외 값을 선택 |

오류 본문은 FastAPI의 `detail` 형식입니다. 매개변수 형식 검증은 표준 오류 목록, 업무 오류는 `detail.code`와 선택적 `message`를 반환합니다. 파일은 `application/octet-stream`과 attachment로 내보내며 디렉터리나 임의 경로를 받지 않습니다. SVG도 실행 가능한 문서로 열지 않고 다운로드합니다.

[OpenAPI 스냅샷](openapi.json)은 독립 시연 앱의 계약입니다. 전체 앱의 실행 중 `/openapi.json`에는 기존 API도 포함됩니다.
