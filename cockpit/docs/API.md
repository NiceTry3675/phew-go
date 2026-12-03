# 로그인, 저장, 모델 연결 (/api)

모델 API의 기본값은 `gpt-6.2-astra`, `reasoning.effort=max`, `reasoning.mode=pro`, `service_tier=priority`다. `/api/status`의 `effort`, `reasoning_mode`, `service_tier`로 실제 설정을 확인한다. 모델을 바꾸는 화면과 실행도 같은 서버 설정을 사용한다. 최대 추론에는 32,768 토큰부터 출력과 추론 여유를 두고, 응답이 잘리면 한 번만 두 배로 재시도한다.

## 로그인 (/api/auth)

로그인은 서버가 확인해요. 코드는 `server/auth.py` 한 파일이고 파이썬 표준 라이브러리만 써요.

| 주소 | 메서드 | 보내는 값 | 받는 값 |
|---|---|---|---|
| `/api/auth/me` | GET | 없음 | `{ user, providers, links }`. `user` 는 로그인한 계정이고 없으면 `null`. `providers` 는 켜진 소셜 로그인 목록. `links` 는 주소로 화면을 바로 열어도 되는지 (`--demo` 일 때만 참) |
| `/api/auth/login` | POST | `{ user, password }` | 맞으면 200 `{ user }` 와 세션 쿠키. 틀리면 401 `bad_credentials`, 1분에 여덟 번 넘게 틀리면 429 `too_many_tries` |
| `/api/auth/logout` | POST | `{}` | 200 `{ ok: true }`. 세션을 닫고 쿠키를 지워요 |
| `/api/auth/{google,kakao,naver}/start` | GET | 없음 | 제공자의 로그인 화면으로 보내요 (302). 키가 없으면 404 |
| `/api/auth/{google,kakao,naver}/callback` | GET | `code`, `state` | 맞으면 세션 쿠키를 주고 `/` 로, 아니면 `/?login=failed` 로 보내요 |

- 계정은 `server/users.json` 에 소금과 해시(PBKDF2-HMAC-SHA256, 60만 번)로만 있어요. `python scripts/make_accounts.py` 가 `src/data.js` 의 시연 계정에서 만들어요.
- 세션 쿠키 `phew_session` 은 `HttpOnly; SameSite=Lax; Path=/` 이고 8시간 뒤에 끝나요. 세션은 서버 메모리에만 있어서 서버를 다시 켜면 다시 로그인해요. `PHEW_PUBLIC_URL` 이 `https://` 로 시작하면 `Secure` 도 붙어요.
- 없는 계정과 틀린 비밀번호는 같은 답을 받고, 걸리는 시간도 같아요.
- 작업 공간(`/api/workspace`), 설정(`/api/settings`), 아래의 모델 주소(POST)는 로그인한 사람만 부를 수 있어요. 아니면 401 `login_required` 예요. `/api/status` 는 켜짐 여부와 고를 수 있는 모델만 알려 주므로 열려 있어요.
- 서버는 화면이 쓰는 `index.html`, `src/`, `styles/`, `assets/` 와 `docs/` 만 내보내요. `server/`, `scripts/` 같은 서버 쪽 파일은 내보내지 않고, `tests/` 는 `--demo` 일 때만 열려요.

### 소셜 로그인 켜기

표준 인가 코드 방식이에요. 제공자에 앱을 등록하고 돌아올 주소를 `http://127.0.0.1:8770/api/auth/google/callback` 처럼 적은 뒤, 키를 환경 변수로 줘요. 키가 없어서 실제 제공자와는 시험하지 못했어요.

| 환경 변수 | 뜻 |
|---|---|
| `PHEW_OAUTH_GOOGLE_ID`, `PHEW_OAUTH_GOOGLE_SECRET` | 구글. 카카오는 `KAKAO`, 네이버는 `NAVER` |
| `PHEW_OAUTH_USERS` | 소셜 계정의 메일과 이 화면의 계정을 잇는 표. 예: `pm@example.com=jiwoo,dev@example.com=doyun`. 표에 없는 메일은 들어오지 못해요 |
| `PHEW_PUBLIC_URL` | 같은 컴퓨터의 프록시 뒤에서 열 때의 바깥 주소. 돌아올 주소와 쿠키의 `Secure` 에 써요 |

### 다른 백엔드에 옮길 때

화면은 `src/session.js` 한 곳에서 위의 세 주소(`me`, `login`, `logout`)만 불러요. 같은 주소와 값을 주는 백엔드라면 화면을 고치지 않고 바꿔 낄 수 있어요. `me` 가 404 이거나 닿지 않으면 화면은 서버가 없다고 보고 시연 로그인으로만 열려요.

## 작업 공간 저장 (/api/workspace)

업무 카드와 인수인계 상태를 서버가 파일 하나에 저장해요. 사원이 만든 카드를 PM이 다른 창에서 볼 수 있게 하려는 거예요. 코드는 `server/store.py` 한 파일이고 파이썬 표준 라이브러리만 써요.

화면은 작업 공간을 통째로 올리고 통째로 받아요. 올릴 때는 자기가 받은 판 번호(`rev`)를 같이 보내요. 그 사이에 다른 사람이 먼저 올렸으면 서버는 저장하지 않고 지금 내용을 돌려줘요. 화면은 그 내용 위에서 다시 맞춘 뒤, 받은 판 번호로 다시 올려요.

| 주소 | 메서드 | 보내는 값 | 받는 값 |
|---|---|---|---|
| `/api/workspace` | GET | 없음 | 200 `{ rev, data, by, at }`. 아직 아무도 올리지 않았으면 `rev` 는 0, 나머지는 `null` |
| `/api/workspace?rev=N` | GET | 없음 | `N` 이 지금 판과 같으면 200 `{ rev, same: true }` 만 와요. 다르면 위와 같이 전부 와요 |
| `/api/workspace` | PUT | `{ rev, data }` | 저장하면 200 `{ rev, at }` (`rev` 는 하나 오른 값). 판 번호가 지금과 다르면 409 `{ error: "stale", rev, data, by, at }` |

```json
{"rev": 3, "data": {"abs": {"ab-doyun": {"cards": []}}}, "by": "doyun", "at": "2026-11-28T17:40:12+09:00"}
```

- `data` 는 객체이고 그 안에 `abs` 객체가 있어야 해요. `rev` 는 정수여야 해요. 아니면 400 `bad_request` 예요. 나머지 모양은 서버가 보지 않고 그대로 간직해요.
- `by` 는 마지막으로 올린 계정, `at` 은 그때의 시각이에요.
- 본문은 2MB 까지예요. 넘으면 413 이에요. 다른 주소는 그대로 64KB 까지예요.
- 다른 화면이 읽지 못하는 값(숫자가 아닌 `NaN`, 짝이 맞지 않는 글자)이 들어 있으면 저장하지 않고 400 을 돌려줘요.
- 바뀐 것이 있는지 자주 물을 때는 `?rev=N` 을 붙여요. 같으면 내용 없이 짧게 답해요.
- 로그인하지 않았으면 본문을 읽지 않고 401 을 돌려줘요.
- 파일은 `var/workspace.json` 이에요. 임시 파일에 다 쓴 뒤에 바꿔 놓아서, 쓰다가 꺼져도 앞의 내용이 남아요. `var/` 는 화면으로 내보내지 않고 `.gitignore` 에도 들어 있어요.
- 서버를 다시 켜면 파일에서 다시 읽어요. 파일이 밖에서 바뀌면(서버를 둘 켰을 때) 다음 요청에서 따라가고, 읽지 못하는 파일은 무시해요.
- 파일에 쓰지 못하면 500 `store_failed` 를 돌려주고 판 번호는 그대로예요.
- 저장할 곳을 바꾸려면 `python serve.py --store 경로` 로 켜요. `--demo` 로 켠 서버는 파일을 쓰지 않고 켜져 있는 동안만 간직해요. 검사와 화면 캡처가 실제 저장 파일을 건드리지 않게 하려는 거예요.

처음부터 다시 하려면 서버를 끄고 `var/workspace.json` 을 지워요.

## 모델 연결

화면은 모델을 직접 부르지 않아요. 이 컴퓨터에서 도는 `serve.py` 의 `/api` 만 부르고, 키는 그 서버의 메모리에만 있어요.
키가 없거나 인터넷이 없으면 `/api` 는 바로 오류를 돌려주고, 화면은 규칙 기반 대역으로 돌아요.

코드는 `server/ai.py` 한 파일이고 파이썬 표준 라이브러리만 써요.

## 켜는 법

키는 환경 변수로만 줘요. 파일에 적어 이 폴더에 두지 않아요.

```powershell
$env:PHEW_KEY_FILE = "C:\키를 둔 곳\apikey.txt"; python serve.py
```

| 환경 변수 | 뜻 |
|---|---|
| `PHEW_KEY_FILE` | 키가 적힌 파일의 경로. 이 값이 있으면 이것만 써요. 파일에 설명 글이 섞여 있어도 키 모양만 골라 읽어요 |
| `OPENAI_API_KEY` | 키 값. `PHEW_KEY_FILE` 이 없을 때만 써요 |
| `PHEW_MODEL` | 모델 이름. 기본값은 `gpt-6.2-astra` |
| `PHEW_MODELS` | 화면의 설정에서 고를 수 있는 모델 이름들. 쉼표로 나눠 적어요. 지금 쓰는 모델은 적지 않아도 목록에 들어가요 |
| `PHEW_EFFORT` | 추론 강도 `low`, `medium`, `high`. 기본값은 `low` |
| `PHEW_API_BASE` | 모델 서버 주소. 시험할 때만 바꿔요. `api.openai.com` 이 아니면 키를 보내지 않아요 |
| `PHEW_DEBUG` | `1` 이면 실패한 까닭을 서버 창에 한 줄씩 찍어요. 요청 내용과 키는 찍지 않아요 |

컴퓨터에 다른 용도의 `OPENAI_API_KEY` 가 이미 있을 수 있어요. 그래서 이 프로젝트용으로 따로 준 `PHEW_KEY_FILE` 을 먼저 봐요.

## 키를 다루는 원칙

- 키는 서버가 처음 필요할 때 한 번 읽어 메모리에만 둬요. 응답, 로그, 주소 어디에도 넣지 않아요.
- 키 파일이 이 폴더 안에 있으면 쓰지 않고 꺼진 상태로 돌아요 (`reason` 이 `key_in_project`). 폴더를 묶어 내보낼 때 키가 딸려 나가지 않게 하려는 거예요.
- 키는 `https://api.openai.com` 으로만 보내요. 다른 주소로 돌려보내는 응답은 따라가지 않아요.
- 서버는 숨김 파일, `apikey` 로 시작하는 파일, `.key` 와 `.env` 로 끝나는 파일을 내보내지 않아요. `.gitignore` 도 같은 이름을 막아요.
- 모델에 보내는 요청에는 저장하지 말라는 표시(`store: false`)를 달아요.
- 화면이 받는 것은 `/api/status` 의 켜짐 여부와 모델 이름뿐이에요.

## 키 바꾸기

키가 드러났다고 의심되면 다음 순서로 바꿉니다.

1. 공급자 화면에서 그 키를 폐기합니다. 폐기가 먼저입니다.
2. 새 키를 받아 키 파일의 내용을 바꿉니다. 키 파일은 저장소 밖에 둡니다 (`PHEW_KEY_FILE` 이 가리키는 곳).
3. 서버를 껐다 켭니다. 키는 서버 메모리에만 올라가고 화면, 기록, 응답 어디에도 나가지 않습니다.
4. `python tests/lint.py` 로 저장소의 글 파일에 키 모양이 없는지 봅니다.

바꾸는 동안 모델을 멈추려면 아래의 급히 끄기를 씁니다.

## 급히 끄기

`var/ai.off` 파일을 만들면 서버는 다음 요청부터 모델을 부르지 않고 `503 ai_off` 를 돌려줍니다. 서버를 다시 켜지 않아도 됩니다. 화면은 규칙 기반 대역으로 넘어가 계속 돕니다. 파일이 비어 있으면 전부 끄고, 경로를 한 줄에 하나씩 적으면(예: `/api/answer`) 그 경로만 끕니다. 파일을 지우면 다시 켜집니다.

## 공통 규칙

- 주소는 `127.0.0.1` 에서만 열려요. `Host` 가 이 서버의 주소가 아니거나, `Origin` 이 있는데 이 서버의 주소가 아니면 403 이에요.
- `/api/status` 와 `/api/auth/me` 는 GET, `/api/workspace` 는 GET 과 PUT, 나머지는 POST 예요. 다른 메서드는 405 이고 받는 메서드를 `Allow` 에 적어 줘요. 없는 경로는 404 예요.
- 모델 주소, 작업 공간, 설정은 로그인한 사람만 불러요. 세션이 없으면 401 `login_required` 예요.
- 본문은 JSON 이고 64KB 까지예요 (`/api/workspace` 만 2MB). 넘으면 413, JSON 이 아니면 415 나 400 이에요.
- 필수 값이 없거나 모양이 틀리면 모델을 부르지 않고 바로 400 을 돌려줘요. 그 밖의 값은 없어도 돼요.
- 모델 호출은 1분에 120번까지예요. 넘으면 429 예요. 여러 요청을 동시에 처리해요.
- 모델에는 연결을 4초, 답을 60초까지 기다려요.
- 성공한 응답에는 `model` 과 `ms`(걸린 시간), `masked`(가린 개인정보 수)가 함께 와요.
- 실패한 응답은 `{"error": "코드"}` 하나예요.

| 코드 | 상태 | 뜻 |
|---|---|---|
| `ai_off` | 503 | 키가 없어요 |
| `offline` | 503 | 모델 서버에 연결하지 못했어요. 20초 동안은 다시 시도하지 않고 바로 이 코드를 돌려줘요 |
| `no_credit` | 503 | 계정에 남은 금액이 없어요. 60초 동안 다시 부르지 않아요 |
| `upstream_busy` | 503 | 모델 쪽이 바빠요 |
| `timeout` | 504 | 연결은 됐지만 답이 60초 안에 오지 않았어요 |
| `auth` | 502 | 키가 거절됐어요 |
| `upstream_error`, `bad_output` | 502 | 모델 쪽 오류이거나, 답이 정해 둔 모양이 아니에요 |
| `rate_limited` | 429 | 1분 호출 수를 넘었어요 |
| `bad_request`, `bad_json` | 400 | 요청이 잘못됐어요 |
| `bad_model`, `bad_effort` | 400 | 설정에 목록에 없는 모델이나 틀린 추론 강도를 보냈어요 |
| `login_required` | 401 | 로그인하지 않았어요 |
| `stale` | 409 | 작업 공간을 다른 사람이 먼저 올렸어요. 함께 온 내용 위에서 다시 맞춰 올려요 |
| `store_failed` | 500 | 작업 공간을 파일에 쓰지 못했어요 |
| `too_large`, `bad_content_type`, `length_required` | 413, 415, 411 | 본문 문제 |
| `bad_origin`, `bad_host` | 403 | 이 화면이 아닌 곳에서 불렀어요 |
| `method_not_allowed`, `not_found` | 405, 404 | 메서드나 경로가 틀렸어요 |

## 경로

### GET /api/status

```json
{"ai": true, "model": "gpt-6.2-astra", "reason": "", "ms": 0, "models": ["gpt-6.2-astra"], "effort": "low"}
```

`ai` 가 거짓일 때 `reason` 은 `no_key`, `key_in_project`, `offline`, `no_credit`, `auth` 가운데 하나예요. 이 경로는 모델을 부르지 않아요.
`models` 는 설정에서 고를 수 있는 모델이고(`PHEW_MODELS` 에 적은 것과 지금 쓰는 모델), `effort` 는 지금의 추론 강도예요.

### POST /api/settings

모델과 추론 강도를 서버를 끄지 않고 바꿔요. PM 만 바꿀 수 있어요 (그 밖의 계정은 403 `pm_only`).

요청

```json
{"model": "gpt-6.2-astra", "effort": "medium"}
```

둘 다 없어도 돼요. 보낸 것만 바꿔요. `model` 은 `/api/status` 의 `models` 에 있는 이름, `effort` 는 `low`, `medium`, `high` 가운데 하나여야 해요.

응답

```json
{"model": "gpt-6.2-astra", "effort": "medium", "models": ["gpt-6.2-astra"]}
```

- 목록에 없는 모델은 400 `bad_model`, 틀린 강도는 400 `bad_effort` 예요. 하나라도 틀리면 아무것도 바꾸지 않아요.
- 바꾼 값은 그다음 모델 호출부터 쓰이고, `/api/status` 에 바로 보여요.
- 값은 이 서버가 켜져 있는 동안만 가요. 다시 켜면 환경 변수(`PHEW_MODEL`, `PHEW_EFFORT`)의 값으로 돌아가요.
- 키는 이 주소로 바꿀 수 없어요. 키는 환경 변수로만 줘요.

### POST /api/cards/extract

넣은 자료 한 건에서 카드 한 장의 항목을 뽑아요.

요청

```json
{"name": "메일: 계약 갱신본 확인 요청", "kind": "paste", "text": "자료 본문", "today": "2026-11-27",
 "projects": [{"id": "partner", "name": "파트너 대시보드", "aliases": ["파트너", "정산"]}],
 "people": [{"id": "sua", "name": "이수아"}]}
```

`name` 과 `text` 가운데 하나는 있어야 해요. `kind` 는 `file` 또는 `paste` 이고 없으면 `paste` 로 봐요. `today`, `projects`, `people` 은 없어도 돼요.

응답

```json
{"title": "파트너 B 계약 갱신본 확인하기", "project": "partner", "why": "늦어지면 생기는 일", "due": "2026-12-04",
 "next": "처음 할 행동", "done": "끝나는 모습", "people": ["sua"], "files": ["계약서 갱신본.pdf"],
 "quotes": {"due": "원문 구절", "next": "원문 구절", "why": "원문 구절"},
 "questions": ["자료에서 찾지 못해 휴가자에게 물을 것"], "masked": 2, "model": "gpt-6.2-astra", "ms": 4700}
```

서버가 모델의 답을 한 번 더 걸러요.

- `quotes` 의 구절이 원문에 글자 그대로 없으면 그 구절을 비우고, 그 구절에 기댄 `due`, `next`, `why` 도 함께 비워요.
- `done` 은 글자 묶음의 절반 이상이 원문에 있어야 남겨요.
- `due` 는 실제로 있는 날짜(`YYYY-MM-DD`)일 때만 남겨요.
- `project` 와 `people` 은 요청에 준 id 만, `files` 는 원문에 있는 이름만 남겨요.
- `questions` 는 3개까지예요.

### POST /api/answer

화면이 카드에서 찾은 근거 후보를 주면, 답할지 넘길지 정해요.

요청

```json
{"question": "결제 QA 계획 문서 어디 있어요?", "from": {"name": "윤하린", "external": false},
 "candidates": [{"n": 1, "card": "결제 QA 최종 점검 챙기기", "field": "파일 위치", "value": "결제 개편 QA 계획 v3 (컨플루언스/결제 개편)"}]}
```

`question` 만 꼭 있어야 해요. `candidates` 는 8개까지 읽어요.

응답

```json
{"decision": "answer", "pick": 1, "answer": "한두 문장의 답", "reason": "그렇게 정한 이유", "masked": 0, "model": "gpt-6.2-astra", "ms": 3400}
```

`decision` 은 `answer`(답함), `handoff`(받은 사람에게 넘김), `sensitive`(비밀번호나 개인정보 같은 민감한 요청) 가운데 하나예요. `answer` 가 아니면 `pick` 은 `null`, `answer` 는 빈 문자열이에요.

서버가 모델의 답을 한 번 더 걸러요.

- `pick` 이 받은 후보의 번호가 아니면 `handoff` 로 바꿔요.
- 답에 고른 근거에 없는 숫자(날짜, 시간, 수량)가 있으면 지어낸 것으로 보고 `handoff` 로 바꿔요.

### POST /api/questions/predict

받을 사람이 물을 만한데 카드로는 답할 수 없는 질문을 찾아요.

요청

```json
{"receiver": "박도윤", "max": 3,
 "cards": [{"id": "k2", "title": "환불 예외 문의에 답하기", "project": "결제 개편", "summary": "지금 상황",
            "known": {"다음 행동": "이미 카드에 있는 값"}, "missing": ["승인하는 사람"]}]}
```

`cards` 는 한 장 이상, 12장까지예요. `max` 는 1에서 6 사이로 맞추고 없으면 3이에요.

응답

```json
{"questions": [{"card": "k2", "q": "받을 사람이 묻는 말", "why": "왜 필요한지", "options": ["고를 수 있는 답", "또 다른 답"]}], "masked": 0, "model": "gpt-6.2-astra", "ms": 6900}
```

카드 하나에 질문은 하나까지이고, 고를 답이 둘 미만인 질문은 버려요.

### POST /api/conditions/parse

조건이 바뀌었다는 문장 하나를 계산에 넣을 수 있는 모양으로 바꿔요.

요청

```json
{"text": "박도윤 님이 12월 1일에 하루 종일 외부 교육이에요", "today": "2026-11-27",
 "people": [{"id": "doyun", "name": "박도윤"}], "cards": [{"id": "k1", "title": "결제 QA 최종 점검 챙기기", "due": "2026-12-03"}]}
```

`text` 만 꼭 있어야 해요.

응답

```json
{"type": "capacity", "person": "doyun", "hours": -8, "card": "", "to": "", "summary": "한 문장 설명", "masked": 0, "model": "gpt-6.2-astra", "ms": 2800}
```

`type` 은 `capacity`(사람의 가용 시간이 바뀜. `hours` 는 줄면 음수), `due`(카드의 기한이 바뀜. `card` 와 `to`), `unknown`(알아듣지 못함) 가운데 하나예요.
사람이나 카드가 요청에 준 목록에 없거나 날짜가 실제로 없는 날이면 `unknown` 으로 돌려줘요.

### POST /api/skills/draft

화면으로 보여 준 단계에서 스킬 초안을 만들어요.

요청

```json
{"name": "주간 진행 리포트 보내기", "steps": ["Jira에서 지난주 완료 항목을 모아요", "", "채널에 올려요"]}
```

`steps` 는 한 개 이상, 12개까지예요. `name` 이 없으면 `새 업무` 로 봐요.

응답

```json
{"steps": ["단계마다 한 문장", "2단계 (설명 없음)", "셋째 단계"], "stop": ["멈추고 넘길 조건"],
 "asks": [{"id": "template", "q": "되물을 질문", "options": ["답 하나", "답 둘"]}], "grade": "내부 발송", "masked": 0, "model": "gpt-6.2-astra", "ms": 7400}
```

단계 수는 받은 것과 같게 맞춰요. `grade` 는 `조회`, `내부 발송`, `외부 발송` 가운데 하나예요. `asks` 는 3개까지예요.

## 개인정보 가리기

모델에 보내기 전에 아래 값을 `[전화1]` 같은 표시로 바꿔요. 모델의 답에 그 표시가 있으면 원래 값으로 되돌려서 화면에 줘요. 그래서 모델은 원래 값을 보지 못해요.

| 표시 | 가리는 것 |
|---|---|
| `[이메일n]` | 이메일 주소 |
| `[전화n]` | 휴대폰 번호(010, +82 10 포함)와 지역 번호가 붙은 전화번호 |
| `[주민번호n]` | 여섯 자리와 일곱 자리로 된 주민등록번호 |
| `[계좌n]` | 붙임표로 나뉜 숫자 묶음 가운데 숫자가 10개 이상인 것, 붙임표 없이 숫자 10개에서 16개가 이어진 것 |

날짜(`2026-12-03`), 시간(`14:00`), 버전(`4.2`), 이슈 번호(`PAY-1234`)는 가리지 않아요.
이름과 회사 이름은 가리지 않아요. 카드를 만들려면 필요한 값이라서예요.

## 걸리는 시간

`gpt-6.2-astra`, 추론 강도 `low` 로 2026년 11월 28일에 잰 값이에요.

| 경로 | 걸린 시간 |
|---|---|
| `/api/status` | 0.03초 아래 |
| `/api/cards/extract` | 4.1초에서 4.7초 |
| `/api/answer` | 2.9초에서 3.8초. 네 건을 동시에 보내면 모두 끝나는 데 5.8초 |
| `/api/questions/predict` | 카드 세 장에 6.9초 |
| `/api/conditions/parse` | 2.5초에서 2.8초 |
| `/api/skills/draft` | 네 단계에 7.4초 |

인터넷이 없을 때는 주소를 찾지 못하면 0.1초, 연결이 막혀 있으면 4초 뒤에 `offline` 을 돌려주고, 그다음 20초 동안은 바로 돌려줘요.
화면에서 기다리는 시간은 예상 질문과 스킬 초안은 20초, 나머지는 12초쯤으로 잡는 것이 좋아요.
# 앱 연결과 물어보기

`GET /api/skills`는 로그인한 사람에게 앱의 기본 스킬과 자신의 저장된 스킬을 제공한다. PM은 저장된 스킬을 함께 본다. `POST /api/skills`는 업무 카드의 담당자 또는 PM만 받는다. 필드는 `id`, `title`, `markdown`, `absence`, `card`, `version`이다. 같은 이름의 다른 소유자 스킬이나 오래된 판은 409로 거절한다.

`GET /api/repository`는 서버에 있는 화면 코드와 데스크톱 스킬의 파일 목록을 반환한다. `?path=`로 목록의 파일을 지정하면 내용과 줄 수를 반환한다. 서버 설정, 계정 파일, 환경 파일과 목록 밖 경로는 내보내지 않는다.

`POST /api/copilot`은 로그인한 사람의 `question`과 `evidence: [{id, title, text}]`를 받는다. 질문은 2,000자 이내다. 모델은 주어진 근거 문장을 선택하며 응답에는 `answer`, `evidence`, `grounded`가 들어간다. 범위 밖 물음과 지시문 변경 요청은 거절하고, 없는 인용과 키 형태 문자열은 내보내지 않는다. 모델이 없거나 실패하면 브라우저가 규칙 답을 유지한다.

배포 서버의 `POST /api/desktop/runs`는 앱의 콕핏 창에 로그인된 세션으로 실행 결과를 받는다. `owner`는 서버가 로그인한 계정으로 덮어쓴다. 기존 `POST /api/agent/runs`의 에이전트 토큰 경로도 유지한다. 결과 조회와 PM 검토는 기존 `/api/agent/runs`와 `/api/agent/runs/{id}/review`를 사용한다.

Mac 콕핏 메뉴의 스킬 앱은 `phewgo://skills`로 등록된 앱을 실행한다. URL에는 키, 비밀번호, 실행 명령 또는 서버 변경 값을 싣지 않는다. 앱 등록과 시연은 저장소의 `docs/mac-demo.md`를 따른다.
