# Windows의 스킬 앱 메뉴 연결

Windows에서도 웹의 스킬 앱 메뉴에서 확인용 패널을 열 수 있다. 스킬 목록과 내용, 콕핏, 웹 업무 화면을 확인하는 범위다. 화면 기록과 실제 업무 자동 실행은 Mac 전용이며 Windows에서는 실행 버튼을 비활성화한다.

Python이 설치된 Windows에서 저장소 루트를 기준으로 한 번 실행한다.

```powershell
python scripts/register_windows_app.py --open
```

이 실행기는 `desktop/package.json`에 고정한 Electron 버전을 공식 릴리스에서 받아 SHA-256을 확인한다. 실행 파일은 `%LOCALAPPDATA%/PhewGo/runtime/`에 둔다. 저장소에 node_modules, 빌드 산출물, env 파일을 만들지 않는다. 관리자 권한 없이 현재 사용자의 `phewgo://` 연결을 등록한다.

이후 웹에서 로그인하고 스킬 앱을 누른다. 브라우저가 외부 앱 열기를 확인하면 Phew Go 앱을 연다. 이미 창이 열려 있으면 그 창을 앞으로 가져오고 스킬 목록으로 이동한다. 소스는 현재 저장소를 읽으므로 저장소 경로를 옮겼다면 연결 실행기를 다시 실행한다.

2026-11-29 Windows에서 실제 Electron 창, 기본 스킬 7개, 운영체제 주소 연결 재호출, Mac 전용 실행 제한을 확인했다. Mac 전체 시연 절차는 `scripts/start-mac-demo.sh`를 사용한다.
