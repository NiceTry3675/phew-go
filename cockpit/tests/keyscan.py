"""글 파일에서 비밀 키처럼 생긴 문자열을 찾는다. tests/lint.py 가 돌릴 때마다 본다.

찾은 값은 앞의 몇 글자만 돌려준다. 값 전체를 화면이나 기록에 찍지 않기 위해서다.
"""
import re
from pathlib import Path

KEYLIKE = re.compile(r"\b(?:sk|rk)-(?:proj-|live-|test-|ant-)?[A-Za-z0-9_-]{24,}|\bAKIA[0-9A-Z]{16}\b|\bgh[pousr]_[A-Za-z0-9]{30,}|\bxox[abps]-[A-Za-z0-9-]{20,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----")
SKIP = {"assets", "var", "__pycache__", "shots", ".git", "node_modules"}
TEXT = {".js", ".mjs", ".py", ".md", ".json", ".html", ".css", ".txt", ".yml", ".yaml", ".toml", ".env", ".svg", ".ini", ".cfg"}


def find_keys(text):
    """키처럼 생긴 문자열마다 (줄 번호, 앞 여섯 글자) 를 돌려준다."""
    out = []
    for n, line in enumerate(str(text).splitlines(), 1):
        for m in KEYLIKE.finditer(line):
            out.append((n, m.group(0)[:6] + "..."))
    return out


def scan(root):
    """폴더 아래의 글 파일을 모두 본다. (경로, 줄 번호, 앞 여섯 글자) 목록."""
    root, out = Path(root), []
    for path in sorted(root.rglob("*")):
        rel = path.relative_to(root)
        if not path.is_file() or set(rel.parts[:-1]) & SKIP or (path.suffix.lower() not in TEXT and not path.name.startswith(".env")):
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        out += [(rel.as_posix(), n, head) for n, head in find_keys(text)]
    return out
