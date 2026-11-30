// GET /api/fx[?months=14][&codes=IDR,TRY,...]
// The data of the currency report, from market_daily: the dollar (the DXY index, the Fed's broad index, the Fed funds
// target, the 2 and 10-year yields, the VIX) and the emerging currencies of the universe, each with its latest value,
// its moves over one week, one month, three months, the year to date and twelve months, and its daily series over
// the window. A move of a currency is the change of its value against the dollar (the inverse of its rate): positive
// means stronger against the dollar, as the press and the central banks quote it.
import { sbAll, authorized, fail } from './_lib.js';
import { UNIVERSE } from './fx-run.js';

const DOLLAR = { DXY: ['Dollar index (ICE formula, ECB rates)', 'index'], USD_BROAD: ['Dollar, broad index (Fed)', 'index'], FED: ['Fed funds target, upper bound', '%'], US2Y: ['2-year Treasury yield', '%'], US10Y: ['10-year Treasury yield', '%'], VIX: ['VIX', 'index'] };

const day = (d) => d.toISOString().slice(0, 10);
function shift(dateStr, { days = 0, months = 0 }) {
  const d = new Date(dateStr + 'T00:00:00Z');
  if (months) d.setUTCMonth(d.getUTCMonth() - months);
  if (days) d.setUTCDate(d.getUTCDate() - days);
  return day(d);
}
// The last value on or before a date.
function at(series, date) {
  let best = null;
  for (const p of series) { if (p[0] <= date) best = p; else break; }
  return best;
}
function pct(a, b) { return a && b && b[1] ? Math.round((a[1] / b[1] - 1) * 10000) / 100 : null; }
// a currency: the change of its value against the dollar, i.e. of the inverse of its rate per dollar (positive = stronger)
function value(a, b) { return a && b && a[1] ? Math.round((b[1] / a[1] - 1) * 10000) / 100 : null; }
function diff(a, b) { return a && b ? Math.round((a[1] - b[1]) * 100) / 100 : null; }

function summarize(series, kind) {
  if (!series.length) return null;
  const last = series[series.length - 1], date = last[0];
  const points = { w1: shift(date, { days: 7 }), m1: shift(date, { months: 1 }), m3: shift(date, { months: 3 }), ytd: date.slice(0, 4) + '-01-01', y1: shift(date, { months: 12 }) };
  const out = { latest: last[1], date };
  for (const [k, d] of Object.entries(points)) {
    const base = at(series, d);
    out[k] = kind === 'rate' ? diff(last, base) : (kind === 'value' ? value(last, base) : pct(last, base));
  }
  const win = series.filter(p => p[0] > points.y1);      // the range of the last twelve months
  out.high = Math.max(...win.map(p => p[1])); out.low = Math.min(...win.map(p => p[1]));
  return out;
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (!authorized(req)) return fail(res, 401, 'invalid or missing api key');
  const months = Math.min(36, Math.max(3, parseInt(req.query.months || '14', 10) || 14));
  const want = String(req.query.codes || '').toUpperCase().split(',').map(s => s.trim()).filter(Boolean);
  const from = shift(day(new Date()), { months });
  try {
    const rows = await sbAll(`market_daily?select=date,code,value&date=gte.${from}&order=code,date`);
    const by = {};
    for (const r of rows) (by[r.code] = by[r.code] || []).push([r.date, +r.value]);
    const dollar = {};
    for (const [code, [name, unit]] of Object.entries(DOLLAR)) {
      const s = by[code] || [];
      if (!s.length) continue;
      dollar[code] = { name, unit, ...summarize(s, unit === '%' ? 'rate' : 'pct'), series: s };
    }
    const currencies = {};
    for (const [cur, [name, group]] of Object.entries(UNIVERSE)) {
      if (want.length && !want.includes(cur)) continue;
      const s = by[`FX:${cur}`] || [];
      if (!s.length) continue;
      currencies[cur] = { name, group, ...summarize(s, 'value'), series: s };
    }
    const latest = Math.max(0, ...Object.values(currencies).map(c => +c.date.replace(/-/g, '')), ...Object.values(dollar).map(c => +c.date.replace(/-/g, '')));
    res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=86400');
    return res.status(200).json({ generated: new Date().toISOString(), from, latest: latest ? String(latest).replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3') : null, dollar, currencies, note: 'latest, high, low and the series are rates per dollar; the moves of a currency are changes of its value against the dollar (positive = stronger); the dollar indices move as indices; yields and the Fed target in points' });
  } catch (e) {
    return fail(res, 502, e.message);
  }
}
