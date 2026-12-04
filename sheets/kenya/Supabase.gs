/**
 * EmergingData: push series from a country sheet to the Supabase observation and event tables.
 * Version 1.5, 29 October 2026 (Kenya edition): REFRESHERS list of Code.gs functions run before the push; lcu_to_usd_m transform with a factor: the country block at the top is the only part that differs
 *   between country sheets. New transforms 'diff' (one tab minus another, for the trade balance) and
 *   'decisions_to_monthly' (end-of-month policy rate built from the decisions tab). The nightly run refreshes the
 *   IMF and SBP tabs first (Code.gs), then pushes.
 * Version 1.3, 27 October 2026: the hand-entry tabs "Manual Series" and "Calendar" are pushed too.
 * Version 1.2, 26 October 2026: events (rate decisions) keyed on source_key.
 *
 * Setup (once):
 *   1. Extensions > Apps Script in the country spreadsheet, add a script file named Supabase, paste this file.
 *   2. Project Settings (gear) > Script Properties, add:
 *        SUPABASE_URL          https://<project-ref>.supabase.co      (Project Settings > API in Supabase)
 *        SUPABASE_SERVICE_KEY  the secret key                         (same page; never put it in a web page)
 *   3. Run testConnection() once from the editor and accept the authorisation prompts.
 *   4. Run pushCountry() once by hand, check the "Push Log" tab, then run installNightlyTrigger() once.
 *
 * How it works:
 *   For each entry in CONFIG it reads the tab, finds the rows that start with a date, normalises the date to the
 *   first day of the month, applies the transform, compares with the latest values already stored in Supabase and
 *   inserts only new or changed values, stamped with today's vintage date. Unchanged values are left alone, so
 *   a value that is later revised by the source gets a second row and the earlier one is kept.
 */

// ----- Country block ------------------------------------------------------------------------------------------------

var ISO3 = 'KEN';
var REFRESHERS = ['refreshImfData', 'refreshCbkData'];   // Code.gs functions run (silently) before each push

// tab name in the sheet, indicator code in the registry, transform, note stored with each value
var CONFIG = [
  { tab: 'CBK Exports KES',          code: 'TRD_EXP',     transform: 'lcu_to_usd_m', factor: 1, note: 'KNBS customs data via the CBK foreign trade summary, KES million converted at the period-average rate' },
  { tab: 'CBK Imports KES',          code: 'TRD_IMP',     transform: 'lcu_to_usd_m', factor: 1, note: 'KNBS customs data via the CBK foreign trade summary, commercial plus government imports, KES million converted at the period-average rate' },
  { tab: 'CBK Trade Balance KES',    code: 'TRD_BAL',     transform: 'lcu_to_usd_m', factor: 1, note: 'CBK foreign trade summary, KES million converted at the period-average rate' },
  { tab: 'OTEXA Apparel Imports US', code: 'TRD_APP_EXP', transform: 'none',         note: 'US imports of apparel from Kenya (OTEXA category 1, customs value), used as the apparel export series: the US takes about nine tenths of Kenya\'s apparel exports under AGOA' },
  { tab: 'CBK Remittances',          code: 'EXT_REMIT',   transform: 'none',         note: 'Central Bank of Kenya, diaspora remittances, million USD' },
  { tab: 'Reserves Total',           code: 'EXT_RES',     transform: 'auto_million', note: 'IMF, total reserves including gold' },
  { tab: 'FX Period Avg',            code: 'FX_USD',      transform: 'none',         note: 'IMF, period average' },
  { tab: 'CBK Inflation',            code: 'INF_CPI',     transform: 'none',         note: 'KNBS CPI inflation, 12-month, as published by the CBK' },
  { tab: 'Policy Rate Decisions',    code: 'FIN_POLICY',  transform: 'decisions_to_monthly', note: 'Central Bank Rate in force at month end, from the CBK decisions table' },
  { tab: 'Private Credit Tracker',   code: 'FIN_CREDIT',  transform: 'none',         note: 'commercial bank credit to the private sector, year-on-year growth, from the CBK MPC press releases' },
  { tab: 'NPL Ratio Tracker',        code: 'FIN_NPL',     transform: 'none',         note: 'gross non-performing loans ratio of the banking sector, from the CBK MPC press releases' }
];

// Decisions tab -> event table. Columns: date, rate, second rate (optional), direction, notes. The CBK table lists
// every MPC meeting, so holds appear as events too.
var EVENT_TABS = [
  { tab: 'Policy Rate Decisions', type: 'RATE_DECISION', sections: 'FIN, FX', source: 'Central Bank of Kenya',
    label: 'Central Bank Rate', second: null }
];

// Hand-entry tabs. Manual Series: indicator_code, date, value, text_value, note, source, url, verify, entered_on.
// Calendar: event_type, date, description, sections_hit, source, verify, key, entered_on.
var MANUAL_TAB = 'Manual Series';
var CALENDAR_TAB = 'Calendar';

// 'column' = the value column of the tab (default 2). Transforms: none, auto_million (values above 1e8 divided by
// 1e6), yoy_pct (year-on-year growth of a level), diff (this tab minus the 'minus' tab), decisions_to_monthly (rate in
// force at each month end from a decisions tab), lcu_to_usd_m (local currency amount times 'factor' divided by the
// FX Period Avg rate of the month; factor 10 for Taka crore, 1 for KES million; months without a rate yet are
// converted at the latest rate and marked provisional, then revised when the IMF rate arrives).

// ------------------------------------------------------------------------------------------------------------------

function pushCountry() {
  var ss = SpreadsheetApp.getActive();
  var tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'Europe/Paris';   // a sheet made from an Excel file may have none
  var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var fx = null;
  var log = [];

  REFRESHERS.forEach(function (name) {
    var tag = 'refresh:' + name.replace(/^refresh|Data$/g, '');
    var fn = (typeof globalThis !== 'undefined' ? globalThis : this)[name];
    try { fn(true).forEach(function (s) { log.push([today, tag, s, '', '', /ERROR/.test(s) ? s : '']); }); }
    catch (e) { log.push([today, tag, '', 0, 0, String(e)]); }
  }, this);

  CONFIG.forEach(function (c) {
    try {
      var sheet = ss.getSheetByName(c.tab);
      if (!sheet) { log.push([today, c.code, c.tab, 0, 0, 'tab not found']); return; }
      var series = c.transform === 'decisions_to_monthly' ? decisionsToMonthly_(sheet, tz, today) : readSeries_(sheet, tz, c.column || 2);
      if (c.transform === 'diff') {
        var other = ss.getSheetByName(c.minus);
        if (!other) throw new Error('tab not found: ' + c.minus);
        var minus = toMap_(readSeries_(other, tz, 2));
        series = series.map(function (p) { return minus[p.date] === undefined ? null : { date: p.date, value: p.value - minus[p.date] }; })
                       .filter(function (p) { return p; });
      } else if (c.transform === 'crore_to_usd_m' || c.transform === 'lcu_to_usd_m') {
        var factor = c.transform === 'crore_to_usd_m' ? 10 : (c.factor || 1);   // 1 crore = 10 million taka
        if (!fx) fx = toMap_(readSeries_(ss.getSheetByName('FX Period Avg'), tz));
        var fxDates = Object.keys(fx).sort();
        series = series.map(function (p) {
          var rate = fx[p.date], provisional = '';
          if (!rate) {                                   // latest rate before this month
            var prev = fxDates.filter(function (d) { return d < p.date; });
            if (!prev.length) return null;
            var last = prev[prev.length - 1];
            rate = fx[last];
            provisional = '; provisional, converted at the ' + last.slice(0, 7) + ' rate pending the IMF update';
          }
          return { date: p.date, value: p.value * factor / rate, noteSuffix: provisional };
        }).filter(function (p) { return p; });
      } else if (c.transform === 'auto_million') {
        var big = series.filter(function (p) { return Math.abs(p.value) > 1e8; }).length > series.length / 2;
        if (big) series = series.map(function (p) { return { date: p.date, value: p.value / 1e6 }; });
      } else if (c.transform === 'yoy_pct') {
        var level = toMap_(series);
        series = series.map(function (p) {
          var prev = level[shiftMonths_(p.date, -12)];
          return prev ? { date: p.date, value: (p.value / prev - 1) * 100 } : null;
        }).filter(function (p) { return p; });
      }
      series = series.map(function (p) { return { date: p.date, value: Math.round(p.value * 1e6) / 1e6, noteSuffix: p.noteSuffix || '' }; });

      var existing = fetchLatest_(c.code);
      var rows = [];
      series.forEach(function (p) {
        var cur = existing[p.date];
        if (cur === undefined || Math.abs(cur - p.value) > 1e-9 * Math.max(1, Math.abs(cur))) {
          rows.push({ indicator_code: c.code, iso3: ISO3, obs_date: p.date, value: p.value, vintage_date: today, note: c.note + p.noteSuffix });
        }
      });
      var inserted = upsert_(rows);
      log.push([today, c.code, c.tab, series.length, inserted, '']);
    } catch (e) {
      log.push([today, c.code, c.tab, 0, 0, String(e)]);
    }
  });
  EVENT_TABS.forEach(function (e) {
    try {
      var n = pushRateDecisions_(ss, tz, e);
      log.push([today, 'event:' + e.type, e.tab, n.read, n.written, '']);
    } catch (err) {
      log.push([today, 'event:' + e.type, e.tab, 0, 0, String(err)]);
    }
  });
  try {
    pushManualSeries_(ss, tz, today).forEach(function (l) { log.push([today, l.code, MANUAL_TAB, l.read, l.written, l.error]); });
  } catch (err) {
    log.push([today, 'manual', MANUAL_TAB, 0, 0, String(err)]);
  }
  try {
    var cal = pushCalendar_(ss, tz);
    log.push([today, 'event:calendar', CALENDAR_TAB, cal.read, cal.written, '']);
  } catch (err) {
    log.push([today, 'event:calendar', CALENDAR_TAB, 0, 0, String(err)]);
  }
  writeLog_(ss, log);
}

// ----- Hand-entry tabs -------------------------------------------------------------------------------------------

// Manual Series: one row per value, any indicator. Rows with verify = yes are skipped. A row whose value or text
// differs from the latest stored vintage gets a new vintage dated today; a row where only the note changed has the
// note of the stored row updated in place. Numeric and text values live in the same observation row.
function pushManualSeries_(ss, tz, today) {
  var sheet = ss.getSheetByName(MANUAL_TAB);
  if (!sheet) return [{ code: 'manual', read: 0, written: 0, error: 'tab not found' }];
  var values = sheet.getRange(1, 1, sheet.getLastRow(), 9).getValues();
  var byCode = groupManualRows_(values, tz);
  var sources = sourceMap_();
  var out = [];
  Object.keys(byCode).sort().forEach(function (code) {
    try {
      var existing = fetchLatestFull_(code);
      var inserts = [], patched = 0;
      byCode[code].forEach(function (r) {
        var cur = existing[r.date];
        var note = r.note + (r.source ? (r.note ? ' ' : '') + 'Source: ' + r.source + '.' : '');
        if (cur && sameValue_(cur.value, r.value) && sameText_(cur.text_value, r.text_value)) {
          if ((cur.note || '') !== note) { patchNote_(cur.id, note); patched++; }
          return;
        }
        var row = { indicator_code: code, iso3: ISO3, obs_date: r.date, value: r.value, text_value: r.text_value,
                    vintage_date: today, note: note };
        if (sources[code]) row.source_id = sources[code];
        inserts.push(row);
      });
      var n = upsert_(inserts);
      out.push({ code: code, read: byCode[code].length, written: n, error: patched ? patched + ' note(s) updated' : '' });
    } catch (e) {
      out.push({ code: code, read: byCode[code].length, written: 0, error: String(e) });
    }
  });
  return out;
}

// Sheet rows -> {code: [{date, value, text_value, note, source}]}; skips the header, blank rows, rows without a valid
// date, rows marked verify = yes, and rows with neither a value nor a text value.
function groupManualRows_(values, tz) {
  var byCode = {};
  values.forEach(function (r, i) {
    if (i === 0) return;
    var code = String(r[0] || '').trim().toUpperCase();
    var date = dayString_(r[1], tz);
    if (!code || !date) return;
    if (String(r[7] || '').trim().toLowerCase() === 'yes') return;
    var value = (typeof r[2] === 'number' && isFinite(r[2])) ? Math.round(r[2] * 1e6) / 1e6 : null;
    var text = String(r[3] || '').trim() || null;
    if (value === null && text === null) return;
    (byCode[code] = byCode[code] || []).push({ date: date, value: value, text_value: text,
                                              note: String(r[4] || '').trim(), source: String(r[5] || '').trim() });
  });
  return byCode;
}

// Calendar: one row per dated event, upserted on (iso3, event_type, source_key) so edits update in place.
// source_key = the key column when filled, otherwise the date.
function pushCalendar_(ss, tz) {
  var sheet = ss.getSheetByName(CALENDAR_TAB);
  if (!sheet) throw new Error('tab not found');
  var values = sheet.getRange(1, 1, sheet.getLastRow(), 8).getValues();
  var rows = buildCalendarRows_(values, tz);
  if (!rows.length) return { read: 0, written: 0 };
  var s = props_();
  var res = UrlFetchApp.fetch(s.url + 'event?on_conflict=iso3,event_type,source_key', {
    method: 'post',
    headers: headers_({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
    payload: JSON.stringify(rows),
    muteHttpExceptions: true
  });
  if (res.getResponseCode() >= 300) throw new Error('event write failed ' + res.getResponseCode() + ' ' + res.getContentText());
  return { read: rows.length, written: rows.length };
}

function buildCalendarRows_(values, tz) {
  var rows = [], seen = {};
  values.forEach(function (r, i) {
    if (i === 0) return;
    var type = String(r[0] || '').trim().toUpperCase();
    var date = dayString_(r[1], tz);
    if (!type || !date) return;
    var key = String(r[6] || '').trim() || date;
    if (seen[type + '|' + key]) return;                   // two rows with the same type and key: the first wins
    seen[type + '|' + key] = true;
    rows.push({ iso3: ISO3, event_type: type, event_date: date, description: String(r[2] || '').trim(),
                sections_hit: String(r[3] || '').trim() || null, source: String(r[4] || '').trim() || null,
                verify: String(r[5] || '').trim().toLowerCase() === 'yes', source_key: key });
  });
  return rows;
}

// A cell holding a date -> 'yyyy-MM-dd'. Accepts Date objects, 'YYYY-MM-DD', 'YYYY-MM' (first of the month).
function dayString_(x, tz) {
  if (x instanceof Date && !isNaN(x)) return Utilities.formatDate(x, tz, 'yyyy-MM-dd');
  if (typeof x !== 'string') return null;
  var m = x.trim().match(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/);
  return m ? m[1] + '-' + m[2] + '-' + (m[3] || '01') : null;
}

function sameValue_(a, b) {
  if (a === null || a === undefined) return b === null || b === undefined;
  if (b === null || b === undefined) return false;
  return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a));
}

function sameText_(a, b) { return (a || '') === (b || ''); }

// Reads the decisions tab (rows whose first cell is a date and second cell a number) and upserts one event per
// decision, keyed on the date, so an edited note or rate is updated in place on the next run.
function pushRateDecisions_(ss, tz, e) {
  var sheet = ss.getSheetByName(e.tab);
  if (!sheet) throw new Error('tab not found');
  var values = sheet.getRange(1, 1, sheet.getLastRow(), 5).getValues();
  var rows = [], prevRate = null, label = e.label || 'Policy rate';
  readDecisions_(values, tz).forEach(function (d) {
    var change = prevRate === null ? '' : ' (' + (d.rate > prevRate ? '+' : '') + Math.round((d.rate - prevRate) * 100) + ' bps)';
    var desc = label + ' ' + d.rate.toFixed(2) + '%' + change + (d.dir ? ', ' + d.dir.toLowerCase() : '') +
               (e.second && typeof d.second === 'number' ? '; ' + e.second + ' ' + d.second.toFixed(2) + '%' : '') + (d.notes ? '. ' + d.notes : '');
    rows.push({ iso3: ISO3, event_type: e.type, event_date: d.date, description: desc, sections_hit: e.sections, source: e.source, verify: false, source_key: d.date });
    prevRate = d.rate;
  });
  if (!rows.length) return { read: 0, written: 0 };
  var s = props_();
  var res = UrlFetchApp.fetch(s.url + 'event?on_conflict=iso3,event_type,source_key', {
    method: 'post',
    headers: headers_({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
    payload: JSON.stringify(rows),
    muteHttpExceptions: true
  });
  if (res.getResponseCode() >= 300) throw new Error('event write failed ' + res.getResponseCode() + ' ' + res.getContentText());
  return { read: rows.length, written: rows.length };
}

// Decisions tab rows -> [{date, rate, second, dir, notes}] sorted by date. Accepts Date cells or YYYY-MM-DD text.
function readDecisions_(values, tz) {
  var out = [];
  values.forEach(function (r) {
    var day = dayString_(r[0], tz);
    if (!day || typeof r[1] !== 'number') return;
    out.push({ date: day, rate: r[1], second: r[2], dir: String(r[3] || '').trim(), notes: String(r[4] || '').trim() });
  });
  return out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
}

// Monthly series from a decisions tab: the rate in force at the end of each month, from the first decision's month
// to the current month. A month with several decisions takes the last one.
function decisionsToMonthly_(sheet, tz, today) {
  var decisions = readDecisions_(sheet.getRange(1, 1, sheet.getLastRow(), 5).getValues(), tz);
  if (!decisions.length) return [];
  var out = [], i = 0, rate = null;
  var month = decisions[0].date.slice(0, 7) + '-01', last = today.slice(0, 7) + '-01';
  while (month <= last) {
    var next = shiftMonths_(month, 1);
    while (i < decisions.length && decisions[i].date < next) { rate = decisions[i].rate; i++; }
    if (rate !== null) out.push({ date: month, value: rate });
    month = next;
  }
  return out;
}

// Reads a series tab: rows whose first cell is a date (Date object, or text like 2024-01, 2024M01, Jan 2024)
// and whose second cell is a number. Rows above the first date (Indicator:, Unit:, Source:) are skipped.
function readSeries_(sheet, tz, column) {
  column = column || 2;
  var values = sheet.getRange(1, 1, sheet.getLastRow(), column).getValues();
  var out = [];
  values.forEach(function (r) {
    var d = monthStart_(r[0], tz);
    var v = r[column - 1];
    if (d && typeof v === 'number' && isFinite(v)) out.push({ date: d, value: v });
  });
  return out;
}

function monthStart_(x, tz) {
  if (x instanceof Date && !isNaN(x)) return Utilities.formatDate(x, tz, 'yyyy-MM') + '-01';
  if (typeof x !== 'string') return null;
  var m = x.trim().match(/^(\d{4})[-\/M](\d{1,2})(?:[-\/]\d{1,2})?$/);
  if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-01';
  var t = x.trim().match(/^([A-Za-z]{3})[A-Za-z]*[ -](\d{4})$/);           // Jan 2024, January 2024, Jan-2024
  if (t) {
    var idx = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(t[1].toLowerCase());
    if (idx >= 0) return t[2] + '-' + ('0' + (idx + 1)).slice(-2) + '-01';
  }
  return null;
}

function shiftMonths_(ymd, n) {
  var y = +ymd.slice(0, 4), m = +ymd.slice(5, 7) - 1 + n;
  y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
  return y + '-' + ('0' + (m + 1)).slice(-2) + '-01';
}

function toMap_(series) {
  var m = {};
  series.forEach(function (p) { m[p.date] = p.value; });
  return m;
}

// ----- Supabase -----------------------------------------------------------------------------------------------------

function props_() {
  var p = PropertiesService.getScriptProperties();
  var url = p.getProperty('SUPABASE_URL'), key = p.getProperty('SUPABASE_SERVICE_KEY');
  if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_KEY in Script Properties');
  return { url: url.replace(/\/$/, '') + '/rest/v1/', key: key };
}

function headers_(extra) {
  var s = props_();
  var h = { apikey: s.key, Authorization: 'Bearer ' + s.key, 'Content-Type': 'application/json' };
  for (var k in extra) h[k] = extra[k];
  return h;
}

function fetchLatest_(code) {
  var s = props_();
  var url = s.url + 'observation_latest?select=obs_date,value&indicator_code=eq.' + code + '&iso3=eq.' + ISO3 + '&limit=10000';
  var res = UrlFetchApp.fetch(url, { headers: headers_({}), muteHttpExceptions: true });
  if (res.getResponseCode() >= 300) throw new Error('read failed ' + res.getResponseCode() + ' ' + res.getContentText());
  var m = {};
  JSON.parse(res.getContentText()).forEach(function (r) { if (r.value !== null) m[r.obs_date] = Number(r.value); });
  return m;
}

// Latest vintage per date with id, numeric value, text value and note (for the hand-entered series).
function fetchLatestFull_(code) {
  var s = props_();
  var url = s.url + 'observation_latest?select=id,obs_date,value,text_value,note&indicator_code=eq.' + code + '&iso3=eq.' + ISO3 + '&limit=10000';
  var res = UrlFetchApp.fetch(url, { headers: headers_({}), muteHttpExceptions: true });
  if (res.getResponseCode() >= 300) throw new Error('read failed ' + res.getResponseCode() + ' ' + res.getContentText());
  var m = {};
  JSON.parse(res.getContentText()).forEach(function (r) {
    m[r.obs_date] = { id: r.id, value: r.value === null ? null : Number(r.value), text_value: r.text_value, note: r.note };
  });
  return m;
}

// indicator_code -> source.id for this country, so hand-entered observations carry their registry source.
function sourceMap_() {
  var s = props_();
  var res = UrlFetchApp.fetch(s.url + 'source?select=id,indicator_code&iso3=eq.' + ISO3 + '&limit=1000', { headers: headers_({}), muteHttpExceptions: true });
  if (res.getResponseCode() >= 300) return {};
  var m = {};
  JSON.parse(res.getContentText()).forEach(function (r) { m[r.indicator_code] = r.id; });
  return m;
}

function patchNote_(id, note) {
  var s = props_();
  var res = UrlFetchApp.fetch(s.url + 'observation?id=eq.' + id, {
    method: 'patch',
    headers: headers_({ Prefer: 'return=minimal' }),
    payload: JSON.stringify({ note: note }),
    muteHttpExceptions: true
  });
  if (res.getResponseCode() >= 300) throw new Error('note update failed ' + res.getResponseCode() + ' ' + res.getContentText());
}

function upsert_(rows) {
  if (!rows.length) return 0;
  var s = props_();
  var url = s.url + 'observation?on_conflict=indicator_code,iso3,obs_date,vintage_date';
  for (var i = 0; i < rows.length; i += 500) {
    var res = UrlFetchApp.fetch(url, {
      method: 'post',
      headers: headers_({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      payload: JSON.stringify(rows.slice(i, i + 500)),
      muteHttpExceptions: true
    });
    if (res.getResponseCode() >= 300) throw new Error('write failed ' + res.getResponseCode() + ' ' + res.getContentText());
  }
  return rows.length;
}

function testConnection() {
  var s = props_();
  var res = UrlFetchApp.fetch(s.url + 'country?select=iso3,name&iso3=eq.' + ISO3, { headers: headers_({}), muteHttpExceptions: true });
  Logger.log(res.getResponseCode() + ' ' + res.getContentText());
}

// ----- Log and trigger ----------------------------------------------------------------------------------------------

function writeLog_(ss, rows) {
  var sheet = ss.getSheetByName('Push Log');
  if (!sheet) {
    sheet = ss.insertSheet('Push Log');
    sheet.appendRow(['run_date', 'indicator', 'tab', 'values_in_sheet', 'rows_written', 'error']);
    sheet.getRange(1, 1, 1, 6).setFontWeight('bold');
  }
  rows.forEach(function (r) { sheet.appendRow(r); });
}

function installNightlyTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'pushCountry') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('pushCountry').timeBased().everyDays(1).atHour(3).create();
  Logger.log('Nightly trigger installed (about 03:00 in the script time zone)');
  try { SpreadsheetApp.getUi().alert('Nightly push installed (about 03:00). It refreshes the IMF and SBP tabs, then pushes.'); } catch (e) {}
}