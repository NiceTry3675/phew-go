import os
from pathlib import Path

import psycopg
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from api import router as api_router
from cockpit_api import register_cockpit
from office_demo import register_office_demo

app = FastAPI(title="psh-12")


@app.get("/healthz")
def healthz():
    return {"status": "ok"}


@app.get("/db")
def db():
    """RDS 연결과 pgvector 확인"""
    with psycopg.connect(os.environ["DATABASE_URL"], connect_timeout=5) as conn:
        version = conn.execute("select version()").fetchone()[0]
        vector = conn.execute(
            "select extversion from pg_extension where extname = 'vector'"
        ).fetchone()
    return {"postgres": version.split(",")[0], "pgvector": vector[0] if vector else None}


app.include_router(api_router)
register_office_demo(app)

# "/" 에 보이는 화면은 셋 중 하나다. 앞의 것이 있으면 그것을 쓴다.
#   1. STATIC_DIR 을 직접 지정했으면 그 폴더 (web/ 을 따로 빌드해 볼 때: STATIC_DIR=web/dist)
#   2. 콕핏(cockpit/)이 있으면 콕핏. 화면과 함께 콕핏의 /api(로그인, 저장, 모델)도 이 서버가 받는다 (app/cockpit_api.py)
#   3. 둘 다 없으면 이미지에 든 web/ 빌드 결과(/app/static). 그것도 없으면 API 만 뜬다
# 반드시 모든 라우트 뒤에 붙인다 — "/" 에 마운트하므로 앞에 두면 다른 경로를 가린다.
STATIC_DIR = Path(os.environ.get("STATIC_DIR", Path(__file__).parent / "static"))
if "STATIC_DIR" in os.environ and STATIC_DIR.is_dir():
    app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="web")
elif not register_cockpit(app) and STATIC_DIR.is_dir():
    app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="web")
