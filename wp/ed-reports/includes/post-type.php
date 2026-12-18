<?php
/**
 * The "Country report" post type: the text of a report is the post content (HTML and shortcodes, edited in the
 * classic editor so that nothing is rewritten), and three fields in a box: country code, subtitle, series line.
 */
if (!defined('ABSPATH')) exit;

function ed_reports_register_post_type(): void {
    register_post_type('country_report', [
        'labels' => [
            'name' => 'Country reports', 'singular_name' => 'Country report', 'add_new' => 'Add report', 'add_new_item' => 'Add country report',
            'edit_item' => 'Edit country report', 'new_item' => 'New country report', 'view_item' => 'View report', 'search_items' => 'Search reports',
            'not_found' => 'No report found', 'all_items' => 'All reports', 'menu_name' => 'Country reports',
        ],
        'public' => true, 'has_archive' => 'reports', 'rewrite' => ['slug' => 'reports', 'with_front' => false],
        'menu_icon' => 'dashicons-analytics', 'menu_position' => 5,
        'supports' => ['title', 'editor', 'excerpt', 'revisions', 'author', 'thumbnail', 'custom-fields'],   // custom-fields: the report fields travel through the REST API
        'show_in_rest' => true, 'rest_base' => 'country-reports',    // for the publishing script; the editor stays classic (below)
        'taxonomies' => ['country_tag'],
    ]);
    foreach (['_ed_iso' => 'Country code', '_ed_subtitle' => 'Subtitle', '_ed_edition' => 'Edition', '_ed_meta' => 'Series line', '_ed_selected' => 'Selected data', '_ed_kind' => 'Kind (country or theme)', '_ed_theme' => 'Theme code', '_ed_countries' => 'Countries of a thematic report',
              '_ed_week_text' => 'This week (weekly update): the introductory text, one paragraph per line', '_ed_week_updates' => 'This week: the hand-written updates, one per line, "YYYY-MM-DD | text"',
              '_ed_week_text_date' => 'Date of the weekly update (Y-m-d)'] as $key => $desc) {
        register_post_meta('country_report', $key, [
            'type' => 'string', 'single' => true, 'description' => $desc,
            'show_in_rest' => true, 'auth_callback' => fn() => current_user_can('edit_posts'),
            'sanitize_callback' => in_array($key, ['_ed_meta', '_ed_week_text', '_ed_week_updates'], true) ? 'wp_kses_post' : 'sanitize_text_field',
        ]);
    }
    register_taxonomy('country_tag', 'country_report', [
        'labels' => ['name' => 'Report tags', 'singular_name' => 'Report tag'],
        'public' => true, 'hierarchical' => false, 'show_admin_column' => true, 'rewrite' => ['slug' => 'report-tag'],
    ]);
}
add_action('init', 'ed_reports_register_post_type');

// The classic editor for this post type, in its Text (HTML) mode only: the visual editor rewrites the markup (it drops the
// <p> tags of the overview); and no automatic paragraphs or typographic rewriting of its content.
add_filter('use_block_editor_for_post_type', function ($use, $type) { return $type === 'country_report' ? false : $use; }, 10, 2);
add_filter('user_can_richedit', function ($can) {
    if (!is_admin()) return $can;
    $type = get_post_type() ?: (isset($_GET['post']) ? get_post_type((int) $_GET['post']) : (($_GET['post_type'] ?? '') ?: ''));
    return $type === 'country_report' ? false : $can;
});
add_filter('run_wptexturize', function ($run) {
    if (is_singular('country_report') || (is_admin() && (get_post_type() === 'country_report'))) return false;
    return $run;
});
add_action('wp', function () {
    if (is_singular('country_report')) {
        remove_filter('the_content', 'wpautop');
        remove_filter('the_content', 'wptexturize');
        remove_filter('the_excerpt', 'wpautop');
    }
});

// ---------------------------------------------------------------- the report fields
add_action('add_meta_boxes', function () {
    add_meta_box('ed_report_fields', 'Report', 'ed_reports_meta_box', 'country_report', 'side', 'high');
    add_meta_box('ed_report_week', 'This week (weekly update)', 'ed_reports_week_box', 'country_report', 'normal', 'high');
});

/** The weekly update's box: its date, the introductory text and the hand-written updates; the page is built on save. */
function ed_reports_week_box(WP_Post $post): void {
    $date = get_post_meta($post->ID, '_ed_week_text_date', true) ?: current_time('Y-m-d');
    ?>
    <p><label for="ed_week_text_date"><strong>Date</strong> (the Monday of the update; the data releases and events of the seven days ending on it are listed)</label>
       <input type="date" id="ed_week_text_date" name="ed_week_text_date" value="<?php echo esc_attr($date); ?>" style="margin-left:8px"></p>
    <p><label for="ed_week_text"><strong>Introductory text</strong> (three or four paragraphs on the week, one per line)</label><br>
       <textarea id="ed_week_text" name="ed_week_text" rows="6" style="width:100%"><?php echo esc_textarea(get_post_meta($post->ID, '_ed_week_text', true)); ?></textarea></p>
    <p><label for="ed_week_updates"><strong>Updates</strong> (one per line, the date first: <code>2026-12-16 | Monetary policy committee holds the rate at 8.75%</code>; a line without a date takes the date above)</label><br>
       <textarea id="ed_week_updates" name="ed_week_updates" rows="6" style="width:100%"><?php echo esc_textarea(get_post_meta($post->ID, '_ed_week_updates', true)); ?></textarea></p>
    <?php
    $entries = function_exists('ed_weekly_entries') ? ed_weekly_entries($post->ID) : [];
    $burl = wp_nonce_url(admin_url('admin-post.php?action=ed_weekly_build&post=' . $post->ID), 'ed_weekly_build_' . $post->ID);
    echo '<p><a class="button" href="' . esc_url($burl) . '">Rebuild the week\'s page</a> <span class="description" style="margin-left:8px">with the texts above and the data of the date above (saving the report does the same).</span></p>';
    echo '<p class="description">Each Monday the texts arrive by themselves (the "Weekly updates" task writes them to the repository, the Action pushes them here) and the page is built on arrival; amend them here when needed. The page keeps the releases and events of the seven days ending on the date. '
       . ($entries ? 'Stored weeks: ' . implode(', ', array_map(fn($e) => '<a href="' . esc_url(ed_weekly_url($post, $e['week'])) . '">' . esc_html($e['date']) . '</a>', $entries)) . '. ' : 'None stored yet. ')
       . 'Readers of the monthly edition see none of this.</p>';
}

function ed_reports_meta_box(WP_Post $post): void {
    wp_nonce_field('ed_report_fields', 'ed_report_fields_nonce');
    $iso = get_post_meta($post->ID, '_ed_iso', true);
    $sub = get_post_meta($post->ID, '_ed_subtitle', true);
    $meta = get_post_meta($post->ID, '_ed_meta', true);
    $edition = get_post_meta($post->ID, '_ed_edition', true);
    $selected = get_post_meta($post->ID, '_ed_selected', true);
    $kind = get_post_meta($post->ID, '_ed_kind', true) ?: 'country';
    $theme = get_post_meta($post->ID, '_ed_theme', true);
    $countries = get_post_meta($post->ID, '_ed_countries', true);
    ?>
    <p><label for="ed_kind"><strong>Kind</strong></label><br>
       <select id="ed_kind" name="ed_kind"><option value="country"<?php selected($kind, 'country'); ?>>Country report</option><option value="theme"<?php selected($kind, 'theme'); ?>>Thematic report</option></select></p>
    <p><label for="ed_theme"><strong>Theme code</strong> (thematic report: currencies, wages, tariffs)</label><br>
       <input type="text" id="ed_theme" name="ed_theme" value="<?php echo esc_attr($theme); ?>" style="width:100%" placeholder="currencies"></p>
    <p><label for="ed_countries"><strong>Countries</strong> (thematic report: codes, comma separated; empty for the home page countries)</label><br>
       <input type="text" id="ed_countries" name="ed_countries" value="<?php echo esc_attr($countries); ?>" style="width:100%;text-transform:uppercase" placeholder="BGD, KHM, HND, KEN, PAK"></p>
    <p><label for="ed_iso"><strong>Country code</strong> (ISO3, as in the API)</label><br>
       <input type="text" id="ed_iso" name="ed_iso" value="<?php echo esc_attr($iso); ?>" maxlength="3" style="width:6em;text-transform:uppercase" placeholder="HND"></p>
    <p><label for="ed_subtitle"><strong>Subtitle</strong></label><br>
       <input type="text" id="ed_subtitle" name="ed_subtitle" value="<?php echo esc_attr($sub); ?>" style="width:100%" placeholder="Apparel sourcing profile"></p>
    <p><label for="ed_edition"><strong>Edition</strong> (masthead)</label><br>
       <input type="text" id="ed_edition" name="ed_edition" value="<?php echo esc_attr($edition); ?>" style="width:100%" placeholder="November 2026 edition"></p>
    <p><label for="ed_selected"><strong>Selected data</strong> (data view: series codes, comma separated; empty for the six latest releases)</label><br>
       <input type="text" id="ed_selected" name="ed_selected" value="<?php echo esc_attr($selected); ?>" style="width:100%;text-transform:uppercase" placeholder="INF_CPI, FIN_POLICY, EXT_RES, TRD_APP_EXP"></p>
    <p><label for="ed_meta"><strong>Series line</strong> (under the subtitle; {series} is filled from the API)</label><br>
       <textarea id="ed_meta" name="ed_meta" rows="3" style="width:100%" placeholder="Series to {series}. Scores of 1 November 2026."><?php echo esc_textarea($meta); ?></textarea></p>
    <?php
    $data = $iso ? ED_Api::page_data($iso) : null;
    if ($iso || $kind === 'theme') {
        echo '<p class="description">API: ' . ($data ? 'data of ' . esc_html(substr($data['generated'] ?? '', 0, 16)) . ' UTC, ' . count($data['series'] ?? []) . ' series' : 'no data for this code') . '</p>';
        $frozen = get_post_meta($post->ID, '_ed_snapshot_date', true);
        $url = wp_nonce_url(admin_url('admin-post.php?action=ed_freeze&post=' . $post->ID), 'ed_freeze_' . $post->ID);
        echo '<p class="description">Monthly edition (Context readers): ' . ($frozen ? 'figures of ' . esc_html($frozen) . ' for the ' . esc_html(get_post_meta($post->ID, '_ed_snapshot_edition', true) ?: 'edition') : 'none yet; frozen at publication') . '. <a href="' . esc_url($url) . '">Freeze with today\'s figures</a></p>';
        $week = get_post_meta($post->ID, '_ed_week_date', true);
        $wurl = wp_nonce_url(admin_url('admin-post.php?action=ed_freeze_week&post=' . $post->ID), 'ed_freeze_week_' . $post->ID);
        echo '<p class="description">Weekly copy of the figures (levels with weekly data): ' . ($week ? 'figures of ' . esc_html($week) . (function_exists('ed_access_week_fresh') && !ed_access_week_fresh($post->ID) ? ', renewed at the next display' : '') : 'none yet; taken at the first display') . '. <a href="' . esc_url($wurl) . '">Freeze this week now</a></p>';
        if ($post->post_status === 'publish') echo '<p class="description">View as <a href="' . esc_url(add_query_arg('as', 'weekly', get_permalink($post))) . '">weekly copy</a> &middot; <a href="' . esc_url(add_query_arg('as', 'monthly', get_permalink($post))) . '">monthly</a>' . (function_exists('ed_weekly_url') ? ' &middot; <a href="' . esc_url(ed_weekly_url($post)) . '">weekly update</a>' : '') . '</p>';
    }
}

add_action('save_post_country_report', function (int $post_id) {
    if (!isset($_POST['ed_report_fields_nonce']) || !wp_verify_nonce($_POST['ed_report_fields_nonce'], 'ed_report_fields')) return;
    if (defined('DOING_AUTOSAVE') && DOING_AUTOSAVE) return;
    if (!current_user_can('edit_post', $post_id)) return;
    update_post_meta($post_id, '_ed_iso', strtoupper(preg_replace('/[^A-Za-z]/', '', (string) ($_POST['ed_iso'] ?? ''))));
    update_post_meta($post_id, '_ed_subtitle', sanitize_text_field(wp_unslash($_POST['ed_subtitle'] ?? '')));
    update_post_meta($post_id, '_ed_edition', sanitize_text_field(wp_unslash($_POST['ed_edition'] ?? '')));
    update_post_meta($post_id, '_ed_meta', wp_kses_post(wp_unslash($_POST['ed_meta'] ?? '')));
    update_post_meta($post_id, '_ed_selected', strtoupper(preg_replace('/[^A-Za-z0-9_, ]/', '', (string) ($_POST['ed_selected'] ?? ''))));
    update_post_meta($post_id, '_ed_kind', ($_POST['ed_kind'] ?? '') === 'theme' ? 'theme' : 'country');
    update_post_meta($post_id, '_ed_theme', sanitize_key($_POST['ed_theme'] ?? ''));
    update_post_meta($post_id, '_ed_countries', strtoupper(preg_replace('/[^A-Za-z, ]/', '', (string) ($_POST['ed_countries'] ?? ''))));
    if (isset($_POST['ed_week_text'])) {
        $intro = wp_kses_post(wp_unslash($_POST['ed_week_text']));
        $updates = wp_kses_post(wp_unslash($_POST['ed_week_updates'] ?? ''));
        $d = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) ($_POST['ed_week_text_date'] ?? '')) ? $_POST['ed_week_text_date'] : '';
        $changed = $intro !== (string) get_post_meta($post_id, '_ed_week_text', true) || $updates !== (string) get_post_meta($post_id, '_ed_week_updates', true) || $d !== (string) get_post_meta($post_id, '_ed_week_text_date', true);
        update_post_meta($post_id, '_ed_week_text', $intro);
        update_post_meta($post_id, '_ed_week_updates', $updates);
        update_post_meta($post_id, '_ed_week_text_date', $d);
        $week = function_exists('ed_weekly_monday') ? ed_weekly_monday($d ?: current_time('Y-m-d')) : '';
        if (function_exists('ed_weekly_build') && ($changed || !ed_weekly_entry($post_id, $week))) ed_weekly_build($post_id);       // the week's page, with the data of its date
    }
});

// The country code and the API state in the list of reports.
add_filter('manage_country_report_posts_columns', function ($cols) {
    $out = [];
    foreach ($cols as $k => $v) {
        $out[$k] = $v;
        if ($k === 'title') $out['ed_iso'] = 'Country';
    }
    return $out;
});
add_action('manage_country_report_posts_custom_column', function ($col, $post_id) {
    if ($col === 'ed_iso') echo esc_html(get_post_meta($post_id, '_ed_iso', true));
}, 10, 2);
