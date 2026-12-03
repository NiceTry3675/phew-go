// 이전 본문이 있는 자료만 변경으로 표시한다. 원문만 있는 파일에는 삭제 줄을 만들지 않는다.
const escape = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const lines = text => text === '' ? [] : String(text).replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');

export function diffLines(before, after) {
  const a = lines(before), b = lines(after), out = [];
  let start = 0, ae = a.length, be = b.length;
  while (start < ae && start < be && a[start] === b[start]) {
    out.push({kind:'context', text:a[start], old:start + 1, next:start + 1}); start++;
  }
  while (ae > start && be > start && a[ae - 1] === b[be - 1]) { ae--; be--; }
  // 큰 첨부도 화면을 멈추지 않도록 중간 부분이 길면 삭제와 추가 묶음으로 표시한다.
  const n = ae - start, m = be - start;
  const dp = n * m <= 250000 ? Array.from({length:n + 1}, () => new Uint32Array(m + 1)) : null;
  if (dp) for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    dp[i][j] = a[start+i] === b[start+j] ? dp[i+1][j+1] + 1 : Math.max(dp[i+1][j], dp[i][j+1]);
  let i = start, j = start;
  while (i < ae || j < be) {
    if (i < ae && j < be && a[i] === b[j]) { out.push({kind:'context',text:a[i],old:++i,next:++j}); }
    else if (i < ae && (j === be || !dp || dp[i-start+1][j-start] >= dp[i-start][j-start+1]))
      out.push({kind:'remove',text:a[i],old:++i,next:''});
    else out.push({kind:'add',text:b[j],old:'',next:++j});
  }
  while (i < a.length) out.push({kind:'context',text:a[i],old:++i,next:++j});
  return out;
}

export function filePreview(file) {
  if (typeof file.beforeText !== 'string') return `<pre class="source-code">${escape(file.text)}</pre>`;
  const rows = diffLines(file.beforeText, file.text), adds = rows.filter(r => r.kind === 'add').length,
    removes = rows.filter(r => r.kind === 'remove').length;
  return `<section class="source-diff" aria-label="파일 변경 비교"><header class="diff-head"><b>변경 내용</b><span class="diff-stat" data-kind="remove">−${removes} 삭제</span><span class="diff-stat" data-kind="add">+${adds} 추가</span></header>
    <p class="diff-legend">이전 → 현재${adds || removes ? '' : ' / 변경 없음'}</p><div class="diff-code" tabindex="0" role="region" aria-label="변경 전후 코드">${rows.map(r => `<div class="diff-line" data-kind="${r.kind}"><span class="diff-num" aria-label="이전 줄">${r.old}</span><span class="diff-num" aria-label="현재 줄">${r.next}</span><span class="diff-sign" aria-label="${{add:'추가',remove:'삭제',context:'유지'}[r.kind]}">${{add:'+',remove:'−',context:' '}[r.kind]}</span><code>${escape(r.text) || ' '}</code></div>`).join('')}</div></section>`;
}
