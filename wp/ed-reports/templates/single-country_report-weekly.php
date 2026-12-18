<?php
/**
 * The weekly update of a country report: the theme's header and footer around the page. Copy this file into the
 * theme to change the frame; the pieces inside come from the plugin.
 */
if (!defined('ABSPATH')) exit;
get_header();
while (have_posts()) : the_post();
    $post = get_post();
    $week = (string) get_query_var('ed_week');
    ?>
    <div class="ed-report ed-weekly">
      <div class="page">
        <?php
        if (!ed_reports_can_view($post->ID)) { echo '<header class="mast"><div class="brand"><span class="wordmark">EmergingData</span><span>Weekly update</span></div></header><section class="title"><h1>' . esc_html(get_the_title($post)) . '</h1></section><div class="ed-body">'; the_content(); echo '</div>'; }
        elseif (!ed_weekly_allowed($post->ID)) echo ed_weekly_locked($post);
        else echo ed_weekly_page($post, ed_weekly_entry($post->ID, preg_match('/^\d{4}-\d{2}-\d{2}$/', $week) ? $week : ''));
        ?>
      </div>
    </div>
    <?php
endwhile;
get_footer();
