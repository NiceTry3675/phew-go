"""실제 브라우저 검색 모듈과 실제 목업 API를 측정한다. 외부 AI를 부르지 않는다.

python scripts/evaluate_quality.py --output evaluation/results.json
pip install playwright; playwright install chromium
Windows Chrome이 있으면 자동으로 사용한다. CHROME_BIN으로 지정할 수도 있다.
"""
import argparse, hashlib, json, math, os, subprocess, sys, threading
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
SCRIPT=r'''async gold => {
 const k=await import('/src/knowledge.js'),s=await import('/src/store.js'),d=await import('/src/data.js'),m=await import('/src/views/cards.js');
 const cards=m.allCards().map(c=>c.raw),index=k.buildIndex(cards);
 const relevant=(doc,g)=>[].concat(g.card||[]).includes(doc.card)&&[].concat(g.field||[]).includes(doc.field);
 const methods={};
 for (const mode of ['bm25','ngram','hybrid','ontology-no-relations','ontology']) {
   methods[mode]=gold.map(g=>{const hits=k.search(index,g.q,10,mode),labels=index.docs.filter(x=>relevant(x,g)).map(x=>x.id),rank=hits.findIndex(x=>labels.includes(x.id));
     const answer=k.ask(g.q,{cards,rules:s.live().rules,mode,index});
     return {q:g.q,expected:g.route,relevant:labels,hits:hits.map(x=>x.id),rank:rank<0?null:rank+1,route:answer.route,route_correct:answer.route===g.route,citation_correct:g.route==='answer'&&relevant(answer.cites?.[0]||{},g)};});
 }
 const g=k.buildGraph(cards), seen=new Set();let components=0;
 for(const node of g.adj.keys()){if(seen.has(node))continue;components++;const todo=[node];seen.add(node);while(todo.length){for(const next of (g.adj.get(todo.pop())||new Map()).keys())if(!seen.has(next)){seen.add(next);todo.push(next)}}}
 const refs=cards.flatMap(c=>['due','next','done','approver','rule'].flatMap(f=>c[f]?.src||[]));
 const orphanProjects=cards.filter(c=>!d.projects.some(p=>p.id===c.project)).map(c=>c.id);
 return {pack:d.PACK,cards:cards.length,index_documents:index.docs.length,typed_ontology:{nodes:index.ontology.nodes.length,edges:index.ontology.edges.length,relations:[...new Set(index.ontology.edges.map(e=>e.type))]},methods,graph:{nodes:g.nodes,edges:g.edges,components,source_references:refs.length,missing_sources:[...new Set(refs.filter(id=>!d.messages[id]))],orphan_project_cards:orphanProjects}};
}'''

def metrics(rows,k=3):
    answer=[r for r in rows if r['expected']=='answer'];n=len(answer)
    if any(not r['relevant'] for r in answer):raise ValueError('평가 정답이 현재 색인에 없습니다. 정답표를 검토하세요.')
    mean=lambda values:sum(values)/max(1,len(values))
    hit=sum(r['rank'] is not None and r['rank']<=k for r in answer)
    dcg=lambda flags:sum(v/math.log2(i+2) for i,v in enumerate(flags))
    return {'answerable':n,'hit_at_3':hit/max(n,1),'recall_at_3':mean([len(set(r['hits'][:k])&set(r['relevant']))/len(r['relevant']) for r in answer]),
            'mrr_at_10':mean([1/r['rank'] if r['rank'] else 0 for r in answer]),
            'ndcg_at_3':mean([dcg([int(h in r['relevant']) for h in r['hits'][:k]])/dcg([1]*min(k,len(r['relevant']))) for r in answer]),
            'route_accuracy':mean([int(r['route_correct']) for r in rows]),
            'wrong_automatic_answers':sum(r['route']=='answer' and (r['expected']!='answer' or not r['citation_correct']) for r in rows),
            'hit_at_3_wilson_95':wilson(hit,n)}

def wilson(x,n):
    z=1.96;p=x/n if n else 0;den=1+z*z/max(1,n)
    mid=(p+z*z/(2*max(1,n)))/den;half=z*math.sqrt(p*(1-p)/max(1,n)+z*z/(4*max(1,n)**2))/den
    return [max(0,mid-half),min(1,mid+half)]

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--output',required=True);args=ap.parse_args()
    os.environ['OPENAI_API_KEY']='';os.environ['PHEW_KEY_FILE']=''
    sys.path.insert(0,str(ROOT/'cockpit'));from serve import make_server
    from playwright.sync_api import sync_playwright
    server=make_server(0,demo=True);threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            chrome=os.environ.get('CHROME_BIN') or (r'C:\Program Files\Google\Chrome\Application\chrome.exe' if sys.platform=='win32' else None)
            browser=pw.chromium.launch(headless=True,**({'executable_path':chrome} if chrome else {}));page=browser.new_page()
            page.goto(f'http://127.0.0.1:{server.server_address[1]}/?persona=sunghun&step=answered&view=cards&pack=team');page.locator('main h1').wait_for()
            qfile=ROOT/'evaluation/team_queries.json';raw=qfile.read_bytes();gold=json.loads(raw)['cases']
            result=page.evaluate(SCRIPT,gold)
            result['metrics']={mode:metrics(rows) for mode,rows in result['methods'].items()}
            # 기존 소형 시나리오 평가셋은 새 팀 시나리오와 따로 보고한다.
            page.goto(f'http://127.0.0.1:{server.server_address[1]}/?persona=jiwoo&step=answered&view=cards&pack=story');page.locator('main h1').wait_for()
            old=page.evaluate("async()=>{const e=await import('/src/evalset.js');return e.heldout;}")
            legacy=page.evaluate(SCRIPT,old);legacy['metrics']={m:metrics(rows) for m,rows in legacy['methods'].items()}
            result['legacy_story']=legacy;browser.close()
    finally:server.shutdown();server.server_close()
    sys.path.insert(0,str(ROOT/'app'))
    from fastapi.testclient import TestClient
    from main import app
    aliases=[('P17','DOC-PU02'),('R/A','DOC-PU03'),('최종2','DOC-AU02'),('dev-c','FILE-RESOURCE'),('15/20','FILE-EVAL'),('149,600','DOC-BR03'),('ACL','DOC-AU03')]
    with TestClient(app) as client:
        result['office_catalog']=client.get('/api/office/v1/catalog').json()['data']
        result['office_alias_checks']=[{'query':q,'expected':want,'rank':next((i+1 for i,r in enumerate(client.get('/api/office/v1/search',params={'q':q,'limit':100}).json()['data']) if r['id']==want),None)} for q,want in aliases]
    result.update(commit=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip(),working_tree_changes=bool(subprocess.check_output(['git','status','--porcelain'],cwd=ROOT,text=True)),queries_sha256=hashlib.sha256(raw).hexdigest(),knowledge_sha256=hashlib.sha256((ROOT/'cockpit/src/knowledge.js').read_bytes()).hexdigest(),team_data_sha256=hashlib.sha256((ROOT/'cockpit/src/data.team.js').read_bytes()).hexdigest(),limitations=['합성 회귀 평가이며 독립 실사용 평가가 아님','LLM 생성 품질을 측정하지 않음','그래프 지표는 구조 검사이며 GraphRAG 우수성 지표가 아님'])
    out=Path(args.output);out.parent.mkdir(parents=True,exist_ok=True);out.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps({'metrics':result['metrics'],'graph':result['graph'],'office':result['office_catalog']},ensure_ascii=False,indent=2))

if __name__=='__main__':main()
