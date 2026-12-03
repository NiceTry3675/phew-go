"""Same-origin synthetic work-data API. No outbound calls or write endpoints."""
from functools import lru_cache
from pathlib import Path
import json
import os
import re
import unicodedata
from urllib.parse import urlencode
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import FileResponse
from .provider import (COLLECTIONS, FixtureProvider, OfficeProvider, ProviderUnavailable,
                       RecordNotFound, AssetIntegrityError)

router = APIRouter(prefix='/api/office/v1', tags=['office-demo'])

@lru_cache(maxsize=1)
def fixture_provider():
    return FixtureProvider()

def get_provider() -> OfficeProvider:
    if os.getenv('OFFICE_DATA_PROVIDER', 'fixture') != 'fixture':
        raise HTTPException(503, detail={'code': 'PROVIDER_NOT_CONFIGURED',
            'message': '실제 데이터 공급자가 연결되지 않았습니다. 더미로 대체하지 않습니다.'})
    return fixture_provider()

def snapshot(provider, scenario):
    try:
        return provider.snapshot(scenario)
    except RecordNotFound:
        raise HTTPException(404, detail={'code': 'SCENARIO_NOT_FOUND', 'message': '등록되지 않은 시나리오입니다.'})

def envelope(data, snapshot, **extra):
    return {'data': data, 'meta': {k: snapshot['meta'][k] for k in
        ['dataset_id', 'version', 'baseline_at', 'source', 'synthetic', 'read_only',
         'scenario', 'scenario_label', 'hypothetical']} | extra}

def check_params(request, allowed):
    unknown = set(request.query_params) - set(allowed)
    if unknown:
        raise HTTPException(422, detail={'code': 'UNKNOWN_PARAMETER', 'fields': sorted(unknown)})
    if any(len(request.query_params.getlist(k)) > 1 for k in request.query_params):
        raise HTTPException(422, detail={'code': 'DUPLICATE_PARAMETER'})

def normalize(value):
    return unicodedata.normalize('NFC', str(value)).casefold()

def project_ids(row):
    return set(row.get('retrieval', {}).get('project_ids', row.get('project_ids', []))) | (
        {row['project_id']} if row.get('project_id') else set())

def person_ids(row):
    fields = ['sender_id', 'owner_id', 'reviewer_id', 'pm_id', 'lead_id', 'sponsor_id',
              'manager_id', 'lead_person_id', 'requester_id', 'handler_id', 'person_id']
    result = {row[f] for f in fields if row.get(f)}
    for f in ['to_ids', 'cc_ids', 'member_ids', 'stakeholder_ids']:
        result.update(row.get(f, []))
    return result

@router.get('/health')
def health(provider=Depends(get_provider)):
    data = snapshot(provider, 'base')
    return envelope({'status': 'ok'}, data)

@router.get('/bootstrap')
def bootstrap(request: Request, scenario: str = 'base', provider=Depends(get_provider)):
    check_params(request, {'scenario'})
    data = snapshot(provider, scenario)
    return envelope(data, data)

@router.get('/catalog')
def catalog(provider=Depends(get_provider)):
    data = snapshot(provider, 'base')
    return envelope({name: len(data[key]) for name, key in COLLECTIONS.items()}, data)

@router.get('/scenarios')
def scenarios(provider=Depends(get_provider)):
    data = snapshot(provider, 'base')
    return envelope(provider.scenarios(), data)

@router.get('/entities/{resource}')
def collection(resource: str, request: Request, scenario: str = 'base',
               q: str = Query('', max_length=200), project_id: str | None = None,
               person_id: str | None = None, channel_id: str | None = None,
               thread_id: str | None = None, department_id: str | None = None,
               limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0),
               provider=Depends(get_provider)):
    check_params(request, {'scenario','q','project_id','person_id','channel_id','thread_id','department_id','limit','offset'})
    if resource not in COLLECTIONS:
        raise HTTPException(404, detail={'code': 'RESOURCE_NOT_FOUND'})
    if channel_id and resource != 'slack-messages' or thread_id and resource not in ['emails','slack-messages']:
        raise HTTPException(422, detail={'code': 'UNSUPPORTED_FILTER'})
    if department_id and resource not in ['people','projects']:
        raise HTTPException(422, detail={'code': 'UNSUPPORTED_FILTER'})
    data = snapshot(provider, scenario)
    rows = data[COLLECTIONS[resource]]
    if project_id: rows = [r for r in rows if project_id in project_ids(r) or resource == 'projects' and r['id'] == project_id]
    if person_id: rows = [r for r in rows if person_id in person_ids(r) or resource == 'people' and r['id'] == person_id]
    if channel_id: rows = [r for r in rows if r.get('channel_id') == channel_id]
    if thread_id: rows = [r for r in rows if r.get('thread_id') == thread_id or r.get('thread_root_id') == thread_id or resource == 'slack-messages' and r['id'] == thread_id]
    if department_id: rows = [r for r in rows if r.get('department_id') == department_id or department_id in r.get('department_ids', [])]
    if q: rows = [r for r in rows if normalize(q) in normalize(json.dumps(r, ensure_ascii=False))]
    return envelope(rows[offset:offset+limit], data, total=len(rows), limit=limit,
                    offset=offset, next_offset=offset+limit if offset+limit < len(rows) else None)

@router.get('/entities/{resource}/{record_id}')
def record(resource: str, record_id: str, request: Request, scenario: str = 'base', provider=Depends(get_provider)):
    check_params(request, {'scenario'})
    if resource not in COLLECTIONS:
        raise HTTPException(404, detail={'code': 'RESOURCE_NOT_FOUND'})
    data = snapshot(provider, scenario)
    row = next((r for r in data[COLLECTIONS[resource]] if r['id'] == record_id), None)
    if row is None: raise HTTPException(404, detail={'code': 'RECORD_NOT_FOUND'})
    return envelope(row, data)

def source_url(kind, row):
    if kind == 'emails': return '/office-demo/gmail.html?mail=' + row['id']
    if kind == 'slack-messages': return '/office-demo/slack.html?message=' + row['id']
    if kind == 'files': return '/office-demo/files.html?file=' + row['id']
    return '/office-demo/index.html'

@router.get('/search')
def search(request: Request, q: str = Query(..., min_length=1, max_length=200),
           project_id: str | None = None, source: str | None = None,
           scenario: str = 'base', limit: int = Query(30, ge=1, le=100),
           offset: int = Query(0, ge=0), provider=Depends(get_provider)):
    check_params(request, {'q','project_id','source','scenario','limit','offset'})
    kinds = ['emails','slack-messages','documents','files','tasks']
    if source and source not in kinds:
        raise HTTPException(422, detail={'code': 'INVALID_SOURCE'})
    if not q.strip(): raise HTTPException(422, detail={'code': 'EMPTY_QUERY'})
    data = snapshot(provider, scenario)
    nq = normalize(q.strip())
    tokens = set(re.findall(r'[\w/-]+', nq))
    kwids = {k['id'] for k in data['keywords'] if any(normalize(a) == nq or normalize(a) in tokens for a in k['aliases'])}
    hits = []
    for kind in ([source] if source else kinds):
        for row in data[COLLECTIONS[kind]]:
            if project_id and project_id not in project_ids(row): continue
            fields = {f: row[f] for f in ['subject','body','text','title','name','content','acceptance'] if row.get(f)}
            direct = [f for f, value in fields.items() if nq in normalize(value) or any(t in normalize(value) for t in tokens)]
            matched = sorted(kwids & set(row.get('retrieval', {}).get('keyword_ids', [])))
            if not direct and not matched: continue
            title = row.get('subject') or row.get('title') or row.get('name') or row.get('text','').split('\n')[0][:90]
            excerpt_field = next((f for f in ['body','text','content','acceptance'] if f in direct), next(iter(fields), ''))
            excerpt = fields.get(excerpt_field, '')
            position = normalize(excerpt).find(nq)
            excerpt = excerpt[max(0,position-60):max(0,position-60)+360]
            score = (30 if nq in normalize(title) else 0) + 10*len(direct) + 4*len(matched)
            hits.append(dict(source=kind,id=row['id'],title=title,excerpt=excerpt,score=score,
                matched_fields=direct,matched_keyword_ids=matched,project_ids=sorted(project_ids(row)),
                document_ids=row.get('document_ids', []),task_ids=row.get('task_ids', []),
                thread_id=row.get('thread_id') or row.get('thread_root_id'),
                at=row.get('sent_at') or row.get('at') or row.get('updated_at') or row.get('modified_at'),
                url=source_url(kind,row) + ('&' if '?' in source_url(kind,row) else '?') + urlencode({'scenario':scenario}),
                record_url=f'/api/office/v1/entities/{kind}/{row["id"]}?' + urlencode({'scenario':scenario})))
    hits.sort(key=lambda r:(-r['score'], r['source'], r['id']))
    return envelope(hits[offset:offset+limit], data, total=len(hits), limit=limit, offset=offset,
                    next_offset=offset+limit if offset+limit<len(hits) else None,
                    expanded_keyword_ids=sorted(kwids),ranking='literal-fields-and-explicit-aliases-v1')

def download(provider, kind, record_id):
    try:
        path, name = provider.asset(kind, record_id)
    except RecordNotFound:
        raise HTTPException(404, detail={'code': 'ASSET_NOT_FOUND'})
    except AssetIntegrityError:
        raise HTTPException(409, detail={'code': 'ASSET_INTEGRITY_ERROR', 'message': '등록된 파일과 실제 파일이 일치하지 않습니다.'})
    # Attachments cannot execute as an application document on this origin.
    return FileResponse(path, filename=name, media_type='application/octet-stream',
                        headers={'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'})

@router.get('/files/{file_id}/content')
def file_content(file_id: str, provider=Depends(get_provider)):
    return download(provider, 'files', file_id)

@router.get('/emails/{email_id}/download')
def email_download(email_id: str, provider=Depends(get_provider)):
    return download(provider, 'emails', email_id)
