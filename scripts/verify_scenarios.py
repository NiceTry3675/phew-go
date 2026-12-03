"""제출 호출 목록을 같은 쿠키 세션으로 순서대로 실행한다. AI 단계는 한 번 과금된다.

python scripts/verify_scenarios.py https://hack2026-team12.pre-skala.com
로컬에 DB나 모델을 연결하지 않은 검사만: --skip-db --skip-ai
"""
import argparse
import json
from pathlib import Path

import httpx
import yaml


def verify(client, cases, skip_db=False, skip_ai=False):
    rows=[]
    for case in cases:
        path=case['path']
        if (skip_db and path=='/db') or (skip_ai and path in {'/api/answer', '/api/chat', '/api/cards/extract', '/api/questions/predict', '/api/conditions/parse', '/api/skills/draft'}):
            rows.append({'name':case['name'],'skipped':True});continue
        response=client.request(case['method'],path,headers=case.get('headers'),json=case.get('body'))
        ok=response.status_code==case['expect_status']
        for value in case.get('expect_json_keys',[]):
            try:ok=ok and value in response.json()
            except ValueError:ok=False
        contains=case.get('expect_contains',[])
        for value in [contains] if isinstance(contains,str) else contains:
            ok=ok and value in response.text
        rows.append({'name':case['name'],'status':response.status_code,'passed':bool(ok)})
    return rows


def main():
    parser=argparse.ArgumentParser();parser.add_argument('base_url');parser.add_argument('--skip-db',action='store_true');parser.add_argument('--skip-ai',action='store_true');args=parser.parse_args()
    cases=yaml.safe_load((Path(__file__).resolve().parents[1]/'hackathon/scenarios.yaml').read_text(encoding='utf-8'))['scenarios']
    with httpx.Client(base_url=args.base_url.rstrip('/'),timeout=75) as client:
        rows=verify(client,cases,args.skip_db,args.skip_ai)
    print(json.dumps(rows,ensure_ascii=False,indent=2))
    return int(any(not row.get('passed') for row in rows if not row.get('skipped')))


if __name__=='__main__':raise SystemExit(main())
