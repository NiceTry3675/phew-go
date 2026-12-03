# 배포 화면은 cockpit/. web/ 시작 템플릿은 더 이상 이미지에서 빌드하지 않는다.
FROM python:3.12-slim

WORKDIR /app
COPY app/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app/ .
# 콕핏(화면과 그 서버 모듈). 백엔드가 "/" 에서 내보내고 콕핏의 /api 를 받는다 (app/cockpit_api.py)
COPY cockpit/index.html ./cockpit/index.html
COPY cockpit/src/ ./cockpit/src/
COPY cockpit/styles/ ./cockpit/styles/
COPY cockpit/assets/ ./cockpit/assets/
COPY cockpit/server/ ./cockpit/server/
# 앱의 스킬 목록과 기록 형식을 콕핏에서 읽는다. 앱 실행은 데스크톱에서 한다.
COPY desktop/skills/ ./desktop/skills/
COPY desktop/src/ ./desktop/src/

# 클러스터는 root 컨테이너를 권장하지 않는다 — 고정 UID 로 실행
RUN useradd -u 10001 -m appuser
USER 10001

EXPOSE 8080
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8080"]
