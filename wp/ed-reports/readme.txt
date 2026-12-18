=== ED Reports ===
Contributors: emergingtextiles
Requires at least: 6.5
Tested up to: 7.2
Requires PHP: 8.0
Stable tag: 1.11.3
License: Proprietary

Country reports for EmergingData: the text is written in the editor with shortcodes; the figures, tiles, charts, benchmark table and scores are filled from the EmergingData API when the page is displayed.

== How it works ==

1. Settings > ED Reports: the API base (https://emergingdata-api.vercel.app), the client key if the API requires one, the cache (minutes), and the texts shared by every report (the global block, the benchmark note, the scores line, the method points, the footer).
2. Country reports > Add report: the title is the country name; in the Report box, the country code (HND), the subtitle, the edition and the series line. The text goes in the editor (Text tab), with the shortcodes below. The classic editor is used for this post type, and nothing in the content is rewritten (no automatic paragraphs, no typographic quotes).
3. The page: two views at one address. The data view (default, the screen view) shows the selected data, the overview with its first paragraphs and the rest opening in place, each section with its lead and first paragraphs ("Read the full analysis" opens the rest in place; "Expand all" in the contents bar opens every text), the updates, the figures as a table, the charts and the risks, then what changed, the explorer, the benchmark and the scores. The report view (/report/ after the address, opened by the Print link) is the printable report, laid out by blocks: each text block with its figures and the month's updates beside it and its charts in a band below, the overview with the selected data and the exchange rate beside its text. The plugin's template wraps the report in the theme's header and footer, without sidebar. Print renders the report on A4 (light palette, nothing split across pages).
4. Access: when Paid Memberships Pro is active, every report needs an active level. Two copies of the figures, neither read from the API when a page is displayed: the levels listed under "Levels with weekly data" (Monitoring, Integrating) get the monthly report with the figures frozen every Monday at 8:00 site time (renewed at the first display after that hour, or with "Freeze this week now" in the report box) and the weekly update described in 5; any other level (Context) gets the monthly edition, the figures frozen with the report when it is published or when its edition changes ("Freeze with today's figures" renews them), and no weekly update; editors see live figures and each copy with the "view as" links of the masthead (?as=weekly, ?as=monthly). The masthead says which figures the page holds, and the footer when they are next refreshed.
5. The weekly update: a short page beside the monthly report, at /reports/<slug>/weekly/, for the levels with weekly data. It is written in the "This week" box of the report's edit screen: the date (the Monday of the update), the introductory text (one paragraph per line) and the hand-written updates (one per line, "2026-12-16 | text"). Saving the report, or the Monday Action writing the fields through the REST API, builds the page of that week from the box and from /api/week: the introductory text, the week in figures (the currency of the day with its moves on the week and twelve months, the dollar index, the container freight index, Brent), where the indicators stand (the selected data of the report) beside a three-month chart of the currency, the latest updates of the seven days ending on the date (the hand-written lines, the data releases found in the database by their vintage date, with the previous value and the change, and the dated events), and what is coming in the next thirty days from the calendar. The page keeps what it was built with; "Rebuild with the data of today" in the box renews it. The latest four weeks are kept, the three past ones linked at the foot of the page and at /reports/<slug>/weekly/<Monday>/. On paper it prints on two pages: the text and the figures, then the updates. The masthead of the monthly report carries a "Weekly update" button for the readers who have it.
6. Data: one API call per country (/api/page-data), cached for the number of minutes set; the last good answer is kept and used if the API does not answer. "Clear the API cache" on the settings page forces a new call.

The computed parts use the same rules as the prototype pages: a tile with a code shows the change on the month and the direction over three and twelve months (rates in points with a 0.15 point threshold, levels in per cent with 1%); the currency block shows the rate, the nominal and real twelve-month moves and the wage in dollars; the trade section opens with the import cost in local currency and the export cost in dollars, and its first update line says the same in words; the benchmark table lists every scored country ordered by cost pressure; the scores table shows the engine's section scores with a line of its inputs.

== Shortcodes ==

[ed_reports_index title="The reports" aside="..."]   the latest report of each country, as cards (home page, reports index)
[ed_home_hero]...[/ed_home_hero]            home page: the opening band with the text written in the page and the currencies chart
[ed_home_strip]                             home page: the figures of the morning (title, lede, foot to replace the texts)
[ed_home_changed]                           home page: the latest releases across the countries (items="14")
[ed_themes_index title="Thematic reports"]  the latest thematic reports, as cards
[ed_theme_table]                            thematic report: the cross-country currency table (title, foot)
[ed_theme_chart code="FX_REAL" index="1" months="36" title="..." unit="..." decimals="0"]   one wide chart, one line per country
[ed_theme_country iso="BGD" rate="124.3" rate_note="..."]one sentence per line[/ed_theme_country]   one country's block

[ed_overview date="21 November 2026"]
  [ed_standfirst]The summary in bold.[/ed_standfirst]
  <h3>A heading</h3>
  <p>Paragraphs as plain HTML.</p>
  [ed_byline]Sources and date line.[/ed_byline]
[/ed_overview]

[ed_global]                                 the shared block, from the settings (Label|text lines)

[ed_section key="FIN"]                      keys: FIN, EXT, POL, LOG, ENE (title="..." short="..." for another section)
  [ed_lead]The conclusion in bold.[/ed_lead]
  [ed_currency then="Public finances and the banks" rate="26.91" rate_note="HNL per USD, 20 Nov 2026 (BCH reference)"]
  One sentence per line.
  [/ed_currency]                            the currency block: text, four computed tiles, two charts, then the heading given by then=
  [ed_chart code="FX_USD" title="Exchange rate" unit="HNL per USD, monthly average of the BCH reference rate" decimals="2" tick="0"]
                                            optional: the wording of the exchange rate chart (the plugin has a default)
  [ed_text]
  One sentence per line.

  A blank line starts a new paragraph.
  [/ed_text]
  [ed_updates]
    [ed_update dir="up"]...[/ed_update]      dir: up, flat, down; sorted up, flat, down; in the EXT section the currency line comes first (trade="0" to omit it)
  [/ed_updates]
  [ed_figs]                                 in the EXT section the two trade tiles come first (trade="0" to omit them)
    [ed_fig label="Reserves" value="USD 11.6 bn" code="EXT_RES"]22 Oct 2026; 6.7 months of imports (BCH)[/ed_fig]
    [ed_fig label="Growth" value="3.4%" unit="2026" trend="down|-0.4 pts on 2025|down|flat"]IMF[/ed_fig]
    [ed_fig label="Policy rate" value="auto" code="FIN_POLICY" decimals="2" unit="%"][/ed_fig]
  [/ed_figs]
      value: the figure as written; code: the series whose trend is shown under the tile; value="auto": the latest value of the series
      (decimals, scale); trend="dir|change|short|long|when": a trend written by hand
  [ed_charts]
    [ed_chart code="EXT_RES" title="Reserves" unit="USD billion, end of month" decimals="1" tick="0" series="EXT_RES:Reserves:0.001"]
    [ed_chart code="TRD" title="Goods trade" unit="USD billion a month" decimals="2" zero="1" series="TRD_EXP:Exports:0.001;TRD_IMP:Imports:0.001"]
  [/ed_charts]
      series: CODE:Name:scale, several separated by ;  tick: decimals of the axis labels; zero="1" starts the axis at zero; step="1" draws steps
  [ed_risks]
    [ed_risk level="high" title="Inflation above the band" horizon="to mid-2027"]Text.[ed_watch]What to watch.[/ed_watch][/ed_risk]
  [/ed_risks]
  [ed_gap]the indicators not loaded yet[/ed_gap]
[/ed_section]

[ed_facts]
  [ed_fact label="Trade preferences"]CAFTA-DR ...[/ed_fact]
[/ed_facts]
[ed_benchmark]                              lede="..." foot="..." to replace the texts
[ed_scores]                                 lede="..." to replace the text ({score_date} is filled)
[ed_method]
  [ed_sources]
  One source per line.
  [/ed_sources]
[/ed_method]

Placeholders filled from the API in the series line, the footer and the ledes: {series} (date and number of series), {fetched}, {name}, {score_date}, {score_month}.

== Changelog ==

= 1.11.3 =
The weekly page is built as soon as the "This week" fields arrive through the REST API (the Monday Action of the repository, site/publish_weekly.py), so the weekly updates need no hand on the site. The box's rebuild link becomes a button, "Rebuild the week's page", with the stored weeks listed under it.

= 1.11.2 =
More substance on the weekly update: under the week's figures, "Where the indicators stand" (the selected data of the report, from the reader's copy of the figures) beside a three-month chart of the currency against the dollar, the last seven days shaded (an inline SVG, drawn from the daily series /api/week now returns). On paper the chart floats beside the rows and the page flows on to the second page without a forced break.

= 1.11.1 =
Smaller text on the weekly update: the introduction at 16 px (the first paragraph 18 px), the updates a size below the body.

= 1.11.0 =
The weekly update becomes its own short page beside the monthly report (/reports/<slug>/weekly/), for the levels with weekly data: the introductory text of the week, the week in figures (currency of the day, dollar index, freight index, Brent), the latest updates of the seven days (hand-written lines, the data releases found in the database by their vintage date, the dated events) and what is coming from the calendar; two pages on paper. The "This week" box has the date, the introductory text and a single updates field; saving the report builds the page with the data of its date (/api/week, new), and the latest four weeks are kept with links to the three past ones. The monthly report is the same for every level again, without the "This week" panels, the folded monthly texts and the "What changed since Monday" diff; the levels with weekly data keep their Monday copy of the figures and get a "Weekly update" button in the masthead. Stored copies are slashed before saving (texts with line breaks were losing them).

= 1.10.5 =
The exchange rate of the home table, the data view and the report's currency tiles is the rate of the day, from the currency report's daily table (API change of the same day), with its date; the twelve-month nominal and real moves and the wage in dollars are computed from it. The monthly average remains in the series and the charts.

= 1.10.4 =
The chart tooltips of the reports show their text again (the home page's tooltip rule was painting it transparent).

= 1.10.3 =
A lighter background for the This week panels.

= 1.10.2 =
An overview saved through the visual editor, which drops the <p> tags and leaves blank lines between paragraphs, reads correctly again in both views; the report editor now opens in its Text mode only, so the markup is no longer rewritten.

= 1.10.1 =
The This week blocks stand out: a tinted panel with the accent rule, a bolder label, the text a size above the body.

= 1.10.0 =
Two editions of each report. The weekly edition, for the levels with weekly data, focuses on the last seven days: under the standfirst and under each section lead, the "This week" texts (one for the overview and one per section, written in the report's edit screen; the latest ones show), with the figures of the Monday copy, the charts and the risks; the monthly analysis and the month's updates stay behind "Read the monthly analysis" (the monthly overview behind "Read the monthly overview"). "What changed since Monday ..." lists the series whose latest observation is new or revised since the previous week's copy, which the plugin now keeps. The masthead reads "Weekly edition · Monday 15 December 2026", the footer gives the figures' date and the next weekly edition. The report view and the PDF of the weekly edition carry the week's texts beside the figures, the charts in bands, and leave the monthly text out. The monthly edition (Context) is unchanged.

= 1.9.0 =
The weekly version for the levels with weekly data: a weekly frozen copy of the figures, renewed every Monday at 8:00 site time (at the first display after that hour, or by hand with "Freeze this week now"), and a "This week" text written in the report's edit screen and shown under the standfirst in the data view, the report view and print, with its date; the masthead says "updated Monday ..." and the footer which figures the page holds. The monthly edition (Context) is unchanged and never shows the weekly text. Editors see live figures and each copy with "view as weekly / monthly / live" in the masthead. The comparisons of the explorer follow the same copy as the page. The setting "Levels with daily data" becomes "Levels with weekly data" (same values).

= 1.8.6 =
Report view, the rows beside a text: the figures back to their 1.8.4 size; the text of the rows larger (names 16 px, notes and change lines 14 px), in the figures and in the selected data alike.

= 1.8.5 =
Report view: the figures in the rows beside a text are larger (the value only; the change lines stay small), the selected data values a little larger too.

= 1.8.4 =
Report view: the figures beside a text are rows in the manner of the selected data (label and note on the left, value and change on the right) instead of tiles with large numbers, on screen and on paper.

= 1.8.3 =
Print: the report is printed at four fifths of its screen size (body text 12 px, 9 pt), and the figures and charts beside a text float next to it on paper, so a page is filled to its foot (a grid left gaps where a tile or a chart moved to the next page).

= 1.8.2 =
Data view, figures table: the numbers of the Latest column line up on one edge, the currency and the unit in their own slots; the Latest heading sits over the numbers; the figure names keep one line with their unit beside them.

= 1.8.1 =
Data view: a lighter figures table (regular names with the unit beside them, values in semi-bold, smaller headings, tighter rows) and quieter block labels.

= 1.8.0 =
One screen view, one printable report. The data view is the screen view: the overview shows its first paragraphs and the sections their lead and first paragraphs, "Read the full analysis" and "Read the full overview" open the rest in place, "Expand all" in the contents bar opens every text, and the Print link opens the printable report. The report view is laid out by blocks: each text block with its figures and the month's updates beside it and its charts in a band below, the overview with the selected data and the exchange rate beside its text; nothing is folded any more (the "Screen reading" setting goes). The report cards carry one link. In print the page keeps its full scale (the benchmark table no longer shrinks the whole document) and the blocks print as on screen. Each line of a text is a paragraph in both views.

= 1.7.7 =
The main text of the report view is set at 18 px on screen (one notch above the original 17); the standfirst and the section leads return to their earlier sizes.

= 1.7.6 =
In print, the overview paragraphs may split across the two columns (at least three lines on either side), so a long paragraph no longer leaves the bottom of the page blank; the overview byline prints small.

= 1.7.5 =
The main text of the report view is larger on screen (19 px, with the standfirst, leads and sub-heads in proportion); print sizes are unchanged.

= 1.7.4 =
The charts of a row line up whatever the length of their unit line: the plots share one baseline.

= 1.7.3 =
Colours of their own for the countries of the second wave (Indonesia, Vietnam, Sri Lanka, El Salvador, Nicaragua) on the home page, the cards and the thematic charts; a country report names its edition.

= 1.7.2 =
The currency report reads like the currencies: the moves are changes of value against the dollar (a loss in red, a gain in green, as the press quotes them; /api/fx now returns them that way), the chart of one currency shows its rate on an inverted axis so that the line falls when the currency weakens, and the charts of several currencies rebase their values to 100. The tables list the losers first ([ed_fx_table order="gainers"] for the reverse).

= 1.7.1 =
Administrators and editors read every report in both views without a membership level (the printed view went through the lock of Paid Memberships Pro).

= 1.7.0 =
The currency report: daily market data from the EmergingData API (/api/fx: forty currencies per US dollar from Open Exchange Rates, the dollar index computed from the ECB reference rates, the Fed funds target, the 2 and 10-year Treasury yields and the VIX from FRED), cached like the page data and frozen with the report for Context readers. Four shortcodes for a thematic report whose theme is "currencies": [ed_fx_dollar] (six tiles and two daily charts: the dollar index, the yields and the Fed target), [ed_fx_table group="all|sourcing|market" sort="m1"] (the moves over one week, one month, three months, the year to date and twelve months), [ed_fx_chart codes="IDR,COP,ZAR" months="3" index="1"] (one daily chart, one line per currency), [ed_fx_currency code="IDR"]text[/ed_fx_currency] (one currency: the text of the month, four tiles, a twelve-month chart). The report's date line follows the latest market date. The publishing script converts the blocks dollar, fxtable, fxchart and the currencies list of specs/theme_currencies.py.

= 1.6.0 =
Thematic reports: a report on one theme across the countries covered, in the same post type with Kind = theme, a theme code and its list of countries. The data of every country are loaded together, live or frozen with the report for Context readers. Three shortcodes: [ed_theme_table] (the cross-country currency table), [ed_theme_chart code="FX_REAL" index="1" months="36"] (one wide chart, one line per country, rebased to 100 when index="1"), [ed_theme_country iso="BGD"]text[/ed_theme_country] (one country's text, currency tiles and two charts). [ed_themes_index] lists the thematic reports (home page, reports index). A thematic report has the report view only. The publishing script converts specs/theme_<name>.py and pushes theme_<name>.

= 1.5.2 =
Context readers get both views, on the frozen figures (the comparisons of the explorer use the frozen figures of the other reports too).

= 1.5.1 =
The Print button in the accent colour; the view switch styled in the report view as in the data view.

= 1.5.0 =
Three subscriptions. Readers of the levels listed in the setting "Levels with daily data" (Monitoring, Integrating) get both views with the figures of the day; readers of any other level (Context) get the report view only, with the figures frozen at publication: the plugin stores the API data with the report when it is published or when its edition changes (the publishing script included), and the report box offers "Freeze with today's figures". The data view link of a Context reader leads to the Subscribe page. Also: the excerpt above the lock message in the standfirst's type, PMPro's second login line removed, the home page table printed whole.

= 1.4.1 =
Paid Memberships Pro: every report requires an active membership, without a box to tick on each report; the "Log in" menu item goes to PMPro's login page and reads "My account" once logged in; the texts shown in place of a locked report come from the settings (visitor, and logged-in reader without a subscription).

= 1.4.0 =
The home page: [ed_home_hero]...[/ed_home_hero] (the opening band, full width, with the text written in the page and the chart of the five currencies in real terms over three years, hover for the values), [ed_home_strip] (the figures of the morning: the currency and its twelve-month moves, inflation, the garment wage in dollars, apparel exports over twelve months, the two scores as pills), [ed_home_changed] (the latest releases across the countries, newest first), and the report cards with a colour band per country, the monthly apparel exports with a sparkline and the two scores. The countries of the blocks come from the setting "Home page countries". The header and the footer are now teal bands.

= 1.3.0 =
The site frame: on the first load the GeneratePress layout is set (full width, no sidebar, menu to the right of the site title, tagline shown, no footer widgets) and the main menu created (Reports, Methodology, Subscribe, Log in, which reads Log out for a logged-in reader); both can be changed afterwards in the Customizer and under Appearance > Menus. A site stylesheet on every page (header, menu, content column, footer, the blocks of the home page). The footer line comes from the setting "Site footer". [ed_reports_index] lists the latest report of each country (drafts included for editors); the reports index at /reports/ uses the same list. The site's pages (home, methodology, subscribe, legal notice, privacy) are written in the repository (site/wp/pages) and pushed by the action "Set up the site".

= 1.2.3 =
Data view: the overview excerpt and the section leads in regular weight; 20px less above the overview, 10px more above the selected data.

= 1.2.2 =
Data view: no cell borders in the tables whatever the theme's table style; 40px more above the overview; 30px more above each block of a section (updates, figures, charts, risks); the block labels darker and larger.

= 1.2.1 =
Data view: the overview comes before the selected data.

= 1.2.0 =
The data view, the default on screen: the selected data (the currency and its moves, the wage in dollars, the latest releases or the series listed in the report's "Selected data" field), the overview excerpt with the full text behind a button, every section with its lead, the first paragraphs of the analysis (number set in the settings), the month's updates in two columns, the figures as a table with the change on the month and the three-month trend, the charts in two columns and the risks; then what changed in the last two months, an explorer with a range and the other countries, the benchmark (sortable), the scores, the standing facts and the sources. The printed report stays at /reports/<country>/report/ (or ?view=report); a switch in the masthead goes between the two; the setting "Default view" chooses which one the plain address shows.

= 1.1.0 =
Screen reading: the contents bar stays on screen with the current section underlined; the month's updates and the figures of each section are folded behind one line (Expand all in the bar; the choice is kept in the browser; print shows everything); the overview runs in two columns and the tiles in rows of four on wide screens. Setting "Screen reading" to switch the folding off; fold="0" on a section keeps it open.

= 1.0.1 =
The publishing script can log in through the X-ED-Authorization header on servers that drop the standard Authorization header (Apache with PHP-FPM).

= 1.0.0 =
First version: post type, shortcodes, template, settings, API cache, print styles.
