# 디자인

Phew, Go! 의 로고와 디자인 토큰이에요.
`docs/` 아래라서 여기만 바꾼 push 는 빌드와 배포를 돌리지 않아요.

| 경로 | 내용 |
| --- | --- |
| `logo/` | 로고 SVG 7개와 로고 가이드 (`logo/index.html`) |
| `code/Logo.jsx` | `<Logo variant="lockup \| symbol \| wordmark" tone="light \| dark" size={24} />` 컴포넌트 |
| `code/tokens.css` | 색, 글자, 간격, 모서리, 모션 토큰 |

## 보는 법

브라우저로 `logo/index.html` 을 열면 돼요.

휴가 전, 중, 후 화면 프로토타입은 11월 28일에 지웠어요. PM이 휴가를 가는 처음 해석으로 그린 초기 시안이었고, 서비스 화면은 새로 만드는 중이에요. 지운 파일은 [지우기 직전 커밋](https://github.com/pre-skala-hack2026/team12/blob/fcaa4bc3faeace0d4ae29e994f009adb423995b2/docs/design/prototype/index.html)에 남아 있어요.

## 로고 파일

| 파일 | 내용 |
| --- | --- |
| `phew-go-lockup.svg`, `phew-go-lockup-on-dark.svg` | 가로 조합 (타일 + 워드마크) |
| `phew-go-wordmark.svg`, `phew-go-wordmark-on-dark.svg` | 워드마크 |
| `phew-go-symbol.svg`, `phew-go-symbol-on-dark.svg` | 쉼표 타일 심볼 |
| `phew-go-favicon.svg` | 파비콘 (다크 모드에서 타일 #a9c9f5, 쉼표 #0d141c) |

- 쉼표 경로는 명세 좌표 그대로예요. 크기와 위치는 transform 으로만 맞췄어요.
- 워드마크와 가로 조합 파일은 글자를 도형으로 바꿔서 글꼴이 없어도 같은 모양이에요.
- 앱 안에서는 파일을 불러오지 않고 `code/Logo.jsx` 로 인라인 SVG 와 실제 글자를 그려요. `web/src` 로 옮겨 쓰면 돼요.

## 글꼴

워드마크는 Pretendard Bold (Copyright © 2023 Kil Hyung-jin, [SIL Open Font License 1.1](https://scripts.sil.org/OFL)) 예요.
로고 가이드 페이지에는 워드마크 글자 9개 (P h e w G o ! , 공백) 만 담은 부분 글꼴이 들어 있어요.
