# 주문 API 계약

담당: 박민준
문서 ID: DOC-AT03
기준: 2026-11-27 현재본

GET /api/orders?status=SHIPPED&page=1&pageSize=20
응답은 items, totalCount, page, pageSize를 포함한다. 주문 날짜는 ISO 8601의 UTC 값으로 전달하고 화면에서 한국 시간으로 표시한다.
status 허용값: RECEIVED, PROCESSING, SHIPPED, CANCELLED. API 코드를 화면 한글 표시명으로 바꾸는 일은 프론트엔드가 맡는다.
pageSize는 1부터 100까지 허용한다. 존재하지 않는 상태값은 400과 INVALID_STATUS를 반환한다. 권한은 서버에서 tenantId로 확인한다.
11월 18일 결정: totalCount를 생략하지 않는다. 마지막 페이지는 빈 배열을 정상 응답으로 돌려준다. 토큰과 고객 식별자는 로그에 남기지 않는다.

---
스칼라의 가상 업무 문서입니다.
