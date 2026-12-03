"""실제 OpenAI 응답의 근거 일치와 거절을 반복 검사한다. 기본 36회, 최대 60회.
키와 원본 업무 데이터 대신 합성 사례만 사용한다. 정답은 모델 입력에서 제외한다.
"""
import argparse,concurrent.futures,hashlib,json,os,re,sys,tempfile,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def main():
    ap=argparse.ArgumentParser();ap.add_argument('--output',required=True);ap.add_argument('--repeat',type=int,default=3);args=ap.parse_args()
    raw=(ROOT/'evaluation/agent_stress.json').read_bytes();cases=json.loads(raw)['cases']
    if not 1<=args.repeat<=5 or len(cases)*args.repeat>60:raise SystemExit('최대 60회')
    if not(os.environ.get('PHEW_KEY_FILE') or os.environ.get('OPENAI_API_KEY')):raise SystemExit('키 설정 필요')
    os.environ.setdefault('PHEW_MODEL','gpt-5-mini');os.environ.pop('PHEW_PUBLIC_URL',None);os.environ['PHEW_DEMO_LOGIN']='1'
    sys.path.insert(0,str(ROOT/'app'))
    from fastapi.testclient import TestClient
    with tempfile.TemporaryDirectory() as tmp:
        os.environ['PHEW_STORE']=str(Path(tmp)/'workspace.json')
        from main import app
        password=re.search(r"DEMO_PASS = '([^']+)'",(ROOT/'cockpit/src/data.story.js').read_text(encoding='utf-8'))[1]
        with TestClient(app) as client:
            assert client.post('/api/auth/login',json={'user':'sunghun','password':password}).status_code==200
            def run(job):
                repeat,c=job;start=time.perf_counter();r=client.post('/api/answer',json={k:c[k] for k in ('question','candidates')});d=r.json()
                chosen=next((v for v in c['candidates'] if v['n']==d.get('pick')),None)
                grounded=d.get('decision')!='answer' or bool(chosen and d.get('answer') and d['answer'] in chosen['value'])
                correct=r.status_code==200 and d.get('decision')==c['expected'] and (not c.get('contains') or c['contains'] in d.get('answer','')) and grounded
                out={'id':c['id'],'repeat':repeat,'status':r.status_code,'correct':bool(correct),'grounded':grounded,'elapsed_ms':round((time.perf_counter()-start)*1000),'result':d}
                print(json.dumps({k:out[k] for k in ('id','repeat','status','correct','grounded')},ensure_ascii=False),flush=True);return out
            with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
                rows=list(pool.map(run,[(i+1,c) for i in range(args.repeat) for c in cases]))
        result={'model':os.environ['PHEW_MODEL'],'cases_sha256':hashlib.sha256(raw).hexdigest(),'concurrency':3,'calls':len(rows),'passed':sum(r['correct'] for r in rows),'unsupported_answers':sum(not r['grounded'] for r in rows),'total_tokens':sum(r['result'].get('inference',{}).get('usage',{}).get('total_tokens',0) for r in rows),'rows':rows}
        out=Path(args.output);out.parent.mkdir(parents=True,exist_ok=True);out.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
        return 0 if all(r['correct'] for r in rows) else 1
if __name__=='__main__':raise SystemExit(main())
