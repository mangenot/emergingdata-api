<?php
/**
 * Thematic reports: one theme (the currencies, the wages, the tariffs) across the countries covered, in the same
 * post type as the country reports, marked by the field "Kind" = theme. The data of every country of the report are
 * loaded together (series keyed ISO.CODE), and three shortcodes draw on them:
 *   [ed_theme_table]                          the cross-country table of the currency figures
 *   [ed_theme_chart code="FX_REAL" index="1"] one chart, one line per country (index="1" rebases every line to 100 at
 *                                             the start of the window; months="36" sets the window)
 *   [ed_theme_country iso="BGD"]text[/...]    the block of one country: its text, its currency tiles, its two charts
 * A thematic report has the report view only, and its frozen edition holds the data of all its countries.
 */
if (!defined('ABSPATH')) exit;

const ED_THEME_HEX = ['HND' => '#0f5c6e', 'BGD' => '#c4772b', 'KEN' => '#5b7fa6', 'KHM' => '#8dbb4f', 'PAK' => '#a04a9c', 'IDN' => '#b5413a', 'VNM' => '#2e8b8b', 'LKA' => '#8a6d2f', 'SLV' => '#5a4e8c', 'NIC' => '#6f7f3a'];

/** A country's colour as a hex value, for the SVG lines. */
function ed_theme_hex(string $iso): string {
    static $extra = ['#0f5c6e', '#c4772b', '#5b7fa6', '#8dbb4f', '#a04a9c', '#b5413a', '#2e8b8b', '#8a6d2f', '#5a4e8c', '#6f7f3a'];
    if (isset(ED_THEME_HEX[$iso])) return ED_THEME_HEX[$iso];
    $i = array_search($iso, ed_home_countries(), true);
    return $extra[($i === false ? crc32($iso) : $i) % 10];
}

function ed_theme_is(int $post_id): bool {
    return get_post_meta($post_id, '_ed_kind', true) === 'theme';
}

/** The countries of a thematic report, in order. */
function ed_theme_countries(int $post_id): array {
    $list = preg_split('/[\s,]+/', strtoupper((string) get_post_meta($post_id, '_ed_countries', true)), -1, PREG_SPLIT_NO_EMPTY);
    return $list ?: ed_home_countries();
}

/** The merged data of a thematic report from a map iso => page data. */
function ed_theme_merge(array $map, int $post_id, ?array $fx = null): array {
    $series = []; $indicators = []; $countries = []; $generated = ''; $bench = [];
    foreach ($map as $iso => $d) {
        if (!$d) continue;
        $countries[$iso] = $d;
        foreach ($d['series'] ?? [] as $code => $s) $series["$iso.$code"] = $s;
        if (!empty($d['fx_real'])) $series["$iso.FX_REAL"] = $d['fx_real'];
        foreach ($d['indicators'] ?? [] as $code => $m) $indicators[$code] = $m;
        if (($d['generated'] ?? '') > $generated) $generated = $d['generated'];
        if (!$bench && !empty($d['bench'])) $bench = $d['bench'];
    }
    if ($fx && !empty($fx['latest'])) $generated = $fx['latest'];     // the currency report is dated by its market data
    return ['kind' => 'theme', 'name' => get_the_title($post_id), 'generated' => $generated, 'countries' => $countries, 'series' => $series,
            'indicators' => $indicators, 'bench' => $bench, 'scores' => null, 'facts' => [], 'currency' => '', 'fx_regime' => '', 'fx' => $fx];
}

/** The live data of a thematic report: every country's page data, and the market data for the currency theme. */
function ed_theme_data(int $post_id): array {
    $map = [];
    foreach (ed_theme_countries($post_id) as $iso) $map[$iso] = ED_Api::page_data($iso);
    return ed_theme_merge($map, $post_id, ed_theme_uses_fx($post_id) ? ED_Api::fx() : null);
}

/** Whether a thematic report draws on the daily market data (the currency theme). */
function ed_theme_uses_fx(int $post_id): bool {
    return in_array(get_post_meta($post_id, '_ed_theme', true), ['currencies', 'currency', 'forex', 'fx'], true);
}

/** A country's data inside a thematic report. */
function ed_theme_country_data(string $iso): ?array {
    $d = ED_Render::data();
    return $d['countries'][$iso] ?? null;
}

function ed_theme_country_name(string $iso): string {
    $d = ed_theme_country_data($iso);
    return $d['name'] ?? $iso;
}

// ---------------------------------------------------------------- the cross-country table
add_shortcode('ed_theme_table', function ($atts) {
    ed_sc_begin();
    $a = shortcode_atts(['title' => 'The currencies this month', 'foot' => 'Real move: the twelve-month change of the exchange rate corrected for the inflation differential with the United States (US inflation taken at 3% a year); positive means local costs became dearer in dollars. Reserves in months of imports from the benchmark of the month.'], $atts, 'ed_theme_table');
    $d = ED_Render::data();
    if (empty($d['countries'])) return '';
    $bench = [];
    foreach ($d['bench'] ?? [] as $b) $bench[$b['iso']] = $b;
    $rows = '';
    foreach ($d['countries'] as $iso => $c) {
        $f = $c['currency_figures'] ?? []; $b = $bench[$iso] ?? [];
        $dollar = (bool) preg_match('/dollari/i', (string) ($c['fx_regime'] ?? ''));
        $S = $c['series'] ?? [];
        [$pol, $polm] = ed_reports_last_actual($S, 'FIN_POLICY', current_time('Y-m'));
        [$cpi, $cpim] = ed_reports_last_actual($S, 'INF_CPI', current_time('Y-m'));
        [$res, $resm] = ed_reports_last_actual($S, 'EXT_RES', current_time('Y-m'));
        if (!$dollar && isset($f['dep12'])) {
            $dir = ED_Calc::direction($f['dep12'], false, 0.5);
            $nom = '<span class="dir ' . $dir . '">' . ED_Calc::ARROW[$dir] . '</span> ' . ED_Calc::signed($f['dep12'], 1, '%') . '<small>' . ($f['dep12'] >= 0 ? 'weaker' : 'stronger') . '</small>';
        } else $nom = '&ndash;';
        $real = !$dollar && isset($f['real_move']) ? '<span class="v">' . ED_Calc::signed($f['real_move'], 1, '%') . '</span><small>' . ($f['real_move'] >= 0 ? 'dearer in dollars' : 'cheaper in dollars') . '</small>' : '&ndash;';
        $wage = $f['wage'] ?? null;
        $rows .= '<tr><td class="c"><i style="background:' . ed_home_color($iso) . '"></i><a href="' . esc_url(ed_home_report_url($iso)) . '">' . esc_html($c['name']) . '</a><small>' . esc_html($dollar ? 'dollarised' : (($c['fx_regime'] ?? '') ?: '')) . '</small></td>'
              . '<td><span class="v num">' . ($dollar ? 'USD' : ED_Calc::fmt($f['now'] ?? null, 2)) . '</span><small>' . esc_html($dollar ? '' : (($f['code'] ?? $c['currency']) . ', ' . ED_Calc::month_label($f['when'] ?? null))) . '</small></td>'
              . '<td>' . $nom . '</td><td>' . $real . '</td>'
              . '<td><span class="v num">' . ($cpi !== null ? ED_Calc::fmt($cpi, 1) . '%' : '&ndash;') . '</span><small>' . esc_html($cpi !== null ? ED_Calc::month_label($cpim) : '') . '</small></td>'
              . '<td><span class="v num">' . ($pol !== null ? ED_Calc::fmt($pol, 2) . '%' : '&ndash;') . '</span><small>' . esc_html($pol !== null ? ED_Calc::month_label($polm) : ($dollar ? 'no policy rate' : '')) . '</small></td>'
              . '<td><span class="v num">' . ($res !== null ? 'USD ' . ED_Calc::fmt($res / 1000, 1) . ' bn' : '&ndash;') . '</span><small>' . esc_html(isset($b['moi']) ? ED_Calc::fmt($b['moi'], 1) . ' months of imports' : ($res !== null ? ED_Calc::month_label($resm) : '')) . '</small></td>'
              . '<td><span class="v num">' . ($wage && isset($wage['now']) ? ED_Calc::fmt($wage['now'], 0) : '&ndash;') . '</span><small>' . ($wage && isset($wage['chg']) ? ED_Calc::signed($wage['chg'], 1, '%') . ' on a year earlier' : '') . '</small></td></tr>';
    }
    $out = '<h3 class="block">' . esc_html($a['title']) . '</h3><div class="scroll"><table class="ed-strip theme"><thead><tr><th>Country</th><th>Currency<br>per USD</th><th>12 months<br>nominal</th><th>12 months<br>real</th><th>Inflation</th><th>Policy<br>rate</th><th>Reserves</th><th>Garment wage<br>USD a month</th></tr></thead><tbody>' . $rows . '</tbody></table></div>';
    if ($a['foot'] !== '') $out .= '<p class="small">' . esc_html($a['foot']) . '</p>';
    return $out;
});

// ---------------------------------------------------------------- one chart, one line per country
add_shortcode('ed_theme_chart', function ($atts) {
    ed_sc_begin();
    static $n = 0;
    $a = shortcode_atts(['code' => 'FX_REAL', 'title' => '', 'unit' => '', 'decimals' => '0', 'tick' => '', 'index' => '0', 'months' => '36', 'zero' => '0', 'step' => '0', 'scale' => ''], $atts, 'ed_theme_chart');
    $d = ED_Render::data();
    if (empty($d['countries'])) return '';
    $code = strtoupper($a['code']);
    $series = [];
    foreach ($d['countries'] as $iso => $c) {
        if (empty($d['series']["$iso.$code"])) continue;
        $s = ['name' => $c['name'], 'code' => "$iso.$code", 'color' => ed_theme_hex($iso)];
        if ($a['scale'] !== '') $s['scale'] = (float) $a['scale'];
        $series[] = $s;
    }
    if (!$series) return '';
    $meta = $d['indicators'][$code] ?? [];
    $spec = ['title' => $a['title'] ?: ($meta['name'] ?? $code), 'unit' => $a['unit'] ?: ($meta['unit'] ?? ''), 'decimals' => (int) $a['decimals'], 'series' => $series, 'months' => (int) $a['months'], 'wide' => true];
    if ($a['tick'] !== '') $spec['tickDecimals'] = (int) $a['tick'];
    if ($a['index'] === '1') $spec['index'] = true;
    if ($a['zero'] === '1') $spec['zero'] = true;
    if ($a['step'] === '1') $spec['step'] = true;
    $key = 'THEME_' . (++$n);
    ED_Render::add_chart($key, $spec);
    return '<div class="charts one" data-charts="' . $key . '"></div>';
});

// ---------------------------------------------------------------- one country
add_shortcode('ed_theme_country', function ($atts, $content = '') {
    ed_sc_begin();
    $a = shortcode_atts(['iso' => '', 'rate' => '', 'rate_note' => '', 'charts' => '1'], $atts, 'ed_theme_country');
    $iso = strtoupper($a['iso']);
    $c = ed_theme_country_data($iso);
    if (!$c) return '';
    $F = $c['currency_figures'] ?? null;
    $code = $c['currency'] ?: 'local currency';
    $out = '<section class="theme-country" id="c-' . esc_attr(strtolower($iso)) . '"><h3 class="block country"><i style="background:' . ed_home_color($iso) . '"></i>' . esc_html($c['name']) . ' <a class="more" href="' . esc_url(ed_home_report_url($iso)) . '">the report</a></h3>';
    $text = trim((string) $content);
    if ($text !== '') $out .= ED_Render::paras($text);
    if ($F && !preg_match('/dollari/i', (string) ($c['fx_regime'] ?? ''))) {
        $figs = ED_Calc::currency_tiles($F, $a['rate'], $a['rate_note']);
        foreach ($figs as &$f) if (!empty($f['code'])) $f['code'] = "$iso." . $f['code'];
        unset($f);
        $out .= '<div class="figs">' . implode('', array_map([ED_Render::class, 'fig_html'], $figs)) . '</div>';
        if ($a['charts'] === '1') {
            ED_Render::add_chart("$iso.FX_USD", ['title' => 'Exchange rate', 'unit' => $code . ' per USD, monthly average', 'decimals' => 2, 'tickDecimals' => 1, 'series' => [['name' => 'Rate', 'code' => "$iso.FX_USD", 'color' => ed_theme_hex($iso)]]]);
            ED_Render::add_chart("$iso.FX_REAL", ['title' => 'Real exchange rate', 'unit' => 'index Jan 2020 = 100; a rise means cheaper in dollars', 'decimals' => 0, 'series' => [['name' => 'Real rate', 'code' => "$iso.FX_REAL", 'color' => ed_theme_hex($iso)]]]);
            $out .= '<div class="charts" data-charts="' . $iso . '.FX_USD,' . $iso . '.FX_REAL"></div>';
        }
    } elseif ($F) {
        $w = $F['wage'] ?? null;
        $figs = [['label' => 'Currency', 'value' => 'USD', 'note' => esc_html(($c['fx_regime'] ?? 'dollarised') ?: 'dollarised')]];
        if (isset($F['cpi'])) $figs[] = ['label' => 'Inflation', 'value' => ED_Calc::fmt($F['cpi'], 1) . '%', 'note' => 'consumer prices, year on year', 'code' => "$iso.INF_CPI"];
        if ($w && !empty($w['now'])) $figs[] = ['label' => 'Minimum wage in dollars', 'value' => 'USD ' . ED_Calc::fmt($w['now'], 0), 'unit' => 'a month', 'note' => esc_html($w['label'] ?? 'minimum wage')];
        $out .= '<div class="figs">' . implode('', array_map([ED_Render::class, 'fig_html'], $figs)) . '</div>';
        if ($a['charts'] === '1' && !empty(ED_Render::data()['series']["$iso.INF_CPI"])) {
            ED_Render::add_chart("$iso.INF_CPI", ['title' => 'Inflation', 'unit' => 'consumer prices, % year on year', 'decimals' => 1, 'series' => [['name' => 'Inflation', 'code' => "$iso.INF_CPI", 'color' => ed_theme_hex($iso)]]]);
            $out .= '<div class="charts" data-charts="' . $iso . '.INF_CPI"></div>';
        }
    }
    return $out . '</section>';
});

// ---------------------------------------------------------------- the thematic reports in lists
/** The latest thematic reports: published ones for readers, drafts as well for editors. */
function ed_theme_latest(): array {
    $posts = get_posts([
        'post_type' => 'country_report', 'posts_per_page' => 20, 'orderby' => 'date', 'order' => 'DESC',
        'post_status' => current_user_can('edit_posts') ? ['publish', 'draft', 'pending', 'future'] : 'publish',
        'meta_query' => [['key' => '_ed_kind', 'value' => 'theme']],
    ]);
    $by = [];
    foreach ($posts as $p) {
        $theme = (string) get_post_meta($p->ID, '_ed_theme', true) ?: 'T' . $p->ID;
        if (!isset($by[$theme])) $by[$theme] = $p;
    }
    return array_values($by);
}

function ed_theme_index(array $a = []): string {
    $posts = ed_theme_latest();
    $head = !empty($a['title']) ? ed_home_block_head($a['title'], esc_html($a['aside'] ?? '')) : '';
    if (!$posts) return '';
    $out = '<div class="ed-cards">';
    foreach ($posts as $p) {
        $sub = get_post_meta($p->ID, '_ed_subtitle', true);
        $edition = get_post_meta($p->ID, '_ed_edition', true) ?: get_the_date('F Y', $p) . ' edition';
        $r = ED_Parse::report($p->post_content);
        $date = trim((string) ($r['overview']['date'] ?? ''));
        $draft = $p->post_status !== 'publish' ? ' <span class="ed-draft">' . esc_html($p->post_status) . '</span>' : '';
        $out .= '<article class="ed-card theme" style="--cc:var(--accent)"><h3><a href="' . esc_url(get_permalink($p)) . '">' . esc_html(get_the_title($p)) . '</a></h3>'
              . ($sub ? '<p class="sub">' . esc_html($sub) . '</p>' : '')
              . '<p class="ed">' . esc_html($edition) . ($date !== '' ? ' &middot; ' . esc_html($date) : '') . $draft . '</p>'
              . '<p class="text">' . esc_html(ed_site_excerpt($p)) . '</p>'
              . '<p class="links"><a href="' . esc_url(get_permalink($p)) . '">Read the report</a></p></article>';
    }
    return $head . $out . '</div>';
}
add_shortcode('ed_themes_index', fn($atts) => ($html = ed_theme_index(shortcode_atts(['title' => 'Thematic reports', 'aside' => ''], $atts, 'ed_themes_index'))) ? '<section class="ed-block ed-themes-block">' . $html . '</section>' : '');
