(() => {
  'use strict';
  const charts = window.NOS_CATALOG.charts;
  const normalize = value => String(value ?? '').normalize('NFKC').trim().toLowerCase();
  const titles = new Map();
  const diffNames = { real: 'Real', r: 'Real', expert: 'Expert', e: 'Expert', normal: 'Normal', n: 'Normal', hard: 'Hard', h: 'Hard' };
  for (const [key, chart] of Object.entries(charts)) {
    const titleKey = normalize(chart.title) + '|' + chart.diff;
    if (!titles.has(titleKey)) titles.set(titleKey, []);
    titles.get(titleKey).push(key);
  }
  let current = new Map();
  let source = '';
  const storageKey = 'noschart.scores.v1';

  function restore() {
    let pairs;
    try {
      pairs = JSON.parse(window.localStorage.getItem(storageKey) ?? '[]');
    } catch {
      return;
    }
    if (!Array.isArray(pairs)) return;
    current = new Map(pairs.filter(pair => Array.isArray(pair) && pair.length === 2 &&
      Object.hasOwn(charts, pair[0]) && Number.isInteger(pair[1]) && pair[1] >= 0 && pair[1] <= 1000000));
    source = current.size ? '本机成绩' : '';
  }
  restore();
  window.addEventListener('storage', event => {
    if (event.key !== storageKey && event.key !== null) return;
    restore();
    window.dispatchEvent(new Event('nostalgia:scores-changed'));
  });

  function setScores(payload, options = {}) {
    if (!Array.isArray(payload) && payload?.schemaVersion !== undefined && payload.schemaVersion !== 1) {
      throw new Error('暂不支持该 schemaVersion。');
    }
    const rows = Array.isArray(payload) ? payload : payload?.scores;
    if (!Array.isArray(rows)) throw new Error('JSON 需要是记录数组，或包含 scores 数组的对象。');
    const next = new Map();
    const report = { total: rows.length, matched: 0, duplicate: 0, unmatched: 0, invalid: 0, ambiguous: 0, examples: [] };
    function skip(kind, i, reason) {
      report[kind]++;
      if (report.examples.length < 5) report.examples.push('记录 ' + (i + 1) + ' · ' + reason);
    }
    rows.forEach((row, i) => {
      const diff = Object.hasOwn(diffNames, normalize(row?.diff)) ? diffNames[normalize(row.diff)] : null;
      const raw = row?.score;
      const score = typeof raw === 'number' || (typeof raw === 'string' && /^\d+$/.test(raw.trim())) ? Number(raw) : NaN;
      if (!diff || !Number.isInteger(score) || score < 0 || score > 1000000 || !(normalize(row?.code) || normalize(row?.title))) {
        return skip('invalid', i, '缺少标识、难度无效或分数不在 0–1000000。');
      }
      let key;
      if (normalize(row.code)) {
        key = normalize(row.code) + '|' + diff;
      } else {
        const candidates = titles.get(normalize(row.title) + '|' + diff);
        if (candidates?.length > 1) return skip('ambiguous', i, '同名谱面，请提供 code。');
        key = candidates?.[0];
      }
      if (!key || !Object.hasOwn(charts, key)) return skip('unmatched', i, '两张分表中无对应谱面。');
      if (next.has(key)) report.duplicate++;
      next.set(key, Math.max(next.get(key) ?? 0, score));
    });
    report.matched = next.size;
    // Empty or unrecognised files should preserve the previously loaded profile.
    if (next.size === 0) return { ...report, applied: false };
    current = next;
    source = String(options.source || '外部数据');
    let persisted = false;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify([...next]));
      persisted = true;
    } catch {
      // Storage may be disabled or full. The imported scores still work in this tab.
    }
    window.dispatchEvent(new Event('nostalgia:scores-changed'));
    return { ...report, applied: true, persisted };
  }

  function parseCsv(text) {
    const rows = [];
    let row = [], field = '', quoted = false, closed = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch !== '"') field += ch;
        else if (text[i + 1] === '"') { field += '"'; i++; }
        else { quoted = false; closed = true; }
      } else if (ch === ',') {
        row.push(field); field = ''; closed = false;
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(field); rows.push(row); row = []; field = ''; closed = false;
      } else if (ch === '"' && field === '' && !closed) quoted = true;
      else if (closed || ch === '"') throw new Error('CSV 引号格式有误。');
      else field += ch;
    }
    if (quoted) throw new Error('CSV 引号未闭合。');
    row.push(field); rows.push(row);
    const header = rows.shift().map(normalize);
    if (!header.includes('score') || !header.includes('diff') || !(header.includes('code') || header.includes('title')) || new Set(header).size !== header.length) {
      throw new Error('CSV 表头需要 code 或 title，以及 diff、score。');
    }
    return rows.filter(cells => cells.some(cell => cell.trim())).map(cells =>
      cells.length === header.length ? Object.fromEntries(header.map((name, i) => [name, cells[i]])) : null);
  }

  async function loadFile(file) {
    const text = (await file.text()).replace(/^\uFEFF/, '');
    const data = /\.json$/i.test(file.name) || /^\s*[\[{]/.test(text) ? JSON.parse(text) : parseCsv(text);
    return setScores(data, { source: file.name });
  }

  window.NostalgiaScores = Object.freeze({
    setScores, loadFile, getScore: key => current.get(key), getSource: () => source,
    clear() {
      current = new Map();
      source = '';
      try {
        window.localStorage.removeItem(storageKey);
      } finally {
        window.dispatchEvent(new Event('nostalgia:scores-changed'));
      }
    }
  });
})();
