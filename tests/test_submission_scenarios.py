import importlib.util
from pathlib import Path

import yaml
from fastapi.testclient import TestClient
from test_cockpit import site

ROOT=Path(__file__).resolve().parents[1]


def test_submission_sequence_keeps_login_cookie_and_invokes_model(site,monkeypatch):
    spec=importlib.util.spec_from_file_location('submission_runner',ROOT/'scripts/verify_scenarios.py')
    runner=importlib.util.module_from_spec(spec);spec.loader.exec_module(runner)
    ai=site[1]['ai'];called=[]
    def model(*args,**kwargs):
        called.append(True)
        if args[2]=='work_chat':
            return {'status':'answer','answer':'담당은 유하람이며 마감은 2026년 12월 8일입니다.', 'citations':[{'id':'portal-qa','quote':'고객포털 검수 담당은 유하람이며 마감은 2026년 12월 8일입니다.'}]}
        return {'decision':'answer','pick':1,'quote_index':1}
    monkeypatch.setattr(ai,'call',model)
    # 실제 과금 없이 호출 경로를 검증한다. 실 API 증거는 evaluation/live-api.json에 있다.
    monkeypatch.setattr(ai.CALL_META,'value',None,raising=False)
    cases=yaml.safe_load((ROOT/'hackathon/scenarios.yaml').read_text(encoding='utf-8'))['scenarios']
    for case in cases:
        if 'inference' in case.get('expect_json_keys',[]):case['expect_json_keys'].remove('inference')
    rows=runner.verify(TestClient(site[0]),cases,skip_db=True)
    assert called==[True,True]
    assert all(row.get('passed') for row in rows if not row.get('skipped')),rows
    rows=runner.verify(TestClient(site[0]),cases,skip_db=True,skip_ai=True)
    assert called==[True,True]  # 비용 없는 컨테이너 검사는 새 챗봇도 호출하지 않는다.
    assert sum(bool(row.get('skipped')) for row in rows)==3
    assert all(row.get('passed') for row in rows if not row.get('skipped')),rows
