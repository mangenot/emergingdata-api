// GET /api/fx-run?key=<ED_RELAY_SECRET>[&from=YYYY-MM-DD&to=YYYY-MM-DD][&dry=1][&only=oxr,ecb,fred]
// Loads the daily market series of the currency report into market_daily (one row per date and code):
//   FX:<CUR>    the currency's rate per US dollar, from Open Exchange Rates (OXR_APP_ID), for the universe below
//   ECB:<CUR>   the ECB reference rates of the dollar index currencies (EUR, JPY, GBP, CAD, SEK, CHF), per dollar,
//               from the Frankfurter API (no key), and DXY, the ICE dollar index computed from them
//   FED, US2Y, US10Y, VIX, USD_BROAD   from FRED (FRED_API_KEY): Fed funds target (upper bound), 2 and 10-year
//               Treasury yields, VIX, the Fed's broad dollar index
// Without dates, the last ten days are loaded (the daily catch-up); with from and to, that window (a backfill, at
// most 120 days of Open Exchange Rates per call, one request per day on the free plan). Also run by the Vercel
// cron every morning.
import { sbUpsert, fail } from './_lib.js';

export const UNIVERSE = {
  // the sourcing countries, first wave and next
  BDT: ['Bangladesh taka', 'sourcing'], PKR: ['Pakistani rupee', 'sourcing'], KES: ['Kenyan shilling', 'sourcing'], HNL: ['Honduran lempira', 'sourcing'],
  KHR: ['Cambodian riel', 'sourcing'], VND: ['Vietnamese dong', 'sourcing'], IDR: ['Indonesian rupiah', 'sourcing'], LKR: ['Sri Lankan rupee', 'sourcing'],
  NIO: ['Nicaraguan cordoba', 'sourcing'], EGP: ['Egyptian pound', 'sourcing'], INR: ['Indian rupee', 'sourcing'], CNY: ['Chinese yuan', 'sourcing'],
  TRY: ['Turkish lira', 'sourcing'], MAD: ['Moroccan dirham', 'sourcing'], TND: ['Tunisian dinar', 'sourcing'], ETB: ['Ethiopian birr', 'sourcing'],
  JOD: ['Jordanian dinar', 'sourcing'], GTQ: ['Guatemalan quetzal', 'sourcing'], MXN: ['Mexican peso', 'sourcing'], MMK: ['Myanmar kyat', 'sourcing'],
  // the market's references
  BRL: ['Brazilian real', 'market'], ZAR: ['South African rand', 'market'], PHP: ['Philippine peso', 'market'], THB: ['Thai baht', 'market'],
  MYR: ['Malaysian ringgit', 'market'], COP: ['Colombian peso', 'market'], PEN: ['Peruvian sol', 'market'], CLP: ['Chilean peso', 'market'],
  NGN: ['Nigerian naira', 'market'], GHS: ['Ghanaian cedi', 'market'], KRW: ['South Korean won', 'market'], TWD: ['Taiwan dollar', 'market'],
  PLN: ['Polish zloty', 'market'], HUF: ['Hungarian forint', 'market'], CZK: ['Czech koruna', 'market'], RON: ['Romanian leu', 'market'],
  ARS: ['Argentine peso', 'market'], DOP: ['Dominican peso', 'market'], UZS: ['Uzbek som', 'market'], KZT: ['Kazakh tenge', 'market'],
};
const MAJORS = ['EUR', 'JPY', 'GBP', 'CAD', 'SEK', 'CHF'];
const FRED = { FED: 'DFEDTARU', US2Y: 'DGS2', US10Y: 'DGS10', VIX: 'VIXCLS', USD_BROAD: 'DTWEXBGS' };

function allowed(req) {
  const secret = process.env.ED_RELAY_SECRET || '', cron = process.env.CRON_SECRET || '';
  const key = String(req.query.key || req.headers['x-relay-key'] || '');
  const auth = String(req.headers['authorization'] || '');
  return (secret && key === secret) || (cron && auth === `Bearer ${cron}`);
}

const day = (d) => d.toISOString().slice(0, 10);
function* days(from, to) {
  for (let d = new Date(from + 'T00:00:00Z'); day(d) <= to; d.setUTCDate(d.getUTCDate() + 1)) yield day(d);
}

// The ICE dollar index from the six rates per dollar.
export function dxy(r) {
  const eurusd = 1 / r.EUR, gbpusd = 1 / r.GBP;
  return 50.14348112 * Math.pow(eurusd, -0.576) * Math.pow(r.JPY, 0.136) * Math.pow(gbpusd, -0.119) * Math.pow(r.CAD, 0.091) * Math.pow(r.SEK, 0.042) * Math.pow(r.CHF, 0.036);
}

async function getJson(url) {
  const r = await fetch(url, { headers: { Accept: 'application/json' } });
  const text = await r.text();
  if (!r.ok) throw new Error(`${r.status} ${text.slice(0, 200)}`);
  return JSON.parse(text);
}

async function loadOxr(from, to, today) {
  const app = process.env.OXR_APP_ID;
  if (!app) throw new Error('OXR_APP_ID not set');
  const rows = [];
  for (const d of days(from, to)) {
    const url = d === today ? `https://openexchangerates.org/api/latest.json?app_id=${app}` : `https://openexchangerates.org/api/historical/${d}.json?app_id=${app}`;
    const j = await getJson(url);
    const date = d === today ? day(new Date(j.timestamp * 1000)) : d;
    for (const cur of Object.keys(UNIVERSE)) if (j.rates && j.rates[cur] != null) rows.push({ date, code: `FX:${cur}`, value: j.rates[cur], source: 'OXR' });
  }
  return rows;
}

async function loadEcb(from, to) {
  const j = await getJson(`https://api.frankfurter.app/${from}..${to}?from=USD&to=${MAJORS.join(',')}`);
  const rows = [];
  for (const [date, r] of Object.entries(j.rates || {})) {
    for (const cur of MAJORS) if (r[cur] != null) rows.push({ date, code: `ECB:${cur}`, value: r[cur], source: 'ECB' });
    if (MAJORS.every(c => r[c] != null)) rows.push({ date, code: 'DXY', value: Math.round(dxy(r) * 1000) / 1000, source: 'ECB, ICE formula' });
  }
  return rows;
}

async function loadFred(from, to) {
  const key = process.env.FRED_API_KEY;
  if (!key) throw new Error('FRED_API_KEY not set');
  const rows = [];
  for (const [code, id] of Object.entries(FRED)) {
    const j = await getJson(`https://api.stlouisfed.org/fred/series/observations?series_id=${id}&api_key=${key}&file_type=json&observation_start=${from}&observation_end=${to}`);
    for (const o of j.observations || []) if (o.value !== '.' && o.value != null) rows.push({ date: o.date, code, value: +o.value, source: `FRED ${id}` });
  }
  return rows;
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (!allowed(req)) return fail(res, 401, 'needs key=ED_RELAY_SECRET or the cron secret');
  const today = day(new Date());
  const to = String(req.query.to || today).slice(0, 10);
  const from = String(req.query.from || day(new Date(Date.now() - 10 * 86400000))).slice(0, 10);
  const dry = String(req.query.dry || '') === '1';
  const only = String(req.query.only || 'oxr,ecb,fred').toLowerCase().split(',');
  if (from > to) return fail(res, 400, 'from after to');
  if (only.includes('oxr') && (new Date(to) - new Date(from)) / 86400000 > 120) return fail(res, 400, 'at most 120 days of Open Exchange Rates per call');
  const errors = [], counts = {};
  let rows = [];
  for (const [name, fn] of [['oxr', () => loadOxr(from, to, today)], ['ecb', () => loadEcb(from, to)], ['fred', () => loadFred(from, to)]]) {
    if (!only.includes(name)) continue;
    try { const r = await fn(); counts[name] = r.length; rows.push(...r); } catch (e) { errors.push(`${name}: ${e.message}`); }
  }
  let written = 0;
  if (!dry) {
    try { for (let i = 0; i < rows.length; i += 2000) written += await sbUpsert('market_daily', rows.slice(i, i + 2000), 'date,code'); }
    catch (e) { errors.push(`write: ${e.message}`); }
  }
  res.setHeader('Cache-Control', 'no-store');
  return res.status(errors.length && !written ? 502 : 200).json({ from, to, dry, counts, written, errors });
}
