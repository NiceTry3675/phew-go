'use strict';
// Phew 도우미 (목업). 메일과 메신저 화면 안에서, 열어 둔 대화에 이어진 업무를 업무 카드 초안으로 보여 주고 물으면 기록에서 찾아 답한다.
// 대화를 열지 않았을 때와 그 밖의 화면(PC 파일, 업무포털, 첫 화면)에서는 담당이 기한 전에 자리를 비우는 업무를 먼저 보여 준다.
// 값은 이 가상 데이터의 과업, 문서, 근태, 요청 대장 기록에서 그대로 가져온다. 기록에 없는 값은 지어내지 않고 입력 필요로 남긴다.
// 저장과 요청은 이 브라우저에만 남는 시연이다. 실제 메일이나 메시지를 보내지 않는다.
(() => {
  const page = document.querySelector('script[data-page]')?.dataset.page;
  const PLACE = { gmail: '메일', slack: '메신저', files: 'PC 파일', portal: '업무포털', library: '업무 화면' };
  if (!PLACE[page] || !window.PHEW_DATA) return;
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'phew-assist.css'; document.head.append(css);
  const tasks = Object.fromEntries(D.tasks.map((t) => [t.id, t]));
  const base = String(D.meta.baseline_at || '').slice(0, 10);
  const KEY = 'phew-office-assist-v1:' + window.officeApi.scenario;
  const st = storage.read(KEY, { open: false, saved: [], asked: [] });
  if (!Array.isArray(st.saved)) st.saved = [];
  if (!Array.isArray(st.asked)) st.asked = [];
  if (new URLSearchParams(location.search).get('phew') === 'open') st.open = true; // 주소로 펼쳐 둔 채 열 때
  let pick = null, answer = null, busy = false, draft = '', sig = '';
  const day = (iso) => shortDate(iso + 'T09:00:00+09:00');
  const left = (iso) => Math.round((Date.parse(iso) - Date.parse(base)) / 864e5);
  // 받침이 있으면 이에요, 없으면 예요
  const be = (s) => { const m = String(s).match(/[가-힣](?=[^가-힣]*$)/); return m && (m[0].charCodeAt(0) - 0xac00) % 28 === 0 ? '예요' : '이에요'; };
  const person = (id) => (people[id] ? `<button type="button" class="phx-person" data-person="${esc(id)}">${esc(name(id))} 님</button>` : '<span class="phx-need">기록에 없음</span>');
  const MARK = { ok: ['circle-check', '채워짐'], need: ['circle-alert', '입력 필요'], check: ['circle-help', '확인 필요'] };
  const mark = (s) => `<span class="phx-mark" data-s="${s}" title="${MARK[s][1]}">${icon(MARK[s][0])}<span class="phx-sr">${MARK[s][1]}, </span></span>`;
  const host = document.createElement('aside'); host.id = 'phx'; host.setAttribute('aria-label', 'Phew 도우미'); document.body.append(host);

  // 지금 보고 있는 것: 메일 대화 하나, 메신저 스레드 하나, 메신저 채널, 또는 메일함
  function context() {
    if (page !== 'gmail' && page !== 'slack') return { kind: 'home', id: page, title: PLACE[page], projects: [], records: [] };
    if (page === 'gmail') {
      const home = { kind: 'home', id: 'inbox', title: '메일함', projects: [], records: [] };
      if (typeof opened === 'undefined' || !opened) return home;
      const ms = [...D.emails, ...(gs.sent || [])].filter((m) => m.thread_id === opened).sort((a, b) => String(a.sent_at).localeCompare(String(b.sent_at)));
      if (!ms.length) return home;
      return { kind: 'thread', id: opened, title: ms[0].subject, projects: [...new Set(ms.flatMap((m) => m.project_ids || []))],
        records: ms.map((m) => ({ id: m.id, type: '메일', who: m.sender_id, at: m.sent_at, text: `${m.subject} ${m.body}`, url: `gmail.html?mail=${encodeURIComponent(m.id)}`, r: m })) };
    }
    const c = channel(), all = allMessages(), rec = (m) => ({ id: m.id, type: '메시지', who: m.sender_id, at: m.at, text: m.text, url: `slack.html?message=${encodeURIComponent(m.id)}`, r: m });
    if (thread) {
      const ms = all.filter((m) => m.id === thread || m.thread_root_id === thread).sort((a, b) => a.at.localeCompare(b.at));
      if (ms.length) return { kind: 'thread', id: thread, title: ms[0].text.split('\n')[0].slice(0, 60), projects: c?.project_id ? [c.project_id] : [], records: ms.map(rec) };
    }
    return { kind: 'channel', id: ss.channel, title: `${c?.kind === 'dm' ? '' : '#'}${c?.name || ss.channel}`, projects: c?.project_id ? [c.project_id] : [], records: all.filter((m) => m.channel_id === ss.channel).map(rec) };
  }
  // 담당이 기한 전에 자리를 비우는 날. 기한 날에 자리에 없는데 이어받을 사람이 기록에 없으면 빈자리, 그 전에 비우는 날이 있으면 확인 필요다.
  const live = (t) => t.status_at_baseline !== '완료';
  const awayOf = (t) => (D.attendance || []).filter((a) => a.person_id === t.owner_id && a.end_date >= base && a.start_date <= t.end_date);
  const gapOf = (t) => live(t) && awayOf(t).some((a) => a.end_date >= t.end_date);
  const softOf = (t) => live(t) && !gapOf(t) && awayOf(t).length > 0;
  const awayText = (t) => awayOf(t).map((a) => `${day(a.start_date)} ${a.label}`).join(', ');
  // 이어진 업무. 기록이 과업을 가리키면 근거가 확인된 것이고(sure), 글의 낱말이 과업 이름과 겹칠 뿐이면 추정이다(guess).
  // 대화 하나가 아니라 메일함이나 채널을 보고 있으면, 담당이 기한 전에 자리를 비우는 업무도 함께 보여 준다(risk). 채널에 프로젝트가 있으면 그 프로젝트만.
  function linked(ctx) {
    const sure = new Set(), guess = new Set(), order = (a, b) => tasks[a].end_date.localeCompare(tasks[b].end_date);
    for (const x of ctx.records) for (const id of x.r.retrieval?.task_ids || []) if (tasks[id]) sure.add(id);
    for (const q of D.customer_requests || []) if (ctx.records.some((x) => x.id === q.source_email_id)) for (const id of q.task_ids || []) if (tasks[id]) sure.add(id);
    if (!sure.size && ctx.records.length) {
      const text = ctx.records.map((x) => x.text).join(' ');
      for (const t of D.tasks) {
        if (!ctx.projects.includes(t.project_id)) continue;
        const words = t.title.split(/\s+/).filter((w) => w.length >= 2), hit = words.filter((w) => text.includes(w)).length;
        if (words.length && hit >= Math.min(2, words.length)) guess.add(t.id);
      }
    }
    const s = [...sure].sort(order), g = [...guess].sort(order).slice(0, 4), had = new Set([...s, ...g]);
    const risk = ctx.kind === 'thread' ? [] : D.tasks.filter((t) => !had.has(t.id) && live(t) && awayOf(t).length && (!ctx.projects.length || ctx.projects.includes(t.project_id))).map((t) => t.id).sort(order).slice(0, 8);
    return { sure: s, guess: g, risk, how: (id) => (s.includes(id) ? 'sure' : g.includes(id) ? 'guess' : 'risk') };
  }
  const WHY = { sure: ['link', '이 대화의 기록이 이 업무를 가리켜요'], guess: ['circle-help', '낱말이 겹쳐서 고른 추정이에요. 맞는지 확인이 필요해요'], risk: ['calendar-x', '담당이 기한 전에 자리를 비워서 보여 드려요'] };

  function cardHTML(t, how, ctx) {
    const p = projects[t.project_id], as = p?.assignments?.find((a) => a.person_id === t.owner_id), done = !live(t), gap = gapOf(t), soft = softOf(t);
    const deps = (t.dependency_ids || []).map((id) => tasks[id]).filter(Boolean), dl = left(t.end_date), docsOf = (t.document_ids || []).filter((id) => docs[id]);
    const rows = [
      ['무엇을', t.acceptance ? 'ok' : 'need', `<b>${esc(t.title)}</b>${t.acceptance ? `<small>끝났다고 보는 기준: ${esc(t.acceptance)}</small>` : '<small class="phx-need">끝났다고 보는 기준이 기록에 없어요</small>'}`],
      ['왜', p?.goal ? 'ok' : 'need', p?.goal ? `${esc(p.goal)}<small>프로젝트 목표에서 가져왔어요</small>` : '<span class="phx-need">입력 필요</span>'],
      ['언제', 'ok', `<b>${esc(day(t.end_date))}까지</b><small>${done ? '끝난 일이에요' : dl < 0 ? `${-dl}일 지났어요` : dl === 0 ? '오늘이에요' : `${dl}일 남았어요`}. 지금 상태는 ${esc(t.status_at_baseline)}</small>`],
      ['누가', gap ? 'need' : soft ? 'check' : 'ok', `<span>담당 ${person(t.owner_id)}${as ? `<small>${esc(as.role)}</small>` : ''}</span><span>검토 ${person(t.reviewer_id)}</span>${gap ? `<small class="phx-need">담당이 기한 날에 자리에 없어요 (${esc(awayText(t))}). 이어받을 사람이 기록에 없어요</small>` : soft ? `<small class="phx-warn">담당이 기한 전에 자리를 비우는 날이 있어요 (${esc(awayText(t))})</small>` : ''}`],
      ['어디서', docsOf.length ? 'ok' : 'need', docsOf.length ? docsOf.map((id) => `<span class="phx-doc">${docChip(id)}<small>${esc(docs[id].relative_path || '')}</small></span>`).join('') : '<span class="phx-need">이어진 문서가 기록에 없어요</span>'],
      ['어떻게', 'need', `${deps.length ? `<span>먼저 끝나야 하는 일: ${deps.map((d) => `${esc(d.title)} (${esc(d.status_at_baseline)})`).join(', ')}</span>` : ''}<small class="phx-need">하는 순서와 판단 기준은 기록에 없어요. 담당에게 채워 달라고 할 수 있어요</small>`],
    ];
    const need = rows.filter((r) => r[1] === 'need').map((r) => r[0]), saved = st.saved.includes(t.id), asked = st.asked.includes(t.id);
    const n = ctx.records.length + docsOf.length, from = ctx.kind === 'thread' ? `이 대화의 ${ctx.records[0]?.type || '기록'} ${ctx.records.length}건, ` : how === 'risk' ? '' : `이 채널의 메시지 ${ctx.records.length}건, `;
    return `<article class="phx-card" data-gap="${gap}">
      <header><span class="phx-proj">${esc(p?.short_name || t.project_id)}</span><span class="phx-state" data-s="${gap ? 'gap' : need.length || soft ? 'check' : 'ok'}">${gap ? '빈자리' : need.length || soft ? '확인 필요' : '이어짐'}</span></header>
      <p class="phx-link" data-how="${how}">${icon(WHY[how][0])}${WHY[how][1]}</p>
      <dl>${rows.map(([k, s, v]) => `<div data-s="${s}"><dt>${mark(s)}${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
      <p class="phx-src">${icon('file-search')}근거${how === 'risk' ? '' : ` ${n}건`}: ${from}${docsOf.length ? `문서 ${docsOf.length}건, ` : ''}과업 기록${awayOf(t).length ? ', 근태 기록' : ''}</p>
      <div class="phx-acts"><button type="button" class="phx-btn" data-primary data-phx="save" data-id="${esc(t.id)}"${saved ? ' disabled' : ''}>${icon(saved ? 'check' : 'square-stack')}${saved ? '업무 카드로 저장했어요' : '업무 카드로 저장'}</button>
        ${need.length ? `<button type="button" class="phx-btn" data-phx="askfill" data-id="${esc(t.id)}"${asked ? ' disabled' : ''}>${icon('send')}${asked ? `${esc(name(t.owner_id))} 님에게 요청했어요` : `입력 필요 ${need.length}칸 채워 달라고 하기`}</button>` : ''}</div>
    </article>`;
  }
  const rowHTML = (t, how) => `<li><button type="button" class="phx-row" data-phx="pick" data-id="${esc(t.id)}"><span class="phx-dot" data-s="${gapOf(t) ? 'gap' : live(t) ? 'check' : 'ok'}"></span><span class="phx-row-t"><b>${esc(t.title)}</b><small>${esc(name(t.owner_id))} 님, ${esc(day(t.end_date))}까지, ${esc(t.status_at_baseline)}${how === 'guess' ? ', 추정' : ''}</small>${awayOf(t).length && live(t) ? `<small class="${gapOf(t) ? 'phx-need' : 'phx-warn'}">${esc(awayText(t))}</small>` : ''}</span>${icon('chevron-right')}</button></li>`;

  // 묻는 말: 이 업무의 담당, 기한, 상태, 문서, 자리를 비우는 사람은 기록에서 바로 답하고, 그 밖의 말은 이 화면의 검색으로 찾는다
  async function reply(q, ctx, t) {
    // 통합 서비스에서는 같은 도메인의 인증된 AI를 사용한다. 독립 목업은 기록 조회로 남는다.
    try {
      const status = await fetch('/api/status', { signal: AbortSignal.timeout(3000) });
      if (status.ok && (await status.json()).ai) {
        const sources = [], add = (title, text) => sources.push({ id: `o${sources.length + 1}`, title, text: String(text).slice(0, 1200) });
        const linkedIds = linked(ctx), relevant = new Set([t?.id, ...linkedIds.sure, ...linkedIds.guess, ...linkedIds.risk]);
        const ordered = Object.values(tasks).sort((a, b) => Number(relevant.has(b.id)) - Number(relevant.has(a.id)));
        for (const record of ctx.records.slice(-8)) add(ctx.title || '열린 대화', JSON.stringify(record));
        if (t) for (const id of (t.document_ids || []).slice(0, 4)) if (docs[id]) add(docs[id].title, JSON.stringify(docs[id]));
        // 60개 업무를 모두 포함한다. 두 건씩 묶어 서버의 출처 개수 제한 안에 둔다.
        for (let i = 0; i < ordered.length; i += 2) {
          const pair = ordered.slice(i, i + 2);
          add(pair.map(task => task.title).join(' / '), pair.map(task => `업무 ${task.title}. 담당 ${name(task.owner_id)}, 검토 ${name(task.reviewer_id)}. 기한 ${task.end_date}. 상태 ${task.status_at_baseline}. ${task.acceptance || ''}`).join('\n'));
        }
        for (let i = 0; i < (D.attendance || []).length; i += 10) add('근태 기록', D.attendance.slice(i, i + 10).map(a => `${name(a.person_id)} ${a.start_date}~${a.end_date} ${a.label}`).join('\n'));
        const payload = { question: q.slice(0, 2000), context: `가상 업무 화면 ${ctx.title || PLACE[page]}. 기준일 ${base}. 일부 업무만 제공되므로 전체 건수를 추정하지 않는다.`, history: answer ? [{ role: 'user', text: answer.q }, { role: 'assistant', text: answer.text.slice(0, 1200) }] : [], sources };
        while (sources.length > 1 && new TextEncoder().encode(JSON.stringify(payload)).length > 60000) sources.pop();
        const response = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(310000) });
        if (response.ok) {
          const data = await response.json();
          if (data.answer) return { text: data.answer, src: `${data.model}: ${(data.citations || []).map(x => x.title).join(', ') || '추가 확인 필요'}`, hits: [] };
        }
      }
    } catch { /* 원래의 기록 조회는 계속 사용할 수 있다 */ }
    const fallback = await replyRecords(q, ctx, t);
    return { ...fallback, src: `기록 조회 답변 (AI 연결과 콕핏 로그인을 확인해 주세요). ${fallback.src}` };
  }
  async function replyRecords(q, ctx, t) {
    const who = /누가|누구|담당|책임|검토/.test(q), when = /언제|기한|마감|며칠|까지/.test(q), where = /어디|문서|파일|자료|링크/.test(q), status = /상태|진행|됐|끝났|어떻게\s*(돼|되)/.test(q), away = /비우|비워|비운|비는|휴가|연차|교육|외근|부재|자리에/.test(q);
    if (away) {
      const ids = new Set(ctx.records.map((x) => x.who)); if (t) { ids.add(t.owner_id); ids.add(t.reviewer_id); }
      const all = (D.attendance || []).filter((a) => a.end_date >= base), list = ctx.kind === 'thread' || t ? all.filter((a) => ids.has(a.person_id)) : all;
      return { text: list.length ? list.map((a) => `${name(a.person_id)} 님은 ${day(a.start_date)}${a.end_date !== a.start_date ? `부터 ${day(a.end_date)}까지` : '에'} ${a.label}${be(a.label)}.`).join(' ') : '이 대화에 나온 사람 가운데 자리를 비울 예정인 사람은 기록에 없어요.', src: '근태 기록', hits: [] };
    }
    if (t && (who || when || where || status)) {
      const bits = [], titles = (t.document_ids || []).map((id) => docs[id]?.title).filter(Boolean);
      if (who) bits.push(`담당은 ${name(t.owner_id)} 님이고 검토는 ${name(t.reviewer_id)} 님이에요.`);
      if (when) bits.push(`기한은 ${day(t.end_date)}${be(day(t.end_date))}.`);
      if (status) bits.push(`지금 상태는 ${t.status_at_baseline}${be(t.status_at_baseline)}.`);
      if (where) bits.push(titles.length ? `문서는 ${titles.join(', ')}${be(titles.at(-1))}.` : '이어진 문서가 기록에 없어요.');
      return { text: bits.join(' '), src: `과업 기록: ${t.title}`, hits: [] };
    }
    try {
      const r = await window.officeApi.search(q.slice(0, 200), { limit: 5, project_id: ctx.projects?.[0] }), hits = Array.isArray(r.data) ? r.data : [];
      return { text: hits.length ? `기록에서 ${r.meta?.total ?? hits.length}건을 찾았어요. 가까운 것부터 보여 드려요.` : '기록에서 찾지 못했어요. 없는 내용은 지어내지 않아요.', src: '메일, 메시지, 문서, 과업 검색', hits };
    } catch { return { text: '검색하지 못했어요. 서버 상태를 확인해 주세요.', src: '', hits: [] }; }
  }
  const KIND = { emails: '메일', 'slack-messages': '메시지', documents: '문서', files: '파일', tasks: '과업' };
  const answerHTML = (a) => `<div class="phx-answer" role="status"><p class="phx-q">${icon('corner-down-right')}<span>${esc(a.q)}</span><button type="button" class="phx-x" data-phx="unanswer" aria-label="답 닫기">${icon('x')}</button></p><p>${esc(a.text)}</p>
    ${a.hits.length ? `<ul class="phx-hits">${a.hits.map((h) => `<li>${h.url && h.source !== 'tasks' && h.source !== 'documents' ? `<a href="${esc(h.url.replace(/^\/office-demo\//, ''))}">` : '<span>'}<b>${esc(KIND[h.source] || h.source)}</b> ${esc(h.title || '')}${h.at ? `<small>${esc(shortDate(h.at))}</small>` : ''}${h.url && h.source !== 'tasks' && h.source !== 'documents' ? '</a>' : '</span>'}</li>`).join('')}</ul>` : ''}
    ${a.src ? `<small class="phx-from">${icon('database')}${esc(a.src)}</small>` : ''}</div>`;

  function render() {
    const ctx = context(), L = linked(ctx), ids = [...L.sure, ...L.guess, ...L.risk], tied = L.sure.length + L.guess.length;
    if (!ids.includes(pick)) pick = ids.length === 1 || (ctx.kind === 'thread' && ids.length) ? ids[0] : null;
    const t = pick ? tasks[pick] : null, gaps = ids.filter((id) => gapOf(tasks[id])).length, where = PLACE[page];
    const count = [tied ? `이어진 업무 ${tied}건` : '', L.risk.length ? `담당이 기한 전에 자리를 비우는 업무 ${L.risk.length}건` : '', gaps ? `<b>빈자리 ${gaps}건</b>` : ''].filter(Boolean).join(', ');
    const body = !ids.length ? `<p class="phx-empty">${ctx.kind !== 'home' ? '이 대화의 기록이 가리키는 업무가 없어요. 아래에서 물으면 기록에서 찾아볼게요.' : page === 'gmail' ? '메일을 열면 그 대화에 이어진 업무를 카드로 보여 드려요.' : '담당이 기한 전에 자리를 비우는 업무가 없어요. 아래에서 물으면 기록에서 찾아볼게요.'}</p>`
      : t ? `${ids.length > 1 ? `<button type="button" class="phx-back" data-phx="list">${icon('arrow-left')}업무 ${ids.length}건</button>` : ''}${cardHTML(t, L.how(t.id), ctx)}`
        : `<p class="phx-count">${count}</p><ul class="phx-list">${ids.map((id) => rowHTML(tasks[id], L.how(id))).join('')}</ul>`;
    const was = host.querySelector('.phx-body'), keep = was && was.dataset.pick === String(pick) ? was.scrollTop : 0; // 같은 카드를 다시 그릴 때는 읽던 자리를 지킨다
    host.dataset.open = String(!!st.open);
    host.innerHTML = `<button type="button" class="phx-fab" data-phx="toggle" data-gap="${gaps > 0}" aria-expanded="${!!st.open}" aria-label="Phew 도우미 열기${ids.length ? `, 업무 ${ids.length}건` : ''}${gaps ? `, 빈자리 ${gaps}건` : ''}">${icon('sparkles')}<span>Phew</span>${ids.length ? `<b>${ids.length}</b>` : ''}</button>
      <section class="phx-panel"${st.open ? '' : ' hidden'}>
        <header class="phx-head"><span><b>Phew 도우미</b><small>${esc(ctx.title || `${where} 안에서 돌아요`)}</small></span><button type="button" class="phx-x" data-phx="toggle" aria-label="닫기">${icon('x')}</button></header>
        <div class="phx-body" data-pick="${esc(String(pick))}">${body}</div>
        ${busy ? '<div class="phx-reply" role="status">관련 업무와 근거를 확인하고 있어요.</div>' : answer ? `<div class="phx-reply">${answerHTML(answer)}</div>` : ''}
        <form class="phx-ask"><input name="q" autocomplete="off" aria-label="Phew에게 묻기" placeholder="${t ? '누가 맡아요? 언제까지예요? 문서는 어디 있어요?' : '누가 자리를 비워요? 찾을 말을 적어도 돼요'}" value="${esc(draft)}"><button class="phx-btn" data-primary type="submit" aria-label="묻기"${busy ? ' disabled' : ''}>${icon('arrow-up')}</button></form>
        <p class="phx-note">시연용이에요. 값은 이 가상 데이터의 기록에서 가져오고, 없는 값은 입력 필요로 남겨요.</p>
      </section>`;
    icons();
    if (keep) host.querySelector('.phx-body').scrollTop = keep;
    return { ctx, t };
  }
  const signature = (ctx) => [page, ctx.kind, ctx.id, ctx.records?.length || 0, pick, st.open, st.saved.length, st.asked.length, busy, answer?.q, answer?.text].join('|');
  function update(force = false) {
    try {
      const ctx = context(), now = signature(ctx);
      if (!force && now === sig) return;
      if (`${ctx.kind}|${ctx.id}` !== sig.split('|').slice(1, 3).join('|')) answer = null; // 다른 대화로 옮기면 앞의 답은 지운다
      render(); sig = signature(ctx);
    } catch { /* 도우미가 깨져도 원래 화면은 그대로 돌아야 한다 */ }
  }
  host.addEventListener('click', (e) => {
    const b = e.target.closest('[data-phx]'); if (!b) return; // 문서와 사람 단추는 원래 화면이 연다
    e.stopPropagation();
    const a = b.dataset.phx, id = b.dataset.id;
    if (a === 'toggle') st.open = !st.open;
    else if (a === 'pick') pick = id;
    else if (a === 'list') pick = '';
    else if (a === 'unanswer') answer = null;
    else if (a === 'save' && tasks[id] && !st.saved.includes(id)) { st.saved.push(id); toast('업무 카드로 저장했어요. 이 브라우저에만 남는 시연이에요.'); }
    else if (a === 'askfill' && tasks[id] && !st.asked.includes(id)) { st.asked.push(id); toast(`${name(tasks[id].owner_id)} 님에게 빈칸을 채워 달라고 했어요. 실제로 보내지는 않는 시연이에요.`); }
    storage.write(KEY, st); update(true);
  });
  host.addEventListener('input', (e) => { if (e.target.name === 'q') draft = e.target.value; });
  host.addEventListener('keydown', (e) => e.stopPropagation()); // 원래 화면의 글쇠 단축과 섞이지 않게
  host.addEventListener('submit', async (e) => {
    e.preventDefault(); e.stopPropagation();
    const q = draft.trim(); if (!q || busy) return;
    const { ctx, t } = render(); busy = true; draft = ''; update(true);
    const mine = `${ctx.kind}|${ctx.id}|${pick}`, r = await reply(q, ctx, t);
    busy = false;
    const cur = context(); if (`${cur.kind}|${cur.id}|${pick}` === mine) answer = { q, ...r }; // 다른 대화나 업무로 옮겼으면 늦게 온 답은 쓰지 않는다
    update(true); host.querySelector('input[name="q"]')?.focus();
  });
  document.addEventListener('click', () => setTimeout(update, 40));
  document.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === 'Escape') setTimeout(update, 40); });
  setInterval(update, 1200);
  update(true);
})();
