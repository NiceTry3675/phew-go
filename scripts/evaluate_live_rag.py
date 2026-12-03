"""실제 업무 카드 검색 → 배포 FastAPI → OpenAI → 근거 선택을 반복 측정한다.

PHEW_KEY_FILE은 저장소 밖 파일. 기본 6질문 x 3회, 최대 30회만 호출한다.
모델에 정답 ID나 기대 판정을 전달하지 않는다. 전체 응답은 합성 업무 데이터만 포함한다.
"""
import argparse,json,os,re,sys,tempfile,threading,time,hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--output',required=True);ap.add_argument('--repeat',type=int,default=3);args=ap.parse_args()
    data=(ROOT/'evaluation/rag_queries.json').read_bytes();gold=json.loads(data)['cases']
    if not 1<=args.repeat<=5 or len(gold)*args.repeat>30:raise SystemExit('최대 30회')
    if not(os.environ.get('PHEW_KEY_FILE') or os.environ.get('OPENAI_API_KEY')):raise SystemExit('키 설정 필요')
    os.environ.setdefault('PHEW_MODEL','gpt-5-mini');os.environ.pop('PHEW_PUBLIC_URL',None);os.environ['PHEW_DEMO_LOGIN']='1'
    sys.path.insert(0,str(ROOT/'cockpit'));from serve import make_server
    from playwright.sync_api import sync_playwright
    server=make_server(0,demo=True);threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as p:
            chrome=os.environ.get('CHROME_BIN') or (r'C:\Program Files\Google\Chrome\Application\chrome.exe' if sys.platform=='win32' else None)
            b=p.chromium.launch(headless=True,**({'executable_path':chrome} if chrome else {}));page=b.new_page()
            # 목업 화면은 AI를 자동 호출하지 않는 업무 카드 페이지로 제한한다.
            page.goto(f'http://127.0.0.1:{server.server_address[1]}/?pack=team&persona=sunghun&step=answered&view=cards');page.locator('main h1').wait_for()
            contexts=page.evaluate('''async qs=>{const m=await import('/src/views/cards.js'),k=await import('/src/knowledge.js');const cards=m.allCards().map(x=>x.raw),idx=k.buildIndex(cards);return qs.map(q=>k.search(idx,q,8).map((h,i)=>({n:i+1,id:h.id,cardId:h.card,fieldId:h.field,card:cards.find(c=>c.id===h.card).title,field:h.label,value:h.value})));}''',[g['q'] for g in gold]);b.close()
    finally:server.shutdown();server.server_close()
    sys.path.insert(0,str(ROOT/'app'));from fastapi.testclient import TestClient
    with tempfile.TemporaryDirectory() as tmp:
        os.environ['PHEW_STORE']=str(Path(tmp)/'workspace.json')
        from main import app
        password=re.search(r"DEMO_PASS = '([^']+)'",(ROOT/'cockpit/src/data.story.js').read_text(encoding='utf-8'))[1]
        rows=[]
        with TestClient(app) as client:
            assert client.post('/api/auth/login',json={'user':'sunghun','password':password}).status_code==200
            for repeat in range(args.repeat):
                for i,(g,context) in enumerate(zip(gold,contexts)):
                    candidates=[{k:x[k] for k in ('n','card','field','value')} for x in context]
                    start=time.perf_counter();r=client.post('/api/answer',json={'question':g['q'],'candidates':candidates});out=r.json()
                    pick=next((x for x in context if x['n']==out.get('pick')),None)
                    correct=r.status_code==200 and out.get('decision')==g['decision']
                    if g['decision']=='answer':correct=correct and bool(pick) and pick['cardId']==g['card'] and pick['fieldId'] in ([g['field']] if isinstance(g['field'],str) else g['field'])
                    rows.append({'case':i+1,'repeat':repeat+1,'question':g['q'],'expected':g['decision'],'correct':bool(correct),'status':r.status_code,'elapsed_ms':round((time.perf_counter()-start)*1000),'selected_evidence':pick,'retrieved':context,'result':out})
                    print(json.dumps({'case':i+1,'repeat':repeat+1,'status':r.status_code,'correct':bool(correct),'decision':out.get('decision')},ensure_ascii=False),flush=True)
        result={'model':os.environ['PHEW_MODEL'],'queries_sha256':hashlib.sha256(data).hexdigest(),'calls':len(rows),'passed':sum(r['correct'] for r in rows),'tokens':sum(r['result'].get('inference',{}).get('usage',{}).get('total_tokens',0) for r in rows),'rows':rows}
        out=Path(args.output);out.parent.mkdir(parents=True,exist_ok=True);out.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
        return 0 if all(r['correct'] for r in rows) else 1
if __name__=='__main__':raise SystemExit(main())
