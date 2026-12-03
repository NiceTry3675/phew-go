"""기존 콕핏의 같은 브라우저 및 인증 검사를 Playwright에서 실행한다. 테스트 내용은 복제하지 않는다.

Chrome CLI의 --dump-dom 대신 모듈 실행 완료를 기다린다.
CI의 Playwright 브라우저 실행 설정을 UI 회귀 검사와 동일하게 사용한다.
"""
import json,os,sys,threading
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]/'cockpit'


def main():
    # These module/auth regressions use deterministic fixtures, not a paid model.
    # adapter.js can probe the server lazily; inherited developer keys must not
    # turn a synchronous rule test into an asynchronous production request.
    for key in ('OPENAI_API_KEY', 'PHEW_KEY_FILE'):
        os.environ.pop(key, None)
    sys.path[:0]=[str(ROOT),str(ROOT/'tests')]
    from serve import make_server
    import auth_test
    from playwright.sync_api import sync_playwright
    server=make_server(0,demo=True);threading.Thread(target=server.serve_forever,daemon=True).start()
    rows=[]
    try:
        with sync_playwright() as p:
            chrome=os.environ.get('CHROME_BIN') or (r'C:\Program Files\Google\Chrome\Application\chrome.exe' if sys.platform=='win32' else None)
            browser=p.chromium.launch(headless=True,**({'executable_path':chrome} if chrome else {}))
            for path in ('tests/','tests/copilot.html','tests/team.html?pack=team','tests/plans.html?pack=team','tests/fill.html?pack=team', 'tests/skill.html?pack=team'):
                context=browser.new_context();page=context.new_page()
                page.goto(f'http://127.0.0.1:{server.server_address[1]}/{path}')
                page.wait_for_function("() => { const out = document.querySelector('#out'); return out && out.textContent.trim() !== 'running'; }",timeout=30000)
                result=json.loads(page.locator('#out').inner_text())
                if not isinstance(result,list) or not result:raise RuntimeError(f'검사 결과 없음: {path}')
                rows.extend(result);context.close()
            browser.close()
    finally:server.shutdown();server.server_close()
    rows.extend(auth_test.rows())
    failed=[row for row in rows if not row['ok']]
    for row in failed:print(json.dumps(row,ensure_ascii=False))
    print(f'{len(rows)-len(failed)}/{len(rows)} 통과')
    return int(bool(failed) or len(rows)<122)


if __name__=='__main__':raise SystemExit(main())
