"""디자인 규칙과 군더더기 표현 검사.  python tests/lint.py

셀 수 있는 규칙만 본다. 통과하지 못하면 종료 코드 1.
- 화면 글에 가운뎃점, 줄표, 화살표 글자, 꺾쇠 경로 표시를 쓰지 않는다
- 색 값은 styles/tokens.css 에만 있다
- 글자 크기는 토큰(--fs-*)으로만 쓴다
- 간격과 크기는 4의 배수다 (1px, 2px 선과 테두리는 예외)
- transition: all 을 쓰지 않고, 400ms 를 넘는 전환이 없다 (끝없이 도는 로딩 표시는 예외)
- 글 파일에 비밀 키처럼 생긴 문자열이 없다 (tests/keyscan.py)
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
from keyscan import scan  # noqa: E402

bad = []


def fail(path, n, msg, line=""):
    bad.append(f"{path.relative_to(ROOT)}:{n}: {msg}  {line.strip()[:80]}")


# 1. 군더더기 글자
GLYPH = re.compile("[·—→›•ㆍ]")
for path in [*ROOT.glob("src/**/*.js"), *ROOT.glob("*.html"), *ROOT.glob("*.md"), *ROOT.glob("docs/*.md"), *ROOT.glob("docs/*.json"),
             *ROOT.glob("scripts/*.py"), *ROOT.glob("styles/*.css")]:
    for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if GLYPH.search(line):
            fail(path, n, "가운뎃점이나 줄표, 화살표 글자", line)

# 2~5. 스타일 규칙
COLOR = re.compile(r"#[0-9a-fA-F]{3,8}\b|\b(?:rgb|hsl|oklch|oklab)a?\(")
SPACE = re.compile(r"^\s*(?:margin|padding|gap|row-gap|column-gap|top|right|bottom|left|width|height|min-width|min-height|max-height|inset)(?:-[a-z]+)?\s*:\s*([^;]+);")
sizes = set()
for path in ROOT.glob("styles/*.css"):
    tokens = path.name == "tokens.css"
    for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        for decl in re.split(r"(?<=[;{])", line):
            if not tokens and COLOR.search(decl):
                fail(path, n, "토큰 밖의 색", decl)
            m = re.search(r"font-size\s*:\s*([^;]+);", decl)
            if m:
                if tokens:
                    sizes.add(m.group(1).strip())
                elif not m.group(1).strip().startswith("var(--fs-"):
                    fail(path, n, "토큰이 아닌 글자 크기", decl)
            if re.search(r"transition\s*:\s*all\b", decl):
                fail(path, n, "transition: all", decl)
            if "infinite" not in decl and re.search(r"(?:transition|animation)\s*:", decl):
                for ms in re.findall(r"(\d+)ms", decl):
                    if int(ms) > 400:
                        fail(path, n, f"400ms 를 넘는 전환 ({ms}ms)", decl)
            m = SPACE.match(decl.strip() + ";" if not decl.strip().endswith(";") else decl.strip())
            if m and not tokens:
                for px in re.findall(r"(?<![\w.-])(\d+)px", m.group(1)):
                    if int(px) % 4 and int(px) not in (1, 2):
                        fail(path, n, f"4의 배수가 아닌 값 ({px}px)", decl)
fs = re.findall(r"--fs-\w+:\s*(\d+)px", (ROOT / "styles" / "tokens.css").read_text(encoding="utf-8"))
if len(fs) > 5:
    bad.append(f"글자 크기가 {len(fs)}단계입니다 (5단계 이하여야 함)")

# 6. 키 모양. 값은 찍지 않고 어디에 있는지만 알린다
for rel, n, head in scan(ROOT):
    bad.append(f"{rel}:{n}: 비밀 키처럼 생긴 문자열 ({head})")

for b in bad:
    print(b)
print(f"글자 크기 {len(fs)}단계, 위반 {len(bad)}건")
sys.exit(1 if bad else 0)
