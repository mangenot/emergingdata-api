-- EmergingData, 4 December 2026: Indonesia joins the countries covered (second wave, country 6). Run once in the
-- Supabase SQL Editor. The loaders that read the country table (macro-run, unrest-run, score-run) pick Indonesia up
-- from their next run; the monthly series come from the Indonesia-Country-Report sheet (nightly push).

update country set proposal = 'Pilot', fx_regime = 'float, Bank Indonesia intervenes (spot, domestic and offshore forwards)'
 where iso3 = 'IDN';

-- The hand-entered scoring inputs of the first five countries were seeded by SQL on 2 November; for Indonesia they
-- come from the sheet's Manual Series (Transparency index 2024 and 2025, destination shares, tariffs, ratings), so
-- nothing to insert here. The 2025 edition of the Transparency index for the first five, published February 2026:
insert into observation (indicator_code, iso3, obs_date, value, vintage_date, note) values
  ('POL_CPI_TI', 'IDN', '2025-01-01', 34, current_date, 'Transparency International CPI 2025, published February 2026 (rank 109 of 182); the sheet carries the same value')
on conflict (indicator_code, iso3, obs_date, vintage_date) do nothing;

select iso3, name, proposal, currency, fx_regime from country where proposal = 'Pilot' order by iso3;
