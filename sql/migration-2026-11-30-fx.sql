-- EmergingData, 30 November 2026: the daily market table behind the currency report, loaded every day by /api/fx-run.
-- One row per date and code: exchange rates per US dollar from Open Exchange Rates (code FX:<currency>), the ECB
-- reference rates of the dollar index currencies (ECB:<currency>) and the dollar index built from them (DXY, the
-- ICE formula), and the FRED daily series: the Fed funds target (FED, upper bound), the 2 and 10-year Treasury
-- yields (US2Y, US10Y), the VIX (VIX) and the Fed's broad dollar index (USD_BROAD). Run once in the SQL Editor.

create table if not exists market_daily (
  date       date not null,
  code       text not null,
  value      numeric not null,
  source     text,
  fetched_at timestamptz not null default now(),
  primary key (date, code)
);
create index if not exists market_daily_code_date on market_daily (code, date desc);

-- the API reads with the service key; nothing is exposed to anonymous clients
alter table market_daily enable row level security;

select 'market_daily ready' as status;
