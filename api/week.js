// GET /api/week?country=KEN[&to=YYYY-MM-DD][&days=7][&ahead=30]
// What the week brought for a country, for the weekly update of the ED Reports plugin: the data releases of the
// window (every series with a value stamped with a vintage date in the window, with the previous and year-earlier
// values), the dated events of the window and the ones coming up, the currency of the day with its moves (from the
// currency report's daily table) and the week's global figures (the freight index, Brent). The window is the `days`
// days ending on `to` (today by default), inclusive.
import { sb, authorized, fail, codes, isoDate } from './_lib.js';

const day = d => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return day(d); };
const addMonths = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return day(d); };
const ym = s => String(s).slice(0, 7);
const round = (v, d = 2) => v === null || v === undefined ? null : Math.round(v * 10 ** d) / 10 ** d;
const pct = (a, b) => (a !== null && b !== null && b) ? round((a / b - 1) * 100, 1) : null;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthLabel = s => s ? `${MONTHS[Number(s.slice(5, 7)) - 1]} ${s.slice(0, 4)}` : '';
const RATE = /%|percent|per cent|ratio|rate/i;        // units where the change is a difference in points, not a percentage

// The last quote of a daily series on or before a date.
function at(series, date) { let best = null; for (const p of series) { if (p.date <= date) best = p; else break; } return best; }

// The currency of the day and its moves, from market_daily (code FX:<currency>); null when there is nothing.
async function currency(code, to) {
  if (!code || code === 'USD') return null;
  const rows = await sb(`market_daily?select=date,value&code=eq.${encodeURIComponent('FX:' + code)}&date=gte.${addMonths(to, -13)}&date=lte.${to}&order=date`);
  if (!rows.length) return null;
  const last = rows[rows.length - 1], v = Number(last.value);
  const move = base => base ? round((v / Number(base.value) - 1) * 100, 2) : null;       // positive: the currency weakened
  const win = rows.filter(r => r.date > addMonths(last.date, -12)).map(r => Number(r.value));
  return { code, latest: round(v, 4), date: last.date,
           w1: move(at(rows, addDays(last.date, -7))), m1: move(at(rows, addMonths(last.date, -1))), y1: move(at(rows, addMonths(last.date, -12))),
           high: round(Math.max(...win), 4), low: round(Math.min(...win), 4),
           week: rows.filter(r => r.date >= addDays(to, -7)).map(r => [r.date, round(Number(r.value), 4)]),
           series: rows.filter(r => r.date >= addMonths(last.date, -3)).map(r => [r.date, round(Number(r.value), 4)]) };     // three months, for the page's chart
}

// The dollar index over the week, for context.
async function dollar(to) {
  const rows = await sb(`market_daily?select=date,value&code=eq.DXY&date=gte.${addDays(to, -14)}&date=lte.${to}&order=date`);
  if (!rows.length) return null;
  const last = rows[rows.length - 1], base = at(rows, addDays(last.date, -7));
  return { latest: round(Number(last.value), 2), date: last.date, w1: base ? round((Number(last.value) / Number(base.value) - 1) * 100, 2) : null };
}

// A global weekly or monthly series: the latest observation and the previous one.
async function global(code, to) {
  const rows = await sb(`observation_latest?select=obs_date,value&indicator_code=eq.${code}&iso3=eq.WLD&obs_date=lte.${to}&order=obs_date.desc&limit=2`);
  if (!rows.length || rows[0].value === null) return null;
  const v = Number(rows[0].value), p = rows[1] && rows[1].value !== null ? Number(rows[1].value) : null;
  return { code, latest: round(v, 2), date: rows[0].obs_date, previous: p === null ? null : round(p, 2), previous_date: rows[1] ? rows[1].obs_date : null, change: pct(v, p) };
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (!authorized(req)) return fail(res, 401, 'invalid or missing api key');
  const iso = codes(req.query.country)[0];
  if (!iso) return fail(res, 400, 'country is required, e.g. ?country=KEN');
  const to = isoDate(req.query.to, day(new Date()));
  const days = Math.min(31, Math.max(1, Number(req.query.days) || 7));
  const ahead = Math.min(120, Math.max(7, Number(req.query.ahead) || 30));
  const from = addDays(to, -(days - 1));
  try {
    const [countries, indicators, fresh, events] = await Promise.all([
      sb(`country?select=iso3,name,currency,fx_regime&iso3=eq.${iso}`),
      sb('indicator?select=code,name,unit,frequency,section_code'),
      sb(`observation?select=indicator_code,obs_date,value,text_value,vintage_date,note&iso3=eq.${iso}&vintage_date=gte.${from}&vintage_date=lte.${to}&order=vintage_date.desc,indicator_code,obs_date.desc&limit=2000`),
      sb(`event?select=event_type,event_date,description,sections_hit,source,verify&iso3=eq.${iso}&event_date=gte.${from}&event_date=lte.${addDays(to, ahead)}&order=event_date`),
    ]);
    const country = countries[0];
    if (!country) return fail(res, 404, `unknown country ${iso}`);
    const meta = Object.fromEntries(indicators.map(m => [m.code, m]));

    // the releases: per series, the newest period stamped in the window is the release, older periods are revisions
    const byCode = {};
    for (const o of fresh) (byCode[o.indicator_code] ||= []).push(o);
    const released = Object.keys(byCode);
    let history = [];
    if (released.length) {
      const since = addMonths(from, -15);
      history = await sb(`observation_latest?select=indicator_code,obs_date,value,text_value&iso3=eq.${iso}&indicator_code=in.(${released.join(',')})&obs_date=gte.${since}&order=indicator_code,obs_date&limit=5000`);
    }
    const releases = released.map(code => {
      const rows = byCode[code].slice().sort((a, b) => b.obs_date.localeCompare(a.obs_date));
      const r = rows[0], m = meta[code] || {};
      const h = history.filter(x => x.indicator_code === code && x.value !== null);
      const idx = h.findIndex(x => x.obs_date === r.obs_date);
      const prev = idx > 0 ? h[idx - 1] : null;
      const yearAgo = h.filter(x => ym(x.obs_date) === ym(addMonths(r.obs_date, -12)))[0] || null;
      const v = r.value === null ? null : Number(r.value);
      const rate = RATE.test(m.unit || '');
      const diff = (a, b) => (a !== null && b !== null) ? round(a - b, 2) : null;
      return {
        indicator: code, name: m.name || code, unit: m.unit || null, frequency: m.frequency || null, section: m.section_code || null,
        period: r.obs_date, period_label: /^(daily|weekly)/i.test(m.frequency || '') ? r.obs_date : monthLabel(r.obs_date),
        value: v === null ? null : round(v, 3), text: r.text_value || null, vintage: r.vintage_date, note: r.note || null,
        previous: prev ? { period: prev.obs_date, value: round(Number(prev.value), 3) } : null,
        year_ago: yearAgo ? { period: yearAgo.obs_date, value: round(Number(yearAgo.value), 3) } : null,
        change: prev ? (rate ? diff(v, Number(prev.value)) : pct(v, Number(prev.value))) : null,
        change_kind: rate ? 'points' : 'percent',
        change_year: yearAgo ? (rate ? diff(v, Number(yearAgo.value)) : pct(v, Number(yearAgo.value))) : null,
        revised: rows.length - 1,
      };
    }).sort((a, b) => b.vintage.localeCompare(a.vintage) || a.name.localeCompare(b.name));

    const ev = e => ({ date: e.event_date, type: e.event_type, description: e.description, sections: e.sections_hit, source: e.source, provisional: !!e.verify });
    const past = events.filter(e => e.event_date <= to).map(ev).reverse();
    const coming = events.filter(e => e.event_date > to).map(ev);

    const dollarised = /dollari/i.test(country.fx_regime || '');
    const [fx, dxy, freight, brent] = await Promise.all([
      dollarised ? null : currency(country.currency, to), dollar(to), global('GLB_FRT', to), global('GLB_BRENT', to),
    ]);

    res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=86400');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.status(200).json({
      country: iso, name: country.name, currency: country.currency, dollarised, generated: new Date().toISOString(),
      window: { from, to, days }, releases, events: past, coming, market: { fx, dollar: dxy }, global: { freight, brent },
    });
  } catch (e) {
    return fail(res, 502, e.message);
  }
}
