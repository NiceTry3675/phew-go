'use strict';
// 스칼라 업무포털: a mock in-house PMS screen (고객 요청 대장 / 작업 현황 / 담당자 일정).
// Relies on common.js globals: D, people, projects, docs, $, $$, esc, name, toast, replayTimestamp.
(() => {
  const SYSTEM = '스칼라 업무포털';
  const LOCAL_KEY = 'phew-portal-requests-v1';
  const REQ_PREFIX = 'REQ-2611-';
  const REQUEST_PAGE_SIZE = 10;
  const TASK_PAGE_SIZE = 15;
  const SCHEDULE_PAGE_SIZE = 15;

  const CHANNELS = ['메일', '메신저', '전화', '회의'];
  const CATEGORIES = ['진행 확인', '자료 요청', '일정 변경', '범위 변경', '결함 신고'];
  const HANDLINGS = ['사실 확인 답변', 'PM 판단 필요'];
  const REQUEST_STATUSES = ['접수', '확인 완료', 'PM 검토 중', '종결'];
  const WEEKDAYS = ['월', '화', '수', '목', '금'];

  const VIEWS = {
    requests: {title: '고객 요청 대장', crumb: ['요청 관리', '고객 요청 대장'], menu: 'requests'},
    'request-new': {title: '고객 요청 등록', crumb: ['요청 관리', '고객 요청 대장', '신규 등록'], menu: 'requests'},
    request: {title: '고객 요청 상세', crumb: ['요청 관리', '고객 요청 대장', '상세'], menu: 'requests'},
    tasks: {title: '작업 현황', crumb: ['프로젝트', '작업 현황'], menu: 'tasks'},
    schedule: {title: '담당자 일정', crumb: ['인력', '담당자 일정'], menu: 'schedule'},
  };
  const PARAM_KEYS = ['id', 'project', 'status', 'q', 'page', 'week', 'dept', 'task', 'person'];

  const me = people[D.meta.primary_person_id] || D.people[0];
  const taskById = Object.fromEntries(D.tasks.map(t => [t.id, t]));
  const projectOrder = Object.fromEntries(D.projects.map((p, i) => [p.id, i]));
  const deptOrder = Object.fromEntries(D.departments.map((d, i) => [d.id, i]));
  const isExternal = p => String(p.department_id || '').startsWith('EXT');
  const externalPeople = D.people.filter(isExternal);
  const internalPeople = D.people.filter(p => !isExternal(p));

  // Banner shown once after a successful registration; cleared on the next navigation.
  let flashId = null;
  let resetArmed = false;

  /* ---------- formatting helpers ---------- */

  const KST = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  function kst(iso) {
    const parts = {};
    for (const p of KST.formatToParts(new Date(iso))) parts[p.type] = p.value;
    return parts;
  }
  const kstDate = iso => { const p = kst(iso); return `${p.year}-${p.month}-${p.day}`; };
  const fmtDateTime = iso => { if (!iso) return '-'; const p = kst(iso); return `${p.month}.${p.day} ${p.hour}:${p.minute}`; };
  const fmtFullDateTime = iso => { if (!iso) return '-'; const p = kst(iso); return `${p.year}.${p.month}.${p.day} ${p.hour}:${p.minute}`; };
  const fmtMD = ymd => (ymd ? `${ymd.slice(5, 7)}.${ymd.slice(8, 10)}` : '-');
  function addDays(ymd, n) {
    const [y, m, d] = ymd.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
  }
  function weekdayIndex(ymd) {
    const [y, m, d] = ymd.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  }

  const orgName = p => String(p?.organization || '').replace(/\s*\(가상\)\s*/g, '').trim();
  const personLabel = id => {
    const p = people[id];
    if (!p) return id || '-';
    return isExternal(p) ? `${p.name} (${orgName(p)})` : p.name;
  };
  const projectName = id => projects[id]?.short_name || id || '-';
  const isOpenTask = t => t.status_at_baseline !== '완료';

  function badgeTone(status) {
    const s = String(status || '');
    if (s.startsWith('가정')) return 'violet';
    if (['완료', '종결'].includes(s)) return 'gray';
    if (['확인 완료'].includes(s)) return 'green';
    if (['진행 중', '접수'].includes(s)) return 'blue';
    if (s === '예정') return 'plain';
    return 'amber';
  }
  const badge = status => `<span class="p-badge p-badge-${badgeTone(status)}">${esc(status || '-')}</span>`;

  /* ---------- data access ---------- */

  function loadLocal() {
    try {
      const v = JSON.parse(localStorage.getItem(LOCAL_KEY));
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  }
  function saveLocal(list) {
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(list));
      return true;
    } catch {
      toast('브라우저 저장 공간에 기록하지 못했습니다.');
      return false;
    }
  }
  const seedRequests = () => D.customer_requests || [];
  const attendance = () => D.attendance || [];
  function allRequests() {
    return [...seedRequests(), ...loadLocal()]
      .sort((a, b) => Date.parse(b.received_at) - Date.parse(a.received_at) || String(b.id).localeCompare(String(a.id)));
  }
  function nextRequestId() {
    const max = [...seedRequests(), ...loadLocal()].reduce((m, r) => {
      const n = Number(String(r.id).match(/(\d+)$/)?.[1] || 0);
      return Math.max(m, n);
    }, 0);
    return REQ_PREFIX + String(max + 1).padStart(3, '0');
  }

  /* ---------- URL state ---------- */

  function readState() {
    const u = new URLSearchParams(location.search);
    const s = {view: VIEWS[u.get('view')] ? u.get('view') : 'requests'};
    for (const k of PARAM_KEYS) s[k] = u.get(k) || '';
    return s;
  }
  function go(params, {flash = null, focus = 'h1', replace = false} = {}) {
    const current = new URLSearchParams(location.search);
    const u = new URLSearchParams();
    if (current.get('scenario')) u.set('scenario', current.get('scenario'));
    u.set('view', params.view || 'requests');
    for (const k of PARAM_KEYS) {
      if (params[k] !== undefined && params[k] !== null && params[k] !== '') u.set(k, params[k]);
    }
    history[replace ? 'replaceState' : 'pushState'](null, '', `${location.pathname}?${u}`);
    flashId = flash;
    render(focus);
  }
  function paginate(rows, pageParam, size) {
    const pages = Math.max(1, Math.ceil(rows.length / size));
    const page = Math.min(pages, Math.max(1, Number(pageParam) || 1));
    return {page, pages, rows: rows.slice((page - 1) * size, page * size)};
  }
  function pager(p, label) {
    return `<div class="p-pager" role="group" aria-label="${esc(label)} 쪽 이동">
      <button type="button" class="p-btn" data-pager="prev" ${p.page <= 1 ? 'disabled' : ''}>이전</button>
      <span>${p.page} / ${p.pages} 쪽</span>
      <button type="button" class="p-btn" data-pager="next" ${p.page >= p.pages ? 'disabled' : ''}>다음</button>
    </div>`;
  }

  /* ---------- shell ---------- */

  function shell() {
    const links = [['index.html', '조직과 업무'], ['gmail.html', '메일'], ['slack.html', 'Slack'], ['files.html', 'PC 파일']];
    const menu = [
      ['요청 관리', [['requests', '고객 요청 대장']]],
      ['프로젝트', [['tasks', '작업 현황']]],
      ['인력', [['schedule', '담당자 일정']]],
    ];
    document.body.insertAdjacentHTML('afterbegin', `
      <header class="p-top">
        <div class="p-brand">
          <span class="p-logo" aria-hidden="true">S</span>
          <span class="p-system">${SYSTEM}</span>
          <span class="p-tag">합성 시연 데이터</span>
        </div>
        <div class="p-top-right">
          <span class="p-user">${esc(me.name)} / ${esc(me.department_name)}</span>
          <nav class="p-links" aria-label="다른 시연 앱">
            ${links.map(([href, label]) => `<a role="button" href="${href}">${label} ↗</a>`).join('')}
          </nav>
        </div>
      </header>
      <div class="p-shell">
        <nav class="p-menu" aria-label="업무 메뉴">
          ${menu.map(([group, items]) => `
            <div class="p-menu-group">
              <h2 class="p-menu-heading">${group}</h2>
              <ul>${items.map(([view, label]) => `<li><button type="button" data-nav="${view}">${label}</button></li>`).join('')}</ul>
            </div>`).join('')}
          <div class="p-reset" id="p-reset"></div>
        </nav>
        <main class="p-main" id="p-main"></main>
      </div>`);
    renderReset();
  }

  function renderReset(message = '') {
    const box = $('#p-reset');
    const count = loadLocal().length;
    box.innerHTML = resetArmed
      ? `<p id="p-reset-text">화면에서 등록한 요청 ${count}건을 지웁니다.</p>
         <div class="p-reset-actions">
           <button type="button" class="p-btn p-btn-danger" data-reset="confirm" aria-describedby="p-reset-text">초기화 확인</button>
           <button type="button" class="p-btn" data-reset="cancel">취소</button>
         </div>`
      : `<button type="button" class="p-btn p-btn-small" data-reset="arm">시연 입력 초기화</button>
         ${message ? `<p role="status">${esc(message)}</p>` : ''}`;
  }

  /* ---------- render dispatch ---------- */

  function render(focus = 'h1') {
    const s = readState();
    const v = VIEWS[s.view];
    document.title = `${SYSTEM} / ${v.title}`;
    $$('[data-nav]').forEach(b => {
      if (b.dataset.nav === v.menu) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    const body = {
      requests: renderRequests,
      'request-new': renderRequestForm,
      request: renderRequestDetail,
      tasks: renderTasks,
      schedule: renderSchedule,
    }[s.view](s);
    $('#p-main').innerHTML = `
      <p class="p-crumb">${v.crumb.map(esc).join(' &gt; ')}</p>
      <h1 tabindex="-1">${esc(v.title)}</h1>
      ${body}`;
    applyFocus(focus);
  }
  function applyFocus(focus) {
    if (focus === false) return;
    let el = null;
    if (focus && focus !== 'h1') el = $(focus);
    if (!el || el.disabled) el = $('#p-main h1');
    el.focus({preventScroll: focus === 'h1'});
    if (focus === 'h1') window.scrollTo(0, 0);
  }

  const selectOptions = (items, selected) => items
    .map(([value, label]) => `<option value="${esc(value)}" ${String(value) === String(selected) ? 'selected' : ''}>${esc(label)}</option>`)
    .join('');
  const projectOptions = selected => selectOptions([['', '전체'], ...D.projects.map(p => [p.id, p.short_name])], selected);

  function searchPanel(id, fieldsHtml) {
    return `<form class="p-search" id="${id}" role="search" aria-label="조회 조건">
      <h2 class="p-panel-title">조회 조건</h2>
      <div class="p-search-row">
        ${fieldsHtml}
        <div class="p-search-actions">
          <button type="submit" class="p-btn p-btn-primary">조회</button>
          <button type="button" class="p-btn" data-clear-filters>조건 초기화</button>
        </div>
      </div>
    </form>`;
  }
  const field = (id, label, control) => `<div class="p-field"><label for="${id}">${label}</label>${control}</div>`;

  /* ---------- Screen 1: 고객 요청 대장 ---------- */

  function requestHaystack(r) {
    const p = people[r.requester_id];
    return [r.id, r.title, r.summary, p?.name, orgName(p), ...(r.task_ids || [])].join(' ').toLowerCase();
  }
  function renderRequests(s) {
    const q = s.q.trim().toLowerCase();
    const rows = allRequests().filter(r =>
      (!s.project || r.project_id === s.project) &&
      (!s.status || r.status === s.status) &&
      (!q || requestHaystack(r).includes(q)));
    const pg = paginate(rows, s.page, REQUEST_PAGE_SIZE);
    const filters = searchPanel('f-requests', [
      field('rq-project', '프로젝트', `<select id="rq-project" name="project">${projectOptions(s.project)}</select>`),
      field('rq-status', '상태', `<select id="rq-status" name="status">${selectOptions([['', '전체'], ...REQUEST_STATUSES.map(x => [x, x])], s.status)}</select>`),
      field('rq-q', '검색어', `<input id="rq-q" name="q" type="search" value="${esc(s.q)}" placeholder="접수번호, 제목, 요청자, 업무 번호" autocomplete="off">`),
    ].join(''));
    const banner = flashId ? `<div class="p-banner" role="status">${esc(flashId)} 번으로 등록했습니다.</div>` : '';
    const body = pg.rows.map(r => {
      const requester = people[r.requester_id];
      return `<tr class="${r.id === flashId ? 'p-row-new' : ''}">
        <td class="p-nowrap"><button type="button" class="p-link" data-open-request="${esc(r.id)}">${esc(r.id)}</button></td>
        <td class="p-nowrap">${fmtDateTime(r.received_at)}</td>
        <td class="p-nowrap">${esc(r.channel)}</td>
        <td class="p-nowrap">${esc(orgName(requester) || '-')}</td>
        <td class="p-nowrap">${esc(requester?.name || r.requester_id)}</td>
        <td>${esc(projectName(r.project_id))}</td>
        <td class="p-wide">${esc(r.title)}</td>
        <td class="p-nowrap">${esc(r.category)}</td>
        <td>${esc((r.task_ids || []).join(', ') || '-')}</td>
        <td>${esc(r.handling)}</td>
        <td class="p-nowrap">${badge(r.status)}</td>
        <td class="p-nowrap">${esc(name(r.handler_id))}</td>
      </tr>`;
    }).join('');
    const emptyText = seedRequests().length || loadLocal().length ? '조건에 맞는 요청이 없습니다.' : '등록된 요청이 없습니다.';
    return `${filters}
      ${banner}
      <div class="p-toolbar">
        <p class="p-count">총 ${rows.length}건</p>
        <button type="button" class="p-btn p-btn-primary" data-nav="request-new">신규 등록</button>
      </div>
      <div class="p-table-wrap">
        <table class="p-grid">
          <caption class="sr-only">고객 요청 대장 목록</caption>
          <thead><tr>
            ${['접수번호', '접수일', '경로', '고객사', '요청자', '프로젝트', '제목', '구분', '관련 업무', '처리 구분', '상태', '처리자'].map(h => `<th scope="col">${h}</th>`).join('')}
          </tr></thead>
          <tbody>${body || `<tr><td colspan="12" class="p-empty">${emptyText}</td></tr>`}</tbody>
        </table>
      </div>
      ${pager(pg, '고객 요청 대장')}`;
  }

  function renderRequestDetail(s) {
    const r = allRequests().find(x => x.id === s.id);
    const back = `<div class="p-form-actions"><button type="button" class="p-btn" data-nav="requests">목록으로</button></div>`;
    if (!r) return `<p class="p-empty-box">접수번호 ${esc(s.id || '(없음)')} 요청을 찾을 수 없습니다.</p>${back}`;
    const requester = people[r.requester_id];
    const project = projects[r.project_id];
    const tasks = (r.task_ids || []).length
      ? `<ul class="p-plain-list">${r.task_ids.map(id => {
          const t = taskById[id];
          return `<li><button type="button" class="p-link" data-goto-task="${esc(id)}" data-goto-project="${esc(t?.project_id || r.project_id)}">${esc(id)} ${esc(t?.title || '(업무 정보 없음)')}</button>
            ${t ? badge(t.status_at_baseline) : ''}</li>`;
        }).join('')}</ul>`
      : '-';
    const mail = r.source_email_id
      ? `<a role="button" class="p-link" href="gmail.html?mail=${encodeURIComponent(r.source_email_id)}">${esc(r.source_email_id)} 메일 열기 ↗</a>`
      : '-';
    const rows = [
      ['접수번호', esc(r.id)],
      ['접수일시', fmtFullDateTime(r.received_at)],
      ['접수 경로', esc(r.channel)],
      ['고객사', esc(orgName(requester) || '-')],
      ['요청자', `${esc(requester?.name || r.requester_id)}${requester?.role ? ` / ${esc(requester.role)}` : ''}`],
      ['프로젝트', project ? `${esc(project.short_name)} (${esc(project.full_name)})` : esc(r.project_id)],
      ['제목', esc(r.title)],
      ['요약', `<span class="p-pre">${esc(r.summary || '-')}</span>`],
      ['구분', esc(r.category)],
      ['관련 업무', tasks],
      ['처리 구분', esc(r.handling)],
      ['상태', badge(r.status)],
      ['처리자', esc(name(r.handler_id))],
      ['처리 메모', `<span class="p-pre">${esc(r.note || '-')}</span>`],
      ['근거 메일', mail],
      ['등록 방식', r.local ? '화면에서 등록' : '담당자 등록'],
    ];
    return `<table class="p-def">
        <caption class="sr-only">고객 요청 ${esc(r.id)} 상세</caption>
        <tbody>${rows.map(([k, v]) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`).join('')}</tbody>
      </table>${back}`;
  }

  /* ---------- Screen 2: 고객 요청 등록 ---------- */

  function renderRequestForm() {
    const req = '<span class="p-req">필수</span>';
    return `<form class="p-form" id="f-new" novalidate>
      <div id="new-errors" class="p-errors" role="alert" tabindex="-1" hidden></div>
      <div class="p-form-grid">
        <div class="p-field">
          <label for="new-channel">접수 경로 ${req}</label>
          <select id="new-channel" name="channel">${selectOptions(CHANNELS.map(x => [x, x]), '메일')}</select>
        </div>
        <div class="p-field">
          <label for="new-requester">요청자 ${req}</label>
          <select id="new-requester" name="requester">${selectOptions([['', '선택'], ...externalPeople.map(p => [p.id, personLabel(p.id)])], '')}</select>
        </div>
        <div class="p-field">
          <label for="new-project">프로젝트 ${req}</label>
          <select id="new-project" name="project">${selectOptions([['', '선택'], ...D.projects.map(p => [p.id, p.short_name])], '')}</select>
        </div>
        <div class="p-field">
          <label for="new-tasks">관련 업무 번호</label>
          <input id="new-tasks" name="tasks" type="text" placeholder="예: AT-06, AT-08" autocomplete="off" aria-describedby="new-tasks-help">
          <p class="p-help" id="new-tasks-help">쉼표로 구분합니다. 선택한 프로젝트의 업무 번호만 넣을 수 있습니다.</p>
        </div>
        <div class="p-field p-span-2">
          <label for="new-title">요청 제목 ${req}</label>
          <input id="new-title" name="title" type="text" maxlength="60" autocomplete="off" aria-describedby="new-title-help">
          <p class="p-help" id="new-title-help">60자 이내로 적습니다.</p>
        </div>
        <div class="p-field p-span-2">
          <label for="new-summary">요청 내용 요약 ${req}</label>
          <textarea id="new-summary" name="summary" rows="4"></textarea>
        </div>
        <div class="p-field">
          <label for="new-category">구분 ${req}</label>
          <select id="new-category" name="category">${selectOptions([['', '선택'], ...CATEGORIES.map(x => [x, x])], '')}</select>
        </div>
        <fieldset class="p-field p-radios">
          <legend>처리 구분 ${req}</legend>
          ${HANDLINGS.map((h, i) => `<label for="new-handling-${i}"><input type="radio" id="new-handling-${i}" name="handling" value="${h}"> ${h}</label>`).join('')}
        </fieldset>
        <div class="p-field p-span-2">
          <label for="new-note">처리 메모</label>
          <textarea id="new-note" name="note" rows="3" aria-describedby="new-note-help"></textarea>
          <p class="p-help" id="new-note-help">확인한 내용이나 PM에게 넘길 내용을 적습니다.</p>
        </div>
      </div>
      <p class="p-readonly">접수일시: 저장할 때 자동 기록 / 처리자: ${esc(me.name)} (${esc(me.department_name)})</p>
      <div class="p-form-actions">
        <button type="submit" class="p-btn p-btn-primary">저장</button>
        <button type="button" class="p-btn" data-nav="requests">취소</button>
      </div>
    </form>`;
  }

  function parseTaskIds(text) {
    return [...new Set(String(text || '').split(/[\s,，、]+/).map(x => x.trim().toUpperCase()).filter(Boolean))];
  }

  function submitRequestForm(form) {
    const f = form.elements;
    const values = {
      channel: f.channel.value,
      requester: f.requester.value,
      project: f.project.value,
      tasks: parseTaskIds(f.tasks.value),
      title: f.title.value.trim(),
      summary: f.summary.value.trim(),
      category: f.category.value,
      handling: form.querySelector('input[name="handling"]:checked')?.value || '',
      note: f.note.value.trim(),
    };
    const errors = [];
    const bad = new Set();
    const need = (ok, fieldName, message) => { if (!ok) { errors.push(message); bad.add(fieldName); } };
    need(values.channel, 'channel', '접수 경로를 선택하세요.');
    need(values.requester, 'requester', '요청자를 선택하세요.');
    need(values.project, 'project', '프로젝트를 선택하세요.');
    need(values.title, 'title', '요청 제목을 입력하세요.');
    need(values.title.length <= 60, 'title', '요청 제목은 60자 이내로 입력하세요.');
    need(values.summary, 'summary', '요청 내용 요약을 입력하세요.');
    need(values.category, 'category', '구분을 선택하세요.');
    need(values.handling, 'handling', '처리 구분을 선택하세요.');
    if (values.tasks.length) {
      if (!values.project) {
        need(false, 'tasks', '관련 업무 번호를 확인하려면 프로젝트를 먼저 선택하세요.');
      } else {
        for (const id of values.tasks) {
          const t = taskById[id];
          need(t && t.project_id === values.project, 'tasks', `${id} 는 ${projectName(values.project)}의 업무 번호가 아닙니다.`);
        }
      }
    }
    if (['일정 변경', '범위 변경'].includes(values.category) && values.handling === '사실 확인 답변') {
      need(false, 'handling', "일정 변경과 범위 변경은 처리 구분을 'PM 판단 필요'로 등록해야 합니다.");
    }

    form.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
    const box = $('#new-errors');
    if (errors.length) {
      for (const key of bad) {
        form.querySelectorAll(`[name="${key}"]`).forEach(el => el.setAttribute('aria-invalid', 'true'));
      }
      box.innerHTML = `<p class="p-errors-title">입력 내용을 확인하세요. (${errors.length}건)</p><ul>${errors.map(e => `<li>${esc(e)}</li>`).join('')}</ul>`;
      box.hidden = false;
      box.focus();
      return;
    }
    box.hidden = true;
    box.innerHTML = '';

    const existing = allRequests();
    const entry = {
      id: nextRequestId(),
      received_at: replayTimestamp(existing.map(r => r.received_at)),
      channel: values.channel,
      requester_id: values.requester,
      project_id: values.project,
      title: values.title,
      summary: values.summary,
      category: values.category,
      task_ids: values.tasks,
      handling: values.handling,
      status: values.handling === '사실 확인 답변' ? '확인 완료' : 'PM 검토 중',
      handler_id: me.id,
      source_email_id: null,
      note: values.note,
      local: true,
    };
    if (!saveLocal([...loadLocal(), entry])) return;
    resetArmed = false;
    renderReset();
    go({view: 'requests'}, {flash: entry.id});
  }

  /* ---------- Screen 3: 작업 현황 ---------- */

  const taskStatuses = () => [...new Set(D.tasks.map(t => t.status_at_baseline))];
  function sortedTasks() {
    return [...D.tasks].sort((a, b) =>
      (projectOrder[a.project_id] ?? 99) - (projectOrder[b.project_id] ?? 99) ||
      a.id.localeCompare(b.id, 'en', {numeric: true}));
  }
  function filterTasks(s) {
    const q = s.q.trim().toLowerCase();
    return sortedTasks().filter(t => {
      if (s.project && t.project_id !== s.project) return false;
      if (s.status === '__open' && !isOpenTask(t)) return false;
      if (s.status && s.status !== '__open' && t.status_at_baseline !== s.status) return false;
      if (q) {
        const hay = [t.id, t.title, name(t.owner_id), name(t.reviewer_id)].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }
  function renderTasks(s) {
    const rows = filterTasks(s);
    let pageParam = s.page;
    if (s.task && !s.page) {
      const idx = rows.findIndex(t => t.id === s.task);
      if (idx >= 0) pageParam = String(Math.floor(idx / TASK_PAGE_SIZE) + 1);
    }
    const pg = paginate(rows, pageParam, TASK_PAGE_SIZE);
    const filters = searchPanel('f-tasks', [
      field('tk-project', '프로젝트', `<select id="tk-project" name="project">${projectOptions(s.project)}</select>`),
      field('tk-status', '상태', `<select id="tk-status" name="status">${selectOptions([['', '전체'], ['__open', '완료 제외'], ...taskStatuses().map(x => [x, x])], s.status)}</select>`),
      field('tk-q', '검색어', `<input id="tk-q" name="q" type="search" value="${esc(s.q)}" placeholder="업무 번호, 업무명, 담당자" autocomplete="off">`),
    ].join(''));
    const project = projects[s.project];
    let summary = '';
    if (project) {
      const all = D.tasks.filter(t => t.project_id === project.id);
      summary = `<p class="p-summary">${esc(project.short_name)} / PM ${esc(name(project.pm_id))} / 목표일 ${fmtMD(project.target_date)} / 업무 ${all.length}건 중 완료 ${all.length - all.filter(isOpenTask).length}건</p>`;
    }
    const body = pg.rows.map(t => `<tr class="${t.id === s.task ? 'p-row-selected' : ''}">
        <td class="p-nowrap"><button type="button" class="p-link" data-select-task="${esc(t.id)}" ${t.id === s.task ? 'aria-current="true"' : ''}>${esc(t.id)}</button></td>
        <td>${esc(projectName(t.project_id))}</td>
        <td class="p-wide">${esc(t.title)}</td>
        <td class="p-nowrap">${esc(name(t.owner_id))}</td>
        <td class="p-nowrap">${esc(personLabel(t.reviewer_id))}</td>
        <td class="p-nowrap">${fmtMD(t.start_date)}</td>
        <td class="p-nowrap">${fmtMD(t.end_date)}</td>
        <td class="p-nowrap">${badge(t.status_at_baseline)}</td>
        <td>${esc((t.dependency_ids || []).join(', ') || '-')}</td>
        <td class="p-num">${esc(t.effort_hours ?? '-')}</td>
      </tr>`).join('');
    return `${filters}
      ${summary}
      <div class="p-toolbar"><p class="p-count">총 ${rows.length}건</p></div>
      <div class="p-table-wrap">
        <table class="p-grid">
          <caption class="sr-only">작업 현황 목록</caption>
          <thead><tr>
            ${['업무 번호', '프로젝트', '업무명', '실행 담당', '검토 담당', '시작일', '마감일', '상태', '선행 업무', '공수(시간)'].map(h => `<th scope="col">${h}</th>`).join('')}
          </tr></thead>
          <tbody>${body || '<tr><td colspan="10" class="p-empty">조건에 맞는 업무가 없습니다.</td></tr>'}</tbody>
        </table>
      </div>
      ${pager(pg, '작업 현황')}
      ${s.task ? taskDetail(s.task) : ''}`;
  }

  function miniTable(caption, headers, rows, emptyText) {
    if (!rows.length) return `<p class="p-muted">${emptyText}</p>`;
    return `<table class="p-grid p-grid-mini">
      <caption class="sr-only">${esc(caption)}</caption>
      <thead><tr>${headers.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(cells => `<tr>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody>
    </table>`;
  }
  const taskButton = id => `<button type="button" class="p-link" data-select-task="${esc(id)}">${esc(id)}</button>`;

  function taskDetail(id) {
    const t = taskById[id];
    if (!t) return `<section class="p-detail" aria-label="업무 상세"><h2 class="p-detail-title" tabindex="-1">업무 상세</h2><p>업무 번호 ${esc(id)} 를 찾을 수 없습니다.</p></section>`;
    const preds = (t.dependency_ids || []).map(d => taskById[d]).filter(Boolean);
    const succs = sortedTasks().filter(x => (x.dependency_ids || []).includes(t.id));
    const documents = (t.document_ids || []).map(d => docs[d]?.title || d);
    const requests = allRequests().filter(r => (r.task_ids || []).includes(t.id));
    const info = [
      ['업무', `${esc(t.id)} ${esc(t.title)}`],
      ['프로젝트', esc(projectName(t.project_id))],
      ['상태', badge(t.status_at_baseline)],
      ['기간', `${fmtMD(t.start_date)} ~ ${fmtMD(t.end_date)}`],
      ['실행 담당', esc(personLabel(t.owner_id))],
      ['검토 담당', esc(personLabel(t.reviewer_id))],
      ['공수', `${esc(t.effort_hours ?? '-')}시간`],
      ['완료 조건', esc(t.acceptance || '-')],
    ];
    return `<section class="p-detail" aria-label="업무 상세">
      <div class="p-detail-head">
        <h2 class="p-detail-title" tabindex="-1">업무 상세: ${esc(t.id)} ${esc(t.title)}</h2>
        <button type="button" class="p-btn p-btn-small" data-close-detail>상세 닫기</button>
      </div>
      <table class="p-def">
        <caption class="sr-only">업무 ${esc(t.id)} 기본 정보</caption>
        <tbody>${info.map(([k, v]) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`).join('')}</tbody>
      </table>
      <div class="p-detail-cols">
        <div>
          <h3>선행 업무</h3>
          ${miniTable(`${t.id} 선행 업무`, ['업무 번호', '업무명', '상태', '마감'],
            preds.map(p => [taskButton(p.id), esc(p.title), badge(p.status_at_baseline), fmtMD(p.end_date)]), '선행 업무가 없습니다.')}
        </div>
        <div>
          <h3>후행 업무</h3>
          ${miniTable(`${t.id} 후행 업무`, ['업무 번호', '업무명', '실행 담당', '마감', '상태'],
            succs.map(x => [taskButton(x.id), esc(x.title), esc(name(x.owner_id)), fmtMD(x.end_date), badge(x.status_at_baseline)]), '이 업무를 기다리는 후행 업무가 없습니다.')}
        </div>
      </div>
      <div class="p-detail-cols">
        <div>
          <h3>결과 문서</h3>
          ${documents.length ? `<ul class="p-plain-list">${documents.map(d => `<li>${esc(d)}</li>`).join('')}</ul>` : '<p class="p-muted">연결된 문서가 없습니다.</p>'}
        </div>
        <div>
          <h3>고객 요청</h3>
          ${requests.length
            ? `<ul class="p-plain-list">${requests.map(r => `<li><button type="button" class="p-link" data-open-request="${esc(r.id)}">${esc(r.id)} ${esc(r.title)}</button> ${badge(r.status)}</li>`).join('')}</ul>`
            : '<p class="p-muted">이 업무와 연결된 고객 요청이 없습니다.</p>'}
        </div>
      </div>
    </section>`;
  }

  /* ---------- Screen 4: 담당자 일정 ---------- */

  function weekOptions() {
    const base = kstDate(D.meta.baseline_at);
    const dow = weekdayIndex(base);
    const firstMonday = addDays(base, ((8 - dow) % 7) || 7); // first Monday strictly after the baseline date
    return {defaultWeek: firstMonday, weeks: [-7, 0, 7, 14].map(n => addDays(firstMonday, n))};
  }
  const weekLabel = mon => `${fmtMD(mon)} ~ ${fmtMD(addDays(mon, 4))} 주`;

  function personWeek(p, mon) {
    const days = WEEKDAYS.map((_, i) => addDays(mon, i));
    const open = D.tasks.filter(t => t.owner_id === p.id && isOpenTask(t));
    const att = attendance().filter(a => a.person_id === p.id);
    let deadlines = 0;
    const cells = days.map(day => {
      const due = open.filter(t => t.end_date === day).sort((a, b) => a.id.localeCompare(b.id, 'en', {numeric: true}));
      deadlines += due.length;
      const absences = att.filter(a => a.start_date <= day && day <= (a.end_date || a.start_date));
      const lines = [
        ...due.map(t => `<span class="p-cell-line">${esc(t.id)} 마감</span>`),
        ...absences.map(a => `<span class="p-cell-line p-att p-att-${esc(a.kind)}">${esc(a.kind)}: ${esc(a.label)}</span>`),
      ];
      return lines.length ? lines.join('') : '<span class="p-dash">-</span>';
    });
    const remaining = open.filter(t => t.end_date >= mon).reduce((sum, t) => sum + (Number(t.effort_hours) || 0), 0);
    return {cells, deadlines, remaining};
  }

  function renderSchedule(s) {
    const {defaultWeek, weeks} = weekOptions();
    const week = weeks.includes(s.week) ? s.week : defaultWeek;
    const project = projects[s.project];
    const rowsAll = internalPeople
      .filter(p => (!project || project.stakeholder_ids.includes(p.id)) && (!s.dept || p.department_id === s.dept))
      .sort((a, b) => (deptOrder[a.department_id] ?? 99) - (deptOrder[b.department_id] ?? 99) || a.name.localeCompare(b.name, 'ko'));
    const pg = paginate(rowsAll, s.page, SCHEDULE_PAGE_SIZE);
    const wi = weeks.indexOf(week);
    const filters = searchPanel('f-schedule', [
      field('sc-week', '주', `<select id="sc-week" name="week">${selectOptions(weeks.map(w => [w, weekLabel(w)]), week)}</select>`),
      field('sc-project', '프로젝트', `<select id="sc-project" name="project">${projectOptions(s.project)}</select>`),
      field('sc-dept', '부서', `<select id="sc-dept" name="dept">${selectOptions([['', '전체'], ...D.departments.map(d => [d.id, d.name])], s.dept)}</select>`),
    ].join(''));
    const days = WEEKDAYS.map((_, i) => addDays(week, i));
    const body = pg.rows.map(p => {
      const w = personWeek(p, week);
      return `<tr class="${p.id === s.person ? 'p-row-selected' : ''}">
        <th scope="row" class="p-nowrap"><button type="button" class="p-link" data-select-person="${esc(p.id)}" ${p.id === s.person ? 'aria-current="true"' : ''}>${esc(p.name)}</button></th>
        <td>${esc(p.department_name)}</td>
        ${w.cells.map(c => `<td class="p-day">${c}</td>`).join('')}
        <td class="p-num">${w.deadlines}건</td>
        <td class="p-num">${w.remaining}</td>
      </tr>`;
    }).join('');
    return `${filters}
      <div class="p-toolbar">
        <p class="p-count">${esc(weekLabel(week))} / 총 ${rowsAll.length}명</p>
        <div class="p-week-nav" role="group" aria-label="주 이동">
          <button type="button" class="p-btn" data-week-step="-1" ${wi <= 0 ? 'disabled' : ''}>이전 주</button>
          <button type="button" class="p-btn" data-week-step="1" ${wi >= weeks.length - 1 ? 'disabled' : ''}>다음 주</button>
        </div>
      </div>
      <div class="p-table-wrap">
        <table class="p-grid p-schedule">
          <caption class="sr-only">담당자 주간 일정 ${esc(weekLabel(week))}</caption>
          <thead><tr>
            <th scope="col">담당자</th><th scope="col">소속</th>
            ${days.map((d, i) => `<th scope="col">${WEEKDAYS[i]} ${fmtMD(d)}</th>`).join('')}
            <th scope="col">주간 마감</th><th scope="col">남은 공수(시간)</th>
          </tr></thead>
          <tbody>${body || '<tr><td colspan="9" class="p-empty">조건에 맞는 담당자가 없습니다.</td></tr>'}</tbody>
        </table>
      </div>
      ${pager(pg, '담당자 일정')}
      <p class="p-legend">
        <span><strong>AT-08 마감</strong>: 그날 마감인 완료 전 업무 (실행 담당 기준)</span>
        <span><span class="p-att p-att-inline">연차 / 교육 / 외근</span>: 근태 등록 내용</span>
        <span><strong>남은 공수</strong>: 주 시작일 이후 마감인 완료 전 업무의 공수 합계</span>
        ${attendance().length ? '' : '<span>근태 등록 자료가 아직 없습니다.</span>'}
      </p>
      ${s.person ? personDetail(s.person) : ''}`;
  }

  function personDetail(id) {
    const p = people[id];
    if (!p) return `<section class="p-detail" aria-label="담당자 상세"><h2 class="p-detail-title" tabindex="-1">담당자 상세</h2><p>담당자를 찾을 수 없습니다.</p></section>`;
    const open = sortedTasks().filter(t => t.owner_id === id && isOpenTask(t))
      .sort((a, b) => a.end_date.localeCompare(b.end_date) || a.id.localeCompare(b.id, 'en', {numeric: true}));
    const att = attendance().filter(a => a.person_id === id).sort((a, b) => a.start_date.localeCompare(b.start_date));
    return `<section class="p-detail" aria-label="담당자 상세">
      <div class="p-detail-head">
        <h2 class="p-detail-title" tabindex="-1">담당자 상세: ${esc(p.name)} / ${esc(p.department_name)} / ${esc(p.role)}</h2>
        <button type="button" class="p-btn p-btn-small" data-close-detail>상세 닫기</button>
      </div>
      <h3>완료 전 업무 (${open.length}건)</h3>
      ${miniTable(`${p.name} 완료 전 업무`, ['업무 번호', '프로젝트', '업무명', '마감', '상태'],
        open.map(t => [esc(t.id), esc(projectName(t.project_id)), esc(t.title), fmtMD(t.end_date), badge(t.status_at_baseline)]), '완료 전 업무가 없습니다.')}
      <h3>근태 (${att.length}건)</h3>
      ${miniTable(`${p.name} 근태`, ['구분', '기간', '내용'],
        att.map(a => [esc(a.kind), a.end_date && a.end_date !== a.start_date ? `${fmtMD(a.start_date)} ~ ${fmtMD(a.end_date)}` : fmtMD(a.start_date), esc(a.label)]), '등록된 근태가 없습니다.')}
    </section>`;
  }

  /* ---------- events ---------- */

  function formParams(form) {
    const out = {};
    for (const [k, v] of new FormData(form)) out[k] = String(v).trim();
    return out;
  }

  document.addEventListener('submit', e => {
    const form = e.target;
    if (!form.closest('#p-main')) return;
    e.preventDefault();
    const s = readState();
    if (form.id === 'f-new') submitRequestForm(form);
    else if (form.id === 'f-requests') go({view: 'requests', ...formParams(form)});
    else if (form.id === 'f-tasks') go({view: 'tasks', ...formParams(form)});
    else if (form.id === 'f-schedule') go({view: 'schedule', ...formParams(form), person: s.person});
  });

  document.addEventListener('click', e => {
    const el = e.target.closest('button, a');
    if (!el || el.disabled) return;
    const s = readState();
    const d = el.dataset;

    if (d.nav) {
      go({view: d.nav});
    } else if (d.clearFilters !== undefined) {
      go({view: s.view});
    } else if (d.openRequest) {
      go({view: 'request', id: d.openRequest});
    } else if (d.gotoTask) {
      go({view: 'tasks', project: d.gotoProject, task: d.gotoTask});
    } else if (d.selectTask) {
      go({...s, task: d.selectTask}, {focus: '.p-detail-title'});
    } else if (d.selectPerson) {
      go({...s, person: d.selectPerson}, {focus: '.p-detail-title'});
    } else if (d.closeDetail !== undefined) {
      go({...s, task: '', person: ''});
    } else if (d.pager) {
      const cur = Number(s.page) || Number(($('.p-pager span')?.textContent || '1').split('/')[0]) || 1;
      go({...s, page: String(cur + (d.pager === 'next' ? 1 : -1))}, {focus: `[data-pager="${d.pager}"]`});
    } else if (d.weekStep) {
      const {defaultWeek, weeks} = weekOptions();
      const cur = weeks.includes(s.week) ? s.week : defaultWeek;
      const next = weeks[weeks.indexOf(cur) + Number(d.weekStep)];
      if (next) go({...s, week: next, page: ''}, {focus: `[data-week-step="${d.weekStep}"]`});
    } else if (d.reset) {
      if (d.reset === 'arm') {
        resetArmed = true;
        renderReset();
        $('[data-reset="confirm"]').focus();
      } else if (d.reset === 'cancel') {
        resetArmed = false;
        renderReset();
        $('[data-reset="arm"]').focus();
      } else if (d.reset === 'confirm') {
        const count = loadLocal().length;
        try { localStorage.removeItem(LOCAL_KEY); } catch { /* ignore */ }
        resetArmed = false;
        renderReset(`시연 입력 ${count}건을 지웠습니다.`);
        const viewingLocal = s.view === 'request' && !seedRequests().some(r => r.id === s.id);
        if (viewingLocal) go({view: 'requests'});
        else { flashId = null; render(false); }
        $('[data-reset="arm"]').focus();
      }
    }
  });

  window.addEventListener('popstate', () => {
    flashId = null;
    render();
  });

  shell();
  render();
})();
