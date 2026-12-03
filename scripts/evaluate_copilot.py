"""기존 팀 평가기를 실제 브라우저에서 실행한다. API 과금 없이 2,000회 연속 호출 포함."""
import argparse,hashlib,json,os,sys,threading
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]


def main():
    ap=argparse.ArgumentParser();ap.add_argument('--output',required=True);args=ap.parse_args()
    os.environ['OPENAI_API_KEY']='';os.environ['PHEW_KEY_FILE']=''
    sys.path.insert(0,str(ROOT/'cockpit'));from serve import make_server
    from playwright.sync_api import sync_playwright
    server=make_server(0,demo=True);threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as p:
            chrome=os.environ.get('CHROME_BIN') or (r'C:\Program Files\Google\Chrome\Application\chrome.exe' if sys.platform=='win32' else None)
            browser=p.chromium.launch(headless=True,**({'executable_path':chrome} if chrome else {}));page=browser.new_page()
            page.goto(f'http://127.0.0.1:{server.server_address[1]}/tests/eval/ask.html?pack=story',timeout=120000)
            page.wait_for_function("document.title==='평가 끝'",timeout=120000)
            result=json.loads(page.locator('#out').inner_text());browser.close()
        result['copilot_sha256']=hashlib.sha256((ROOT/'cockpit/src/copilot.js').read_bytes()).hexdigest()
        # 공격 입력의 단독 surrogate도 JSON 이스케이프로 보존한다.
        out=Path(args.output);out.parent.mkdir(parents=True,exist_ok=True);out.write_text(json.dumps(result,ensure_ascii=True,indent=2),encoding='utf-8')
        print(json.dumps({k:result[k] for k in ('stressReply','scale')},ensure_ascii=False,indent=2))
        print(json.dumps({k:{field:result[k].get(field) for field in ('n','fact','strictFact','errors','control')} for k in ('abstain','abstainBlind')},ensure_ascii=False))
    finally:server.shutdown();server.server_close()


if __name__=='__main__':main()
