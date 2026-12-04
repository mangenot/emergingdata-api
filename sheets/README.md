# The country sheets

Each country covered has a Google Sheet (`<Country>-Country-Report`) that collects its monthly series and pushes them
every night to the Supabase observation table. Two Apps Script files live in each sheet:

- `Code.gs`: the country's data engine (the IMF Data Portal fetcher shared by every sheet, the country's own sources,
  the OTEXA reader, the seed of the hand tabs, the menu).
- `Supabase.gs`: the push (version 1.5), the same engine everywhere; only the country block at the top differs (ISO3,
  the refreshers to run first, the tab-to-indicator mapping, the event tabs).

This folder keeps the copies: `kenya/` as installed on 29 October 2026 (the reference engine), `indonesia/` written on
4 December 2026 for the second wave. The script properties (SUPABASE_URL, SUPABASE_SERVICE_KEY, the OTEXA folder id)
are set in each sheet's Apps Script project, never in these files.

To add a country: copy the Kenya or Indonesia sheet (File > Make a copy keeps the scripts), replace Code.gs with the
country's engine and the country block of Supabase.gs, run the seed, the refreshes, a test push, then install the
nightly trigger. Add the country to the OTEXA export's country selection, set its `proposal` to `Pilot` in the
registry (sql/migration-...-<country>.sql) so that the macro, GDELT and scoring loaders pick it up.
