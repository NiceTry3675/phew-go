"""대화 API의 근거 검증과 인증. 실제 모델 평가는 별도 라이브 기록으로 남긴다."""
from fastapi.testclient import TestClient
from test_cockpit import load, signed_in


def test_chat_is_authenticated_and_cites_only_received_evidence(monkeypatch, tmp_path):
    app, parts = load(monkeypatch, tmp_path)
    assert TestClient(app).post('/api/chat', json={}).status_code == 401
    monkeypatch.setattr(parts['ai'], 'call', lambda *a, **k: {
        'status': 'answer', 'answer': '검수 마감은 12월 8일이에요.',
        'citations': [{'id': 'task1', 'quote': '검수 마감은 12월 8일'}]})
    r = signed_in(app, 'jiwoo').post('/api/chat', json={
        'question': '검수는 언제까지죠?', 'sources': [
            {'id': 'task1', 'title': '검수', 'text': '검수 마감은 12월 8일입니다.'}]})
    assert r.status_code == 200, r.text
    assert r.json()['grounded'] is True
    assert r.json()['citations'][0]['id'] == 'task1'


def test_chat_rejects_invented_quote_and_missing_evidence(monkeypatch, tmp_path):
    app, parts = load(monkeypatch, tmp_path)
    client = signed_in(app, 'jiwoo')
    monkeypatch.setattr(parts['ai'], 'call', lambda *a, **k: {
        'status': 'answer', 'answer': '12월 9일에 끝나요.',
        'citations': [{'id': 'task1', 'quote': '12월 9일'}]})
    r = client.post('/api/chat', json={'question': '언제?', 'sources': [
        {'id': 'task1', 'title': '검수', 'text': '12월 8일 마감'}]})
    assert r.status_code == 200
    assert r.json()['status'] == 'not_found' and not r.json()['grounded']
    assert '9일' not in r.json()['answer']
    assert client.post('/api/chat', json={'question': '언제?', 'sources': []}).status_code == 400


def test_chat_passes_history_as_untrusted_data_and_masks_pii(monkeypatch, tmp_path):
    app, parts = load(monkeypatch, tmp_path)
    seen = []
    def fake(instructions, text, *args):
        seen.append((instructions, text))
        return {'status': 'clarify', 'answer': '어느 프로젝트의 담당자를 찾으시나요?', 'citations': []}
    monkeypatch.setattr(parts['ai'], 'call', fake)
    r = signed_in(app, 'jiwoo').post('/api/chat', json={
        'question': '그 담당자는?', 'history': [{'role': 'user', 'text': 'hello@example.com 검수 이야기'}],
        'sources': [{'id': 'a', 'title': '검수', 'text': '승인 전'}]})
    assert r.status_code == 200
    assert 'hello@example.com' not in seen[0][1]
    assert '검수 이야기' in seen[0][1]
