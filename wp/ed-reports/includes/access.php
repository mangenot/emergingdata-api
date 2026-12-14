<?php
/**
 * What a reader gets, by subscription level: the tiers, the copy a page is built from, and the two frozen copies.
 *   editor   can edit the report: live figures (or either copy with ?as=weekly / ?as=monthly, to see what readers see).
 *   live     a level listed in the setting "Levels with weekly data" (Monitoring, Integrating): the weekly edition,
 *            the figures frozen on Monday morning (the weekly copy) and the "This week" texts written in the report box,
 *            one for the overview and one per section; the monthly texts stay behind a button.
 *   context  any other active level (Context): the monthly edition, the figures frozen with the report when it was
 *            published (the edition copy), without the weekly text.
 *   none     no active level: the lock message.
 * Without Paid Memberships Pro everyone is "live", as before. Neither copy calls the API when a page is displayed.
 */
if (!defined('ABSPATH')) exit;

const ED_WEEK_DAY = 'monday';     // the weekly copy is renewed from this day ...
const ED_WEEK_HOUR = 8;           // ... at this hour, site time, after the nightly refresh

function ed_access_live_levels(): array {
    return array_map('intval', preg_split('/[\s,]+/', (string) ED_Api::setting('live_levels'), -1, PREG_SPLIT_NO_EMPTY));
}

/** The tier of the current reader for a report. */
function ed_access_tier(int $post_id): string {
    static $cache = [];
    if (isset($cache[$post_id])) return $cache[$post_id];
    $tier = 'none';
    if (current_user_can('edit_post', $post_id)) $tier = 'editor';
    elseif (!function_exists('pmpro_getMembershipLevelsForUser')) $tier = 'live';
    elseif (is_user_logged_in()) {
        $levels = pmpro_getMembershipLevelsForUser(get_current_user_id()) ?: [];
        $ids = array_map(fn($l) => (int) $l->id, $levels);
        if ($ids) $tier = array_intersect($ids, ed_access_live_levels()) ? 'live' : 'context';
    }
    return $cache[$post_id] = $tier;
}

/** The copy the reader's page is built from: 'live' (the API), 'week' (the Monday copy), 'edition' (the edition copy), 'none'. */
function ed_access_mode(int $post_id): string {
    $tier = ed_access_tier($post_id);
    if ($tier === 'editor') {
        $as = isset($_GET['as']) ? sanitize_key($_GET['as']) : '';
        return $as === 'weekly' ? 'week' : ($as === 'monthly' ? 'edition' : 'live');
    }
    return ['live' => 'week', 'context' => 'edition'][$tier] ?? 'none';
}

/** The data of a report for the current reader, or null when the page reads the API (live mode, or no copy yet). */
function ed_access_data(int $post_id): ?array {
    $mode = ed_access_mode($post_id);
    if ($mode === 'edition') {
        $d = ed_access_snapshot($post_id);
        if (!$d && ed_access_freeze($post_id)) $d = ed_access_snapshot($post_id);
        return $d;
    }
    if ($mode === 'week') {
        if (!ed_access_week_fresh($post_id)) ed_access_week_freeze($post_id);
        return ed_access_week_snapshot($post_id) ?: ed_access_snapshot($post_id);
    }
    return null;
}

/** The data of another country for the current reader's comparisons: the same copy as the page. */
function ed_access_data_of(string $iso, int $post_id): ?array {
    $mode = ed_access_mode($post_id);
    if ($mode === 'live') return ED_Api::page_data($iso);
    foreach (function_exists('ed_site_latest_reports') ? ed_site_latest_reports() : [] as $p) {
        if (strtoupper((string) get_post_meta($p->ID, '_ed_iso', true)) !== $iso) continue;
        if ($mode === 'week') { if (!ed_access_week_fresh($p->ID)) ed_access_week_freeze($p->ID); return ed_access_week_snapshot($p->ID) ?: ed_access_snapshot($p->ID); }
        return ed_access_snapshot($p->ID);
    }
    return null;
}

/** The frozen figures of another country, from its latest report (kept for older callers). */
function ed_access_snapshot_of(string $iso): ?array {
    foreach (function_exists('ed_site_latest_reports') ? ed_site_latest_reports() : [] as $p) {
        if (strtoupper((string) get_post_meta($p->ID, '_ed_iso', true)) === $iso) return ed_access_snapshot($p->ID);
    }
    return null;
}

// ---------------------------------------------------------------- the copies
/** The figures of the day for a report, from the API: a country's page data, or every country of a thematic report. */
function ed_access_fetch(int $post_id): ?array {
    $theme = function_exists('ed_theme_is') && ed_theme_is($post_id);
    $iso = strtoupper((string) get_post_meta($post_id, '_ed_iso', true));
    if (!$iso && !$theme) return null;
    if ($theme) {
        $map = [];
        foreach (ed_theme_countries($post_id) as $c) { $d = ED_Api::page_data($c, true); if ($d) $map[$c] = $d; }
        $data = $map ? ['countries' => $map] : null;
        if ($data && ed_theme_uses_fx($post_id)) $data['fx'] = ED_Api::fx(true);
        return $data;
    }
    return ED_Api::page_data($iso, true);
}

function ed_access_store(int $post_id, string $key, array $data): void {
    update_post_meta($post_id, $key, wp_json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
}

/** The edition copy: taken when the report is published or its edition changes; the weekly copy starts from it too. */
function ed_access_freeze(int $post_id, bool $force = false): bool {
    $theme = function_exists('ed_theme_is') && ed_theme_is($post_id);
    $edition = (string) get_post_meta($post_id, '_ed_edition', true);
    $fx = $theme && ed_theme_uses_fx($post_id);
    $same = get_post_meta($post_id, '_ed_snapshot_edition', true) === $edition;
    if (!$force && $same) {
        $have = ed_access_snapshot($post_id);
        if ($have && (!$fx || !empty($have['fx']))) return true;        // a currency report is frozen again until its market data are in the copy
    }
    $data = ed_access_fetch($post_id);
    if (!$data) return false;
    ed_access_store($post_id, '_ed_snapshot', $data);
    update_post_meta($post_id, '_ed_snapshot_edition', $edition);
    update_post_meta($post_id, '_ed_snapshot_date', current_time('Y-m-d'));
    // the weekly version starts the edition with the same figures, and without the previous edition's weekly text
    ed_access_store($post_id, '_ed_week_snapshot', $data);
    update_post_meta($post_id, '_ed_week_taken', current_time('Y-m-d H:i'));
    update_post_meta($post_id, '_ed_week_date', current_time('Y-m-d'));
    if (!$same && empty($_POST['ed_week_text'])) {      // a new edition starts without the old weekly texts
        foreach (['', 'FIN', 'EXT', 'POL', 'LOG', 'ENE'] as $k) delete_post_meta($post_id, ed_access_week_key($k));
        delete_post_meta($post_id, '_ed_week_text_date');
    }
    return true;
}

/** The frozen figures of the edition, or null when none is stored. */
function ed_access_snapshot(int $post_id): ?array {
    $json = get_post_meta($post_id, '_ed_snapshot', true);
    if (!$json) return null;
    $data = json_decode($json, true);
    return is_array($data) ? $data : null;
}

/** The moment the current week's copy is due: the last ED_WEEK_DAY at ED_WEEK_HOUR, site time ('Y-m-d H:i'). */
function ed_access_week_start(): string {
    $now = current_datetime();
    $start = $now->modify(ED_WEEK_DAY . ' this week')->setTime(ED_WEEK_HOUR, 0);
    if ($start > $now) $start = $start->modify('-7 days');
    return $start->format('Y-m-d H:i');
}

/** The Monday after the current week's copy, for the "next update" line ('Y-m-d'). */
function ed_access_week_next(): string {
    return (new DateTimeImmutable(ed_access_week_start(), wp_timezone()))->modify('+7 days')->format('Y-m-d');
}

/** Whether the weekly copy was taken since the week started. */
function ed_access_week_fresh(int $post_id): bool {
    $taken = (string) get_post_meta($post_id, '_ed_week_taken', true);
    return $taken !== '' && $taken >= ed_access_week_start() && get_post_meta($post_id, '_ed_week_snapshot', true) !== '';
}

/** The weekly copy: renewed at the first display after the week starts, or by hand; the copy it replaces is kept
 *  as the previous week's, so that the weekly edition can say what changed since. */
function ed_access_week_freeze(int $post_id, bool $force = false): bool {
    if (!$force && ed_access_week_fresh($post_id)) return true;
    $data = ed_access_fetch($post_id);
    if (!$data) return false;
    $had = get_post_meta($post_id, '_ed_week_snapshot', true);
    $had_date = (string) get_post_meta($post_id, '_ed_week_date', true);
    if ($had && $had_date !== '' && $had_date !== current_time('Y-m-d')) {       // a renewal on the same day keeps the same previous copy
        update_post_meta($post_id, '_ed_week_prev', $had);
        update_post_meta($post_id, '_ed_week_prev_date', $had_date);
    }
    ed_access_store($post_id, '_ed_week_snapshot', $data);
    update_post_meta($post_id, '_ed_week_taken', current_time('Y-m-d H:i'));
    update_post_meta($post_id, '_ed_week_date', current_time('Y-m-d'));
    return true;
}

function ed_access_week_snapshot(int $post_id): ?array {
    $json = get_post_meta($post_id, '_ed_week_snapshot', true);
    if (!$json) return null;
    $data = json_decode($json, true);
    return is_array($data) ? $data : null;
}

/** The previous week's copy and its date: ['data' => ..., 'date' => 'Y-m-d'] or null. */
function ed_access_week_prev(int $post_id): ?array {
    $json = get_post_meta($post_id, '_ed_week_prev', true);
    if (!$json) return null;
    $data = json_decode($json, true);
    return is_array($data) ? ['data' => $data, 'date' => (string) get_post_meta($post_id, '_ed_week_prev_date', true)] : null;
}

// ---------------------------------------------------------------- the "This week" texts
/** The meta key of a weekly text: the overview ('') or a section (FIN, EXT, POL, LOG, ENE). */
function ed_access_week_key(string $section = ''): string {
    return '_ed_week_text' . ($section !== '' ? '_' . strtoupper($section) : '');
}

/** The weekly text of a report's overview or section: ['date' => 'Y-m-d', 'paras' => [...]] or null when there is none. */
function ed_access_week_text(int $post_id, string $section = ''): ?array {
    $text = trim((string) get_post_meta($post_id, ed_access_week_key($section), true));
    if ($text === '') return null;
    $paras = array_values(array_filter(array_map('trim', preg_split('/\r?\n/', $text)), fn($p) => $p !== ''));
    return ['date' => (string) get_post_meta($post_id, '_ed_week_text_date', true) ?: (string) get_post_meta($post_id, '_ed_week_date', true), 'paras' => $paras];
}

/** Whether the page shows the weekly texts: the weekly edition and the editor's live view, never the monthly edition. */
function ed_access_weekly(int $post_id): bool {
    return ed_access_mode($post_id) !== 'edition';
}

/** The "This week" block of the overview or of a section; nothing for the monthly edition or without a text. */
function ed_access_week_block(int $post_id, string $section = ''): string {
    if (!ed_access_weekly($post_id)) return '';
    $w = ed_access_week_text($post_id, $section);
    if (!$w) return '';
    $label = 'This week' . ($w['date'] ? ' &middot; ' . esc_html(ED_Calc::date_label($w['date'])) : '');
    return '<div class="thisweek"><span class="tw-label">' . $label . '</span>' . implode('', array_map(fn($p) => '<p>' . wp_kses_post($p) . '</p>', $w['paras'])) . '</div>';
}

/** The masthead's edition text for the reader's mode. */
function ed_access_edition_label(int $post_id, string $edition): string {
    $mode = ed_access_mode($post_id);
    if ($mode === 'week') { $d = (string) get_post_meta($post_id, '_ed_week_date', true); return 'Weekly edition' . ($d ? ' &middot; ' . esc_html(ED_Calc::date_label($d, true)) : ''); }
    if ($mode === 'live') return esc_html($edition) . ' &middot; live';
    return esc_html($edition);
}

/** The line that says which figures the page holds. */
function ed_access_figures_line(int $post_id): string {
    switch (ed_access_mode($post_id)) {
        case 'week':
            $d = (string) get_post_meta($post_id, '_ed_week_date', true);
            return $d ? 'Figures of ' . ED_Calc::date_label($d, true) . '; next weekly edition ' . ED_Calc::date_label(ed_access_week_next(), true) . '.' : '';
        case 'edition':
            $d = (string) get_post_meta($post_id, '_ed_snapshot_date', true);
            return $d ? 'Figures of the edition, frozen on ' . ED_Calc::date_label($d) . '.' : '';
        case 'live':
            return 'Live figures (editor view).';
    }
    return '';
}

// Frozen when the report is published or when its edition changes: from the editor and from the publishing script.
add_action('save_post_country_report', function (int $post_id, WP_Post $post) {
    if (defined('DOING_AUTOSAVE') && DOING_AUTOSAVE) return;
    if ($post->post_status !== 'publish') return;
    ed_access_freeze($post_id);
}, 20, 2);
add_action('rest_after_insert_country_report', function (WP_Post $post) {
    if ($post->post_status === 'publish') ed_access_freeze($post->ID);
}, 20);

// The "Freeze with today's figures" and "Freeze this week" links of the report box.
add_action('admin_post_ed_freeze', function () {
    $post_id = (int) ($_GET['post'] ?? 0);
    if (!$post_id || !current_user_can('edit_post', $post_id) || !wp_verify_nonce($_GET['_wpnonce'] ?? '', 'ed_freeze_' . $post_id)) wp_die('Not allowed');
    $ok = ed_access_freeze($post_id, true);
    wp_safe_redirect(add_query_arg(['post' => $post_id, 'action' => 'edit', 'ed_frozen' => $ok ? 1 : 0], admin_url('post.php')));
    exit;
});
add_action('admin_post_ed_freeze_week', function () {
    $post_id = (int) ($_GET['post'] ?? 0);
    if (!$post_id || !current_user_can('edit_post', $post_id) || !wp_verify_nonce($_GET['_wpnonce'] ?? '', 'ed_freeze_week_' . $post_id)) wp_die('Not allowed');
    $ok = ed_access_week_freeze($post_id, true);
    wp_safe_redirect(add_query_arg(['post' => $post_id, 'action' => 'edit', 'ed_frozen_week' => $ok ? 1 : 0], admin_url('post.php')));
    exit;
});
add_action('admin_notices', function () {
    if (isset($_GET['ed_frozen'])) echo $_GET['ed_frozen'] ? '<div class="notice notice-success is-dismissible"><p>The edition is frozen with the figures of today.</p></div>' : '<div class="notice notice-error is-dismissible"><p>The API gave no data; the edition was not frozen.</p></div>';
    if (isset($_GET['ed_frozen_week'])) echo $_GET['ed_frozen_week'] ? '<div class="notice notice-success is-dismissible"><p>The weekly copy holds the figures of today.</p></div>' : '<div class="notice notice-error is-dismissible"><p>The API gave no data; the weekly copy was not renewed.</p></div>';
});
