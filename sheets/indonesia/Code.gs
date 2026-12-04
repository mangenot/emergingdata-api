/**
 * Indonesia-Country-Report: data engine. Version 1.1, 4 December 2026 (from the Kenya engine 1.2; 1.1: the IMTS world code G001).
 *
 * Four automated sources:
 *   IMF Data Portal (SDMX 3.0): CPI index, exchange rates, reserves, and the monthly goods trade (merchandise trade
 *     statistics, BPS data with a lag of about two months). Same fetcher as the other country sheets.
 *   Bank Indonesia web pages: the BI-Rate decisions and the monthly inflation, read as tables from bi.go.id. If the
 *     site does not answer Google's servers (Indonesia Data > Test BI access), the decisions tab is kept by hand and
 *     inflation comes from the IMF CPI index.
 *   BPS Trade Tracker (hand): the latest months of exports and imports from the BPS monthly release (first working
 *     day of the month), merged over the IMF series until the IMF catches up.
 *   OTEXA (US apparel imports from Indonesia): the monthly OTEXA export already made for EmergingTextiles, with
 *     Indonesia added to the country selection, in the shared Drive folder (Indonesia Data > Set OTEXA folder).
 *
 * Setup (once):
 *   1. Make a copy of the Kenya-Country-Report sheet (File > Make a copy, name Indonesia-Country-Report) so that the
 *      scripts and the script properties come with it, or start from a blank sheet and add the two scripts.
 *   2. Extensions > Apps Script: replace the content of Code.gs with this file and of Supabase.gs with the Indonesia
 *      edition, save, reload the sheet. An "Indonesia Data" menu appears.
 *   3. Indonesia Data > Seed hand tabs (first time): creates the decisions tab (BI-Rate since 2023), Manual Series
 *      (wages, tariffs, ratings, energy), Calendar, the trackers and the README. Delete the Kenya tabs if the sheet is
 *      a copy (CBK ..., Policy Rate Decisions of Kenya: the seed does not overwrite a filled tab).
 *   4. Indonesia Data > Refresh IMF data, Refresh trade data, Test BI access then Refresh BI data, Set OTEXA folder
 *      then Refresh OTEXA data.
 *   5. Test Supabase connection, Push to Supabase now (check the Push Log), Install nightly push.
 *
 * Monthly routine: the OTEXA export into the Drive folder (Indonesia must be in its country selection); the BPS trade
 *   release of the 1st into the BPS Trade Tracker (three numbers); credit growth from the BI statement and the NPL
 *   ratio from OJK into the trackers; the decisions tab if BI's page is not readable; Manual Series and Calendar.
 */

var COUNTRY      = 'IDN';
var COUNTRY_NAME = 'Indonesia';
var CURRENCY     = 'IDR';
var START_PERIOD = '2018-M01';
var API_BASE     = 'https://api.imf.org/external/sdmx/3.0';

// ============================================================
// IMF DATA (api.imf.org SDMX 3.0)
// ============================================================

function buildDataUrl(dataflow, key) {
  return API_BASE + '/data/dataflow/IMF.STA/' + dataflow + '/~/' + key + '?c%5BTIME_PERIOD%5D=ge:' + START_PERIOD;
}

var INDICATORS = [
  { sheet: 'CPI Index',      label: 'CPI Index, all items (2010=100)',                          url: buildDataUrl('CPI', COUNTRY + '.CPI._T.IX.M'),          derive: null },
  { sheet: 'Inflation YoY',  label: 'CPI inflation, YoY % (computed from CPI Index)',          url: null,                                                  derive: 'yoy_from_cpi' },
  { sheet: 'FX End Period',  label: 'Exchange rate, ' + CURRENCY + ' per USD, end of period',  url: buildDataUrl('ER',  COUNTRY + '.XDC_USD.EOP_RT.M'),     derive: null },
  { sheet: 'FX Period Avg',  label: 'Exchange rate, ' + CURRENCY + ' per USD, period average', url: buildDataUrl('ER',  COUNTRY + '.XDC_USD.PA_RT.M'),      derive: null },
  { sheet: 'Reserves Total', label: 'Total reserves at market value (incl. gold), USD',        url: buildDataUrl('IL',  COUNTRY + '.TRGMV_REVS.USD.M'),     derive: null },
  { sheet: 'Reserves FX',    label: 'Foreign exchange reserves (excl. gold), USD',             url: buildDataUrl('IL',  COUNTRY + '.RXF11FX_REVS.USD.M'),   derive: null }
];

function fetchCsv(url) {
  var response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true,
    headers: { 'Accept': 'application/vnd.sdmx.data+csv;version=2.0.0, text/csv' }
  });
  var code = response.getResponseCode();
  var body = response.getContentText();
  if (code !== 200) throw new Error('HTTP ' + code + ': ' + body.slice(0, 200));
  return body;
}

var SDMX_META_COLS = ['DATAFLOW', 'ACTION', 'STRUCTURE', 'STRUCTURE_ID', 'SERIES_KEY', 'OBS_VALUE', 'TIME_PERIOD',
                      'OBS_STATUS', 'OBS_CONF', 'OBS_MEASURE_PRECISION', 'LAST_UPDATE', 'LASTUPDATE', 'UPDATE_DATE'];

function parseCsv(text) {
  var lines = text.split('\n').filter(function (l) { return l.trim().length > 0; });
  if (lines.length < 2) return [];
  var headers = lines[0].split(',').map(function (h) { return h.trim().replace(/^"|"$/g, ''); });
  var tpIdx = headers.indexOf('TIME_PERIOD'), ovIdx = headers.indexOf('OBS_VALUE');
  if (tpIdx === -1 || ovIdx === -1) return [];
  var dimIdxs = [];
  headers.forEach(function (h, i) { if (h.length > 0 && SDMX_META_COLS.indexOf(h.toUpperCase()) === -1) dimIdxs.push(i); });
  var obs = [];
  for (var i = 1; i < lines.length; i++) {
    var cols = lines[i].split(',').map(function (c) { return c.trim().replace(/^"|"$/g, ''); });
    if (cols.length <= Math.max(tpIdx, ovIdx)) continue;
    var period = cols[tpIdx].replace('-M', '-');
    var value = parseFloat(cols[ovIdx]);
    if (period && !isNaN(value)) obs.push({ period: period, value: value, seriesKey: dimIdxs.map(function (idx) { return cols[idx] || ''; }).join('.') });
  }
  return obs.sort(function (a, b) { return a.period === b.period ? a.seriesKey.localeCompare(b.seriesKey) : a.period.localeCompare(b.period); });
}

function deriveYoyFromCpi() {
  var sheet = SpreadsheetApp.getActive().getSheetByName('CPI Index');
  if (!sheet) return [];
  var last = sheet.getLastRow(), dataStart = 9;
  if (last < dataStart) return [];
  var data = sheet.getRange(dataStart, 1, last - dataStart + 1, 2).getValues().filter(function (r) { return r[0] && typeof r[1] === 'number'; });
  var out = [];
  for (var i = 12; i < data.length; i++) {
    out.push({ period: data[i][0], value: Math.round((data[i][1] - data[i - 12][1]) / data[i - 12][1] * 10000) / 100, seriesKey: 'computed.yoy.cpi' });
  }
  return out;
}

// Writes a series tab: six header lines, a blank line, the column header, then Month (YYYY-MM) and Value.
// The push (Supabase.gs) reads any row whose first cell is a month and whose second cell is a number.
function writeSeries(indicator, series, source, method) {
  var ss = SpreadsheetApp.getActive();
  var sheet = ss.getSheetByName(indicator.sheet);
  if (!sheet) sheet = ss.insertSheet(indicator.sheet);
  sheet.clear();
  var header = [
    ['Indicator:', indicator.label],
    ['Country:',   COUNTRY_NAME + ' (' + COUNTRY + ')'],
    ['Frequency:', 'Monthly'],
    ['Source:',    source],
    ['Method:',    method],
    ['Refreshed:', new Date().toISOString().slice(0, 19).replace('T', ' ') + ' UTC']
  ];
  sheet.getRange(1, 1, header.length, 2).setValues(header);
  sheet.getRange(1, 1, header.length, 1).setFontWeight('bold');
  var dataHeaderRow = header.length + 2, dataStartRow = dataHeaderRow + 1;
  sheet.getRange(dataHeaderRow, 1, 1, 2).setValues([['Month', 'Value']]).setFontWeight('bold').setBackground('#f3f3f3');
  if (!series.length) { sheet.getRange(dataStartRow, 1).setValue('No data returned.'); return 0; }
  sheet.getRange(dataStartRow, 1, series.length, 2).setValues(series.map(function (o) { return [o.period, o.value]; }));
  sheet.setColumnWidth(1, 110);
  sheet.setColumnWidth(2, 160);
  sheet.setFrozenRows(dataHeaderRow);
  return series.length;
}

// Reads a series tab written by writeSeries (or any tab with Month, Value rows) -> [{period, value}].
function readSeriesTab_(name) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone() || 'Asia/Jakarta';
  var out = [];
  sheet.getRange(1, 1, sheet.getLastRow(), 2).getValues().forEach(function (r) {
    var p = periodOf_(r[0], tz);
    if (p && typeof r[1] === 'number' && isFinite(r[1])) out.push({ period: p, value: r[1] });
  });
  return out;
}

function periodOf_(x, tz) {
  if (x instanceof Date && !isNaN(x)) return Utilities.formatDate(x, tz, 'yyyy-MM');
  var m = String(x || '').trim().match(/^(\d{4})[-\/M](\d{1,2})(?:[-\/]\d{1,2})?$/);
  return m ? m[1] + '-' + ('0' + m[2]).slice(-2) : null;
}

// The second series written over the first, month by month (hand-entered months win over the fetched ones).
function mergeSeries_(base, over) {
  var m = {};
  base.forEach(function (o) { m[o.period] = o.value; });
  over.forEach(function (o) { m[o.period] = o.value; });
  return Object.keys(m).sort().map(function (k) { return { period: k, value: m[k] }; });
}

function refreshIndicator(indicator) {
  var series = indicator.derive === 'yoy_from_cpi' ? deriveYoyFromCpi() : parseCsv(fetchCsv(indicator.url));
  var source = indicator.derive ? 'Computed from CPI Index' : 'IMF Data Portal (SDMX 3.0)';
  var method = indicator.derive ? 'YoY = (CPI_t / CPI_{t-12} - 1) * 100' : 'IMF SDMX 3.0 query';
  return writeSeries(indicator, series, source, method);
}

// Menu action: refreshes the six IMF tabs and the merged Inflation tab, and reports. Also called by the nightly push.
function refreshImfData(silent) {
  var status = [];
  INDICATORS.forEach(function (ind) {
    try { status.push(ind.sheet + ': ' + refreshIndicator(ind) + ' obs'); }
    catch (e) { status.push(ind.sheet + ': ERROR ' + e.message); }
    Utilities.sleep(400);
  });
  try { status.push('Inflation: ' + writeInflationTab_() + ' months (IMF, BI months on top)'); }
  catch (e) { status.push('Inflation: ERROR ' + e.message); }
  if (!silent) SpreadsheetApp.getUi().alert('IMF refresh complete', status.join('\n'), SpreadsheetApp.getUi().ButtonSet.OK);
  return status;
}

// The Inflation tab the push reads: the IMF-derived year-on-year series, the months read from Bank Indonesia's page
// (BI Inflation tab, fresher by one to two months) written over it.
function writeInflationTab_() {
  var series = mergeSeries_(readSeriesTab_('Inflation YoY'), readSeriesTab_('BI Inflation'));
  return writeSeries({ sheet: 'Inflation', label: 'CPI inflation, year on year, %' }, series,
                     'BPS consumer price index: Bank Indonesia inflation page for the latest months, IMF CPI index before', 'BI months written over the IMF-derived series');
}

// ============================================================
// TRADE: IMF merchandise trade statistics, the latest months from the BPS Trade Tracker
// ============================================================

var TRADE_TRACKER = 'BPS Trade Tracker';    // Month, Exports (USD million), Imports (USD million)

// The IMF publishes the monthly goods trade in several dataflows whose keys differ; the candidates are tried in order
// and the first that answers with data is kept (the Trade tabs say which one).
// IMTS key: COUNTRY.INDICATOR.COUNTERPART_COUNTRY.FREQUENCY; the world total is the counterpart G001 (checked on the
// IDN series, 4 December 2026: the partners are ISO3 codes and the aggregates G-codes).
var TRADE_SOURCES = {
  exports: [
    { flow: 'IMTS', key: COUNTRY + '.XG_FOB_USD.G001.M' }, { flow: 'IMTS', key: COUNTRY + '.XG_FOB_USD.W00.M' }
  ],
  imports: [
    { flow: 'IMTS', key: COUNTRY + '.MG_CIF_USD.G001.M' }, { flow: 'IMTS', key: COUNTRY + '.MG_CIF_USD.W00.M' }
  ]
};

function fetchTradeSeries_(candidates) {
  var errors = [];
  for (var i = 0; i < candidates.length; i++) {
    var c = candidates[i], url = buildDataUrl(c.flow, c.key);
    try {
      var series = parseCsv(fetchCsv(url));
      if (series.length) return { series: series, url: url };
      errors.push(c.flow + ' ' + c.key + ': no rows');
    } catch (e) { errors.push(c.flow + ' ' + c.key + ': ' + e.message.slice(0, 80)); }
    Utilities.sleep(300);
  }
  throw new Error(errors.join(' | '));
}

// Dollars to USD million when the numbers are large.
function toMillion_(series) {
  var big = series.filter(function (o) { return Math.abs(o.value) > 1e8; }).length > series.length / 2;
  return big ? series.map(function (o) { return { period: o.period, value: Math.round(o.value / 1e6 * 1000) / 1000 }; }) : series;
}

// The hand tracker: rows Month, Exports, Imports in USD million (from the BPS release of the 1st).
function readTradeTracker_() {
  var sheet = SpreadsheetApp.getActive().getSheetByName(TRADE_TRACKER);
  if (!sheet || sheet.getLastRow() < 2) return { exports: [], imports: [] };
  var tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone() || 'Asia/Jakarta';
  var ex = [], im = [];
  sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues().forEach(function (r) {
    var p = periodOf_(r[0], tz);
    if (!p) return;
    if (typeof r[1] === 'number' && isFinite(r[1])) ex.push({ period: p, value: r[1] });
    if (typeof r[2] === 'number' && isFinite(r[2])) im.push({ period: p, value: r[2] });
  });
  return { exports: ex, imports: im };
}

// Menu action: the Trade Exports, Trade Imports and Trade Balance tabs. Also called by the nightly push.
function refreshTradeData(silent) {
  var status = [], tracker = readTradeTracker_(), got = {};
  ['exports', 'imports'].forEach(function (k) {
    var label = k === 'exports' ? 'Goods exports fob, USD million' : 'Goods imports cif, USD million';
    var tab = k === 'exports' ? 'Trade Exports' : 'Trade Imports';
    var imf = [], url = 'IMF: no dataflow answered';
    try { var r = fetchTradeSeries_(TRADE_SOURCES[k]); imf = toMillion_(r.series); url = r.url; }
    catch (e) { status.push(tab + ': IMF not read (' + e.message.slice(0, 160) + ')'); }
    var series = mergeSeries_(imf, tracker[k]);
    got[k] = series;
    var n = writeSeries({ sheet: tab, label: label }, series, 'IMF Data Portal (' + url + '); BPS monthly release for the latest months (BPS Trade Tracker)',
                        'IMF merchandise trade statistics in USD converted to million; tracker months written over them');
    status.push(tab + ': ' + n + ' months' + (series.length ? ', last ' + series[series.length - 1].period : '') + ' (' + imf.length + ' from the IMF, ' + tracker[k].length + ' from the tracker)');
  });
  var im = {}; (got.imports || []).forEach(function (o) { im[o.period] = o.value; });
  var bal = (got.exports || []).filter(function (o) { return im[o.period] !== undefined; }).map(function (o) { return { period: o.period, value: Math.round((o.value - im[o.period]) * 1000) / 1000 }; });
  var nb = writeSeries({ sheet: 'Trade Balance', label: 'Trade balance, USD million' }, bal, 'Computed: Trade Exports minus Trade Imports', 'exports fob minus imports cif, months with both');
  status.push('Trade Balance: ' + nb + ' months');
  if (!silent) SpreadsheetApp.getUi().alert('Trade refresh complete', status.join('\n'), SpreadsheetApp.getUi().ButtonSet.OK);
  return status;
}

// ============================================================
// BANK INDONESIA (tables on bi.go.id): the BI-Rate decisions and the monthly inflation
// ============================================================

var BI_RATE_URL = 'https://www.bi.go.id/en/statistik/indikator/bi-rate.aspx';
var BI_INFLATION_URL = 'https://www.bi.go.id/en/statistik/indikator/data-inflasi.aspx';
var DECISIONS_TAB = 'Policy Rate Decisions';
var MONTHS_ = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
var MONTHS_ID_ = ['jan', 'feb', 'mar', 'apr', 'mei', 'jun', 'jul', 'agu', 'sep', 'okt', 'nov', 'des'];

function biFetch_(url) {
  var res = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true, followRedirects: true,
    headers: { 'Accept': 'text/html,application/xhtml+xml', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) EmergingData/1.0', 'Accept-Language': 'en-US,en;q=0.9' }
  });
  var code = res.getResponseCode();
  if (code !== 200) throw new Error('BI HTTP ' + code + ': ' + htmlText_(res.getContentText()).slice(0, 160));
  return res.getContentText();
}

function htmlText_(s) {
  return String(s || '').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
                        .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#8211;|&ndash;/g, '-')
                        .replace(/\s+/g, ' ').trim();
}

// All <table> elements of a page as arrays of rows of cell texts.
function parseHtmlTables_(html) {
  var tables = [];
  var tRe = /<table[\s\S]*?<\/table>/gi, t;
  while ((t = tRe.exec(html)) !== null) {
    var rows = [];
    var rRe = /<tr[\s\S]*?<\/tr>/gi, r;
    while ((r = rRe.exec(t[0])) !== null) {
      var cells = [];
      var cRe = /<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi, c;
      while ((c = cRe.exec(r[0])) !== null) cells.push(htmlText_(c[1]));
      if (cells.length) rows.push(cells);
    }
    if (rows.length) tables.push(rows);
  }
  return tables;
}

function monthNumber_(x) {
  var s = String(x || '').trim().toLowerCase();
  if (/^\d{1,2}$/.test(s)) { var n = parseInt(s, 10); return n >= 1 && n <= 12 ? n : null; }
  var i = MONTHS_.indexOf(s.slice(0, 3));
  if (i < 0) i = MONTHS_ID_.indexOf(s.slice(0, 3));
  return i >= 0 ? i + 1 : null;
}

function num_(x) {
  var s = String(x || '').replace(/%/g, '').replace(/\s/g, '').replace(/^\((.*)\)$/, '-$1');
  if (/^-?\d{1,3},\d{1,2}$/.test(s)) s = s.replace(',', '.');      // a decimal comma (5,25) on the Indonesian pages
  s = s.replace(/,/g, '');
  var v = parseFloat(s);
  return isFinite(v) ? v : null;
}

// A cell holding a day: '18 November 2026', '18-11-2026', '18/11/2026', '2026-11-18' -> 'YYYY-MM-DD'.
function dayOf_(x) {
  var s = String(x || '').trim(), m;
  if ((m = s.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/))) { var mo = monthNumber_(m[2]); return mo ? m[3] + '-' + ('0' + mo).slice(-2) + '-' + ('0' + m[1]).slice(-2) : null; }
  if ((m = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/))) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/))) return s;
  return null;
}

// A cell holding a month: 'November 2026', 'Nov-2026', '2026-11' -> 'YYYY-MM'.
function monthOf_(x) {
  var s = String(x || '').trim(), m;
  if ((m = s.match(/^([A-Za-z]+)[\s-]+(\d{4})$/))) { var mo = monthNumber_(m[1]); return mo ? m[2] + '-' + ('0' + mo).slice(-2) : null; }
  if ((m = s.match(/^(\d{4})[-\/M](\d{1,2})$/))) return m[1] + '-' + ('0' + m[2]).slice(-2);
  return null;
}

// The BI-Rate page: rows with a date and a rate -> {day: rate}.
function biRates_(html) {
  var out = {}, found = 0;
  parseHtmlTables_(html).forEach(function (rows) {
    rows.forEach(function (r) {
      for (var i = 0; i < r.length; i++) {
        var d = dayOf_(r[i]); if (!d) continue;
        for (var j = 0; j < r.length; j++) { if (j === i) continue; var v = num_(r[j]); if (v !== null && v > 0 && v < 30) { out[d] = v; found++; break; } }
        break;
      }
    });
  });
  if (!found) throw new Error('no table with dates and rates on ' + BI_RATE_URL);
  return out;
}

// The inflation page: rows with a month and a percentage -> [{period, value}].
function biInflation_(html) {
  var byMonth = {};
  parseHtmlTables_(html).forEach(function (rows) {
    rows.forEach(function (r) {
      for (var i = 0; i < r.length; i++) {
        var p = monthOf_(r[i]); if (!p) continue;
        for (var j = 0; j < r.length; j++) { if (j === i) continue; var v = num_(r[j]); if (v !== null && v > -5 && v < 50) { byMonth[p] = v; break; } }
        break;
      }
    });
  });
  var keys = Object.keys(byMonth).sort();
  if (!keys.length) throw new Error('no table with months and rates on ' + BI_INFLATION_URL);
  return keys.map(function (k) { return { period: k, value: byMonth[k] }; });
}

// Menu action: the decisions tab merged with the BI-Rate page, the BI Inflation tab, then the merged Inflation tab.
function refreshBiData(silent) {
  var status = [];
  try {
    var r = mergeRateDecisions_(biRates_(biFetch_(BI_RATE_URL)));
    status.push(DECISIONS_TAB + ': ' + r.total + ' decisions, ' + r.added + ' new from bi.go.id');
  } catch (err) { status.push(DECISIONS_TAB + ': not read (' + err.message.slice(0, 120) + '); the tab is kept by hand'); }
  try {
    var series = biInflation_(biFetch_(BI_INFLATION_URL));
    var n = writeSeries({ sheet: 'BI Inflation', label: 'CPI inflation, year on year, % (BPS, as published by Bank Indonesia)' }, series, 'Bank Indonesia, ' + BI_INFLATION_URL, 'inflation table of the page');
    status.push('BI Inflation: ' + n + ' months, last ' + series[series.length - 1].period);
  } catch (err) { status.push('BI Inflation: not read (' + err.message.slice(0, 120) + '); the IMF series stands'); }
  try { status.push('Inflation: ' + writeInflationTab_() + ' months'); } catch (err) { status.push('Inflation: ERROR ' + err.message); }
  if (!silent) SpreadsheetApp.getUi().alert('Bank Indonesia refresh complete', status.join('\n'), SpreadsheetApp.getUi().ButtonSet.OK);
  return status;
}

// Decisions found on the page merged into the decisions tab: existing rows keep their notes, new dates are added,
// the direction is recomputed from the previous decision. Columns: date, rate, (unused), direction, notes.
function mergeRateDecisions_(fetched) {
  var ss = SpreadsheetApp.getActive(), tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone();
  var sheet = ss.getSheetByName(DECISIONS_TAB);
  if (!sheet) {
    sheet = ss.insertSheet(DECISIONS_TAB);
    sheet.appendRow(['date', 'policy_rate', 'second_rate (unused)', 'direction', 'notes']);
    sheet.getRange(1, 1, 1, 5).setFontWeight('bold');
  }
  var existing = {};
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 5).getValues().forEach(function (r) {
      var d = r[0] instanceof Date ? Utilities.formatDate(r[0], tz, 'yyyy-MM-dd') : String(r[0] || '').slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(d) && typeof r[1] === 'number') existing[d] = { rate: r[1], notes: String(r[4] || '') };
    });
  }
  var added = 0;
  Object.keys(fetched).forEach(function (d) { if (!existing[d]) { existing[d] = { rate: fetched[d], notes: '' }; added++; } });
  var dates = Object.keys(existing).sort();
  var rows = [], prev = null;
  dates.forEach(function (d) {
    var rate = existing[d].rate;
    var dir = prev === null ? '' : rate > prev ? 'Hike' : rate < prev ? 'Cut' : 'Hold';
    var p = d.split('-');
    rows.push([new Date(+p[0], +p[1] - 1, +p[2], 12), rate, '', dir, existing[d].notes]);
    prev = rate;
  });
  if (sheet.getLastRow() > 1) sheet.getRange(2, 1, sheet.getLastRow() - 1, 5).clearContent();
  if (rows.length) {
    sheet.getRange(2, 1, rows.length, 5).setValues(rows);
    sheet.getRange(2, 1, rows.length, 1).setNumberFormat('yyyy-mm-dd');
  }
  return { total: rows.length, added: added };
}

// Menu action: one call to each Bank Indonesia page, the answer shown in a box.
function testBiAccess() {
  var ui = SpreadsheetApp.getUi(), lines = [];
  try { var rates = biRates_(biFetch_(BI_RATE_URL)); var ds = Object.keys(rates).sort(); lines.push('BI-Rate page: OK, ' + ds.length + ' decisions read, last ' + ds[ds.length - 1] + ' = ' + rates[ds[ds.length - 1]] + '%'); }
  catch (e) { lines.push('BI-Rate page: blocked or changed: ' + String(e).slice(0, 200)); }
  try { var inf = biInflation_(biFetch_(BI_INFLATION_URL)); lines.push('Inflation page: OK, ' + inf.length + ' months, last ' + inf[inf.length - 1].period + ' = ' + inf[inf.length - 1].value + '%'); }
  catch (e) { lines.push('Inflation page: blocked or changed: ' + String(e).slice(0, 200)); }
  ui.alert('Bank Indonesia access', lines.join('\n\n'), ui.ButtonSet.OK);
}

// ============================================================
// OTEXA: US apparel imports from Indonesia, from the monthly OTEXA export dropped in the shared Drive folder
// ============================================================

var OTEXA_FOLDER_KEY = 'otexaDriveFolderId';
var OTEXA_TAB = 'OTEXA Apparel Imports US';
var OTEXA_COUNTRY = 'Indonesia';
var OTEXA_CATEGORY = '1';           // OTEXA category 1 = apparel, all fibres

function setOtexaFolder() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('OTEXA Drive folder', 'Paste the URL (or the ID) of the Drive folder where the monthly OTEXA export is dropped (the otexa-exports folder of the other countries).', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var m = r.getResponseText().match(/[-\w]{25,}/);
  if (!m) { ui.alert('No folder ID found in that text.'); return; }
  DriveApp.getFolderById(m[0]);   // throws if not accessible
  PropertiesService.getScriptProperties().setProperty(OTEXA_FOLDER_KEY, m[0]);
  ui.alert('Folder saved. Make sure Indonesia is in the country selection of the OTEXA export, then run Indonesia Data > Refresh OTEXA data.');
}

// The most recent export in the folder (by last update): a Google Sheet, or a CSV / TXT file.
function latestOtexaFile_() {
  var id = PropertiesService.getScriptProperties().getProperty(OTEXA_FOLDER_KEY);
  if (!id) throw new Error('No OTEXA folder set: Indonesia Data > Set OTEXA folder');
  var files = DriveApp.getFolderById(id).getFiles(), best = null;
  while (files.hasNext()) {
    var f = files.next();
    if (!isOtexaSheet_(f) && !/\.(csv|txt|tsv)$/i.test(f.getName())) continue;
    if (!best || f.getLastUpdated() > best.getLastUpdated()) best = f;
  }
  if (!best) throw new Error('No Google Sheet, CSV or TXT file in the OTEXA folder');
  return best;
}

function isOtexaSheet_(f) { return f.getMimeType() === MimeType.GOOGLE_SHEETS; }

// The export as a grid of cells: the first tab of a Google Sheet, or comma- / tab-separated text
// (Country, Category, Description, Units, Year, Month, Quantity, Value, M2).
function otexaRows_(file) {
  if (isOtexaSheet_(file)) return SpreadsheetApp.openById(file.getId()).getSheets()[0].getDataRange().getValues();
  var text = file.getBlob().getDataAsString().replace(/^﻿/, '');
  var first = text.split(/\r?\n/)[0] || '';
  var delim = first.split('\t').length > first.split(',').length ? '\t' : ',';
  return Utilities.parseCsv(text, delim);
}

// Reads the OTEXA export: columns Country, Category, Year, Month, Quantity, Value (names matched loosely). Keeps the
// rows of the configured country and category, one value per month. Values in USD are written in USD million; the
// scale is chosen from the size of the numbers (OTEXA exports in dollars or in thousands depending on the screen).
function refreshOtexaData(silent) {
  var ui = silent ? null : SpreadsheetApp.getUi();
  var file = latestOtexaFile_();
  var rows = otexaRows_(file);
  if (rows.length < 2) throw new Error('empty file ' + file.getName());
  var header = rows[0].map(function (h) { return String(h).toLowerCase().trim(); });
  function col(names) { for (var i = 0; i < header.length; i++) for (var j = 0; j < names.length; j++) if (header[i].indexOf(names[j]) === 0) return i; return -1; }
  var ic = col(['country', 'ctry']), ik = col(['category', 'cat']), iy = col(['year']), im = col(['month', 'mon']), iv = col(['value', 'val']);
  if ([ic, ik, iy, im, iv].indexOf(-1) !== -1) throw new Error('columns not recognised: ' + rows[0].join(' | '));
  var byMonth = {}, maxV = 0;
  rows.slice(1).forEach(function (r) {
    if (String(r[ic] || '').trim().toLowerCase().indexOf(OTEXA_COUNTRY.toLowerCase()) !== 0) return;
    if (String(r[ik] || '').trim().replace(/^0+/, '') !== OTEXA_CATEGORY) return;
    var y = parseInt(r[iy], 10), m = monthNumber_(r[im]), v = num_(r[iv]);
    if (!(y > 1990) || !m || v === null) return;
    var k = y + '-' + ('0' + m).slice(-2);
    byMonth[k] = (byMonth[k] || 0) + v;
    if (Math.abs(byMonth[k]) > maxV) maxV = Math.abs(byMonth[k]);
  });
  if (!Object.keys(byMonth).length) throw new Error(OTEXA_COUNTRY + ' is not in ' + file.getName() + ': add it to the country selection of the OTEXA export');
  var scale = maxV > 5e6 ? 1e-6 : 1e-3;     // dollars -> million, or thousands -> million
  var series = Object.keys(byMonth).sort().map(function (k) { return { period: k, value: Math.round(byMonth[k] * scale * 1e6) / 1e6 }; });
  var n = writeSeries({ sheet: OTEXA_TAB, label: 'US imports of apparel (OTEXA category 1) from ' + OTEXA_COUNTRY + ', USD million' }, series,
                      'OTEXA, file ' + file.getName() + ' (' + Utilities.formatDate(file.getLastUpdated(), 'UTC', 'yyyy-MM-dd') + ')',
                      'customs value, ' + (scale === 1e-6 ? 'dollars' : 'thousand dollars') + ' in the export converted to million');
  var msg = n + ' months read for ' + OTEXA_COUNTRY + ' from ' + file.getName() + (series.length ? ', last ' + series[series.length - 1].period + ' = ' + series[series.length - 1].value + ' USD million' : '');
  if (ui) ui.alert('OTEXA refresh complete', msg, ui.ButtonSet.OK);
  return [msg];
}

// ============================================================
// SEED: the hand tabs with their first rows (only when a tab is missing or empty)
// ============================================================

var SEED_DECISIONS = [   // BI-Rate changes since 2023; the Bank Indonesia page adds the holds when it is readable
  ['2023-01-19', 5.75, 'Hike', '+25 bps'],
  ['2023-10-19', 6.00, 'Hike', '+25 bps, to support the rupiah'],
  ['2024-04-24', 6.25, 'Hike', '+25 bps, rupiah at 16,200'],
  ['2024-09-18', 6.00, 'Cut',  'first cut of the cycle'],
  ['2025-01-15', 5.75, 'Cut',  ''],
  ['2025-05-21', 5.50, 'Cut',  ''],
  ['2025-07-16', 5.25, 'Cut',  ''],
  ['2025-08-20', 5.00, 'Cut',  ''],
  ['2025-09-17', 4.75, 'Cut',  'low of the cycle'],
  ['2026-05-20', 5.25, 'Hike', '+50 bps: rupiah at a record low near 17,700 during the war in the Gulf and the closure of the Strait of Hormuz'],
  ['2026-06-09', 5.50, 'Hike', '+25 bps at an unscheduled meeting, intense pressure on the rupiah'],
  ['2026-06-18', 5.75, 'Hike', '+25 bps; Law 4 of 2026 of 17 June adds growth and jobs to the mandate'],
  ['2026-11-18', 6.00, 'Hike', '+25 bps, fourth rise of 2026 (125 bps in all): rupiah at 18,245, a Fed rise expected; deposit facility 5.25%, lending facility 6.75%; governor Destry Damayanti since 2 September 2026']
];

var SEED_MANUAL = [   // indicator_code, date, value, text_value, note, source, url, verify
  ['LAB_MINW', '2025-01-01', 2169349, '', 'Central Java provincial minimum wage (UMP Jawa Tengah) 2025, IDR per month: the floor of the garment belt, the lowest of the Java provinces. Indonesia has no national minimum wage: each province sets a UMP, districts a higher UMK. Jakarta 2025: IDR 5,396,761.', 'Governor of Central Java', '', ''],
  ['LAB_MINW', '2026-01-01', 2327386, '', 'UMP Jawa Tengah 2026, +7.28%, IDR per month.', 'Governor of Central Java (PPID Jateng)', 'https://ppid.jatengprov.go.id/ump-jawa-tengah-2027-naik-1410-rekor-tertinggi-satu-dekade-terakhir/', ''],
  ['LAB_MINW', '2027-01-01', 2655454, '', 'UMP Jawa Tengah 2027, +14.10%, the largest rise in a decade, set on 21 November 2026 by Governor Ahmad Luthfi on the wage council\'s recommendation. West Java UMP 2027: IDR 3,000,000 (+29.4%), under review by the economic ministry since 1 December; Jakarta IDR 6,136,941 (+7.1%).', 'Governor of Central Java, decision of 21 November 2026', 'https://ppid.jatengprov.go.id/ump-jawa-tengah-2027-naik-1410-rekor-tertinggi-satu-dekade-terakhir/', ''],
  ['LAB_SECW', '2026-01-01', 3133000, '', 'District minimum wage (UMK) of Kabupaten Semarang 2026, the garment district of Central Java (Ungaran), IDR per month; the 2026 figure is derived from the 2027 rise and is to verify against the governor\'s 2025 decision.', 'Governor of Central Java', '', 'yes'],
  ['LAB_SECW', '2027-01-01', 3395000, '', 'UMK Kabupaten Semarang 2027, IDR per month, decision 100.3.3.1/452 of 25 November 2026. Other garment districts 2027: Kota Semarang 4,011,616 (+8.4%), Demak and Kendal 3,489,893, Jepara 2,953,879, Boyolali 2,705,000, Sukoharjo 2,663,000; in West Java Kabupaten Bandung 4,273,454, Sukabumi 4,116,542, Subang 4,005,385, Majalengka 3,254,225 (+25.4%), Garut 3,096,369 (+25.3%). Average UMK rise in Central Java 9.86%.', 'Governor of Central Java, decision of 25 November 2026; Governor of West Java, decision 561/Kep.740-Kesra/2026 of 24 November 2026', 'https://beritajateng.id/kota-semarang/daftar-besaran-umk-2027-di-32-kabupaten-kota-se-jawa-tengah/', ''],
  ['TRD_TARIFF_US', '2025-01-01', 16, '', 'MFN duties on apparel, about 16% trade-weighted on Indonesia\'s mix (no preference: GSP expired at end-2020 and never covered apparel). Base figure to refine from OTEXA duty-paid data.', 'USITC HTS; OTEXA', 'https://hts.usitc.gov', ''],
  ['TRD_TARIFF_US', '2025-04-05', 26, '', 'MFN plus the 10% IEEPA baseline tariff from 5 April 2025 (the 32% country rate of 9 April was suspended the next day).', 'Executive Orders 14257 and 14266', '', ''],
  ['TRD_TARIFF_US', '2025-08-07', 35, '', 'MFN plus the 19% reciprocal tariff from 7 August 2025 (EO 14326), the rate agreed in July 2025 in place of 32%.', 'Executive Order 14326; USTR', '', ''],
  ['TRD_TARIFF_US', '2026-02-19', 35, '', 'Agreement on Reciprocal Trade signed in Washington on 19 February 2026 (Airlangga Hartarto and Jamieson Greer, in President Prabowo\'s presence): the 19% stays on most goods; textiles and apparel get a 0% tariff-rate quota whose volume depends on the use of US cotton and man-made fibre inputs (Indonesia commits to import at least 163,000 t of US cotton a year for five years); quota volumes, rules of origin and the start date set at implementation. Out of quota the 35% stack stands; the in-quota rate and whether MFN applies inside it are to verify.', 'USTR; Jakarta Globe 20 February 2026', 'https://jakartaglobe.id/business/us-tariffs-on-indonesia-stay-at-19-but-textile-gets-0', ''],
  ['TRD_TARIFF_EU', '2025-01-01', 9.6, '', 'EU standard GSP on apparel (HS 61 and 62): MFN 12% less 3.5 points. Indonesia leaves the GSP on 31 December 2026 (graduation).', 'EU GSP regulation; TARIC', '', ''],
  ['TRD_TARIFF_EU', '2027-01-01', 12, '', 'MFN 12% from 1 January 2027 after the exit from the GSP, until the EU-Indonesia CEPA applies (signed 21 November 2026 in Brussels; European Parliament consent and Indonesian ratification pending; provisional application likely in early 2027), which takes textiles, garments and footwear to 0% subject to rules of origin (over 80% of garment fabrics come from China).', 'European Commission; Trade Ministry; Reuters 2 December 2026', 'https://finance.yahoo.com/economy/policy/articles/indonesias-exporters-face-higher-eu-002113847.html', 'yes'],
  ['TRD_PREF', '2026-11-21', '', 'US: Agreement on Reciprocal Trade of 19 February 2026 (19% reciprocal tariff, 0% tariff-rate quota for textiles and apparel tied to US fibre inputs). EU: GSP ends 31 December 2026; CEPA signed 21 November 2026, provisional application expected early 2027, ratification pending. No LDC status, no AGOA-type preference.', 'The preference regime at the end of 2026.', 'USTR; European Commission', '', ''],
  ['TRD_DEST_US', '2024-01-01', 50, '', 'Approximate 2024 share of apparel exports going to the United States, from OTEXA (US imports about USD 4.2 billion) against total apparel exports of about USD 8.5 billion; replace with the Intracen mirror figure.', 'OTEXA; Trade Map', '', ''],
  ['TRD_DEST_EU', '2024-01-01', 14, '', 'Approximate 2024 share of apparel exports going to the EU; replace with the Intracen mirror figure.', 'Eurostat; Trade Map', '', ''],
  ['POL_CPI_TI', '2024-01-01', 37, '', 'Transparency International CPI 2024, rank 99.', 'Transparency International', '', ''],
  ['POL_CPI_TI', '2025-01-01', 34, '', 'Transparency International CPI 2025, published February 2026: 34, rank 109 of 182, down three points in President Prabowo\'s first year (freedom of expression, civil society, judiciary).', 'Transparency International; The Jakarta Post 12 February 2026', 'https://www.thejakartapost.com/indonesia/2026/02/12/indonesia-slips-in-corruption-index-in-prabowos-first-year', ''],
  ['POL_SANCTIONS', '2026-12-01', '', 'none', 'No sanctions or export controls targeting Indonesia.', 'OFAC; EU sanctions map', '', ''],
  ['EXT_RATING', '2026-07-13', '', 'BBB (S&P stable, 13 July 2026; Fitch negative outlook since 4 March 2026; Moody\'s Baa2 negative outlook since 5 February 2026)', 'Investment grade kept by the three agencies; two negative outlooks on fiscal credibility (the 3% deficit cap, the free meals programme, Danantara, the wider Bank Indonesia mandate).', 'S&P, Fitch, Moody\'s press releases', '', ''],
  ['EXT_IMF', '2026-12-01', '', 'none', 'No IMF programme; Article IV consultations only.', 'IMF', '', ''],
  ['EXT_RESTR', '2026-12-01', '', 'none', 'No import or letter of credit restrictions in force; export proceeds retention rule (100% of natural resource export proceeds kept onshore for one year since March 2025) does not concern apparel.', 'Bank Indonesia', '', ''],
  ['ENV_ELEC', '2026-10-01', 6.1, '', 'PLN industrial tariff I-3 (medium voltage, above 200 kVA): IDR 1,114.74 per kWh, unchanged since 2017 and held for the fourth quarter of 2026 by the energy ministry; about USD 6.1 cents at 18,300 per dollar. Peak-hour multiplier and capacity charge on top.', 'Ministry of Energy and Mineral Resources, quarterly tariff adjustment', '', 'yes'],
  ['ENV_GAS', '2026-06-29', 13, '', 'LNG for industry cut from about USD 20 to about USD 13 per MMBtu (29 June 2026, Energy Minister Bahlil Lahadalia); the HGBT special price of USD 6 to 6.5 per MMBtu covers seven industries including textiles, with quotas that fell short of needs in 2026 (below 30% of needs in some regions, raised to 50%).', 'Ministry of Energy; Indonesia Investments', 'https://www.indonesia-investments.com/news/news-columns/the-cost-of-competitiveness-managing-the-shared-burden-of-indonesia-s-gas-market/item9951', 'yes']
];

var SEED_CALENDAR = [   // event_type, date, description, sections_hit, source, verify, key
  ['ELECTION',    '2029-02-14', 'Presidential and legislative elections (date to be set by the KPU; the 2024 vote was on 14 February)', 'POL, FX, INV', 'KPU', 'yes', 'election-2029'],
  ['WAGE_REVIEW', '2027-11-21', 'Provincial minimum wages for 2028 to be set by 21 November 2027 (district wages a week later)', 'LAB, INF', 'Ministry of Manpower', '', 'ump-2028'],
  ['PREF_REVIEW', '2026-12-31', 'Indonesia leaves the EU GSP; MFN 12% on apparel until the CEPA applies', 'TRD', 'European Commission', '', 'gsp-exit'],
  ['PREF_REVIEW', '2027-03-31', 'EU-Indonesia CEPA: provisional application expected in early 2027 after the European Parliament\'s consent', 'TRD', 'European Commission', 'yes', 'cepa-start'],
  ['PREF_REVIEW', '2027-06-30', 'MSCI decision on Indonesia\'s index status (standalone proposal of 15 October 2026), feedback to 30 April 2027', 'FX, INV', 'MSCI', '', 'msci-2027'],
  ['RATE_MEETING', '2026-12-17', 'Bank Indonesia Board of Governors meeting (16 to 17 December 2026)', 'FIN, FX', 'Bank Indonesia', '', 'bi-2026-12'],
  ['BUDGET',      '2027-01-06', '2026 budget outturn (deficit expected at 2.85% of GDP against the 3% cap)', 'FIN', 'Ministry of Finance', 'yes', 'apbn-2026'],
  ['VP_VOTE',     '2027-01-11', 'MPR vote on the vice-president replacing Gibran Rakabuming Raka (resigned 12 November 2026; two nominees within 14 days, a vote within 60 days)', 'POL', 'MPR', 'yes', 'vp-2027']
];

var SEED_README = [
  ['Item', 'Notes'],
  ['Indonesia-Country-Report', ''],
  ['Built', '4 December 2026, EmergingData second wave, country 6'],
  [],
  ['Automated tabs (created by Code.gs)'],
  ['CPI Index, Inflation YoY, FX End Period, FX Period Avg, Reserves Total, Reserves FX', 'IMF Data Portal, Indonesia Data > Refresh IMF data'],
  ['Trade Exports, Trade Imports, Trade Balance', 'IMF merchandise trade statistics (BPS data, about two months behind), the latest months from the BPS Trade Tracker written over them. Indonesia Data > Refresh trade data'],
  ['Policy Rate Decisions, BI Inflation, Inflation', 'Bank Indonesia pages (bi.go.id) when they answer Google\'s servers (Indonesia Data > Test BI access); otherwise the decisions tab is kept by hand and Inflation comes from the IMF index. Indonesia Data > Refresh BI data'],
  ['OTEXA Apparel Imports US', 'US imports of apparel from Indonesia, from the monthly OTEXA export in the shared Drive folder (Indonesia must be in its country selection). Indonesia Data > Refresh OTEXA data'],
  [],
  ['Hand-kept tabs'],
  ['BPS Trade Tracker', 'Month, exports, imports in USD million from the BPS release of the first working day of each month (bps.go.id > Berita Resmi Statistik); the tracker wins over the IMF for the same month'],
  ['Remittances Tracker', 'personal remittance inflows, quarterly, from the Bank Indonesia balance of payments release (about USD 15 billion a year)'],
  ['Private Credit Tracker', 'bank credit growth, year on year, from the Bank Indonesia monthly policy statement (13.21% in October 2026)'],
  ['NPL Ratio Tracker', 'gross NPL ratio of banks, monthly, from OJK banking statistics or the BI statement'],
  ['Manual Series', 'one row per hand-entered value for any indicator; verify = yes keeps the row out of the push'],
  ['Calendar', 'dated events; verify = yes is pushed with the provisional flag'],
  ['Push Log', 'written by the nightly push (Supabase.gs)'],
  [],
  ['Country notes'],
  ['Currency', 'The rupiah floats, Bank Indonesia intervenes on the spot, domestic forward and offshore forward markets. The IMF period-average rate feeds FX_USD; the daily market rate is in the currency report feed.'],
  ['Policy rate', 'BI-Rate (7-day reverse repo until 2023), decided at the monthly Board of Governors meeting, usually the third Wednesday; 6.00% since 18 November 2026.'],
  ['Minimum wage', 'No national figure: 38 provincial minimum wages (UMP) set each November for the year after, district wages (UMK) above them. LAB_MINW follows Central Java\'s UMP (the floor of the garment belt), LAB_SECW the UMK of Kabupaten Semarang (the garment district).'],
  ['Parallel market', 'None: FX_PARALLEL not applicable.'],
  [],
  ['Routine'],
  ['Nightly, automatic', 'the push refreshes the IMF, trade, Bank Indonesia and OTEXA tabs, then writes new or changed values to Supabase'],
  ['Monthly', 'the OTEXA export into the Drive folder; the BPS trade release of the 1st into the tracker; credit growth and the NPL ratio into the trackers; reserves arrive by themselves (IMF) but Bank Indonesia publishes them a month earlier, in the first week: enter them in Manual Series as EXT_RES when the figure matters'],
  ['Quarterly', 'remittances from the balance of payments release'],
  ['Annual', 'the provincial and district minimum wages (November), the Transparency index (February), the ratings as they move, the tariffs as they change']
];

function seedHandTabs() {
  var ss = SpreadsheetApp.getActive(), ui = SpreadsheetApp.getUi(), done = [];
  function tab(name, header) {
    var s = ss.getSheetByName(name);
    if (!s) { s = ss.insertSheet(name); }
    if (s.getLastRow() === 0 && header) { s.appendRow(header); s.getRange(1, 1, 1, header.length).setFontWeight('bold'); }
    return s;
  }
  var today = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd');
  // README
  var rd = ss.getSheetByName('README');
  if (!rd || rd.getLastRow() < 2) {
    rd = rd || ss.insertSheet('README', 0);
    rd.clear();
    SEED_README.forEach(function (r) { rd.appendRow(r.length ? r : ['']); });
    rd.getRange(1, 1, 1, 2).setFontWeight('bold'); rd.setColumnWidth(1, 320); rd.setColumnWidth(2, 900);
    done.push('README');
  }
  // decisions
  var dec = tab(DECISIONS_TAB, ['date', 'policy_rate', 'second_rate (unused)', 'direction', 'notes']);
  if (dec.getLastRow() <= 1) {
    var rows = SEED_DECISIONS.map(function (d) { var p = d[0].split('-'); return [new Date(+p[0], +p[1] - 1, +p[2], 12), d[1], '', d[2], d[3]]; });
    dec.getRange(2, 1, rows.length, 5).setValues(rows);
    dec.getRange(2, 1, rows.length, 1).setNumberFormat('yyyy-mm-dd');
    dec.setColumnWidth(5, 600);
    done.push(DECISIONS_TAB + ' (' + rows.length + ' decisions)');
  }
  // manual series
  var man = tab('Manual Series', ['indicator_code', 'date', 'value', 'text_value', 'note', 'source', 'url', 'verify', 'entered_on']);
  if (man.getLastRow() <= 1) {
    var mrows = SEED_MANUAL.map(function (r) { return [r[0], r[1], r[2] === '' ? '' : r[2], r[3], r[4], r[5], r[6], r[7], today]; });
    man.getRange(2, 1, mrows.length, 9).setValues(mrows);
    man.setColumnWidth(5, 600);
    done.push('Manual Series (' + mrows.length + ' rows)');
  }
  // calendar
  var cal = tab('Calendar', ['event_type', 'date', 'description', 'sections_hit', 'source', 'verify', 'key', 'entered_on']);
  if (cal.getLastRow() <= 1) {
    var crows = SEED_CALENDAR.map(function (r) { return [r[0], r[1], r[2], r[3], r[4], r[5], r[6], today]; });
    cal.getRange(2, 1, crows.length, 8).setValues(crows);
    cal.setColumnWidth(3, 600);
    done.push('Calendar (' + crows.length + ' events)');
  }
  // trackers
  [[TRADE_TRACKER, ['Month', 'Exports (USD million)', 'Imports (USD million)', 'Source']],
   ['Remittances Tracker', ['Month', 'Value', 'Note']],
   ['Private Credit Tracker', ['Month', 'Value', 'Note']],
   ['NPL Ratio Tracker', ['Month', 'Value', 'Note']]].forEach(function (t) {
    var s = ss.getSheetByName(t[0]);
    if (!s) { tab(t[0], t[1]); done.push(t[0]); }
  });
  // the first tracker rows: October 2026 from the BPS release of 1 December 2026, credit growth from the BI statement
  var tr = ss.getSheetByName(TRADE_TRACKER);
  if (tr.getLastRow() <= 1) { tr.appendRow(['2026-10', 27830, 26180, 'BPS release of 1 December 2026: exports USD 27.83 billion (+15.1% y/y), imports 26.18 billion (+20.0%), surplus 1.65 billion']); }
  var cr = ss.getSheetByName('Private Credit Tracker');
  if (cr.getLastRow() <= 1) { cr.appendRow(['2026-10', 13.21, 'Bank Indonesia statement of 18 November 2026: bank credit +13.21% y/y in October']); }
  ui.alert('Seed complete', done.length ? 'Created or filled: ' + done.join(', ') + '.\n\nDelete the Kenya tabs if this sheet is a copy (CBK ..., Kenya Push Log rows).' : 'Nothing to do: every hand tab already has rows.', ui.ButtonSet.OK);
}

// ============================================================
// MENU
// ============================================================

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Indonesia Data')
    .addItem('Refresh IMF data', 'refreshImfData')
    .addItem('Refresh trade data', 'refreshTradeData')
    .addItem('Refresh BI data', 'refreshBiData')
    .addItem('Refresh OTEXA data', 'refreshOtexaData')
    .addSeparator()
    .addItem('Push to Supabase now', 'pushCountry')
    .addItem('Test Supabase connection', 'testConnection')
    .addSeparator()
    .addItem('Seed hand tabs (first time)', 'seedHandTabs')
    .addItem('Test BI access', 'testBiAccess')
    .addItem('Set OTEXA folder', 'setOtexaFolder')
    .addItem('Install nightly push', 'installNightlyTrigger')
    .addToUi();
}
