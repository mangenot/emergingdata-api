#!/usr/bin/env python3
"""Push the weekly texts (weekly/<ISO3>.txt) to the "This week" box of each country report through the WordPress REST
API; the ED Reports plugin (1.11.3 or later) builds the weekly page when the fields arrive.

    python3 publish_weekly.py [ISO ...]     (no code: every file of weekly/ whose country is in weekly/countries.txt)
    WP_URL, WP_USER, WP_APP_PASSWORD        from the environment only (the GitHub secrets in the Action)

A file is skipped with a message when its date is older than the box's current date on the site, so an older run can
never overwrite a newer text."""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from publish_wp import call, whoami, URL, USER, PASS

HERE = os.path.dirname(os.path.abspath(__file__))
WEEKLY = os.path.join(HERE, 'weekly')


def countries():
    out = {}
    for line in open(os.path.join(WEEKLY, 'countries.txt'), encoding='utf-8'):
        line = line.split('#', 1)[0].strip()
        if not line:
            continue
        iso, name, slug = [p.strip() for p in line.split('|')]
        out[iso.upper()] = dict(name=name, slug=slug)
    return out


def parse(path):
    text = open(path, encoding='utf-8').read().replace('\r\n', '\n')
    m = re.search(r'^date:\s*(\d{4}-\d{2}-\d{2})\s*$', text, re.M)
    if not m:
        raise SystemExit(f"{path}: no 'date: YYYY-MM-DD' line")
    date = m.group(1)
    sections = {'intro': '', 'updates': ''}
    current = None
    for line in text.split('\n'):
        s = line.strip()
        if s.lower() in ('[intro]', '[updates]'):
            current = s[1:-1].lower()
            continue
        if current and s:
            sections[current] += s + '\n'
    if not sections['intro'].strip():
        raise SystemExit(f"{path}: the [intro] section is empty")
    if '\u2014' in text or '\u2013' in text:
        raise SystemExit(f"{path}: an em or en dash in the text; use a comma, a colon or a full stop")
    if re.search(r'\bpilot\b', text, re.I):
        raise SystemExit(f"{path}: the word 'pilot' must not appear on a page")
    return date, sections['intro'].strip(), sections['updates'].strip()


def push(iso, info):
    path = os.path.join(WEEKLY, f'{iso}.txt')
    if not os.path.exists(path):
        print(f"{iso}: no file, skipped")
        return
    date, intro, updates = parse(path)
    found = call('GET', 'country-reports', slug=info['slug'], status='publish,draft,pending,private', context='edit')
    if not found:
        print(f"{iso}: no report with the slug {info['slug']} on the site, skipped")
        return
    post = found[0]
    current = (post.get('meta') or {}).get('_ed_week_text_date') or ''
    if current and current > date:
        print(f"{iso}: the site holds a newer week ({current}), file of {date} skipped")
        return
    r = call('POST', f"country-reports/{post['id']}", dict(meta={'_ed_week_text': intro, '_ed_week_updates': updates, '_ed_week_text_date': date}))
    print(f"{iso}: week of {date} written to {info['slug']} (post {r['id']}), {len(intro.splitlines())} paragraphs, {len(updates.splitlines())} lines")


if __name__ == '__main__':
    if not (URL and USER and PASS):
        raise SystemExit('WP_URL, WP_USER and WP_APP_PASSWORD must be set in the environment')
    whoami()
    known = countries()
    asked = [a.upper() for a in sys.argv[1:]] or [iso for iso in known if os.path.exists(os.path.join(WEEKLY, f'{iso}.txt'))]
    for iso in asked:
        if iso not in known:
            print(f"{iso}: not in weekly/countries.txt, skipped")
            continue
        push(iso, known[iso])
