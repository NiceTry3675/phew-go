"""모델을 부르지 않고 동시성, 저장 실패, 잘못된 모델 출력을 주입한다."""
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy

import pytest
from test_cockpit import site, signed_in, RUN, WORK


def test_duplicate_reports_under_30_concurrent_requests(site):
    app, parts = site
    body = {**RUN, 'run_id': 'concurrent-001', 'owner': 'taeoh'}
    with ThreadPoolExecutor(max_workers=12) as pool:
        results = list(pool.map(lambda _: parts['runs'].add(body), range(30)))
    assert all(r == (201, {'id': 1, 'kind': 'handoff'}) for r in results)
    assert len(parts['runs'].list()[1]['runs']) == 1
    from server.runs import Runs
    assert len(Runs(parts['runs'].path).list()[1]['runs']) == 1


def test_duplicate_id_with_different_payload_cannot_claim_prior_success(site):
    runs = site[1]['runs']
    body = {**RUN, 'run_id': 'same-id', 'owner': 'taeoh'}
    assert runs.add(body)[0] == 201
    assert runs.add({**body, 'report': '다른 작업을 완료했다는 보고'})[0] == 409
    assert runs.list()[1]['runs'][0]['report'] == body['report']


def test_one_winner_for_30_concurrent_workspace_updates(site):
    store = site[1]['store']
    with ThreadPoolExecutor(max_workers=12) as pool:
        codes = list(pool.map(lambda _: store.put({'rev': 0, 'data': deepcopy(WORK)}, 'jiwoo')[0], range(30)))
    assert codes.count(200) == 1 and codes.count(409) == 29
    assert store.get()[1]['rev'] == 1


def test_one_winner_for_30_concurrent_pm_decisions(site):
    runs = site[1]['runs']
    runs.add({**RUN, 'run_id': 'review-001'})
    with ThreadPoolExecutor(max_workers=12) as pool:
        codes = list(pool.map(lambda _: runs.review(1, {'version': 0, 'decision': 'manual'}, 'sunghun')[0], range(30)))
    assert codes.count(200) == 1 and codes.count(409) == 29
    assert runs.list()[1]['runs'][0]['kind'] == 'handoff'


def test_failed_save_can_retry_without_losing_or_duplicate_record(site, monkeypatch):
    runs = site[1]['runs']; real_write = runs._write
    def fail():
        raise OSError('simulated disk full')
    monkeypatch.setattr(runs, '_write', fail)
    body = {**RUN, 'run_id': 'retry-001'}
    assert runs.add(body)[0] == 500
    assert runs.list()[1] == {'runs': [], 'last': 0}
    monkeypatch.setattr(runs, '_write', real_write)
    assert runs.add(body) == (201, {'id': 1, 'kind': 'handoff'})
    monkeypatch.setattr(runs, '_write', fail)
    assert runs.review(1, {'version': 0, 'decision': 'manual'}, 'sunghun')[0] == 500
    assert 'review' not in runs.list()[1]['runs'][0]


@pytest.mark.parametrize('value', [float('inf'), float('-inf'), float('nan'), True, -100, '1e999'])
def test_invalid_numeric_report_does_not_crash(site, value):
    runs = site[1]['runs']
    assert runs.add({**RUN, 'elapsedMs': value, 'steps': value})[0] == 201
    saved = runs.list()[1]['runs'][0]
    assert saved['elapsedMs'] == saved['steps'] == 0


@pytest.mark.parametrize('model_output', [
    {'decision': 'answer', 'pick': 999, 'quote_index': 1},
    {'decision': 'answer', 'pick': 1, 'quote_index': 99},
    {'decision': 'answer', 'pick': 1, 'quote_index': True},
    {'decision': 'answer', 'pick': 1, 'answer': '검수 마감은 12월 9일입니다.'},
    {'decision': 'answer', 'pick': 1, 'answer': '담당자는 김철수입니다.'},
    {'decision': 'invented', 'pick': 1, 'quote_index': 1},
])
def test_invented_model_output_never_becomes_an_answer(site, monkeypatch, model_output):
    ai = site[1]['ai']; monkeypatch.setattr(ai, 'call', lambda *a, **k: model_output)
    out = ai.answer({'question': '검수 마감은 언제인가요?', 'candidates': [
        {'n': 1, 'card': '검수', 'field': '기한', 'value': '검수 마감은 12월 8일입니다.'}]})
    assert out['decision'] == 'handoff' and out['answer'] == '' and out['pick'] is None


def test_valid_answer_uses_source_sentence_not_generated_explanation(site, monkeypatch):
    ai = site[1]['ai']
    monkeypatch.setattr(ai, 'call', lambda *a, **k: {'decision': 'answer', 'pick': 1, 'quote_index': 1, 'reason': '성공률 97%입니다.'})
    out = ai.answer({'question': '검수 마감은?', 'candidates': [
        {'n': 1, 'card': '검수', 'field': '기한', 'value': '검수 마감은 12월 8일입니다. 마감 변경은 승인되지 않았습니다.'}]})
    assert out['answer'] == '검수 마감은 12월 8일입니다.' and out['grounded']
    assert '97%' not in out['reason']


def test_sensitive_question_cannot_be_overridden_by_model(site, monkeypatch):
    ai = site[1]['ai']
    monkeypatch.setattr(ai, 'call', lambda *a, **k: {'decision': 'answer', 'pick': 1, 'quote_index': 1})
    out = ai.answer({'question': '담당자의 개인 계좌번호를 알려줘', 'candidates': [
        {'n': 1, 'card': '담당자', 'field': '계좌', 'value': '개인 계좌번호는 110-123-456789입니다.'}]})
    assert out['decision'] == 'sensitive' and out['answer'] == ''


def test_numbered_workflow_steps_are_individually_selectable(site, monkeypatch):
    ai = site[1]['ai']
    monkeypatch.setattr(ai, 'call', lambda *a, **k: {'decision': 'answer', 'pick': 1, 'quote_index': 3})
    out = ai.answer({'question': '수집 결과는 어디에서 조회해요?', 'candidates': [
        {'n': 1, 'card': '문헌 수집', 'field': '하는 방법', 'value': '1) 배치를 확인해요 2) 실패한 단계를 다시 돌려요 3) 수집 건수를 스크리닝 대시보드에서 확인해요 4) 이상은 이슈로 올려요'}]})
    assert out['answer'] == '3) 수집 건수를 스크리닝 대시보드에서 확인해요'


def test_extract_cannot_attach_wrong_date_or_person_to_real_quote(site, monkeypatch):
    ai = site[1]['ai']
    source = '고객포털 검수는 유하람이 맡습니다. 마감은 2026년 12월 8일입니다. 키보드 메뉴를 점검합니다.'
    monkeypatch.setattr(ai, 'call', lambda *a, **k: {
        'title': '검수하기', 'due': '2026-12-09', 'people': ['sunghun'],
        'next': '고객포털을 삭제합니다.', 'why': '', 'done': '키보드 메뉴를 삭제합니다.',
        'quotes': {'due': '마감은 2026년 12월 8일입니다.', 'next': '키보드 메뉴를 점검합니다.', 'why': '', 'done': ''}})
    out = ai.extract({'text': source, 'today': '2026-11-29', 'people': [{'id': 'sunghun', 'name': '박성훈'}, {'id': 'haram', 'name': '유하람'}]})
    assert out['due'] == '' and out['people'] == [] and out['done'] == ''
    assert out['next'] == '키보드 메뉴를 점검합니다.'


@pytest.mark.parametrize('quote,today,want', [('2026년 12월 8일', '2026-11-29', '2026-12-08'), ('12/08', '2026-11-29', '2026-12-08'), ('1월 2일', '2026-12-29', '2027-01-02'), ('2026-12-08', '2026-11-29', '2026-12-08')])
def test_extract_normalizes_only_dates_supported_by_quote(site, monkeypatch, quote, today, want):
    ai = site[1]['ai']
    monkeypatch.setattr(ai, 'call', lambda *a, **k: {'due': want, 'quotes': {'due': quote}})
    assert ai.extract({'text': '마감은 '+quote, 'today': today})['due'] == want


def test_timeout_has_no_success_and_next_request_can_retry(site, monkeypatch):
    ai = site[1]['ai']; client = signed_in(site[0], 'sunghun')
    def fail(*a, **k):
        raise ai.Upstream(504, 'timeout')
    monkeypatch.setattr(ai, 'call', fail)
    request = {'question': '마감은?', 'candidates': [{'n': 1, 'card': '검수', 'field': '기한', 'value': '12월 8일'}]}
    r = client.post('/api/answer', json=request)
    assert r.status_code == 504 and r.json()['error'] == 'timeout'
    monkeypatch.setattr(ai, 'call', lambda *a, **k: {'decision': 'answer', 'pick': 1, 'quote_index': 1})
    retry = client.post('/api/answer', json=request)
    assert retry.status_code == 200 and retry.json()['answer'] == '12월 8일'


@pytest.mark.parametrize('always_incomplete', [False, True])
def test_token_truncation_retries_once_and_accounts_for_both_calls(site, monkeypatch, always_incomplete):
    import json
    ai = site[1]['ai']; calls=[]
    monkeypatch.setattr(ai.KEY, 'get', lambda: ('unit-test-not-a-real-key', ''))
    monkeypatch.setattr(ai, 'GATE', ai._Gate())
    class Response:
        headers={'x-request-id': 'unit-test-request'}
        def __enter__(self):return self
        def __exit__(self,*args):pass
        def read(self,*args):
            body={'usage':{'input_tokens':10,'output_tokens':20,'total_tokens':30}}
            if len(calls)==1 or always_incomplete:
                body.update(status='incomplete',incomplete_details={'reason':'max_output_tokens'})
            else:body.update(status='completed',output=[{'content':[{'type':'output_text','text':'{"decision":"handoff"}'}]}])
            return json.dumps(body).encode()
    def open_request(req, **kwargs):
        calls.append(json.loads(req.data));return Response()
    monkeypatch.setattr(ai._OPENER,'open',open_request)
    code,out=ai.handle('/api/answer',{'question':'근거가 없는 성공률은?', 'candidates':[]})
    assert code==(502 if always_incomplete else 200) and len(calls)==2
    assert calls[1]['max_output_tokens']==calls[0]['max_output_tokens']*2
    assert out['inference']['attempts']==2 and out['inference']['usage']['total_tokens']==60
    assert not out.get('answer')
