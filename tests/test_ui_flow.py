"""현재 팀 데이터로 UI 회귀 검사. Chrome 또는 Playwright Chromium이 필요하다."""
import os
import sys
import threading
from pathlib import Path

import pytest

pw = pytest.importorskip('playwright.sync_api')
ROOT = Path(__file__).resolve().parents[1]


@pytest.fixture(scope='module')
def browser_site():
    sys.path.insert(0, str(ROOT / 'cockpit'))
    from serve import make_server
    server = make_server(0, demo=True)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    with pw.sync_playwright() as p:
        chrome = os.environ.get('CHROME_BIN')
        if not chrome and sys.platform == 'win32':
            chrome = r'C:\Program Files\Google\Chrome\Application\chrome.exe'
        browser = p.chromium.launch(headless=True, **({'executable_path': chrome} if chrome else {}))
        yield browser, f'http://127.0.0.1:{server.server_address[1]}'
        browser.close()
    server.shutdown()
    server.server_close()


@pytest.fixture
def page(browser_site):
    browser, url = browser_site
    context = browser.new_context(viewport={'width': 1440, 'height': 1000}, reduced_motion='reduce')
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    def load(query='persona=sunghun&step=confirmed&view=cards'):
        page.goto(url + '/?' + query)
        page.locator('main h1').wait_for()
    page.load_demo = load
    yield page
    context.close()
    assert not errors, errors


def test_handoff_not_green_before_approval(page):
    page.load_demo()
    for state, expected in [('requested', 'check'), ('accepted', 'check'), ('declined', 'gap'), ('rejected', 'gap')]:
        actual = page.evaluate('''async st => {
            const s=await import('/src/store.js'), m=await import('/src/views/cards.js');
            const card=m.allCards().find(c=>c.id==='a2');
            s.live(card.abs.id).handoff.a2={to:'haram',state:st};s.act.refresh();
            return m.stateOf(m.allCards().find(c=>c.id==='a2'));
        }''', state)
        assert actual == expected, (state, actual)


def test_receiver_calendar_after_approval(page):
    page.load_demo('persona=haram&step=confirmed&view=home')
    page.evaluate('''async()=>{const s=await import('/src/store.js');
        s.live().confirmed.routes.a3='haram';s.live().handoff.a3={to:'haram',state:'approved'};s.act.refresh();}''')
    assert page.locator('.wk [data-act="wcard"][data-id="a3"]').count() == 1


def test_search_clear_after_group_change(page):
    page.load_demo()
    count = page.locator('.wcard').count()
    page.locator('[data-draft="cardfind"]').fill('존재하지않는xyz')
    page.locator('[data-act="wb-group"][data-g="person"]').click()
    page.locator('[data-draft="cardfind"]').fill('')
    assert page.locator('.wcard:visible').count() == count
    assert page.locator('[data-draft="cardfind"]').evaluate('e=>e===document.activeElement')


def test_chat_calls_ai_once_and_preserves_next_draft(page):
    page.route('**/api/status', lambda route: route.fulfill(json={'ai': True, 'model': 'test-model'}))
    pending = []
    page.route('**/api/chat', lambda route: pending.append(route))
    page.load_demo('persona=sunghun&step=confirmed&view=home')
    assert page.locator('#askp').is_visible()
    assert 'test-model' not in page.locator('.topbar').inner_text()
    assert 'test-model' not in page.locator('#askp').inner_text()
    page.locator('.top-ask').click()
    form = page.locator('form[data-submit="ask"]')
    form.locator('input').fill('태오가 떠나면 위험과 다음 행동을 알려 줘')
    form.evaluate('(f)=>{f.requestSubmit();f.requestSubmit();}')
    page.wait_for_function("document.querySelector('.answer[data-kind=pending]') !== null")
    form.locator('input').fill('다음 질문 작성 중')
    assert len(pending) == 1
    body = pending[0].request.post_data_json
    assert body['sources'] and len(str(body)) > 1000
    pending[0].fulfill(json={'status': 'answer', 'answer': '근거를 확인한 답변입니다.', 'model': 'test-model', 'citations': []})
    page.locator('.answer[data-kind="model"]').wait_for()
    assert form.locator('input').input_value() == '다음 질문 작성 중'
    assert '근거를 확인한 답변입니다.' in page.locator('.answer').inner_text()


def test_chat_discards_reply_after_clearing_conversation(page):
    page.route('**/api/status', lambda route: route.fulfill(json={'ai': True, 'model': 'test-model'}))
    pending = []
    page.route('**/api/chat', lambda route: pending.append(route))
    page.load_demo('persona=sunghun&step=confirmed&view=home')
    assert page.locator('#askp').is_visible()
    page.locator('#chat-q').fill('일정 알려 줘')
    page.locator('form[data-submit="chat"]').evaluate('(f)=>f.requestSubmit()')
    page.locator('.turn-a[data-kind="pending"]').wait_for()
    page.locator('[data-act="chat-new"]').click()
    assert len(pending) == 1
    pending[0].fulfill(json={'status': 'answer', 'answer': '버려야 하는 이전 답변', 'model': 'test-model', 'citations': []})
    page.wait_for_function("document.querySelector('.askp-empty') !== null")
    assert '버려야 하는 이전 답변' not in page.locator('#askp').inner_text()


def test_timeline_can_reach_future_deadline(page):
    page.load_demo('persona=sunghun&step=reviewed&view=home')
    page.evaluate('''async()=>{const f=await import('/src/focus.js'),s=await import('/src/store.js');f.setFocus({day:'2027-01-08'});s.act.refresh();}''')
    assert page.locator('.st-day[data-day="2027-01-08"][aria-current="date"]').count() == 1
    next_day = page.locator('[data-act="day-step"][data-d="1"]')
    assert not next_day.is_disabled()
    next_day.click()
    assert page.locator('.st-day[aria-current="date"]').get_attribute('data-day') > '2027-01-08'


def test_receiver_can_reply_from_own_home(page):
    page.load_demo('persona=haram&step=confirmed&view=home')
    page.evaluate('''async()=>{const s=await import('/src/store.js');s.live().confirmed.routes.a2='haram';s.live().handoff.a2={to:'haram',state:'requested'};s.act.refresh();}''')
    page.locator('[data-act="wcard"][data-id="a2"]').first.click()
    accept = page.locator('#panel [data-act="receive-card"][data-st="accepted"]')
    assert accept.count() == 1
    accept.click()
    assert page.evaluate("async()=>(await import('/src/store.js')).live().handoff.a2.state") == 'accepted'
    assert page.locator('#panel [data-act="receive-card"]').count() == 0


def test_card_panel_keyboard_focus_and_return(page):
    page.load_demo()
    card = page.locator('[data-act="wcard"]').first
    ident = card.get_attribute('data-id')
    card.focus()
    card.press('Enter')
    assert page.evaluate('!!document.activeElement.closest("#panel")')
    page.keyboard.press('Escape')
    assert page.evaluate('document.activeElement.dataset.id') == ident
    page.set_viewport_size({'width': 390, 'height': 844})
    page.locator('#askp [data-act="chat-toggle"]').click()
    page.locator('[data-act="wcard"]').first.click()
    for _ in range(18):
        page.keyboard.press('Tab')
        assert page.evaluate('!!document.activeElement.closest("#panel")')


def test_evaluation_uses_team_queries_and_no_unverified_model_numbers(page):
    page.load_demo('persona=sunghun&step=answered&view=cards&pack=team')
    html = page.evaluate("async()=>(await import('/src/views/aipage.js')).evidenceHTML()")
    assert '회귀 A 7건' in html and '회귀 B 7건' in html
    assert '업무 관계와 질문 항목' in html
    assert 'gpt-6.2-astra가 근거를 고름' not in html and '한 번도 맞춰' not in html
    page.evaluate("h=>document.querySelector('main').innerHTML=h", html)
    cells = page.locator('tr[data-ours]').first.locator('td').all_text_contents()
    assert cells[1] == '100%' and cells[4] == '100%'


def test_browser_evaluation_matches_versioned_gold():
    import json
    gold = json.loads((ROOT/'evaluation/team_queries.json').read_text(encoding='utf-8'))['cases']
    js = (ROOT/'cockpit/src/evalset.team.js').read_text(encoding='utf-8')
    assert json.loads(js.split('export const teamEval = ',1)[1].strip().removesuffix(';')) == gold


def test_copilot_does_not_replace_unknown_scope_with_team_facts(page):
    page.load_demo('persona=jiwoo&pack=story&view=home')
    rows=page.evaluate('''async()=>{const {reply}=await import('/src/copilot.js');
        return ['다음 주 목요일에 눈 온대?','문태식 팀장 언제 복귀해','검색 개편 일정 어떻게 돼',
          '민재 님 결혼했어?','도윤 님 휴가 어디로 간대','마케팅팀 다음 주에 뭐 해',
          '인사팀에 휴가 간 사람 있어?','오픈하고 나서 다음 배포는 며칠이야']
          .map(q=>({q,r:reply(q,{me:'jiwoo',day:'2026-11-27'})}));}''')
    assert all(x['r']['kind']=='unknown' or x['r'].get('refused') for x in rows),[(x['q'],x['r']['text']) for x in rows]


def test_oversized_question_is_rejected_without_partial_answer(page):
    page.load_demo('persona=jiwoo&pack=story&view=home')
    result=page.evaluate("async()=>(await import('/src/copilot.js')).reply('가'.repeat(20000)+' 일정 알려줘')")
    assert result.get('refused') and result['kind']=='unknown' and '2,000' in result['text']
    assert result['rows']==[] and result['refs']==[]


@pytest.mark.parametrize('viewport', [(1440, 730), (1024, 700), (390, 844)])
def test_detail_panel_scroll_reaches_last_section(page, viewport):
    page.set_viewport_size(dict(zip(('width', 'height'), viewport)))
    page.load_demo('pack=team&persona=sunghun&step=reviewed&view=cards')
    if viewport[0] < 1100:
        page.locator('#askp [data-act="chat-toggle"]').click()
    page.locator('[data-act="wcard"]').first.click()
    scroller = page.locator('[data-scroll="panel"]')
    result = scroller.evaluate('''e => {
        const header = e.querySelector('.panel-head');
        const top = header.getBoundingClientRect().top;
        e.scrollTop = e.scrollHeight;
        return {moved:e.scrollTop, bottom:e.getBoundingClientRect().bottom,
            headerTop:header.getBoundingClientRect().top, top,
            width:e.clientWidth, contentWidth:e.scrollWidth};
    }''')
    assert result['moved'] > 0, result
    assert result['bottom'] <= viewport[1] + 1, result
    assert abs(result['headerTop'] - result['top']) < 2, result
    assert result['contentWidth'] <= result['width'] + 1, result
    page.evaluate("async()=>{(await import('/src/store.js')).act.refresh()}")
    assert scroller.evaluate('(e)=>e.scrollTop') > 0


@pytest.mark.parametrize('viewport', [(1440, 730), (1024, 700), (390, 844)])
def test_skill_catalog_long_titles_wrap_without_horizontal_scroll(page, viewport):
    title = '보낸 사람: 고민아 고객 포털 개편 프로젝트 담당자. 받은 경로: 메일. 요청을 확인하고 등록합니다. ' * 4
    page.route('**/api/skills', lambda r: r.fulfill(json={'skills': [
        {'id': f'layout-{i}', 'title': title, 'markdown': '# 업무\n확인하고 보고합니다.', 'bundled': True}
        for i in range(8)
    ], 'examples': []}))
    page.set_viewport_size(dict(zip(('width', 'height'), viewport)))
    page.load_demo('pack=team&persona=sunghun&view=skill')
    if viewport[0] < 1100:
        page.locator('#askp [data-act="chat-toggle"]').click()
    page.locator('[data-act="skill-tab"][data-tab="library"]').click()
    page.locator('.skill-catalog .btn').first.wait_for()
    data = page.locator('.skill-editor').evaluate('''e=>({
        width:e.clientWidth, contentWidth:e.scrollWidth,
        cards:[...e.querySelectorAll('.skill-catalog .btn')].map(b=>({
            height:b.clientHeight, contentHeight:b.scrollHeight,
            width:b.clientWidth, contentWidth:b.scrollWidth}))})''')
    assert data['contentWidth'] <= data['width'] + 1, data
    assert all(c['height'] >= 44 and c['contentHeight'] <= c['height'] + 1
               and c['contentWidth'] <= c['width'] + 1 for c in data['cards']), data


@pytest.mark.parametrize('viewport', [(1440, 730), (390, 844)])
def test_long_model_answer_remains_readable_and_scrollable(page, viewport):
    page.route('**/api/status', lambda r: r.fulfill(json={'ai': True, 'model': 'test-model'}))
    answer = '\n\n'.join(f'{i}. 담당자와 기한을 확인하고 원문 자료의 판단 기준에 따라 처리합니다. ' * 4 for i in range(1, 9))
    page.route('**/api/chat', lambda r: r.fulfill(json={'status': 'answer', 'answer': answer,
        'model': 'test-model', 'citations': []}))
    page.set_viewport_size(dict(zip(('width', 'height'), viewport)))
    page.load_demo('pack=team&persona=sunghun&step=reviewed&view=home')
    page.wait_for_function("document.querySelector('.askp-status')?.dataset.by==='model'")
    page.locator('#chat-q').fill('인수인계 업무를 자세히 설명해 주세요')
    page.locator('form[data-submit="chat"]').evaluate('(f)=>f.requestSubmit()')
    page.locator('.turn-a:not([data-kind="pending"]) .ans-text').wait_for()
    result = page.locator('#askp').evaluate('''e=>{
      const log=e.querySelector('.askp-log'), a=e.querySelector('.turn-a .ans-text'),
        mark=e.querySelector('.turn-mark'), form=e.querySelector('.askp-form');
      const r=a.getBoundingClientRect(), m=mark.getBoundingClientRect(), bubble=a.closest('.turn-content').getBoundingClientRect();
      log.scrollTop=log.scrollHeight;
      return {width:log.clientWidth, contentWidth:log.scrollWidth,
        answerWidth:r.width, usable:log.clientWidth-32,
        whiteSpace:getComputedStyle(a).whiteSpace, weight:getComputedStyle(a).fontWeight,
        aligned:Math.abs(m.top-bubble.top), moved:log.scrollTop,
        formBottom:form.getBoundingClientRect().bottom};
    }''')
    assert result['contentWidth'] <= result['width'] + 1, result
    assert result['answerWidth'] >= result['usable'] * .8, result
    assert result['whiteSpace'] in ('pre-wrap', 'pre-line') and int(result['weight']) <= 500, result
    assert result['aligned'] <= 16 and result['moved'] > 0, result
    assert result['formBottom'] <= viewport[1] + 1, result


@pytest.mark.parametrize('width', [1440, 390])
def test_source_preview_diff_and_plain_file(page, width):
    page.set_viewport_size({'width': width, 'height': 844})
    page.load_demo('pack=team&persona=taeoh&view=prep&tab=collect')
    page.locator('#askp [data-act="chat-toggle"]').click()
    page.locator('[data-act="see-source"][data-id="git"]').click()
    page.locator('[data-act="source-file"][data-id="phGitThreshold"]').click()
    pop = page.locator('#pop')
    pop.locator('.diff-code').wait_for(state='visible')
    pw.expect(pop.locator('.diff-line[data-kind="remove"] code')).to_have_text('relevance_threshold: 0.7')
    pw.expect(pop.locator('.diff-line[data-kind="add"] code')).to_have_text('relevance_threshold: 0.73')
    pw.expect(pop.locator('.diff-line[data-kind="add"] code')).to_be_visible()
    bounds = pop.bounding_box()
    assert bounds['x'] >= 0 and bounds['x'] + bounds['width'] <= width
    assert bounds['y'] >= 0 and bounds['y'] + bounds['height'] <= 845
    page.keyboard.press('Escape')
    page.locator('[data-act="source-file"][data-id="phGitDedup"]').click()
    pop.locator('.source-code').wait_for(state='visible')
    assert pop.locator('.source-diff').count() == 0
    assert 'title_similarity_threshold: 0.9' in pop.locator('.source-code').inner_text()


def test_diff_handles_insert_delete_escaping_and_large_files(page):
    page.load_demo()
    result = page.evaluate('''async()=>{
      const {diffLines,filePreview}=await import('/src/filepreview.js');
      return {
        inserted:diffLines('', 'new\\n'), deleted:diffLines('old\\n', ''),
        kept:diffLines('a\\nb\\nc', 'a\\nx\\nb\\nc'),
        escaped:filePreview({beforeText:'<script>bad()</script>',text:'<img src=x onerror=bad()>'}),
        large:diffLines('a\\n'.repeat(600),'b\\n'.repeat(600)).length
      };
    }''')
    assert [r['kind'] for r in result['inserted']] == ['add']
    assert [r['kind'] for r in result['deleted']] == ['remove']
    assert [r['kind'] for r in result['kept']] == ['context', 'add', 'context', 'context']
    assert '<script>' not in result['escaped'] and '<img' not in result['escaped']
    assert '&lt;img' in result['escaped'] and result['large'] == 1200


def test_direct_input_label_edits_and_saves_without_a_second_icon(page):
    page.load_demo('pack=team&persona=sunghun&step=reviewed&view=cards')
    page.locator('[data-act="wcard"][data-id="p1"]').first.click()
    button = page.locator('#panel [data-act="edit-field"][data-key="due"]')
    pw.expect(button).to_have_text('직접 입력')
    assert button.locator('svg').count() == 0
    button.click()
    form = page.locator('#panel form[data-submit="field"][data-key="due"]')
    form.locator('input').fill('2026-12-10')
    form.get_by_role('button', name='넣기', exact=True).click()
    row = page.locator('#panel .mcard-key > div').filter(has=page.locator('dt', has_text='언제'))
    assert row.get_by_text('직접 입력', exact=True).count() == 1
    row.get_by_text('직접 입력', exact=True).click()
    pw.expect(form.locator('input')).to_have_value('2026-12-10')
    form.get_by_role('button', name='그만두기').click()
    button.focus()
    button.press('Enter')
    pw.expect(form.locator('input')).to_be_visible()
    page.evaluate("async()=>{const s=await import('/src/store.js');s.act.persona('taeoh');s.act.go('cards')}")
    page.locator('[data-act="wcard"][data-id="p1"]').first.click()
    assert page.locator('#panel [data-act="edit-field"]').count() == 0
