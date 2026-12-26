<?php
/**
 * Uninstall handler
 *
 * Runs when someone deletes the plugin. Removes the plugin's settings and
 * caches, and keeps every relationship a person tagged.
 *
 * Kept on purpose:
 * - `rel` and `data-xfn-rel` values in posts, which are the person's content.
 * - `_xfn_relationships` and `_xfn_meta_source`. Someone can add a
 *   relationship to a post's meta without a matching link in the post, so
 *   the meta can be the only copy.
 * - `_outpost_xfn`, which the Outpost plugin writes.
 *
 * @package LinkExtensionForXFN
 */

// Abort if not called by WordPress.
if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

global $wpdb;

$lexfn_site_ids = is_multisite()
	? get_sites(
		[
			'fields' => 'ids',
			'number' => 0,
		]
	)
	: [ get_current_blog_id() ];

foreach ( $lexfn_site_ids as $lexfn_site_id ) {
	if ( is_multisite() ) {
		switch_to_blog( $lexfn_site_id );
	}

	delete_option( 'xfn_link_extension_options' );
	delete_option( 'xfn_feature_flags' );
	delete_option( 'lexfn_daymark_source' );
	delete_option( 'lexfn_enable_ai' );

	delete_transient( 'xfn_rels_all' );

	// The hourly count of AI suggestions has a user ID and an hour in its name.
	$lexfn_counters = $wpdb->get_col( // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$wpdb->prepare(
			"SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE %s",
			$wpdb->esc_like( '_transient_xfn_suggest_rl_' ) . '%'
		)
	);

	foreach ( $lexfn_counters as $lexfn_counter ) {
		delete_transient( substr( $lexfn_counter, strlen( '_transient_' ) ) );
	}

	if ( is_multisite() ) {
		restore_current_blog();
	}
}
