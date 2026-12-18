<?php
/**
 * The weekly update: a short page beside the monthly report for the levels with weekly data (Monitoring,
 * Integrating). Each Monday's edition is built from the "This week" box (a date, the introductory text, the
 * hand-written updates) and from /api/week (the data releases of the seven days, the dated events, what is coming,
 * the currency of the day and the week's global figures), and stored as it was built, so that past weeks stay
 * readable: /reports/<slug>/weekly/ is the latest, /reports/<slug>/weekly/<Monday>/ a past one (three are linked).
 */
if (!defined('ABSPATH')) exit;

const ED_WEEKLY_KEEP = 4;        // the editions kept: the latest and three past ones

add_action('init', function () {
    add_rewrite_rule('^reports/([^/]+)/weekly/(\d{4}-\d{2}-\d{2})/?$', 'index.php?country_report=$matches[1]&ed_view=weekly&ed_week=$matches[2]', 'top');
    add_rewrite_rule('^reports/([^/]+)/weekly/?$', 'index.php?country_report=$matches[1]&ed_view=weekly', 'top');
}, 19);
add_filter('query_vars', function ($vars) { $vars[] = 'ed_week'; return $vars; });

/** The Monday on or before a date ('Y-m-d'). */
function ed_weekly_monday(string $date): string {
    $t = strtotime($date . ' 12:00:00 UTC');
    if (!$t) return '';
    $dow = (int) gmdate('N', $t);
    return gmdate('Y-m-d', $t - ($dow - 1) * 86400);
}

/** The stored editions, newest first: each ['week', 'date', 'intro', 'updates', 'data', 'built']. */
function ed_weekly_entries(int $post_id): array {
    $json = get_post_meta($post_id, '_ed_weekly', true);
    $list = $json ? json_decode($json, true) : null;
    if (!is_array($list)) return [];
    usort($list, fn($a, $b) => strcmp($b['week'] ?? '', $a['week'] ?? ''));
    return $list;
}

function ed_weekly_store(int $post_id, array $list): void {
    usort($list, fn($a, $b) => strcmp($b['week'] ?? '', $a['week'] ?? ''));
    $list = array_slice($list, 0, ED_WEEKLY_KEEP);
    // slashed: update_post_meta unslashes its value, which would eat the \n of the texts in the JSON
    update_post_meta($post_id, '_ed_weekly', wp_slash(wp_json_encode(array_values($list), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)));
}

/** The edition of a week ('Y-m-d' Monday), or the latest when the week is empty; null when none is stored. */
function ed_weekly_entry(int $post_id, string $week = ''): ?array {
    $list = ed_weekly_entries($post_id);
    if (!$list) return null;
    if ($week === '') return $list[0];
    foreach ($list as $e) if (($e['week'] ?? '') === $week) return $e;
    return null;
}

/** Builds (or rebuilds) the edition of the week the box's date belongs to, from the box and the API. */
function ed_weekly_build(int $post_id): ?array {
    $iso = strtoupper((string) get_post_meta($post_id, '_ed_iso', true));
    if (strlen($iso) !== 3) return null;
    $date = (string) get_post_meta($post_id, '_ed_week_text_date', true);
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) $date = current_time('Y-m-d');
    $intro = trim((string) get_post_meta($post_id, '_ed_week_text', true));
    $updates = trim((string) get_post_meta($post_id, '_ed_week_updates', true));
    if ($intro === '' && $updates === '') return null;
    $week = ed_weekly_monday($date);
    $data = ED_Api::week($iso, $date);
    $list = array_values(array_filter(ed_weekly_entries($post_id), fn($e) => ($e['week'] ?? '') !== $week));
    $old = ed_weekly_entry($post_id, $week);
    $entry = ['week' => $week, 'date' => $date, 'intro' => $intro, 'updates' => $updates,
              'data' => $data ?: ($old['data'] ?? null), 'built' => current_time('Y-m-d H:i')];
    $list[] = $entry;
    ed_weekly_store($post_id, $list);
    return $entry;
}

/** The address of the weekly update (the latest, or a past week's). */
function ed_weekly_url(WP_Post $post, string $week = ''): string {
    $base = get_permalink($post);
    if (get_option('permalink_structure')) return trailingslashit($base) . 'weekly/' . ($week !== '' ? $week . '/' : '');
    return add_query_arg(array_filter(['ed_view' => 'weekly', 'ed_week' => $week]), $base);
}

/** Whether the current reader may open the weekly update: editors and the levels with weekly data. */
function ed_weekly_allowed(int $post_id): bool {
    if (!function_exists('ed_access_tier')) return true;
    return in_array(ed_access_tier($post_id), ['editor', 'live'], true);
}

// ---------------------------------------------------------------- the page
/** The text of a hand-written update line: "2026-12-16 | text" or "16 Dec | text"; a line without a date takes the box's date. */
function ed_weekly_parse_updates(string $text, string $default_date): array {
    $out = [];
    foreach (preg_split('/\r?\n/', $text) as $line) {
        $line = trim($line);
        if ($line === '') continue;
        $date = $default_date;
        if (preg_match('/^(\d{4}-\d{2}-\d{2})\s*[|:\-\x{2013}\x{2014}]\s*(.+)$/u', $line, $m)) { $date = $m[1]; $line = $m[2]; }
        elseif (preg_match('/^(\d{1,2}\s+[A-Za-z]{3,9}(?:\s+\d{4})?)\s*[|:\-\x{2013}\x{2014}]\s*(.+)$/u', $line, $m)) {
            $t = strtotime($m[1] . (preg_match('/\d{4}$/', $m[1]) ? '' : ' ' . substr($default_date, 0, 4)) . ' 12:00:00 UTC');
            if ($t) { $date = gmdate('Y-m-d', $t); $line = $m[2]; }
        }
        $out[] = ['date' => $date, 'kind' => 'note', 'html' => wp_kses_post($line)];
    }
    return $out;
}

/** A release of the API as an update line. */
function ed_weekly_release_item(array $r): array {
    $unit = (string) ($r['unit'] ?? '');
    $pctUnit = (bool) preg_match('/^%|percent|per cent/i', $unit);
    $v = $r['value'];
    if ($v === null) $value = esc_html((string) ($r['text'] ?? ''));
    else {
        $abs = abs((float) $v);
        $d = $pctUnit || preg_match('/rate|ratio|index/i', $unit) ? 1 : ($abs >= 100 ? 0 : ($abs >= 10 ? 1 : 2));
        if ($pctUnit) $value = ED_Calc::fmt($v, $d) . '%';
        elseif (preg_match('/^(USD|EUR|[A-Z]{3})\b\s*(.*)$/', $unit, $um)) $value = esc_html($um[1]) . ' ' . ED_Calc::fmt($v, $d) . ($um[2] !== '' ? ' <span class="u">' . esc_html($um[2]) . '</span>' : '');
        else $value = ED_Calc::fmt($v, $d) . ($unit !== '' ? ' <span class="u">' . esc_html($unit) . '</span>' : '');
    }
    $chg = [];
    $kind = $r['change_kind'] ?? 'percent';
    $prevLabel = ($r['previous']['period'] ?? '') !== '' ? ('from ' . ($v !== null && $pctUnit ? ED_Calc::fmt($r['previous']['value'], 1) . '%' : ED_Calc::fmt($r['previous']['value'], 1)) . ' in ' . ED_Calc::month_label($r['previous']['period'])) : '';
    if (isset($r['change']) && $r['change'] !== null && $v !== null) $chg[] = ($kind === 'points' ? ED_Calc::signed((float) $r['change'], 2, ' pts') : ED_Calc::pct((float) $r['change'])) . ' on the previous period';
    if (isset($r['change_year']) && $r['change_year'] !== null && $v !== null && preg_match('/month/i', (string) ($r['frequency'] ?? ''))) $chg[] = ($kind === 'points' ? ED_Calc::signed((float) $r['change_year'], 2, ' pts') : ED_Calc::pct((float) $r['change_year'])) . ' on a year earlier';
    $tail = $prevLabel !== '' && $kind === 'points' ? $prevLabel : implode(', ', $chg);
    if ($tail === '' && $prevLabel !== '') $tail = $prevLabel;
    $html = '<b>' . esc_html($r['name']) . '</b>, ' . esc_html($r['period_label']) . ': <span class="num">' . $value . '</span>' . ($tail !== '' ? ' <span class="chg">(' . esc_html($tail) . ')</span>' : '')
          . (!empty($r['revised']) ? ' <span class="small">' . (int) $r['revised'] . ' earlier ' . ((int) $r['revised'] === 1 ? 'period' : 'periods') . ' revised</span>' : '');
    return ['date' => (string) $r['vintage'], 'kind' => 'release', 'html' => $html];
}

/** One figure tile of the week strip. */
function ed_weekly_tile(string $label, string $value, string $note, ?float $move = null, string $moveNote = ''): string {
    $m = '';
    if ($move !== null) { $dir = ED_Calc::direction($move, false, 0.05); $m = '<span class="dir ' . $dir . '">' . ED_Calc::ARROW[$dir] . '</span> <span class="mv">' . ED_Calc::pct($move) . '</span> <span class="mn">' . esc_html($moveNote) . '</span>'; }
    return '<div class="wtile"><span class="label">' . esc_html($label) . '</span><span class="v num">' . $value . '</span><span class="n">' . esc_html($note) . '</span>' . ($m !== '' ? '<span class="m">' . $m . '</span>' : '') . '</div>';
}

/** A small line chart of the currency over three months (an inline SVG, no script): the last seven days shaded. */
function ed_weekly_fx_svg(array $pts, string $code, string $from): string {
    $pts = array_values(array_filter($pts, fn($p) => isset($p[1]) && $p[1] !== null));
    if (count($pts) < 5) return '';
    $W = 600; $H = 190; $L = 8; $R = 64; $T = 14; $B = 26;
    $vals = array_map(fn($p) => (float) $p[1], $pts);
    $min = min($vals); $max = max($vals); if ($max - $min < 1e-9) { $max += 1; $min -= 1; }
    $pad = ($max - $min) * 0.08; $min -= $pad; $max += $pad;
    $n = count($pts);
    $x = fn($i) => $L + ($W - $L - $R) * $i / max(1, $n - 1);
    $y = fn($v) => $T + ($H - $T - $B) * (1 - ($v - $min) / ($max - $min));
    $d = '';
    foreach ($pts as $i => $p) $d .= ($i ? ' L' : 'M') . round($x($i), 1) . ' ' . round($y((float) $p[1]), 1);
    $wi = null; foreach ($pts as $i => $p) { if ($p[0] >= $from) { $wi = $i; break; } }
    $band = $wi !== null ? '<rect x="' . round($x($wi), 1) . '" y="' . $T . '" width="' . round($x($n - 1) - $x($wi), 1) . '" height="' . ($H - $T - $B) . '" fill="var(--accent-soft)"/>' : '';
    $last = end($pts); $first = $pts[0];
    $dec = $max >= 1000 ? 0 : 2;
    $lab = fn($v) => number_format($v, $dec, '.', ',');
    $hi = max($vals); $lo = min($vals);
    $grid = '';
    $yl = $y((float) $last[1]);
    foreach ([$hi, $lo] as $g) {       // the high and low, their labels pushed away from the last value's label when they would overlap
        $gy = $y($g); $ty = $gy + 4;
        if (abs($gy - $yl) < 13) $ty = $g === $hi ? min($gy, $yl) - 7 : max($gy, $yl) + 15;
        $grid .= '<line x1="' . $L . '" x2="' . ($W - $R) . '" y1="' . round($gy, 1) . '" y2="' . round($gy, 1) . '" stroke="var(--grid)" stroke-dasharray="2 3"/><text x="' . ($W - $R + 6) . '" y="' . round($ty, 1) . '" font-size="11" fill="var(--muted)">' . $lab($g) . '</text>';
    }
    $month = fn($s) => ED_Calc::MONTHS[(int) substr($s, 5, 2) - 1];
    $out = '<svg class="fxsvg" viewBox="0 0 ' . $W . ' ' . $H . '" role="img" aria-label="' . esc_attr($code . ' per US dollar over three months') . '">'
         . $band . $grid
         . '<path d="' . $d . '" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>'
         . '<circle cx="' . round($x($n - 1), 1) . '" cy="' . round($y((float) $last[1]), 1) . '" r="3.5" fill="var(--accent)"/>'
         . '<text x="' . ($W - $R + 6) . '" y="' . round($y((float) $last[1]) + 4, 1) . '" font-size="11.5" font-weight="700" fill="var(--fg)">' . $lab((float) $last[1]) . '</text>'
         . '<text x="' . $L . '" y="' . ($H - 8) . '" font-size="11" fill="var(--muted)">' . ((int) substr($first[0], 8, 2)) . ' ' . $month($first[0]) . '</text>'
         . '<text x="' . ($W - $R) . '" y="' . ($H - 8) . '" font-size="11" fill="var(--muted)" text-anchor="end">' . ((int) substr($last[0], 8, 2)) . ' ' . $month($last[0]) . '</text>'
         . '</svg>';
    return $out;
}

/** The weekly update page of a report for one stored edition. */
function ed_weekly_page(WP_Post $post, ?array $e): string {
    $s = ED_Api::settings();
    $name = get_the_title($post);
    $edition = get_post_meta($post->ID, '_ed_edition', true) ?: $s['edition'];
    $list = ed_weekly_entries($post->ID);
    $out = '';
    if (!$e) {
        $out .= '<header class="mast"><div class="brand"><span class="wordmark">EmergingData</span><span>Weekly update</span></div></header>';
        $out .= '<section class="title"><h1>' . esc_html($name) . '</h1><p class="sub">Weekly update</p></section>';
        $out .= '<section class="ed-locked"><h3>No weekly update yet</h3><p>The first one is published on Monday. <a href="' . esc_url(get_permalink($post)) . '">Read the monthly report</a>.</p></section>';
        return $out;
    }
    $D = is_array($e['data'] ?? null) ? $e['data'] : [];
    $date = $e['date'];
    $from = ($D['window']['from'] ?? '') ?: gmdate('Y-m-d', strtotime($date . ' -6 days'));
    $print = $s['show_print'] ? ' <button type="button" class="print" onclick="window.print()">Print</button>' : '';
    $out .= '<header class="mast"><div class="brand"><span class="wordmark">EmergingData</span><span>Weekly update</span></div>'
          . '<div class="edition"><a href="' . esc_url(get_permalink($post)) . '">Monthly report</a> &middot; ' . esc_html(ED_Calc::date_label($date, true)) . $print . '</div></header>';
    $out .= '<section class="title"><h1>' . esc_html($name) . '</h1><p class="sub">Weekly update &middot; ' . esc_html(((int) substr($from, 8, 2)) . ' to ' . ED_Calc::date_label($date)) . '</p></section>';

    // the introductory text
    $paras = array_values(array_filter(array_map('trim', preg_split('/\r?\n/', (string) $e['intro'])), fn($p) => $p !== ''));
    if ($paras) $out .= '<section class="wk-intro">' . implode('', array_map(fn($p) => '<p>' . wp_kses_post($p) . '</p>', $paras)) . '</section>';

    // the week in figures
    $tiles = '';
    $fx = $D['market']['fx'] ?? null;
    if ($fx) $tiles .= ed_weekly_tile('Currency per USD', ED_Calc::fmt($fx['latest'], $fx['latest'] >= 1000 ? 0 : 2), $fx['code'] . ', ' . ED_Calc::when_label($fx['date']), isset($fx['w1']) ? (float) $fx['w1'] : null, 'on the week' . (isset($fx['y1']) ? ', ' . ED_Calc::pct((float) $fx['y1']) . ' on 12 months' : ''));
    elseif (!empty($D['dollarised'])) $tiles .= ed_weekly_tile('Currency', 'USD', 'dollarised');
    $dx = $D['market']['dollar'] ?? null;
    if ($dx) $tiles .= ed_weekly_tile('Dollar index', ED_Calc::fmt($dx['latest'], 2), 'DXY, ' . ED_Calc::when_label($dx['date']), isset($dx['w1']) ? (float) $dx['w1'] : null, 'on the week');
    $fr = $D['global']['freight'] ?? null;
    if ($fr) $tiles .= ed_weekly_tile('Container freight index', ED_Calc::fmt($fr['latest'], 0), 'week of ' . ED_Calc::when_label($fr['date']), isset($fr['change']) ? (float) $fr['change'] : null, 'on the previous week');
    $br = $D['global']['brent'] ?? null;
    if ($br) $tiles .= ed_weekly_tile('Brent', 'USD ' . ED_Calc::fmt($br['latest'], 0), 'monthly average, ' . ED_Calc::month_label($br['date']), isset($br['change']) ? (float) $br['change'] : null, 'on the previous month');
    if ($tiles !== '') $out .= '<section class="wk-figs"><span class="label">The week in figures</span><div class="wtiles">' . $tiles . '</div></section>';

    // where the indicators stand (the selected data of the report, from the reader's copy) and the currency over three months
    $stand = '';
    $PD = function_exists('ed_access_data') ? ed_access_data($post->ID) : null;
    if (!$PD) { $iso = strtoupper((string) get_post_meta($post->ID, '_ed_iso', true)); $PD = $iso ? ED_Api::page_data($iso) : null; }
    if ($PD && function_exists('ed_reports_selected_rows')) {
        $rows = ed_reports_selected_rows($post->ID, $PD, $PD['series'] ?? [], current_time('Y-m'));
        if ($rows) $stand = '<div class="wk-stand"><span class="label">Where the indicators stand</span><div class="sel">' . implode('', $rows) . '</div></div>';
    }
    $chart = '';
    if ($fx && !empty($fx['series'])) {
        $svg = ed_weekly_fx_svg($fx['series'], (string) $fx['code'], $from);
        if ($svg !== '') $chart = '<div class="wk-chart"><span class="label">' . esc_html($fx['code']) . ' per USD, three months</span>' . $svg . '<p class="small">Daily market rate; the last seven days shaded. Twelve-month range ' . ED_Calc::fmt($fx['low'], $fx['low'] >= 1000 ? 0 : 2) . ' to ' . ED_Calc::fmt($fx['high'], $fx['high'] >= 1000 ? 0 : 2) . '.</p></div>';
    }
    // the chart first in the markup (on paper it floats beside the rows), second on screen (grid order)
    if ($stand !== '' || $chart !== '') $out .= '<section class="wk-band' . ($stand === '' || $chart === '' ? ' one' : '') . '">' . $chart . $stand . '</section>';

    // the latest updates: the hand-written lines, the releases and the events of the window, newest first
    $items = ed_weekly_parse_updates((string) $e['updates'], $date);
    foreach ($D['releases'] ?? [] as $r) $items[] = ed_weekly_release_item($r);
    foreach ($D['events'] ?? [] as $ev) $items[] = ['date' => $ev['date'], 'kind' => 'event', 'html' => esc_html($ev['description']) . (!empty($ev['source']) ? ' <span class="small">' . esc_html($ev['source']) . '</span>' : '') . (!empty($ev['provisional']) ? ' <span class="verify">to verify</span>' : '')];
    $order = ['note' => 0, 'event' => 1, 'release' => 2];
    usort($items, fn($a, $b) => strcmp($b['date'], $a['date']) ?: ($order[$a['kind']] <=> $order[$b['kind']]));
    $out .= '<section class="wk-updates"><h2>Latest updates</h2>';
    if ($items) {
        $out .= '<ul class="wk-list">';
        foreach ($items as $it) $out .= '<li class="' . esc_attr($it['kind']) . '"><span class="d num">' . esc_html(ED_Calc::when_label($it['date'])) . '</span><div class="t">' . $it['html'] . '</div></li>';
        $out .= '</ul>';
    } else $out .= '<p class="lede">No data release or dated event in the seven days.</p>';
    $out .= '</section>';

    // coming up
    $coming = $D['coming'] ?? [];
    if ($coming) {
        $out .= '<section class="wk-coming"><h2>Coming up</h2><ul class="wk-list">';
        foreach (array_slice($coming, 0, 8) as $ev) $out .= '<li class="event"><span class="d num">' . esc_html(ED_Calc::when_label($ev['date'])) . '</span><div class="t">' . esc_html($ev['description']) . (!empty($ev['source']) ? ' <span class="small">' . esc_html($ev['source']) . '</span>' : '') . (!empty($ev['provisional']) ? ' <span class="verify">to confirm</span>' : '') . '</div></li>';
        $out .= '</ul></section>';
    }

    // the footer: the monthly report, the past weeks
    $past = [];
    foreach ($list as $p) if (($p['week'] ?? '') !== ($e['week'] ?? '')) $past[] = '<a href="' . esc_url(ed_weekly_url($post, $p['week'])) . '">' . esc_html(ED_Calc::when_label($p['date'] ?? $p['week'])) . '</a>';
    $out .= '<footer class="wk-foot"><p>Weekly update of the ' . esc_html($name) . ' country report' . ($edition ? ', ' . esc_html($edition) : '') . '. Releases and events from the EmergingData database; the currency of the day from the currency report. <a href="' . esc_url(get_permalink($post)) . '">Read the monthly report</a>.</p>'
          . ($past ? '<p class="past">Previous weeks: ' . implode(' &middot; ', array_slice($past, 0, 3)) . '</p>' : '') . '</footer>';
    return $out;
}

/** The lock for a reader whose level has no weekly update. */
function ed_weekly_locked(WP_Post $post): string {
    return '<header class="mast"><div class="brand"><span class="wordmark">EmergingData</span><span>Weekly update</span></div></header>'
         . '<section class="title"><h1>' . esc_html(get_the_title($post)) . '</h1><p class="sub">Weekly update</p></section>'
         . '<section class="ed-locked"><h3>The weekly update comes with the Monitoring and Integrating levels</h3><p>Your level gives the monthly edition. <a href="' . esc_url(get_permalink($post)) . '">Read the monthly report</a>.</p></section>';
}

// The weekly texts arriving through the REST API (site/publish_weekly.py, the Monday Action): the page is built at once.
add_action('rest_after_insert_country_report', function (WP_Post $post, $request) {
    $meta = is_object($request) && isset($request['meta']) && is_array($request['meta']) ? $request['meta'] : [];
    if (array_key_exists('_ed_week_text', $meta) || array_key_exists('_ed_week_updates', $meta) || array_key_exists('_ed_week_text_date', $meta)) ed_weekly_build($post->ID);
}, 30, 2);

// The "Rebuild the week's page" button of the report box.
add_action('admin_post_ed_weekly_build', function () {
    $post_id = (int) ($_GET['post'] ?? 0);
    if (!$post_id || !current_user_can('edit_post', $post_id) || !wp_verify_nonce($_GET['_wpnonce'] ?? '', 'ed_weekly_build_' . $post_id)) wp_die('Not allowed');
    $e = ed_weekly_build($post_id);
    wp_safe_redirect(add_query_arg(['post' => $post_id, 'action' => 'edit', 'ed_weekly' => $e ? 1 : 0], admin_url('post.php')));
    exit;
});
add_action('admin_notices', function () {
    if (isset($_GET['ed_weekly'])) echo $_GET['ed_weekly'] ? '<div class="notice notice-success is-dismissible"><p>The weekly update is built with the box\'s texts and the data of its date.</p></div>' : '<div class="notice notice-error is-dismissible"><p>Nothing to build: the box needs a country code and a text.</p></div>';
});
