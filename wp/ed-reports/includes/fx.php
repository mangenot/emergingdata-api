<?php
/**
 * The currency report: the forex market of the past weeks, from the daily market data of /api/fx (ED_Api::fx()).
 *   [ed_fx_dollar]                              the dollar block: index, Fed target, yields, VIX as tiles, two daily charts
 *   [ed_fx_table group="all|sourcing|market" sort="m1" order="losers|gainers" limit="40"]   the table of the moves
 *   [ed_fx_chart codes="IDR,COP,ZAR" months="3" index="1"]          one daily chart, one line per currency
 *   [ed_fx_currency code="IDR"]text[/ed_fx_currency]                one currency's block: text, tiles, its chart
 * A move of a currency is the change of its value against the dollar: positive means it strengthened. Its chart shows the
 * rate per dollar on an inverted axis, so that the line falls when the currency weakens; a chart of several currencies
 * rebases their values to 100. The charts are drawn by fx.js
 * from the JSON block #ed-fx-data (daily series), separately from the monthly charts of the country reports.
 */
if (!defined('ABSPATH')) exit;

const ED_FX_COLORS = ['#0f5c6e', '#c4772b', '#5b7fa6', '#8dbb4f', '#a04a9c', '#c43d3d', '#1f8a4c', '#7a6a4f'];

class ED_Fx {
    private static ?array $data = null;
    private static array $charts = [];
    private static array $series = [];
    private static int $n = 0;

    /** The market data of the report being rendered: the frozen copy for Context readers, the live one otherwise. */
    public static function data(): ?array {
        if (self::$data !== null) return self::$data ?: null;
        $d = ED_Render::data();
        self::$data = $d['fx'] ?? (ED_Api::fx() ?: []);
        return self::$data ?: null;
    }

    public static function currency(string $code): ?array { return self::data()['currencies'][strtoupper($code)] ?? null; }
    public static function dollar(string $code): ?array { return self::data()['dollar'][strtoupper($code)] ?? null; }

    /** Register a chart: series [[code => 'FX:IDR' or 'DXY', name, color], ...]. */
    public static function chart(array $spec): string {
        $key = 'FX' . (++self::$n);
        foreach ($spec['series'] as $s) {
            $code = $s['code'];
            if (isset(self::$series[$code])) continue;
            $src = str_starts_with($code, 'FX:') ? self::currency(substr($code, 3)) : self::dollar($code);
            if ($src && !empty($src['series'])) self::$series[$code] = $src['series'];
        }
        self::$charts[$key] = $spec;
        wp_enqueue_script('ed-fx', ED_REPORTS_URL . 'assets/fx.js', [], ED_REPORTS_VERSION, true);
        return '<div class="charts one fx" data-fxcharts="' . $key . '"></div>';
    }

    public static function block(): array { return ['CHARTS' => self::$charts, 'SERIES' => self::$series]; }
    public static function used(): bool { return (bool) self::$charts; }

    /** A move as a cell: sign, colour, arrow. A currency's move is the change of its value against the dollar: a gain is green, a loss red. */
    public static function move($v, string $unit = '%'): string {
        if ($v === null) return '<span class="w">&ndash;</span>';
        $dir = abs($v) < ($unit === '%' ? 0.05 : 0.005) ? 'flat' : ($v > 0 ? 'up' : 'down');
        $txt = $dir === 'flat' ? ED_Calc::fmt(0, $unit === '%' ? 1 : 2) . ($unit === '%' ? '%' : ' pts') : ED_Calc::signed($v, $unit === '%' ? 1 : 2, $unit === '%' ? '%' : ' pts');
        return '<span class="dir ' . $dir . '">' . ED_Calc::ARROW[$dir] . '</span> <span class="num">' . $txt . '</span>';
    }

    /** up, down or flat for a trend label. */
    public static function dir($v): string { return $v === null || abs((float) $v) < 1e-9 ? 'flat' : ((float) $v > 0 ? 'up' : 'down'); }

    public static function fmt_rate($v): string {
        if ($v === null) return '&ndash;';
        $v = (float) $v;
        return ED_Calc::fmt($v, $v >= 1000 ? 0 : ($v >= 100 ? 2 : ($v >= 10 ? 3 : 4)));
    }
}

// ---------------------------------------------------------------- the dollar
add_shortcode('ed_fx_dollar', function ($atts) {
    ed_sc_begin();
    $a = shortcode_atts(['title' => 'The dollar', 'months' => '12'], $atts, 'ed_fx_dollar');
    $D = ED_Fx::data();
    if (!$D || empty($D['dollar'])) return '<p class="small">The market data are not available at the moment.</p>';
    $tiles = [];
    $defs = [
        ['DXY', 'Dollar index', 'ICE formula on the ECB reference rates; %s a month ago', 'pct', 2],
        ['USD_BROAD', 'Dollar, broad index', 'Fed trade-weighted index; %s a month ago', 'pct', 1],
        ['FED', 'Fed funds target', 'upper bound of the range; %s a month ago', 'pts', 2],
        ['US2Y', '2-year Treasury yield', '%s a month ago', 'pts', 2],
        ['US10Y', '10-year Treasury yield', '%s a month ago', 'pts', 2],
        ['VIX', 'VIX', 'implied volatility of US equities; %s a month ago', 'pct', 1],
    ];
    foreach ($defs as [$code, $label, $note, $kind, $dec]) {
        $x = ED_Fx::dollar($code);
        if (!$x) continue;
        $ago = $kind === 'pts' ? ED_Calc::fmt($x['latest'] - ($x['m1'] ?? 0), $dec) . '%' : ED_Calc::fmt($x['m1'] !== null ? $x['latest'] / (1 + $x['m1'] / 100) : null, $dec);
        $tiles[] = ['label' => $label, 'value' => ED_Calc::fmt($x['latest'], $dec) . ($kind === 'pts' ? '%' : ''), 'note' => esc_html(sprintf($note, $ago) . ', ' . ED_Calc::date_label($x['date'])),
                    'trend' => ['dir' => $x['m1'] === null ? 'flat' : ($x['m1'] > 0 ? 'up' : ($x['m1'] < 0 ? 'down' : 'flat')), 'change' => ($kind === 'pts' ? ED_Calc::signed($x['m1'], 2, ' pts') : ED_Calc::signed($x['m1'], 1, '%')) . ' on the month', 'short' => ED_Fx::dir($x['m3'] ?? null), 'long' => ED_Fx::dir($x['y1'] ?? null), 'labels' => ['3 m', '12 m']]];
    }
    $out = '<h3 class="block">' . esc_html($a['title']) . '</h3><div class="figs">' . implode('', array_map([ED_Render::class, 'fig_html'], $tiles)) . '</div>';
    $m = (int) $a['months'];
    if (ED_Fx::dollar('DXY')) $out .= ED_Fx::chart(['title' => 'The dollar index', 'unit' => 'ICE formula on the ECB daily reference rates; a rise is a stronger dollar', 'decimals' => 1, 'months' => $m, 'series' => [['code' => 'DXY', 'name' => 'Dollar index', 'color' => ED_FX_COLORS[0]]]]);
    if (ED_Fx::dollar('US10Y')) $out .= ED_Fx::chart(['title' => 'Treasury yields and the Fed', 'unit' => '% a year', 'decimals' => 2, 'months' => $m, 'series' => [['code' => 'US10Y', 'name' => '10-year', 'color' => ED_FX_COLORS[0]], ['code' => 'US2Y', 'name' => '2-year', 'color' => ED_FX_COLORS[1]], ['code' => 'FED', 'name' => 'Fed funds target', 'color' => ED_FX_COLORS[5], 'step' => true]]]);
    return $out;
});

// ---------------------------------------------------------------- the table of moves
add_shortcode('ed_fx_table', function ($atts) {
    ed_sc_begin();
    $a = shortcode_atts(['group' => 'all', 'sort' => 'm1', 'order' => 'losers', 'limit' => '40', 'title' => '', 'foot' => 'Rates per US dollar; the moves are changes of the currency\'s value against the dollar, a loss in red, a gain in green, over one week, one month, three months, the year to date and twelve months to the latest date. The sourcing tag marks the currencies of the countries covered or to be covered.'], $atts, 'ed_fx_table');
    $D = ED_Fx::data();
    if (!$D || empty($D['currencies'])) return '<p class="small">The market data are not available at the moment.</p>';
    $rows = array_filter($D['currencies'], fn($c) => $a['group'] === 'all' || ($c['group'] ?? '') === $a['group']);
    $key = in_array($a['sort'], ['w1', 'm1', 'm3', 'ytd', 'y1'], true) ? $a['sort'] : 'm1';
    $losers = $a['order'] !== 'gainers';
    uasort($rows, fn($x, $y) => $losers ? (($x[$key] ?? 999) <=> ($y[$key] ?? 999)) : (($y[$key] ?? -999) <=> ($x[$key] ?? -999)));
    $rows = array_slice($rows, 0, max(1, (int) $a['limit']), true);
    $dates = array_unique(array_map(fn($c) => $c['date'] ?? '', $rows));
    $one = count($dates) === 1;
    $out = ($a['title'] !== '' ? '<h3 class="block">' . esc_html($a['title']) . '</h3>' : '')
         . '<div class="scroll"><table class="ed-strip fx"><thead><tr><th>Currency</th><th>Per USD</th><th>1 week</th><th>1 month</th><th>3 months</th><th>Year to date</th><th>12 months</th></tr></thead><tbody>';
    foreach ($rows as $code => $c) {
        $out .= '<tr><td class="c"><b>' . esc_html($code) . '</b> <span class="nm">' . esc_html($c['name']) . '</span>' . (($c['group'] ?? '') === 'sourcing' ? ' <small class="tag">sourcing</small>' : '') . '</td>'
              . '<td><span class="v num">' . ED_Fx::fmt_rate($c['latest']) . '</span>' . ($one ? '' : '<small>' . esc_html(ED_Calc::date_label($c['date'])) . '</small>') . '</td>';
        foreach (['w1', 'm1', 'm3', 'ytd', 'y1'] as $k) $out .= '<td>' . ED_Fx::move($c[$k] ?? null) . '</td>';
        $out .= '</tr>';
    }
    $out .= '</tbody></table></div>';
    $foot = ($one && $dates[0] !== '' ? 'Rates of ' . ED_Calc::date_label(reset($dates)) . '. ' : '') . $a['foot'];
    if ($foot !== '') $out .= '<p class="small">' . esc_html($foot) . '</p>';
    return $out;
});

// ---------------------------------------------------------------- one chart, one line per currency
add_shortcode('ed_fx_chart', function ($atts) {
    ed_sc_begin();
    $a = shortcode_atts(['codes' => '', 'months' => '3', 'index' => '1', 'title' => '', 'unit' => '', 'decimals' => '1'], $atts, 'ed_fx_chart');
    $codes = array_values(array_filter(array_map('trim', explode(',', strtoupper($a['codes'])))));
    $series = [];
    foreach ($codes as $i => $code) {
        $c = ED_Fx::currency($code);
        if ($c) $series[] = ['code' => "FX:$code", 'name' => $c['name'], 'color' => ED_FX_COLORS[$i % count(ED_FX_COLORS)]];
    }
    if (!$series) return '';
    $index = $a['index'] === '1';
    return ED_Fx::chart(['title' => $a['title'] ?: ($index ? 'Value against the dollar, rebased' : 'Rates per dollar'), 'unit' => $a['unit'] ?: ($index ? 'value against the US dollar, index = 100 at the start of the window; a rise is a stronger currency' : 'local currency per US dollar, axis inverted: a fall is a weaker currency'), 'decimals' => (int) $a['decimals'], 'months' => (int) $a['months'], 'index' => $index, 'value' => $index, 'invert' => !$index, 'series' => $series]);
});

// ---------------------------------------------------------------- one currency
add_shortcode('ed_fx_currency', function ($atts, $content = '') {
    ed_sc_begin();
    $a = shortcode_atts(['code' => '', 'months' => '12', 'title' => ''], $atts, 'ed_fx_currency');
    $code = strtoupper($a['code']);
    $c = ED_Fx::currency($code);
    if (!$c) return '';
    $out = '<section class="fx-currency" id="fx-' . esc_attr(strtolower($code)) . '"><h3 class="block country"><i style="background:' . ED_FX_COLORS[0] . '"></i>' . esc_html($a['title'] ?: $c['name']) . ' <span class="code">' . esc_html($code) . '</span></h3>';
    $text = trim((string) $content);
    if ($text !== '') $out .= ED_Render::paras($text);
    $tiles = [
        ['label' => 'Rate per dollar', 'value' => ED_Fx::fmt_rate($c['latest']), 'note' => esc_html(ED_Calc::date_label($c['date']) . '; range of the year ' . ED_Fx::fmt_rate($c['low']) . ' to ' . ED_Fx::fmt_rate($c['high']))],
        ['label' => 'One week', 'value' => ED_Fx::move($c['w1'] ?? null), 'note' => $c['w1'] === null ? '' : (abs($c['w1']) < 0.05 ? 'unchanged' : ($c['w1'] > 0 ? 'stronger' : 'weaker')) . ' against the dollar'],
        ['label' => 'One month', 'value' => ED_Fx::move($c['m1'] ?? null), 'note' => $c['m1'] === null ? '' : (abs($c['m1']) < 0.05 ? 'unchanged' : ($c['m1'] > 0 ? 'stronger' : 'weaker')) . ' against the dollar'],
        ['label' => 'Year to date', 'value' => ED_Fx::move($c['ytd'] ?? null), 'note' => esc_html('twelve months: ' . ($c['y1'] === null ? '–' : ED_Calc::signed($c['y1'], 1, '%')))],
    ];
    $out .= '<div class="figs">' . implode('', array_map([ED_Render::class, 'fig_html'], $tiles)) . '</div>';
    $short = strtolower(preg_replace('/^\S+\s/', '', $c['name']));
    $out .= ED_Fx::chart(['title' => $c['name'] . ' against the dollar', 'unit' => 'daily, ' . esc_html($code) . ' per USD on an inverted axis: a fall is a weaker ' . esc_html($short) . ', a rise a stronger one', 'decimals' => $c['latest'] >= 1000 ? 0 : 2, 'months' => (int) $a['months'], 'invert' => true, 'series' => [['code' => "FX:$code", 'name' => $c['name'], 'color' => ED_FX_COLORS[0]]]]);
    return $out . '</section>';
});

// the JSON block for fx.js, after the report's own block
add_action('wp_footer', function () {
    if (!is_singular('country_report') || !ED_Fx::used()) return;
    if (!ed_reports_can_view(get_the_ID())) return;
    $json = wp_json_encode(ED_Fx::block(), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    echo '<script type="application/json" id="ed-fx-data">' . str_replace('</', '<\/', $json) . '</script>' . "\n";
}, 6);
