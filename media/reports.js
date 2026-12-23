(() => {
  const host = typeof acquireVsCodeApi === 'function' ? acquireVsCodeApi() : null;
  const id = key => document.getElementById(key);
  const main = id('report');
  const nav = document.querySelectorAll('[data-view]');
  const theme = value => { document.documentElement.dataset.theme = value; };
  if (host) {
    for (const el of nav) {
      el.onclick = () => { if (!el.hasAttribute('aria-current')) host.postMessage(el.dataset.view); };
    }
    for (const action of ['export', 'dashboard', 'refresh', 'choose', 'scope']) {
      if (id(action)) id(action).onclick = () => host.postMessage(action === 'refresh' ? 'debt' : action);
    }
    const sync = () => theme(/light/i.test(document.body.dataset.vscodeThemeKind || document.body.className) ? 'light' : 'dark');
    sync();
    new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class', 'data-vscode-theme-kind'] });
  } else if (id('appearance')) {
    id('appearance').onclick = () => theme(getComputedStyle(document.documentElement).colorScheme === 'light' ? 'dark' : 'light');
  }
  if (!main) {
    if (host) host.postMessage('ready');
    return;
  }
  const data = JSON.parse(id('report-data').textContent);

  function add(parent, tag, cls, text) {
    const el = document.createElement(tag);
    el.className = cls;
    if (text !== undefined) el.textContent = text;
    parent.append(el);
    return el;
  }
  function button(parent, cls, label, action) {
    const el = add(parent, 'button', cls, label);
    el.onclick = action;
    return el;
  }
  function select(el, on) {
    el.classList.toggle('on', on);
    el.setAttribute('aria-pressed', String(on));
  }
  function bar(parent, label, amount, percent, tone) {
    const row = add(parent, 'div', 'pt-bar ' + tone);
    add(row, 'span', '', label);
    add(row, 'strong', 'num', amount);
    const track = add(row, 'div', 'pt-track');
    add(track, 'div', '').style.width = percent + '%';
  }
  function heading(section, title, caption) {
    const top = add(main, 'div', 'top');
    const titleBlock = add(top, 'div', '');
    add(titleBlock, 'div', 'crumb', 'Reports / ' + section);
    add(titleBlock, 'h1', '', title);
    add(titleBlock, 'p', '', caption);
    return top;
  }
  function tile(parent, name, count, text, color, share, action) {
    const node = add(parent, action ? 'button' : 'div', 'card kpi ' + color);
    if (action) node.onclick = action;
    add(node, 'div', 'kpi-label', name);
    add(node, 'div', 'kpi-value num', count);
    add(node, 'div', 'kpi-note', text);
    if (share !== null) {
      const meter = add(node, 'div', 'pt-meter');
      meter.setAttribute('aria-hidden', 'true');
      add(meter, 'div', '').style.width = share + '%';
    }
    return node;
  }

  function gain(data) {
    heading('Gain', 'Benchmark gains', 'Ponytail 5 · Published ' + data.study);
    const kpis = add(main, 'div', 'kpis');
    const colors = ['sky', 'mint', 'gold', 'pink'];
    const cards = data.savings.map((m, i) =>
      tile(kpis, m.label, '−' + m.saved + '%', m.share + '% of baseline', colors[i], m.saved, () => compare(i)));
    const grid = add(main, 'div', 'pt-grid');
    const chart = add(grid, 'section', 'card heat');
    const quality = add(grid, 'section', 'card heat');
    add(quality, 'h3', '', 'Quality checks');
    add(quality, 'div', 'sub', 'Hidden checks and tests added where needed');
    for (const q of data.quality) {
      const item = add(quality, 'div', 'quality');
      add(item, 'strong', '', q.label);
      const delta = q.withSkill - q.baseline;
      add(item, 'span', delta >= 0 ? 'pill ok' : 'pill warn', (delta > 0 ? '+' : '') + delta + ' pp');
      const pair = add(item, 'div', 'pair');
      for (const [name, n] of [['Baseline', q.baseline], ['Ponytail', q.withSkill]]) {
        const line = add(pair, 'div', '');
        add(line, 'span', '', name);
        add(line, 'b', 'num', n + '%');
        add(add(line, 'div', 'pt-track'), 'div', '').style.width = n + '%';
      }
    }
    function compare(i) {
      cards.forEach((card, index) => { select(card, i === index); });
      const m = data.savings[i];
      chart.className = 'card heat ' + colors[i];
      chart.replaceChildren();
      add(chart, 'h3', '', m.label + ' comparison');
      add(chart, 'div', 'sub', 'Select a metric above to compare the same tasks.');
      bar(chart, 'Without Ponytail', '100%', 100, 'baseline');
      bar(chart, 'With Ponytail', m.share + '%', m.share, '');
      const note = add(chart, 'div', 'pt-note');
      add(note, 'b', 'num', '↓ ' + m.saved + '%');
      add(note, 'span', '', ['fewer lines written', 'fewer output tokens', 'lower cost', 'less time'][i]);
    }
    compare(0);
    add(main, 'footer', '', 'Source · Ponytail 5 agentic benchmark, October 2026. Figures use the geometric mean of task medians. 18 tasks had hidden checks. “pp” means percentage points. These results describe the benchmark only.');
  }

  function debt(data) {
    const { rows, scanned, skipped, truncated } = data.ledger;
    const missing = rows.filter(row => !row.trigger).length;
    heading('Debt', 'Technical debt', data.workspace + ' · ' + scanned.toLocaleString() + ' saved text files scanned');
    if (truncated || skipped) add(main, 'p', 'alert', 'Partial results · ' +
      (truncated ? 'First 2,000 markers. ' : '') + (skipped ? 'Large files or inaccessible paths skipped · ' + skipped : ''));
    const counts = new Map();
    for (const row of rows) counts.set(row.file, (counts.get(row.file) || 0) + 1);
    const kpis = add(main, 'div', 'kpis');
    const share = n => rows.length ? 100 * n / rows.length : null;
    tile(kpis, 'Shortcuts', rows.length, 'Marked decisions', 'sky', share(rows.length));
    tile(kpis, 'With trigger', rows.length - missing, 'Of ' + rows.length + ' shortcuts', 'mint', share(rows.length - missing));
    tile(kpis, 'No trigger', missing, 'Of ' + rows.length + ' shortcuts', 'gold', share(missing));
    tile(kpis, 'Files', counts.size, 'Of ' + scanned + ' scanned', 'pink', scanned ? 100 * counts.size / scanned : null);
    if (!rows.length) {
      add(main, 'section', 'card heat', 'No shortcut markers found in the scanned files.');
      return;
    }
    const grid = add(main, 'div', 'pt-grid debt');
    const list = add(grid, 'section', 'card heat');
    const tools = add(list, 'div', 'tools');
    const search = add(add(tools, 'label', 'search'), 'input', '');
    search.type = 'search';
    search.placeholder = 'Search shortcuts';
    search.setAttribute('aria-label', search.placeholder);
    const filter = add(tools, 'div', 'seg');
    let onlyMissing = false, file = '', limit = 50;
    const all = button(filter, '', 'All', () => { onlyMissing = false; update(); });
    const needs = button(filter, '', 'No trigger', () => { onlyMissing = true; update(); });
    const summary = add(list, 'div', 'sub');
    summary.setAttribute('aria-live', 'polite');
    const entries = add(list, 'div', 'entries');
    const files = add(grid, 'section', 'card heat');
    add(files, 'h3', '', 'Shortcuts by file');
    add(files, 'div', 'sub', 'Select a file to filter the ledger.');
    const sorted = [...counts].sort((a, b) => b[1] - a[1]);
    const fileButtons = sorted.map(([name, n]) => {
      const pick = button(files, 'file', '', () => { file = file === name ? '' : name; update(); });
      bar(pick, name, n, 100 * n / sorted[0][1], 'sky');
      return pick;
    });
    function update(more = false) {
      limit = more ? limit + 50 : 50;
      select(all, !onlyMissing);
      select(needs, onlyMissing);
      fileButtons.forEach((pick, i) => { select(pick, sorted[i][0] === file); });
      const term = search.value.trim().toLowerCase();
      entries.replaceChildren();
      let total = 0;
      rows.forEach((row, i) => {
        if ((onlyMissing && row.trigger) || (file && row.file !== file)) return;
        const location = row.file + ':' + row.line;
        if (!(location + ' ' + row.limit + ' ' + row.trigger).toLowerCase().includes(term)) return;
        if (++total > limit) return;
        const item = add(entries, 'article', '');
        if (host) button(item, 'link num', location, () => host.postMessage(i));
        else add(item, 'span', 'num', location);
        add(item, 'div', 'decision', row.limit);
        if (row.trigger) add(item, 'div', 'trigger', 'Revisit · ' + row.trigger);
        else add(item, 'span', 'pill warn', 'No trigger');
      });
      summary.textContent = total + ' of ' + rows.length + ' shortcuts';
      if (file) button(summary, 'link', 'Clear file filter ×', () => { file = ''; update(); });
      if (!total) add(entries, 'p', '', 'No matching shortcuts.');
      if (total > limit) button(entries, 'btn', 'Show more', () => update(true));
    }
    search.oninput = () => update();
    update();
    add(main, 'footer', '', 'Detected from shortcut: and ponytail: comments. A comma, semicolon or arrow separates the limit and its trigger. Review these matches before planning changes.');
  }

  if (host || !id('board')) {
    if (data.kind === 'debt') debt(data);
    else gain(data);
    return;
  }

  // The combined export keeps the original Board mounted with its project and time filters.
  function show(view) {
    for (const el of nav) {
      const active = el.dataset.view === view;
      el.classList.toggle('on', active);
      if (active) {
        el.setAttribute('aria-current', 'page');
        document.title = 'Ponytail · ' + el.textContent;
      } else el.removeAttribute('aria-current');
    }
    document.body.classList.toggle('show-board', view === 'board');
    main.hidden = view === 'board';
    id('board').hidden = view !== 'board';
    main.replaceChildren();
    if (view === 'gain') gain(data.gain);
    if (view === 'debt') debt(data.debt);
    if (view === 'board') window.dispatchEvent(new Event('resize'));
    window.scrollTo(0, 0);
  }
  for (const el of nav) el.onclick = () => show(el.dataset.view);
  show('gain');
})();
