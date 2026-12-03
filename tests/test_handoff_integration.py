from copy import deepcopy
from test_cockpit import site, signed_in, RUN
from fastapi.testclient import TestClient


def test_receiver_response_pm_approval_and_stale_write(site):
    app, _ = site
    pm, receiver, owner = [signed_in(app, u) for u in ('sunghun', 'haram', 'taeoh')]
    data = {'abs': {'ab-taeoh': {'cards': [], 'handoff': {'a2': {'to':'haram','state':'requested'}}, 'confirmed': {'routes': {'a2':'haram'}}}}}
    assert pm.put('/api/workspace', json={'rev':0,'data':data}).status_code == 200
    accepted = deepcopy(data);accepted['abs']['ab-taeoh']['handoff']['a2']['state']='accepted'
    for client in (owner, pm):
        assert client.put('/api/workspace', json={'rev':1,'data':accepted}).status_code == 403
    assert receiver.put('/api/workspace', json={'rev':1,'data':accepted}).status_code == 200
    tampered = deepcopy(accepted);tampered['abs']['ab-taeoh']['confirmed']['routes']['a2']='sunghun'
    assert receiver.put('/api/workspace', json={'rev':2,'data':tampered}).status_code == 403
    approved=deepcopy(accepted);approved['abs']['ab-taeoh']['handoff']['a2']['state']='approved'
    assert receiver.put('/api/workspace', json={'rev':2,'data':approved}).status_code == 403
    assert pm.put('/api/workspace', json={'rev':2,'data':approved}).status_code == 200
    assert owner.put('/api/workspace', json={'rev':1,'data':data}).status_code == 409
    assert receiver.get('/api/workspace').json()['data']==approved


def test_agent_record_duplicate_and_pm_decision_persist(site):
    app, parts=site
    agent=TestClient(app);body={**RUN,'run_id':'fixture-run-001','owner':'taeoh'}
    for _ in range(2):
        assert agent.post('/api/agent/runs',json=body).json()=={'id':1,'kind':'handoff'}
    pm, receiver, owner=[signed_in(app,u) for u in ('sunghun','haram','taeoh')]
    assert len(pm.get('/api/agent/runs').json()['runs'])==1
    assert receiver.get('/api/agent/runs').json()['runs']==[]
    assert len(owner.get('/api/agent/runs').json()['runs'])==1
    path='/api/agent/runs/1/review';review={'version':0,'decision':'manual'}
    assert receiver.post(path,json=review).status_code==403
    assert pm.post(path,json=review).status_code==200
    assert pm.post(path,json=review).status_code==409
    from server.runs import Runs
    saved=Runs(parts['runs'].path).list()[1]['runs'][0]
    assert saved['kind']=='handoff'  # 판단 기록은 외부 실행 성공으로 바꾸지 않는다.
    assert saved['review']['decision']=='manual' and saved['review']['by']=='sunghun'
