# The weekly updates

One text file per country, `<ISO3>.txt`, written every Monday morning by the scheduled task "Weekly updates" (a
Claude session on the repository) and pushed to WordPress by the Action `publish-weekly.yml`, which fires on the push.
The ED Reports plugin builds the weekly page (/reports/<slug>/weekly/) as soon as the fields arrive. Nobody pastes
anything; a text can still be amended afterwards in the report's "This week" box on the site (saving rebuilds the page).

Format of a file (the blank lines matter only between the sections):

    date: 2026-12-21

    [intro]
    First paragraph, one line.
    Second paragraph, one line.
    Third and fourth paragraphs likewise.

    [updates]
    2026-12-17 | What happened, with the source in brackets at the end (Bank Indonesia).
    2026-12-15 | Another dated item.

Rules the drafting follows: English, no em dashes, the sober register of the reports, the word "pilot" never on a page;
the date is the Monday of the run; the intro has four paragraphs of two or three sentences; the updates are six to
eight lines for the seven days ending on the Monday, newest first, each from a dated source found that morning or
from a release in the database (never from memory), fewer lines rather than padding when the week is thin. Data
releases are listed by the page itself from the database, so the lines favour what the database does not hold:
policy decisions, wage rounds, trade policy, strikes and unrest, logistics and energy.

The IMF: the Monday task also looks for Fund publications of the week on each country (Article IV conclusions,
programme reviews, staff-level agreements, Board press releases); when there is one it writes a dated line, uses the
figures in the intro and rewrites the country's note in site/imf/<ISO3>.md (see site/imf/README.md), which the monthly
edition's finances section draws on.

`countries.txt` lists the countries covered; adding a line adds a country to the Monday run once its report exists on
the site. `python3 ../publish_weekly.py [ISO ...]` pushes the files by hand (WP_URL, WP_USER, WP_APP_PASSWORD in the
environment, never in a file).
