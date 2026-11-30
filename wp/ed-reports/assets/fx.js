/* ED Reports, the currency report: daily charts (the dollar index, the yields, the currencies) drawn from the JSON
   block #ed-fx-data written by the ed_fx_* shortcodes. Each chart: a window of N months to the latest date, one line
   per series, rebased to 100 at the start of the window when the spec says so (spec.value rebases the inverse, the
   currency's value), the axis inverted when spec.invert says so, hover for the values. */
(function () {
  'use strict';
  var block = document.getElementById('ed-fx-data');
  if (!block) return;
  var A; try { A = JSON.parse(block.textContent); } catch (e) { return; }
  var CHARTS = A.CHARTS || {}, S = A.SERIES || {};
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var fmt = function (x, d) { return x == null ? '–' : Number(x).toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d }); };
  var dayN = function (s) { return Math.round(Date.parse(s + 'T00:00:00Z') / 86400000); };
  var dayS = function (n) { var d = new Date(n * 86400000); return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
  function niceStep(range, n) { var raw = range / n, p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }

  function draw(container, spec) {
    var W = 760, H = 300, PR = 56, PT = 10, PB = 26;
    var end = 0;
    var series = (spec.series || []).map(function (s) {
      var raw = S[s.code]; if (!raw || !raw.length) return null;
      var pts = raw.map(function (p) { return { i: dayN(p[0]), v: +p[1] }; });
      end = Math.max(end, pts[pts.length - 1].i);
      return { name: s.name, color: s.color, step: !!s.step, pts: pts };
    }).filter(Boolean);
    if (!series.length) return;
    var months = spec.months || 12, startD = new Date(end * 86400000); startD.setUTCMonth(startD.getUTCMonth() - months);
    var X0 = Math.round(startD / 86400000);
    // index: rebased to 100 at the start of the window; value: the index of the currency's value, the inverse of its rate
    series = series.map(function (s) { var pts = s.pts.filter(function (p) { return p.i >= X0; }); if (!pts.length) return null; if (spec.index) { var b = pts[0].v || 1; pts = pts.map(function (p) { return { i: p.i, v: spec.value ? b / p.v * 100 : p.v / b * 100 }; }); } return { name: s.name, color: s.color, step: s.step, pts: pts }; }).filter(Boolean);
    var all = []; series.forEach(function (s) { s.pts.forEach(function (p) { all.push(p.v); }); });
    var min = Math.min.apply(null, all), max = Math.max.apply(null, all);
    var step = niceStep((max - min) || Math.abs(max) || 1, 4), y0 = Math.floor(min / step) * step, y1 = Math.ceil(max / step) * step; if (y1 - max < step * .1) y1 += step; if (y0 === y1) y1 = y0 + step;
    var d = spec.decimals == null ? 1 : spec.decimals, labels = []; for (var v = y0; v <= y1 + 1e-9; v += step) labels.push(fmt(v, d));
    var PL = 8 + 6.4 * Math.max.apply(null, labels.map(function (l) { return l.length; }));
    var span = end - X0;
    // invert: the axis runs downwards (a rate per dollar drawn so that the currency's line falls when it weakens)
    var xOf = function (i) { return PL + (i - X0) * (W - PL - PR) / Math.max(1, span); }, yOf = function (val) { return spec.invert ? PT + (val - y0) / (y1 - y0) * (H - PT - PB) : PT + (y1 - val) / (y1 - y0) * (H - PT - PB); };
    var g = '', yb = (H - PB).toFixed(1);
    labels.forEach(function (l, k) { var yy = yOf(y0 + k * step).toFixed(1); g += '<line class="grid" x1="' + PL + '" x2="' + (W - PR) + '" y1="' + yy + '" y2="' + yy + '"/><text class="tick" x="' + (PL - 6) + '" y="' + (+yy + 3.5).toFixed(1) + '">' + l + '</text>'; });
    if (spec.index && 100 >= y0 && 100 <= y1) { var yh = yOf(100).toFixed(1); g += '<line class="axis base" x1="' + PL + '" x2="' + (W - PR) + '" y1="' + yh + '" y2="' + yh + '"/>'; }
    g += '<line class="axis" x1="' + PL + '" x2="' + (W - PR) + '" y1="' + yb + '" y2="' + yb + '"/>';
    // month ticks
    var t = new Date(X0 * 86400000); t.setUTCDate(1); t.setUTCMonth(t.getUTCMonth() + 1);
    var every = months > 18 ? 3 : (months > 8 ? 2 : 1), k = 0;
    while (Math.round(t / 86400000) <= end) {
      var xi = xOf(Math.round(t / 86400000)).toFixed(1);
      g += '<line class="axis" x1="' + xi + '" x2="' + xi + '" y1="' + yb + '" y2="' + (+yb + 4) + '"/>';
      if (k % every === 0) g += '<text class="xl" x="' + xi + '" y="' + (H - 7) + '">' + MONTHS[t.getUTCMonth()] + (t.getUTCMonth() === 0 || k === 0 ? ' ' + t.getUTCFullYear() : '') + '</text>';
      t.setUTCMonth(t.getUTCMonth() + 1); k++;
    }
    var paths = '', ends = '';
    series.forEach(function (s) {
      var p = ''; s.pts.forEach(function (q, j) { var x = xOf(q.i).toFixed(1), y = yOf(q.v).toFixed(1); p += j === 0 ? 'M' + x + ' ' + y : (s.step ? 'H' + x + 'V' + y : 'L' + x + ' ' + y); });
      paths += '<path class="l" style="stroke:' + s.color + '" d="' + p + '"/>';
      var e = s.pts[s.pts.length - 1];
      ends += '<circle class="end" style="fill:' + s.color + '" cx="' + xOf(e.i).toFixed(1) + '" cy="' + yOf(e.v).toFixed(1) + '" r="4"/>';
      if (series.length === 1) ends += '<text class="endl" x="' + (xOf(e.i) + 8).toFixed(1) + '" y="' + (yOf(e.v) + 4).toFixed(1) + '">' + fmt(e.v, d) + '</text>';
    });
    var el = document.createElement('div'); el.className = 'chart fx';
    el.innerHTML = '<div class="chart-head"><h4>' + esc(spec.title) + '</h4><span class="last num">to ' + dayS(end) + '</span></div>' +
      '<div class="chart-unit">' + esc(spec.unit || '') + '</div>' +
      (series.length > 1 ? '<div class="legend">' + series.map(function (s) { return '<span><i style="background:' + s.color + '"></i>' + esc(s.name) + '</span>'; }).join('') + '</div>' : '') +
      '<div class="chart-body"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(spec.title) + '">' + g + paths + ends +
      '<g class="hover" style="display:none"><line class="cross" y1="' + PT + '" y2="' + yb + '"/>' + series.map(function (s) { return '<circle class="end" style="fill:' + s.color + '" r="4"/>'; }).join('') + '</g></svg><div class="tip"></div></div>';
    container.appendChild(el);
    var svg = el.querySelector('svg'), hov = el.querySelector('.hover'), tip = el.querySelector('.tip'), cross = hov.querySelector('line'), dots = hov.querySelectorAll('circle');
    function nearest(s, i) { var best = null; s.pts.forEach(function (p) { if (best === null || Math.abs(p.i - i) < Math.abs(best.i - i)) best = p; }); return best && Math.abs(best.i - i) <= 4 ? best : null; }
    function hide() { hov.style.display = 'none'; tip.style.display = 'none'; }
    function show(ev) {
      var r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) * W / r.width;
      var i = Math.round(X0 + (px - PL) / (W - PL - PR) * span); i = Math.max(X0, Math.min(end, i));
      var any = false, html = '', ti = i;
      series.forEach(function (s, si) { var p = nearest(s, i); if (p) { any = true; ti = p.i; dots[si].style.display = ''; dots[si].setAttribute('cx', xOf(p.i).toFixed(1)); dots[si].setAttribute('cy', yOf(p.v).toFixed(1)); html += '<br>' + esc(s.name) + ' ' + fmt(p.v, d); } else dots[si].style.display = 'none'; });
      if (!any) return hide();
      cross.setAttribute('x1', xOf(ti).toFixed(1)); cross.setAttribute('x2', xOf(ti).toFixed(1)); hov.style.display = '';
      tip.innerHTML = '<strong>' + dayS(ti) + '</strong>' + html; tip.style.display = 'block';
      var fx = xOf(ti) / W * 100; if (fx > 62) { tip.style.left = 'auto'; tip.style.right = (100 - fx + 1.5) + '%'; } else { tip.style.right = 'auto'; tip.style.left = (fx + 1.5) + '%'; }
    }
    svg.addEventListener('pointermove', show); svg.addEventListener('pointerdown', show); svg.addEventListener('pointerleave', hide);
  }
  document.querySelectorAll('.charts.fx[data-fxcharts]').forEach(function (el) { var sp = CHARTS[el.getAttribute('data-fxcharts')]; if (sp) draw(el, sp); });
})();
