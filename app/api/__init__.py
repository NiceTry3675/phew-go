"""/api 아래의 기능 엔드포인트. 기능이 늘면 이 패키지에 모듈을 추가하고 router 에 붙인다."""

from fastapi import APIRouter

router = APIRouter(prefix="/api")


@router.get("/info")
def info():
    return {"team": "psh-12", "message": "hello from hack2026-team12.pre-skala.com"}
