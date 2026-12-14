/* ED Reports: the script of a country report page. It reads the JSON block printed by the plugin (#ed-report-data:
   series, chart specifications, benchmark rows, scores), draws the charts into the .charts containers, fills the
   benchmark and scores tables, and builds the contents line from the sections present. */
(function () {
  'use strict';
  var root = document.querySelector('.ed-report');
  if (!root) return;
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function lvl(v) { return v == null ? 'none' : 's' + Math.min(5, Math.max(1, Math.round(v))); }
  function arrow(t) { return t === 'up' ? '↑' : t === 'down' ? '↓' : '→'; }
  function fmt(v, d) { return v == null ? '–' : Number(v).toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function chip(v, t) { return '<span class="chipw"><span class="chip ' + lvl(v) + '">' + (v == null ? '–' : v) + '</span>' + (v == null ? '' : '<span class="arrow">' + arrow(t) + '</span>') + '</span>'; }

  /* ---------- contents line: one link per section present ---------- */
  var nav = root.querySelector('#ed-contents');
  var mores = root.querySelectorAll('.ed-more');
  if (nav) {
    var links = [], secs = root.querySelectorAll('section[id][data-short]');
    secs.forEach(function (sec) { links.push('<a href="#' + esc(sec.id) + '">' + esc(sec.getAttribute('data-short')) + '</a>'); });
    nav.innerHTML = '<div class="links">' + links.join('') + '</div>' + (mores.length ? '<div class="tools"><button type="button" class="fold-all"></button></div>' : '');
    if (!links.length && !mores.length) nav.style.display = 'none';
    /* the section in view is underlined */
    if (window.IntersectionObserver && secs.length) {
      var current = null;
      var setActive = function (id) { nav.querySelectorAll('a').forEach(function (a) { a.classList.toggle('active', a.getAttribute('href') === '#' + id); }); };
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting) current = e.target.id; });
        if (current) setActive(current);
      }, { rootMargin: '-45% 0px -50% 0px', threshold: 0 });
      secs.forEach(function (sec) { io.observe(sec); });
    }
  }
  /* the texts folded in place (.ed-more): the button of a section opens its own; the bar opens or closes them all */
  var openSection = function (sec, open) {
    sec.querySelectorAll('.ed-more').forEach(function (m) { m.hidden = !open; });
    sec.querySelectorAll('.more-btn').forEach(function (b) { b.setAttribute('aria-expanded', open ? 'true' : 'false'); b.textContent = b.getAttribute(open ? 'data-close' : 'data-open'); });
  };
  var openAll = function (open) { root.querySelectorAll('section').forEach(function (s) { if (s.querySelector('.ed-more')) openSection(s, open); }); };
  if (mores.length) {
    var btn = nav ? nav.querySelector('.fold-all') : null;
    var allOpen = function () { var n = 0; mores.forEach(function (m) { if (!m.hidden) n++; }); return n === mores.length; };
    var label = function () { if (btn) btn.textContent = allOpen() ? 'Collapse all' : 'Expand all'; };
    root.querySelectorAll('.more-btn').forEach(function (b) {
      b.addEventListener('click', function () { var sec = b.closest('section') || root; openSection(sec, b.getAttribute('aria-expanded') !== 'true'); label(); });
    });
    if (btn) btn.addEventListener('click', function () { openAll(!allOpen()); label(); });
    label();
  }

  var block = document.getElementById('ed-report-data');
  if (!block) return;
  var DATA;
  try { DATA = JSON.parse(block.textContent); } catch (e) { return; }
  var ISO = DATA.ISO, TODAY = DATA.TODAY || new Date().toISOString().slice(0, 10), S = DATA.SERIES || {}, SC = DATA.SCORES, BENCH = DATA.BENCH || [], CHARTS = DATA.CHARTS || {};

  /* ---------- charts: each chart runs from the January of its first observation to the December of this year ---------- */
  var BASE = 2019, END_YEAR = +TODAY.slice(0, 4);
  function mIndex(ym) { var y = +ym.slice(0, 4), m = +ym.slice(5, 7); return (y - BASE) * 12 + (m - 1); }
  function monthLabel(i) { return MONTHS[((i % 12) + 12) % 12] + ' ' + (BASE + Math.floor(i / 12)); }
  var NX = mIndex(END_YEAR + '-12') + 1;
  var W0 = 360, H0 = 190, PR = 46, PT = 10, PB = 24, W = W0, H = H0;
  function niceStep(range, n) { var raw = range / n, p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }

  function points(code, scale) {
    var s = S[code]; if (!s) return null;
    var out = [];
    if (s.values) { var o = mIndex(s.start); s.values.forEach(function (v, k) { if (v != null) out.push({ i: o + k * (s.every || 1), v: v * scale }); }); }
    else if (s.points) s.points.forEach(function (p) { out.push({ i: mIndex(p[0]), v: p[1] * scale }); });
    return out.length ? out : null;
  }

  function chart(container, spec, opt) {
    opt = opt || {};
    W = spec.wide ? 760 : W0; H = spec.wide ? 300 : H0;      // a wide chart keeps the type size of the others
    var series = [];
    (spec.series || []).forEach(function (s, k) { var p = s.pts || points(s.code, s.scale || 1); if (p && p.length) series.push({ name: s.name, pts: p, color: s.color || null, k: k }); });
    if (!series.length) return;
    var endI = 0; series.forEach(function (s) { endI = Math.max(endI, s.pts[s.pts.length - 1].i); });
    var months = opt.months || spec.months || 0;
    if (months) series = series.map(function (s) { return { name: s.name, color: s.color, k: s.k, pts: s.pts.filter(function (p) { return p.i > endI - months; }) }; }).filter(function (s) { return s.pts.length; });
    if (spec.index) series = series.map(function (s) { var b = s.pts[0].v || 1; return { name: s.name, color: s.color, k: s.k, pts: s.pts.map(function (p) { return { i: p.i, v: p.v / b * 100 }; }) }; });
    var all = [], first = NX; series.forEach(function (s) { s.pts.forEach(function (p) { all.push(p.v); if (p.i < first) first = p.i; }); });
    var X0 = months ? endI - months + 1 : Math.max(0, Math.floor(first / 12) * 12), NXc = months ? endI + 1 : NX, span = NXc - X0;
    var min = Math.min.apply(null, all), max = Math.max.apply(null, all);
    if (spec.zero) min = Math.min(0, min);
    var step = niceStep((max - min) || Math.abs(max) || 1, 4), y0 = Math.floor(min / step) * step, y1 = Math.ceil(max / step) * step;
    if (y1 - max < step * 0.1) y1 += step;
    if (y0 === y1) y1 = y0 + step;
    var d = spec.decimals || 0, td = spec.tickDecimals == null ? d : spec.tickDecimals;
    var labels = []; for (var v = y0; v <= y1 + 1e-9; v += step) labels.push(fmt(v, td));
    var PL = 8 + 6.2 * Math.max.apply(null, labels.map(function (l) { return l.length; }));
    function xOf(i) { return PL + (i - X0) * (W - PL - PR) / Math.max(1, span - 1); }
    function yOf(v) { return PT + (y1 - v) / (y1 - y0) * (H - PT - PB); }
    var g = '', yb = yOf(y0).toFixed(1);
    labels.forEach(function (l, k) {
      var yy = yOf(y0 + k * step).toFixed(1);
      g += '<line class="grid" x1="' + PL + '" x2="' + (W - PR) + '" y1="' + yy + '" y2="' + yy + '"/>';
      g += '<text class="tick" x="' + (PL - 6) + '" y="' + (+yy + 3.5).toFixed(1) + '">' + l + '</text>';
    });
    g += '<line class="axis" x1="' + PL + '" x2="' + (W - PR) + '" y1="' + yb + '" y2="' + yb + '"/>';
    var years = span / 12, every = years > 6 ? 2 : 1, firstYear = BASE + Math.ceil(X0 / 12), lastYear = BASE + Math.floor((NXc - 1) / 12);
    for (var yr = firstYear; yr <= lastYear; yr++) {
      var xi = xOf((yr - BASE) * 12).toFixed(1);
      g += '<line class="axis" x1="' + xi + '" x2="' + xi + '" y1="' + yb + '" y2="' + (+yb + 4) + '"/>';
      if ((yr - firstYear) % every === 0) g += '<text class="xl" x="' + xi + '" y="' + (H - 7) + '"' + (yr === firstYear ? ' style="text-anchor:start"' : '') + '>' + yr + '</text>';
    }
    var paths = '', ends = '', area = '';
    series.forEach(function (s, si) {
      var p = '';
      s.pts.forEach(function (q, k) {
        var x = xOf(q.i).toFixed(1), y = yOf(q.v).toFixed(1);
        if (k === 0) p += 'M' + x + ' ' + y;
        else if (spec.step) p += 'H' + x + 'V' + y;
        else p += 'L' + x + ' ' + y;
      });
      var st = s.color ? ' style="stroke:' + s.color + '"' : '', sf = s.color ? ' style="fill:' + s.color + '"' : '';
      if (series.length === 1 && !spec.step) area = '<path class="a1" d="' + p + 'V' + yb + 'H' + xOf(s.pts[0].i).toFixed(1) + 'Z"/>';
      paths += '<path class="l' + (si + 1) + '"' + st + ' d="' + p + '"/>';
      var last = s.pts[s.pts.length - 1];
      ends += '<circle class="end' + (si ? '2' : '') + '"' + sf + ' cx="' + xOf(last.i).toFixed(1) + '" cy="' + yOf(last.v).toFixed(1) + '" r="4"/>';
      if (series.length === 1) ends += '<text class="endl" x="' + (xOf(last.i) + 8).toFixed(1) + '" y="' + (yOf(last.v) + 4).toFixed(1) + '">' + fmt(last.v, d) + '</text>';
    });
    var ref = series[0], lastP = ref.pts[ref.pts.length - 1];
    var ago = null; ref.pts.forEach(function (q) { if (q.i === lastP.i - 12) ago = q; });
    var change = '';
    if (ago && series.length === 1) {
      var pts = /%/.test(spec.unit || ''), dv = pts ? lastP.v - ago.v : (ago.v ? (lastP.v - ago.v) / Math.abs(ago.v) * 100 : null);
      if (dv === null) change = '';
      else if (Math.abs(dv) < 0.05) change = 'unchanged on a year earlier';
      else change = (dv > 0 ? '+' : '−') + Math.abs(dv).toFixed(1) + (pts ? ' pts' : '%') + ' on a year earlier';
    }
    var el = document.createElement('div'); el.className = 'chart';
    el.innerHTML = '<div class="chart-head"><h3>' + esc(spec.title) + '</h3><span class="last">' + (series.length === 1 ? fmt(lastP.v, d) + ' · ' : '') + monthLabel(lastP.i) + '</span></div>' +
      '<div class="chart-unit">' + esc(spec.unit) + (change ? ' <span class="chg">' + change + '</span>' : '') + '</div>' +
      (series.length > 1 ? '<div class="legend">' + series.map(function (s, i) { return '<span><i class="' + (i ? 'c2' : '') + '"' + (s.color ? ' style="background:' + s.color + '"' : '') + '></i>' + esc(s.name) + '</span>'; }).join('') + '</div>' : '') +
      '<div class="chart-body"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(spec.title) + '">' + area + g + paths + ends +
      '<g class="hover" style="display:none"><line class="cross" y1="' + PT + '" y2="' + yb + '"/>' + series.map(function (s, i) { return '<circle class="dot ' + (i ? 'end2' : 'end') + '"' + (s.color ? ' style="fill:' + s.color + '"' : '') + ' r="4"/>'; }).join('') + '</g></svg><div class="tip"></div></div>';
    container.appendChild(el);

    var svg = el.querySelector('svg'), hov = el.querySelector('.hover'), tip = el.querySelector('.tip'), cross = hov.querySelector('line'), dots = hov.querySelectorAll('circle');
    function nearest(s, i) { var best = null; s.pts.forEach(function (p) { if (best === null || Math.abs(p.i - i) < Math.abs(best.i - i)) best = p; }); return best && Math.abs(best.i - i) <= 1.5 ? best : null; }
    function show(e) {
      var rect = svg.getBoundingClientRect(), px = (e.clientX - rect.left) * W / rect.width;
      var i = Math.round(X0 + (px - PL) / (W - PL - PR) * (span - 1)); i = Math.max(X0, Math.min(NXc - 1, i));
      var any = false, html = '', ti = i;
      series.forEach(function (s, si) {
        var p = nearest(s, i);
        if (p) { any = true; ti = p.i; dots[si].style.display = ''; dots[si].setAttribute('cx', xOf(p.i).toFixed(1)); dots[si].setAttribute('cy', yOf(p.v).toFixed(1)); html += '<br>' + (series.length > 1 ? esc(s.name) + ' ' : '') + fmt(p.v, d); }
        else dots[si].style.display = 'none';
      });
      if (!any) { hide(); return; }
      cross.setAttribute('x1', xOf(ti).toFixed(1)); cross.setAttribute('x2', xOf(ti).toFixed(1)); hov.style.display = '';
      tip.innerHTML = '<strong>' + monthLabel(ti) + '</strong>' + html; tip.style.display = 'block';
      var fx = xOf(ti) / W * 100;
      if (fx > 62) { tip.style.left = 'auto'; tip.style.right = (100 - fx + 1.5) + '%'; } else { tip.style.right = 'auto'; tip.style.left = (fx + 1.5) + '%'; }
    }
    function hide() { hov.style.display = 'none'; tip.style.display = 'none'; }
    svg.addEventListener('pointermove', show); svg.addEventListener('pointerdown', show); svg.addEventListener('pointerleave', hide);
  }
  root.querySelectorAll('.charts[data-charts]').forEach(function (el) {
    el.getAttribute('data-charts').split(',').forEach(function (code) { var sp = CHARTS[code.trim()]; if (sp) chart(el, sp); });
  });

  /* ---------- appendix: benchmark ---------- */
  function pill(v, t) { return v == null ? '<span class="chip none">–</span>' : '<span class="pill ' + lvl(v) + '">' + Number(v).toFixed(1) + '</span> <span class="arrow">' + arrow(t) + '</span>'; }
  var bench = root.querySelector('#bench');
  var benchSort = { key: 'cost', asc: true };
  var BENCH_COLS = [['name', 'Country'], ['cost', 'Cost pressure'], ['risk', 'Disruption risk'], ['wage', 'Wage, USD a month'], ['cpi', 'Inflation, %'], ['moi', 'Reserves, months of imports'], ['dep', 'Depreciation, 12 months, %'], ['real', 'Real move, 12 months, %'], ['gdebt', 'Public debt, % of GDP'], ['tariff', 'Tariff, main market, %'], ['npl', 'NPL ratio, %'], ['app', 'Apparel exports, 12 months, USD m']];
  BENCH.forEach(function (r) { r.real = (r.dep != null && r.cpi != null) ? (1 - (1 + r.dep / 100) * 1.03 / (1 + r.cpi / 100)) * 100 : null; });
  function drawBench() {
    var k = benchSort.key, asc = benchSort.asc;
    var rows = BENCH.slice().sort(function (a, b) { var x = a[k], y = b[k]; if (x == null) return 1; if (y == null) return -1; return (typeof x === 'string' ? x.localeCompare(y) : x - y) * (asc ? 1 : -1); });
    bench.innerHTML =
      '<thead><tr>' + BENCH_COLS.map(function (c) { return '<th data-k="' + c[0] + '"' + (c[0] === k ? ' class="on"' : '') + '>' + c[1] + (c[0] === k ? (asc ? ' \u2191' : ' \u2193') : '') + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) {
        var dollarised = r.wageLocal === 'set in USD';
        var realCell = '<td>–</td>';
        if (r.dep != null && r.cpi != null) { var real = (1 - (1 + r.dep / 100) * 1.03 / (1 + r.cpi / 100)) * 100; realCell = '<td>' + (real < 0 ? '−' + fmt(-real, 1) : '+' + fmt(real, 1)) + '<span class="sub">' + (real > 0 ? 'dearer in USD' : 'cheaper in USD') + '</span></td>'; }
        return '<tr' + (r.iso === ISO ? ' class="me"' : '') + '><td>' + esc(r.name) + '</td>' +
          '<td>' + pill(r.cost, r.costT) + '</td><td>' + pill(r.risk, r.riskT) + '</td>' +
          '<td>' + fmt(r.wage, 0) + '<span class="sub">' + esc(r.wageLocal) + '</span></td>' +
          '<td>' + fmt(r.cpi, 1) + '<span class="sub">' + esc(r.cpiDate) + '</span></td>' +
          '<td>' + fmt(r.moi, 1) + '</td>' +
          '<td>' + (r.dep == null ? '–' : (r.dep < 0 ? '−' + fmt(-r.dep, 1) : fmt(r.dep, 1))) + (dollarised ? '<span class="sub">dollarised</span>' : '') + '</td>' +
          realCell +
          '<td>' + fmt(r.gdebt, 0) + '<span class="sub">' + esc(r.gdebtY) + '</span></td>' +
          '<td>' + fmt(r.tariff, 0) + '<span class="sub">' + esc(r.market) + '</span></td>' +
          '<td>' + fmt(r.npl, 1) + (r.nplDate ? '<span class="sub">' + esc(r.nplDate) + '</span>' : '<span class="sub">not loaded</span>') + '</td>' +
          '<td>' + fmt(r.app, 0) + '<span class="sub">' + (r.appChg == null ? '' : (r.appChg >= 0 ? '+' : '−') + Math.abs(r.appChg).toFixed(0) + '% · ') + esc(r.appDate) + '</span></td></tr>';
      }).join('') + '</tbody>';
  }
  if (bench && BENCH.length) {
    drawBench();
    bench.addEventListener('click', function (ev) { var th = ev.target.closest('th'); if (!th || !th.getAttribute('data-k')) return; var k = th.getAttribute('data-k'); if (k === benchSort.key) benchSort.asc = !benchSort.asc; else { benchSort.key = k; benchSort.asc = true; } drawBench(); });
  }

  /* ---------- appendix: scores ---------- */
  function word(t, kind) { if (t === 'stable') return 'stable'; if (kind === 'cost') return t === 'down' ? 'easing' : 'rising'; return t === 'down' ? 'falling' : 'rising'; }
  var comps = root.querySelector('#comps'), sectable = root.querySelector('#sectable');
  if (SC && comps) {
    comps.innerHTML =
      '<span>Sourcing cost pressure <b class="num">' + (SC.cost == null ? '–' : Number(SC.cost).toFixed(1)) + '</b> of 5, ' + arrow(SC.costT) + ' ' + word(SC.costT, 'cost') + '</span>' +
      '<span>Disruption risk <b class="num">' + (SC.risk == null ? '–' : Number(SC.risk).toFixed(1)) + '</b> of 5, ' + arrow(SC.riskT) + ' ' + word(SC.riskT, 'risk') + '</span>';
  }
  if (SC && sectable) {
    sectable.innerHTML =
      '<thead><tr><th>Section</th><th>Cost</th><th>Risk</th><th style="text-align:left">Inputs</th></tr></thead><tbody>' +
      (SC.sections || []).map(function (s) {
        return '<tr><td>' + esc(s[1]) + '<span class="sub">' + esc(s[0]) + '</span></td><td>' + chip(s[2], s[3]) + '</td><td>' + chip(s[4], s[5]) + '</td><td style="text-align:left;color:var(--muted)">' + esc(s[6]) + '</td></tr>';
      }).join('') + '</tbody>';
  }

  window.EDReport = { chart: chart, points: points, mIndex: mIndex, monthLabel: monthLabel, fmt: fmt, esc: esc, DATA: DATA, S: S };

  /* printing from a browser: open every details element and every folded text first, close again afterwards */
  var wasOpen = null;
  var openForPrint = function () {
    if (wasOpen) return;
    wasOpen = { details: [], mores: [] };
    root.querySelectorAll('details').forEach(function (d) { wasOpen.details.push(d.open); d.open = true; });
    mores.forEach(function (m) { wasOpen.mores.push(m.hidden); });
    openAll(true);
  };
  var closeAfterPrint = function () {
    if (!wasOpen) return;
    root.querySelectorAll('details').forEach(function (d, i) { d.open = !!wasOpen.details[i]; });
    mores.forEach(function (m, i) { m.hidden = !!wasOpen.mores[i]; });
    root.querySelectorAll('section').forEach(function (s) { var m = s.querySelector('.ed-more'); if (m) s.querySelectorAll('.more-btn').forEach(function (b) { b.setAttribute('aria-expanded', m.hidden ? 'false' : 'true'); b.textContent = b.getAttribute(m.hidden ? 'data-open' : 'data-close'); }); });
    wasOpen = null;
  };
  window.addEventListener('beforeprint', openForPrint);
  window.addEventListener('afterprint', closeAfterPrint);
  if (window.matchMedia) { var mq = window.matchMedia('print'); if (mq.addEventListener) mq.addEventListener('change', function (e) { if (e.matches) openForPrint(); else closeAfterPrint(); }); }
  /* the Print link of the data view opens the report with #print: the dialog comes once the charts are drawn */
  if (location.hash === '#print') setTimeout(function () { window.print(); }, 400);
})();
