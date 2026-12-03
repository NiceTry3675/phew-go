"""명시적으로 실행할 때만 과금 API 다섯 경로를 검사한다. 키는 환경변수나 저장소 밖 파일에서 읽는다.

PHEW_KEY_FILE=/outside/repo/key.txt PHEW_MODEL=gpt-5-mini python scripts/verify_live_ai.py --output /outside/repo/live-ai.json
실패해도 재시도하지 않는다. 로그에는 키나 인증 헤더를 쓰지 않는다.
"""
import argparse
import json
import os
import re
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', required=True)
    parser.add_argument('--only', choices=['extract', 'answer', 'predict', 'parse', 'draft'])
    args = parser.parse_args()
    if not (os.environ.get('PHEW_KEY_FILE') or os.environ.get('OPENAI_API_KEY')):
        raise SystemExit('PHEW_KEY_FILE 또는 OPENAI_API_KEY가 필요합니다. 키 값은 출력하지 않습니다.')
    os.environ.setdefault('PHEW_MODEL', 'gpt-5-mini')
    os.environ.pop('PHEW_PUBLIC_URL', None)
    os.environ['PHEW_DEMO_LOGIN'] = '1'
    sys.path.insert(0, str(ROOT / 'app'))
    with tempfile.TemporaryDirectory() as tmp:
        os.environ['PHEW_STORE'] = str(Path(tmp) / 'workspace.json')
        from fastapi.testclient import TestClient
        from main import app
        password = re.search(r"DEMO_PASS = '([^']+)'", (ROOT/'cockpit/src/data.story.js').read_text(encoding='utf-8'))[1]
        checks = [
            ('/api/cards/extract', {'text':'스칼라 고객포털 접근성 점검은 2026년 12월 8일까지 유하람이 맡습니다. 키보드로 모든 메뉴를 열 수 있는지 확인하고 결과를 박성훈 PM에게 보고합니다.', 'today':'2026-11-28', 'projects':[{'id':'portal','name':'고객포털','aliases':['포털']}], 'people':[{'id':'haram','name':'유하람'},{'id':'sunghun','name':'박성훈'}]}, lambda d: bool(d.get('title')) and d.get('due')=='2026-12-08' and d.get('project')=='portal'),
            ('/api/answer', {'question':'고객포털 접근성 점검 마감은 언제인가요?', 'candidates':[{'n':1,'card':'고객포털 접근성 점검','field':'마감','value':'2026년 12월 8일까지 점검하고 박성훈 PM에게 보고합니다.'}]}, lambda d:d.get('decision')=='answer' and d.get('pick')==1),
            ('/api/questions/predict', {'receiver':'유하람','cards':[{'id':'qa1','title':'고객포털 접근성 점검','known':{'next':'키보드 메뉴 점검','due':'2026-12-08'},'missing':[],'summary':'접근성 오류가 남으면 PM이 출시 여부를 결정한다.'}],'max':1}, lambda d:isinstance(d.get('questions'),list)),
            ('/api/conditions/parse', {'text':'유하람의 가용 시간을 6시간 줄여 주세요.','today':'2026-11-28','people':[{'id':'haram','name':'유하람'}],'cards':[]}, lambda d:d.get('type')=='capacity' and d.get('person')=='haram'),
            ('/api/skills/draft', {'name':'주간 상태 확인','steps':['업무 포털에서 미완료 요청을 읽는다.','상태가 다른 요청을 찾아 PM에게 확인할 목록을 작성한다.']}, lambda d:len(d.get('steps',[]))==2),
        ]
        rows=[]
        with TestClient(app) as client:
            assert client.post('/api/auth/login',json={'user':'sunghun','password':password}).status_code==200
            for path, body, check in checks:
                if args.only and path.rsplit('/', 1)[-1] != args.only:
                    continue
                response=client.post(path,json=body);data=response.json()
                ok=response.status_code==200 and bool(data.get('inference',{}).get('request_id')) and check(data)
                rows.append({'path':path,'status':response.status_code,'ok':ok,'input':body,'result':data})
                print(json.dumps({'path':path,'status':response.status_code,'ok':ok,'ms':data.get('ms'),'error':data.get('error')},ensure_ascii=False),flush=True)
        result={'model':os.environ['PHEW_MODEL'],'kind':'live API smoke, not a quality benchmark','calls':len(rows),'passed':sum(x['ok'] for x in rows),'total_tokens':sum(x['result'].get('inference',{}).get('usage',{}).get('total_tokens',0) for x in rows),'rows':rows}
        out=Path(args.output);out.parent.mkdir(parents=True,exist_ok=True);out.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
        return 0 if all(x['ok'] for x in rows) else 1


if __name__=='__main__':
    raise SystemExit(main())
