(() => {
  'use strict';
  const { tables, charts } = window.NOS_CATALOG;
  const scores = window.NostalgiaScores;
  const assetBase = new URL('.', document.currentScript.src);
  const viewer = document.body.dataset.viewer;
  const categories = { BM:'BEMANI', Org:'Original', Var:'Variety', 'Cl/Jz':'Classic / Jazz', pops:'Pops', anime:'Anime' };
  const goals = [950000, 990000, 1000000];
  const $ = id => document.getElementById(id);
  const number = n => n.toLocaleString('en-US');
  const pct = (a,b) => Number((100*a/b).toFixed(1)) + '%';
  const norm = s => s.normalize('NFKC').trim().toLowerCase();
  const make = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  let tableId = 0;
  const selectedGoals = [990000, 950000];
  const active = () => tables[tableId];
  const goal = () => selectedGoals[tableId];

  function scoreState(key) {
    const value = scores.getScore(key);
    return value === undefined ? 'none' : value >= goal() ? 'pass' : 'below';
  }
  function matches(key, query) {
    const c = charts[key];
    return (!$('difficulty').value || c.diff === $('difficulty').value) &&
      (!$('status').value || scoreState(key) === $('status').value) &&
      (!query || [c.title,c.artist,c.code].some(value => value && norm(value).includes(query)));
  }
  function jacket(chart) {
    const pos = chart.jacket;
    const image = make('span','jacket');
    image.setAttribute('aria-hidden','true');
    image.style.backgroundImage = 'url("' + new URL('jackets-' + Math.floor(pos/64) + '.webp',assetBase).href + '")';
    image.style.backgroundPosition = (pos%8 * 100/7) + '% ' + (Math.floor(pos/8)%8 * 100/7) + '%';
    return image;
  }
  function tile(key) {
    const c = charts[key], state = scoreState(key);
    const b = make('button','tile ' + state);
    b.dataset.key = key;
    b.append(jacket(c),make('span','chip ' + c.diff, c.diff[0]));
    if (state !== 'none') b.append(make('span','flag',state === 'pass' ? '✓' : '−'));
    b.title = c.title + ' · ' + c.diff + ' · ' + (state === 'none' ? '无成绩' : number(scores.getScore(key)));
    b.setAttribute('aria-label',b.title);
    return b;
  }
  function renderTier(tier, index, rows, visible) {
    const section = make('section','tier');
    section.id = 'tier-' + index;
    const passed = rows.filter(([key]) => scoreState(key) === 'pass').length;
    const rail = make('div','rail'), meter = make('span','mini'), fill = make('i');
    fill.style.width = pct(passed,rows.length); meter.append(fill);
    rail.append(make('strong','',tier),meter,make('small','',passed + '/' + rows.length),make('small','',pct(passed,rows.length)));
    const groups = make('div','groups');
    for (const flag of [0,1]) {
      const group = visible.filter(row => row[2] === flag);
      if (!group.length) continue;
      const wrapper = make('div',flag ? 'difference' : '');
      if (flag) wrapper.append(make('span','subLabel','个人差'));
      const tiles = make('div','tiles');
      group.forEach(([key]) => tiles.append(tile(key)));
      wrapper.append(tiles); groups.append(wrapper);
    }
    section.append(rail,groups);
    return section;
  }
  function render() {
    const table = active(), query = norm($('search').value);
    const total = table.rows.length;
    const passed = table.rows.filter(([key]) => scoreState(key) === 'pass').length;
    const played = table.rows.filter(([key]) => scores.getScore(key) !== undefined).length;
    $('heroNumber').textContent = tableId ? '95' : '990';
    $('percent').textContent = pct(passed,total);
    $('fraction').textContent = passed + ' / ' + total + ' 张达标';
    $('progress').style.width = pct(passed,total);
    $('coverage').textContent = '目标 ≥ ' + number(goal()) + '　·　已有成绩 ' + played + ' 张';
    $('scoreSource').textContent = scores.getSource() ? '' : '未导入成绩';
    document.querySelectorAll('[data-table]').forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.table) === tableId));
    document.querySelectorAll('[data-goal]').forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.goal) === goal()));
    const sections = document.createDocumentFragment(), nav = document.createDocumentFragment();
    let count = 0;
    table.classes.forEach((tier,i) => {
      const rows = table.rows.filter(row => row[1] === i);
      const visible = rows.filter(([key]) => matches(key,query));
      const jump = make('button','',tier);
      jump.disabled = !visible.length;
      jump.onclick = () => $('tier-'+i)?.scrollIntoView({block:'start'});
      nav.append(jump);
      if (!visible.length) return;
      count += visible.length;
      sections.append(renderTier(tier,i,rows,visible));
    });
    $('jump').replaceChildren(nav);
    $('shown').textContent = '显示 ' + count + ' / ' + total + ' 张';
    if (!count) sections.append(make('p','empty','没有符合筛选条件的谱面。'));
    $('tiers').replaceChildren(sections);
  }
  function showDetail(key) {
    const c = charts[key], value = scores.getScore(key);
    const head = make('div','detailHead');
    const title = make('div');
    title.append(make('h2','',c.title),make('p','',c.diff + (c.level ? ' · ' + c.level : '')));
    head.append(jacket(c),title);
    const dl = make('dl','details');
    function add(label,text) { dl.append(make('dt','',label),make('dd','',text)); }
    add('曲师',c.artist || '歌曲列表未收录');
    add('曲库目录',categories[c.category] || c.category || '歌曲列表未收录');
    for (const table of tables) {
      const row = table.rows.find(r => r[0] === key);
      add(table.id ? '95 表' : '990 表',row ? table.classes[row[1]] + ' 档' + (row[2] ? ' · 个人差' : '') : '未收录');
    }
    add('最高分',value === undefined ? '无成绩' : number(value));
    if (value !== undefined && value < goal()) add('距当前目标',number(goal()-value) + ' 分');
    const checks = make('div','checks');
    for (const target of goals) {
      const met = value !== undefined && value >= target;
      checks.append(make('span',met ? 'met' : '',(met ? '✓ ' : '— ') + target/10000 + ' 万'));
    }
    $('detailBody').replaceChildren(head,dl,checks);
    const chartUrl = c.chartRoute ? viewer + c.chartRoute : c.patternUrl;
    if (chartUrl) {
      const link = make('a','chartLink',c.chartRoute ? '查看 ' + c.diff + ' 谱面 →' : '在 NosLog 查看 ' + c.diff + ' 谱面 ↗');
      link.href = chartUrl;
      $('detailBody').append(link);
    } else {
      $('detailBody').append(make('p','muted','谱面目录暂未收录此难度'));
    }
    $('detail').showModal();
  }
  document.querySelectorAll('[data-table]').forEach(b => b.onclick = () => {tableId = Number(b.dataset.table);render();});
  document.querySelectorAll('[data-goal]').forEach(b => b.onclick = () => {selectedGoals[tableId] = Number(b.dataset.goal);render();});
  $('search').oninput = render;
  $('difficulty').onchange = $('status').onchange = render;
  $('tiers').onclick = e => {const b=e.target.closest('button[data-key]'); if(b) showDetail(b.dataset.key);};
  $('importButton').onclick = () => $('importDialog').showModal();
  document.querySelectorAll('dialog .close').forEach(b => b.onclick = () => b.closest('dialog').close());
  $('file').onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.disabled = true;
    try {
      const r = await scores.loadFile(file);
      const summary = (r.applied ? '已导入' : '未替换当前成绩') + ' · 匹配 ' + r.matched + ' 张谱面 / ' + r.total + ' 条记录';
      $('report').textContent = [summary, ...(r.applied && !r.persisted ? ['浏览器未能保存此次成绩，重新打开后请再次导入。'] : []),'重复 ' + r.duplicate + ' · 未匹配 ' + r.unmatched + ' · 无效 ' + r.invalid + ' · 同名待确认 ' + r.ambiguous,...r.examples].join('\n');
    } catch (err) { $('report').textContent = '导入失败：' + err.message; }
    finally { e.target.disabled = false; e.target.value = ''; }
  };
  window.addEventListener('nostalgia:scores-changed',render);
  render();
})();
