<?php
/**
 * What a reader gets, by subscription level: the tiers and the frozen edition.
 *   editor   can edit the report: everything, live.
 *   live     a level listed in the setting "Levels with daily data" (Monitoring, Integrating): both views, figures of
 *            the day.
 *   context  any other active level (Context): both views, with the figures of the edition day, frozen with the
 *            report when it was published (the snapshot), so that the daily refresh does not touch them.
 *   none     no active level: the lock message.
 * Without Paid Memberships Pro everyone is "live", as before.
 */
if (!defined('ABSPATH')) exit;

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

/** The frozen figures of another country, from its latest report, for a Context reader's comparisons. */
function ed_access_snapshot_of(string $iso): ?array {
    foreach (function_exists('ed_site_latest_reports') ? ed_site_latest_reports() : [] as $p) {
        if (strtoupper((string) get_post_meta($p->ID, '_ed_iso', true)) === $iso) return ed_access_snapshot($p->ID);
    }
    return null;
}

// ---------------------------------------------------------------- the frozen edition
/** Fetch the figures of the day and store them with the report, keyed by its edition. */
function ed_access_freeze(int $post_id, bool $force = false): bool {
    $theme = function_exists('ed_theme_is') && ed_theme_is($post_id);
    $iso = strtoupper((string) get_post_meta($post_id, '_ed_iso', true));
    if (!$iso && !$theme) return false;
    $edition = (string) get_post_meta($post_id, '_ed_edition', true);
    $fx = $theme && ed_theme_uses_fx($post_id);
    if (!$force && get_post_meta($post_id, '_ed_snapshot_edition', true) === $edition) {
        $have = ed_access_snapshot($post_id);
        if ($have && (!$fx || !empty($have['fx']))) return true;        // a currency report is frozen again until its market data are in the copy
    }
    if ($theme) {
        $map = [];
        foreach (ed_theme_countries($post_id) as $c) { $d = ED_Api::page_data($c, true); if ($d) $map[$c] = $d; }
        $data = $map ? ['countries' => $map] : null;
        if ($data && ed_theme_uses_fx($post_id)) $data['fx'] = ED_Api::fx(true);
    } else {
        $data = ED_Api::page_data($iso, true);
    }
    if (!$data) return false;
    update_post_meta($post_id, '_ed_snapshot', wp_json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    update_post_meta($post_id, '_ed_snapshot_edition', $edition);
    update_post_meta($post_id, '_ed_snapshot_date', current_time('Y-m-d'));
    return true;
}

/** The frozen figures of a report, or null when none is stored. */
function ed_access_snapshot(int $post_id): ?array {
    $json = get_post_meta($post_id, '_ed_snapshot', true);
    if (!$json) return null;
    $data = json_decode($json, true);
    return is_array($data) ? $data : null;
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

// The "Freeze the edition now" button of the report box.
add_action('admin_post_ed_freeze', function () {
    $post_id = (int) ($_GET['post'] ?? 0);
    if (!$post_id || !current_user_can('edit_post', $post_id) || !wp_verify_nonce($_GET['_wpnonce'] ?? '', 'ed_freeze_' . $post_id)) wp_die('Not allowed');
    $ok = ed_access_freeze($post_id, true);
    wp_safe_redirect(add_query_arg(['post' => $post_id, 'action' => 'edit', 'ed_frozen' => $ok ? 1 : 0], admin_url('post.php')));
    exit;
});
add_action('admin_notices', function () {
    if (!isset($_GET['ed_frozen'])) return;
    echo $_GET['ed_frozen'] ? '<div class="notice notice-success is-dismissible"><p>The edition is frozen with the figures of today.</p></div>' : '<div class="notice notice-error is-dismissible"><p>The API gave no data; the edition was not frozen.</p></div>';
});
