/**
 * Kenya-Country-Report: data engine. Version 1.2, 29 October 2026 (OTEXA export read from a Google Sheet, a CSV or a TXT file).
 *
 * Three automated sources:
 *   IMF Data Portal (SDMX 3.0): CPI index, exchange rates, reserves. Same fetcher as the other country sheets.
 *   Central Bank of Kenya web pages: remittances, inflation, foreign trade, the Central Bank Rate decisions. The CBK
 *     publishes these as tables on its pages, which the refresh reads directly (no key, no file).
 *   OTEXA (US apparel imports from Kenya): the monthly OTEXA export already made for EmergingTextiles, with Kenya
 *     added to the country selection, dropped as a CSV into a Drive folder (Kenya Data > Set OTEXA folder).
 *
 * Setup (once):
 *   1. Extensions > Apps Script, paste this file as Code.gs, save, reload the sheet. A "Kenya Data" menu appears.
 *   2. Kenya Data > Test CBK access: says whether the CBK site answers Google's servers. If it does not, the CBK
 *      series move to the PC script (as for Pakistan).
 *   3. Kenya Data > Refresh IMF data, then Refresh CBK data. The series tabs are created and filled.
 *   4. Kenya Data > Set OTEXA folder, then drop the monthly OTEXA export there and run Refresh OTEXA data.
 *
 * Monthly routine: the OTEXA export into the Drive folder; the nightly push (Supabase.gs) refreshes IMF and CBK first.
 *   By hand, as they come: NPL and private credit from the MPC press release (every two months), Manual Series, Calendar.
 */

var COUNTRY      = 'KEN';
var COUNTRY_NAME = 'Kenya';
var CURRENCY     = 'KES';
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

function refreshIndicator(indicator) {
  var series = indicator.derive === 'yoy_from_cpi' ? deriveYoyFromCpi() : parseCsv(fetchCsv(indicator.url));
  var source = indicator.derive ? 'Computed from CPI Index' : 'IMF Data Portal (SDMX 3.0)';
  var method = indicator.derive ? 'YoY = (CPI_t / CPI_{t-12} - 1) * 100' : 'IMF SDMX 3.0 query';
  return writeSeries(indicator, series, source, method);
}

// Menu action: refreshes the six IMF tabs and reports. Also called by the nightly push (silent).
function refreshImfData(silent) {
  var status = [];
  INDICATORS.forEach(function (ind) {
    try { status.push(ind.sheet + ': ' + refreshIndicator(ind) + ' obs'); }
    catch (e) { status.push(ind.sheet + ': ERROR ' + e.message); }
    Utilities.sleep(400);
  });
  if (!silent) SpreadsheetApp.getUi().alert('IMF refresh complete', status.join('\n'), SpreadsheetApp.getUi().ButtonSet.OK);
  return status;
}


// ============================================================
// CENTRAL BANK OF KENYA (tables published on its web pages)
// ============================================================

var CBK_PAGES = [
  { key: 'remit',   url: 'https://www.centralbank.go.ke/index.php/rate-and-statistics/diaspora-remittances',
    sheet: 'CBK Remittances', label: 'Diaspora remittances, total, USD million', unit: 'USD million',
    pick: -1, minNumeric: 1, scale: 0.001, note: 'CBK table in USD thousand (total column), converted to million' },
  { key: 'cpi',     url: 'https://www.centralbank.go.ke/inflation-rates/',
    sheet: 'CBK Inflation', label: 'CPI inflation, 12-month, %', unit: '%',
    pick: -1, minNumeric: 2, scale: 1, note: 'KNBS 12-month inflation (last column) as published by the CBK' },
  { key: 'exports', url: 'https://www.centralbank.go.ke/foreign-trade-summary/',
    sheet: 'CBK Exports KES', label: 'Exports of goods, total fob, KES million', unit: 'KES million',
    pick: 5, minNumeric: 7, scale: 1, note: 'CBK foreign trade summary (total exports fob column), KNBS customs data' },
  { key: 'imports', url: 'https://www.centralbank.go.ke/foreign-trade-summary/',
    sheet: 'CBK Imports KES', label: 'Imports of goods, total, KES million', unit: 'KES million',
    pick: 2, minNumeric: 7, scale: 1, note: 'CBK foreign trade summary (total imports column), commercial plus government' },
  { key: 'balance', url: 'https://www.centralbank.go.ke/foreign-trade-summary/',
    sheet: 'CBK Trade Balance KES', label: 'Trade balance, KES million', unit: 'KES million',
    pick: 6, minNumeric: 7, scale: 1, note: 'CBK foreign trade summary (trade balance column)' }
];
var CBK_RATE_URL = 'https://www.centralbank.go.ke/rates/central-bank-rate/';
var DECISIONS_TAB = 'Policy Rate Decisions';

var MONTHS_ = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function cbkFetch_(url) {
  var res = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true, followRedirects: true,
    headers: { 'Accept': 'text/html,application/xhtml+xml', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) EmergingData/1.0', 'Accept-Language': 'en-US,en;q=0.9' }
  });
  var code = res.getResponseCode();
  if (code !== 200) throw new Error('CBK HTTP ' + code + ': ' + htmlText_(res.getContentText()).slice(0, 160));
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
  return i >= 0 ? i + 1 : null;
}

function num_(x) {
  var s = String(x || '').replace(/,/g, '').replace(/\s/g, '').replace(/^\((.*)\)$/, '-$1');
  var v = parseFloat(s);
  return isFinite(v) ? v : null;
}

// One CBK page entry -> monthly series [{period 'YYYY-MM', value}]. The tables are recognised by the shape of their
// rows (a year, a month, then numbers), not by their headers, which the CBK lays out on two rows. 'pick' is the
// position of the wanted number among the numeric cells that follow year and month (negative counts from the end).
function cbkSeries_(entry, html) {
  var tables = parseHtmlTables_(html), best = null;
  tables.forEach(function (rows) {
    var good = rows.filter(function (r) { return dataRow_(r, entry.minNumeric); }).length;
    if (good >= 12 && (!best || good > best.good)) best = { rows: rows, good: good };
  });
  if (!best) throw new Error('no table with year, month and ' + entry.minNumeric + '+ numbers on ' + entry.url + ' (' + tables.length + ' tables seen)');
  var byMonth = {};
  best.rows.forEach(function (r) {
    var d = dataRow_(r, entry.minNumeric);
    if (!d) return;
    var i = entry.pick < 0 ? d.nums.length + entry.pick : entry.pick;
    if (i < 0 || i >= d.nums.length) return;
    byMonth[d.period] = d.nums[i] * entry.scale;
  });
  return Object.keys(byMonth).sort().map(function (k) { return { period: k, value: Math.round(byMonth[k] * 1e6) / 1e6 }; });
}

// A row that reads: year (4 digits), month (number or name), then at least minNumeric numbers -> {period, nums}.
function dataRow_(cells, minNumeric) {
  if (cells.length < 2 + minNumeric) return null;
  var y = String(cells[0] || '').trim();
  if (!/^(19|20)\d{2}$/.test(y)) return null;
  var m = monthNumber_(cells[1]);
  if (!m) return null;
  var nums = [];
  for (var i = 2; i < cells.length; i++) { var v = num_(cells[i]); if (v !== null) nums.push(v); }
  if (nums.length < minNumeric) return null;
  return { period: y + '-' + ('0' + m).slice(-2), nums: nums };
}

// Menu action: refreshes the CBK series tabs and the Policy Rate Decisions tab. Also called by the nightly push.
function refreshCbkData(silent) {
  var status = [], cache = {};
  CBK_PAGES.forEach(function (e) {
    try {
      if (!cache[e.url]) cache[e.url] = cbkFetch_(e.url);
      var series = cbkSeries_(e, cache[e.url]);
      var n = writeSeries({ sheet: e.sheet, label: e.label }, series, 'Central Bank of Kenya, ' + e.url, e.note);
      status.push(e.sheet + ': ' + n + ' months, last ' + (series.length ? series[series.length - 1].period : 'none'));
    } catch (err) {
      status.push(e.sheet + ': ERROR ' + err.message);
    }
    Utilities.sleep(300);
  });
  try {
    var r = refreshRateDecisions_();
    status.push(DECISIONS_TAB + ': ' + r.total + ' decisions, ' + r.added + ' new');
  } catch (err) {
    status.push(DECISIONS_TAB + ': ERROR ' + err.message);
  }
  if (!silent) SpreadsheetApp.getUi().alert('CBK refresh complete', status.join('\n'), SpreadsheetApp.getUi().ButtonSet.OK);
  return status;
}

// The Central Bank Rate table (Date dd/mm/yyyy, Rate) merged into the decisions tab: existing rows keep their notes,
// new dates are added, the direction is recomputed from the previous decision. Columns: date, rate, (unused),
// direction, notes.
function refreshRateDecisions_() {
  var html = cbkFetch_(CBK_RATE_URL);
  var fetched = {}, found = 0;
  parseHtmlTables_(html).forEach(function (rows) {
    rows.forEach(function (r) {
      if (r.length < 2) return;
      var m = String(r[0] || '').match(/^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/);
      var v = num_(r[1]);
      if (m && v !== null && v > 0 && v < 50) { fetched[m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2)] = v; found++; }
    });
  });
  if (!found) throw new Error('rate table not found on ' + CBK_RATE_URL);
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

// Menu action: one call to the CBK remittances page, the answer shown in a box.
function testCbkAccess() {
  var ui = SpreadsheetApp.getUi();
  try {
    var html = cbkFetch_(CBK_PAGES[0].url);
    var series = cbkSeries_(CBK_PAGES[0], html);
    ui.alert('CBK access', 'OK: the remittances page answered, ' + series.length + ' months read, last ' + series[series.length - 1].period +
             ' = ' + series[series.length - 1].value + ' USD million.', ui.ButtonSet.OK);
  } catch (e) {
    ui.alert('CBK access', 'Blocked or changed: ' + String(e), ui.ButtonSet.OK);
  }
}

// ============================================================
// OTEXA: US apparel imports from Kenya, from the monthly OTEXA export dropped in a Drive folder
// ============================================================

var OTEXA_FOLDER_KEY = 'otexaDriveFolderId';
var OTEXA_TAB = 'OTEXA Apparel Imports US';
var OTEXA_COUNTRY = 'Kenya';
var OTEXA_CATEGORY = '1';           // OTEXA category 1 = apparel, all fibres

function setOtexaFolder() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('OTEXA Drive folder', 'Paste the URL (or the ID) of the Drive folder where the monthly OTEXA export CSV is dropped.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var m = r.getResponseText().match(/[-\w]{25,}/);
  if (!m) { ui.alert('No folder ID found in that text.'); return; }
  DriveApp.getFolderById(m[0]);   // throws if not accessible
  PropertiesService.getScriptProperties().setProperty(OTEXA_FOLDER_KEY, m[0]);
  ui.alert('Folder saved. Drop the OTEXA export there and run Kenya Data > Refresh OTEXA data.');
}

// The most recent export in the folder (by last update): a Google Sheet, or a CSV / TXT file.
function latestOtexaFile_() {
  var id = PropertiesService.getScriptProperties().getProperty(OTEXA_FOLDER_KEY);
  if (!id) throw new Error('No OTEXA folder set: Kenya Data > Set OTEXA folder');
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
// MENU
// ============================================================

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Kenya Data')
    .addItem('Refresh IMF data', 'refreshImfData')
    .addItem('Refresh CBK data', 'refreshCbkData')
    .addItem('Refresh OTEXA data', 'refreshOtexaData')
    .addSeparator()
    .addItem('Push to Supabase now', 'pushCountry')
    .addItem('Test Supabase connection', 'testConnection')
    .addSeparator()
    .addItem('Test CBK access', 'testCbkAccess')
    .addItem('Set OTEXA folder', 'setOtexaFolder')
    .addItem('Install nightly push', 'installNightlyTrigger')
    .addToUi();
}