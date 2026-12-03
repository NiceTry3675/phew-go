from pathlib import Path
from datetime import datetime
from email import policy
from email.parser import BytesParser
import hashlib
import json
import re
import shutil
import pytest
from fastapi.testclient import TestClient
from office_demo.standalone import app
from office_demo.provider import FIXTURES, COLLECTIONS, FixtureProvider, AssetIntegrityError

client = TestClient(app)

def test_fixture_graph_and_chronology():
    d = FixtureProvider().snapshot()
    ids = {k:{r['id'] for r in d[k]} for k in COLLECTIONS.values()}
    for k in ids: assert len(ids[k]) == len(d[k]), k
    people = {p['id']:p for p in d['people']}
    docs = ids['documents']; files = ids['local_files']; tasks = ids['tasks']
    baseline = datetime.fromisoformat(d['meta']['baseline_at'])
    for p in d['people']:
        seen=set(); cursor=p
        while cursor.get('reports_to_id'):
            assert cursor['id'] not in seen
            seen.add(cursor['id']); cursor=people[cursor['reports_to_id']]
        assert p['email'].endswith('.example')
    assert people['haneul']['reports_to_id']=='sunghun'
    for task in d['tasks']:
        assert task['owner_id'] in people and task['reviewer_id'] in people
        assert set(task['dependency_ids']) <= tasks and set(task['document_ids']) <= docs
    channels={c['id']:c for c in d['slack_channels']}
    messages={m['id']:m for m in d['slack_messages']}
    mails={m['id']:m for m in d['emails']}
    for m in d['emails']:
        assert {m['sender_id'],*m['to_ids'],*m['cc_ids']} <= people.keys()
        assert set(m['document_ids']) <= docs and set(m['local_file_ids']) <= files
        assert datetime.fromisoformat(m['sent_at']) <= baseline
        if m['in_reply_to']:
            parent=mails[m['in_reply_to']]
            assert parent['thread_id']==m['thread_id'] and parent['sent_at'] <= m['sent_at']
    for m in messages.values():
        assert m['sender_id'] in channels[m['channel_id']]['member_ids']
        assert datetime.fromisoformat(m['at']) <= baseline
        assert set(m['document_ids']) <= docs
        if m['thread_root_id']:
            root=messages[m['thread_root_id']]
            assert root['channel_id']==m['channel_id'] and root['at'] <= m['at']
    for key in ['emails','slack_messages','documents','local_files','tasks','projects']:
        for r in d[key]:
            assert set(r['retrieval']['keyword_ids']) <= ids['keywords']
            assert set(r['retrieval']['task_ids']) <= tasks
    corpus=json.dumps(d,ensure_ascii=False)
    assert not re.search(r'휴가|인수인계|부재|[\u00b7\u318d\u2022\u2027\u30fb]',corpus)
    assert len(d['emails'])==241 and len(d['slack_messages'])==347
    task_rows={t['id']:t for t in d['tasks']}
    req_ids=[r['id'] for r in d['customer_requests']]
    assert req_ids==[f'REQ-2611-{i:03d}' for i in range(1,len(req_ids)+1)]
    assert [r['received_at'] for r in d['customer_requests']]==sorted(r['received_at'] for r in d['customer_requests'])
    for r in d['customer_requests']:
        assert r['requester_id'] in people and r['handler_id'] in people
        assert r['project_id'] in ids['projects'] and r['source_email_id'] in mails
        assert all(task_rows[t]['project_id']==r['project_id'] for t in r['task_ids'])
        assert r['channel'] in {'메일','메신저','전화','회의'}
        assert r['category'] in {'진행 확인','자료 요청','일정 변경','범위 변경','결함 신고'}
        assert r['handling'] in {'사실 확인 답변','PM 판단 필요'}
        assert r['status'] in {'접수','확인 완료','PM 검토 중','종결'}
        if r['category'] in {'일정 변경','범위 변경'}: assert r['handling']=='PM 판단 필요'
        assert r['received_at']==mails[r['source_email_id']]['sent_at']
        assert datetime.fromisoformat(r['received_at']) <= baseline
        assert len(r['title'])<=40 and r['synthetic'] is True
    assert 'W241' not in {r['source_email_id'] for r in d['customer_requests']}
    for a in d['attendance']:
        assert a['person_id'] in people and a['kind'] in {'연차','교육','외근'}
        assert a['start_date'] <= a['end_date'] and a['synthetic'] is True
        assert datetime.fromisoformat(a['registered_at']) <= baseline
    assert len(d['attendance'])==53

def test_every_registered_asset_and_eml():
    provider=FixtureProvider();d=provider.snapshot()
    for f in d['local_files']:
        path,name=provider.asset('files',f['id'])
        assert path.stat().st_size==f['size_bytes'] and name==f['name']
    for e in d['emails']:
        path,_=provider.asset('emails',e['id'])
        parsed=BytesParser(policy=policy.default).parsebytes(path.read_bytes())
        assert str(parsed['Subject'])==e['subject']
        assert parsed['Message-ID']==e['message_id']
        assert e['body'].replace('\r\n','\n') in parsed.get_body(preferencelist=('plain',)).get_content().replace('\r\n','\n')

def test_bootstrap_catalog_and_no_static_snapshot():
    r=client.get('/api/office/v1/bootstrap');assert r.status_code==200
    assert r.json()['meta']['synthetic'] and r.json()['meta']['source']=='fixture'
    cat=client.get('/api/office/v1/catalog').json()['data']
    assert cat['emails']==241 and cat['customer-requests']==16 and cat['attendance']==53
    r=client.get('/api/office/v1/entities/customer-requests',params={'project_id':'atlas'}).json()
    assert r['data'] and all(x['project_id']=='atlas' for x in r['data'])
    r=client.get('/api/office/v1/entities/attendance',params={'person_id':'seohyun'}).json()
    assert r['data'] and all(x['person_id']=='seohyun' for x in r['data'])
    for page in ['index','gmail','slack','files','portal']:
        r=client.get(f'/office-demo/{page}.html');assert r.status_code==200
        assert 'api-boot.js' in r.text and 'viewer-data.js' not in r.text
    assert client.get('/office-demo/fixtures/dataset.json').status_code==404
    assert client.get('/office-demo/data/dataset.json').status_code==404

def test_pagination_and_filters():
    first=client.get('/api/office/v1/entities/emails',params={'project_id':'atlas','limit':3}).json()
    second=client.get('/api/office/v1/entities/emails',params={'project_id':'atlas','limit':3,'offset':3}).json()
    assert len(first['data'])==3 and first['meta']['next_offset']==3
    assert not {m['id'] for m in first['data']} & {m['id'] for m in second['data']}
    assert all('atlas' in m['project_ids'] for m in first['data'])
    r=client.get('/api/office/v1/entities/slack-messages',params={'thread_id':'SL-D15-1'}).json()
    assert len(r['data'])==4 and all(m['channel_id']=='project-pulse' for m in r['data'])
    r=client.get('/api/office/v1/entities/tasks',params={'person_id':'seohyun','limit':100}).json()
    assert {'atlas','orbit','studio'} <= {m['project_id'] for m in r['data']}

@pytest.mark.parametrize('query,keyword,expected',[
    ('P17','idempotency','DOC-PU02'),('R/A','retry-after','DOC-PU03'),
    ('최종2','document-version','DOC-AU02'),('dev-c','resource-owner','FILE-RESOURCE'),
    ('15/20','search-evaluation','FILE-EVAL'),('149,600','purchase-amount','DOC-BR03'),
    ('ACL','document-acl','DOC-AU03')])
def test_alias_search_returns_source_evidence(query,keyword,expected):
    r=client.get('/api/office/v1/search',params={'q':query,'limit':100})
    assert r.status_code==200
    p=r.json();assert keyword in p['meta']['expanded_keyword_ids']
    assert expected in {h['id'] for h in p['data']}
    assert {'emails','slack-messages'} <= {h['source'] for h in p['data']}
    assert all(h['matched_fields'] or h['matched_keyword_ids'] for h in p['data'])

@pytest.mark.parametrize('path',[
    '/entities/emails?limit=201','/entities/emails?offset=-1',
    '/entities/emails?limti=2','/entities/emails?limit=2&limit=3',
    '/entities/people?channel_id=company','/entities/files?department_id=D03',
    '/search?q=','/search?q=%20%20','/search?q=Atlas&source=unknown'])
def test_invalid_input_is_rejected(path):
    assert client.get('/api/office/v1'+path).status_code==422

def test_scenarios_do_not_rewrite_history_or_mutate_base():
    base=client.get('/api/office/v1/bootstrap').json()['data']
    variant=client.get('/api/office/v1/bootstrap?scenario=atlas-qa-delay').json()['data']
    assert variant['meta']['hypothetical']
    assert next(p for p in variant['projects'] if p['id']=='atlas')['target_date']=='2026-12-07'
    assert variant['emails']==base['emails'] and variant['documents']==base['documents']
    assert client.get('/api/office/v1/bootstrap').json()['data']==base
    assert client.get('/api/office/v1/bootstrap?scenario=absent').status_code==404
    result=client.get('/api/office/v1/search',params={'q':'재시험','source':'tasks','scenario':'atlas-qa-delay'}).json()
    assert result['data']
    assert client.get(result['data'][0]['record_url']).json()['meta']['hypothetical']

def test_unconfigured_provider_never_falls_back(monkeypatch):
    monkeypatch.setenv('OFFICE_DATA_PROVIDER','live')
    for path in ['/bootstrap','/search?q=Atlas','/files/FILE-AT01/content']:
        r=client.get('/api/office/v1'+path)
        assert r.status_code==503 and r.json()['detail']['code']=='PROVIDER_NOT_CONFIGURED'

def test_download_ids_and_write_boundary():
    r=client.get('/api/office/v1/files/FILE-AT01/content')
    assert r.status_code==200 and 'attachment;' in r.headers['content-disposition']
    assert r.headers['x-content-type-options']=='nosniff'
    assert client.get('/api/office/v1/files/not-a-file/content').status_code==404
    assert client.get('/api/office/v1/files/..%2F..%2FREADME.md/content').status_code==404
    assert client.post('/api/office/v1/entities/emails',json={}).status_code==405
    assert client.get('/api/office/v1/entities/not-a-resource').status_code==404
    assert client.get('/api/office/v1/entities/emails/not-a-record').status_code==404

def test_manifest_escape_and_checksum_fail_closed(tmp_path):
    shutil.copytree(FIXTURES,tmp_path/'fixtures')
    root=tmp_path/'fixtures'
    p=FixtureProvider(root)
    path,_=p.asset('files','FILE-AT01');path.write_text('changed',encoding='utf-8')
    with pytest.raises(AssetIntegrityError):p.asset('files','FILE-AT01')
    p._base['local_files'][0]['path']='../../outside.txt'
    (tmp_path/'outside.txt').write_text('outside',encoding='utf-8')
    with pytest.raises(AssetIntegrityError):p.asset('files',p._base['local_files'][0]['id'])

def test_module_headers_and_local_assets():
    r=client.get('/office-demo/slack.html')
    assert "connect-src 'self'" in r.headers['content-security-policy']
    assert r.headers['cache-control']=='no-store'
    for file in ['assets/lucide.min.js','assets/PretendardVariable.woff2','api-client.js','common.js']:
        assert client.get('/office-demo/'+file).status_code==200

def test_office_routes_precede_existing_dashboard_mount(tmp_path,monkeypatch):
    import importlib
    import main
    (tmp_path/'index.html').write_text('<title>Existing dashboard</title>',encoding='utf-8')
    monkeypatch.setenv('STATIC_DIR',str(tmp_path))
    try:
        combined=TestClient(importlib.reload(main).app)
        assert 'Existing dashboard' in combined.get('/').text
        assert combined.get('/api/info').status_code==200
        assert combined.get('/api/office/v1/catalog').json()['data']['emails']==241
        assert 'api-boot.js' in combined.get('/office-demo/slack.html').text
        assert 'content-security-policy' not in combined.get('/api/info').headers
    finally:
        monkeypatch.delenv('STATIC_DIR');importlib.reload(main)
