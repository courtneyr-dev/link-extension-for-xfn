<?php
/**
 * PHPUnit bootstrap for the Daymark source suite.
 *
 * Loads Daymark before this plugin, in WordPress's alphabetical plugin
 * order, from the checkout named by XFN_TESTS_DAYMARK_FILE. A missing
 * checkout stops the run instead of skipping it.
 *
 * Every outbound HTTP request is answered in process with an error and
 * recorded in $GLOBALS['xfn_daymark_outbound'], so no request leaves the
 * test process and a test can assert that none was attempted.
 *
 * @package LinkExtensionForXFN
 */

$_xfn_daymark_file = getenv( 'XFN_TESTS_DAYMARK_FILE' );

if ( ! $_xfn_daymark_file || ! file_exists( $_xfn_daymark_file ) ) {
	// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	echo "XFN_TESTS_DAYMARK_FILE must point to a Daymark checkout's daymark.php.\n";
	exit( 1 );
}

require_once dirname( __DIR__, 2 ) . '/vendor/autoload.php';

$_tests_dir = getenv( 'WP_TESTS_DIR' );
if ( ! $_tests_dir ) {
	$_tests_dir = rtrim( sys_get_temp_dir(), '/\\' ) . '/wordpress-tests-lib';
}

if ( file_exists( dirname( __DIR__, 2 ) . '/vendor/yoast/phpunit-polyfills/phpunitpolyfills-autoload.php' ) ) {
	define( 'WP_TESTS_PHPUNIT_POLYFILLS_PATH', dirname( __DIR__, 2 ) . '/vendor/yoast/phpunit-polyfills/' );
}

if ( ! file_exists( $_tests_dir . '/includes/functions.php' ) ) {
	// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	echo "Could not find $_tests_dir/includes/functions.php. Please run bin/install-wp-tests.sh first.\n";
	exit( 1 );
}

require_once $_tests_dir . '/includes/functions.php';

$GLOBALS['xfn_daymark_outbound'] = [];

tests_add_filter(
	'pre_http_request',
	static function ( $preempt, $args, $url ) {
		$GLOBALS['xfn_daymark_outbound'][] = (string) $url;
		return new WP_Error( 'xfn_test_http_blocked', 'Outbound HTTP is blocked in the Daymark suite.' );
	},
	1,
	3
);

tests_add_filter(
	'muplugins_loaded',
	static function () use ( $_xfn_daymark_file ) {
		require $_xfn_daymark_file;
		require dirname( __DIR__, 2 ) . '/link-extension-for-xfn.php';
	}
);

require $_tests_dir . '/includes/bootstrap.php';
