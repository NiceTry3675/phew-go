"""시연 계정의 비밀번호 해시와 역할 파일을 다시 만든다. server/users.json 에는 소금과 해시만 적힌다.

    python scripts/make_accounts.py
    python scripts/make_accounts.py --roles    # 역할 파일만 다시 적는다 (해시는 그대로 둔다)

계정은 자료 묶음마다의 accounts 에서(src/data.story.js, src/data.pharma.js), 시연 비밀번호는 src/data.story.js 의 DEMO_PASS 에서 읽는다. 값을 화면에 찍지 않는다.
비밀번호를 바꾸면 이 스크립트를 다시 돌린다.

server/roles.json 은 누가 무엇을 바꿔도 되는지 서버가 볼 때 쓴다 (server/policy.py). 자료의 변동이나 계정이 바뀌면 다시 돌린다.
    pm, owners   변동마다의 PM 과 자리를 비우는 사람
    pmDecides    PM 이 정하는 변동. 인력 대안(staffing)이 적힌 장기 변동이다
    names        계정이 화면에 적히는 이름. 정한 기록에 서버가 이 이름을 적는다 (src/engine.js 의 nameOf 와 같은 모양)
"""
import hashlib
import json
import re
import secrets
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ROUNDS = 600_000
PACKS = ("src/data.story.js", "src/data.pharma.js")  # 자료 묶음마다 로그인하는 사람이 다르다
ABSENCE = re.compile(r"id: '(ab-[\w-]+)', kind: '[^']+',[^\n]*? owner: '(\w+)', pm: '(\w+)'")


def _read(f):
    p = ROOT / f
    return p.read_text(encoding="utf-8") if p.exists() else ""


def accounts():
    """계정 이름을 적힌 순서대로. 화면의 자리 번호(id)와 로그인 이름(user)이 함께 적혀 있다."""
    names = []
    for f in PACKS:
        for _, name in re.findall(r"\{ id: '(\w+)', user: '(\w+)', note:", _read(f)):
            if name not in names:
                names.append(name)
    return names


def roles():
    """server/roles.json 에 적을 것을 자료에서 읽는다."""
    pm, owners, strict, names = [], {}, [], {}
    for f in (*PACKS, "src/data.team.js"):  # 자료 묶음마다 변동이 다르다. 서버는 그 모두를 안다
        text = _read(f)
        found = list(ABSENCE.finditer(text))
        for i, m in enumerate(found):
            absence, owner, boss = m.groups()
            owners[absence] = owner
            if boss not in pm:
                pm.append(boss)
            body = text[m.end():found[i + 1].start() if i + 1 < len(found) else len(text)]  # 이 변동이 적힌 곳: 다음 변동 앞까지
            if re.search(r"^\s*staffing: \{", body, re.M) and absence not in strict:
                strict.append(absence)
        # 이름은 그 계정이 로그인하는 자료 묶음의 것을 쓴다 (묶음마다 같은 번호의 사람이 다를 수 있다)
        for seat, user in re.findall(r"\{ id: '(\w+)', user: '(\w+)', note:", text):
            who = re.search(rf"^\s*{seat}: \{{ name: '([^']+)'(?:, title: '([^']*)')?", text, re.M)
            if who and user not in names:
                names[user] = who.group(1) + (" " + who.group(2) if who.group(2) else "")
    return {"pm": pm, "owners": owners, "pmDecides": strict, "names": names}


def main():
    if "--roles" not in sys.argv[1:]:
        password = re.search(r"export const DEMO_PASS = '([^']+)'", _read("src/data.story.js")).group(1)
        users = {}
        for name in accounts():
            salt = secrets.token_bytes(16)
            users[name] = {"salt": salt.hex(), "hash": hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, ROUNDS).hex(), "demo": True}  # 시연 계정: 바깥 주소로 열 때는 막힌다 (server/auth.py 의 demo_ok)
        (ROOT / "server/users.json").write_text(json.dumps({"rounds": ROUNDS, "users": users}, indent=2) + "\n", encoding="utf-8")
        print(f"계정 {len(users)}개의 해시를 server/users.json 에 적었습니다.")
    made = roles()
    (ROOT / "server/roles.json").write_text(json.dumps(made, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"변동 {len(made['owners'])}건의 역할을 server/roles.json 에 적었습니다 (PM 이 정하는 변동 {len(made['pmDecides'])}건).")


if __name__ == "__main__":
    main()
