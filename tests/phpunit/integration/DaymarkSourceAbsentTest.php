<?php
/**
 * TASK-XFN-BLOGROLL without Daymark: the stored Daymark source choice is
 * sanitized, survives a settings save that lacks the Daymark section, and
 * changes nothing on the page while Daymark is not loaded.
 *
 * @package LinkExtensionForXFN
 */

namespace LinkExtensionForXFN\Tests\Integration;

use WP_UnitTestCase;
use XFN_Content_Scanner;

/**
 * Daymark source option with Daymark absent.
 */
class DaymarkSourceAbsentTest extends WP_UnitTestCase {

	private const OPTION = 'lexfn_daymark_source';

	public function set_up(): void {
		parent::set_up();
		delete_option( self::OPTION );
		self::factory()->post->create(
			[
				'post_status'  => 'publish',
				'post_content' => '<p><a href="https://friend.example/" rel="friend">Friend</a> <a href="https://me.example/" rel="me">Me</a></p>',
			]
		);
		XFN_Content_Scanner::invalidate_cache();
	}

	public function test_daymark_is_not_loaded_in_this_suite(): void {
		$this->assertFalse( class_exists( 'Daymark_Plugin' ) );
	}

	public function test_saved_choice_is_sanitized(): void {
		update_option(
			self::OPTION,
			[
				'present'       => '1',
				'enabled'       => '1',
				'subscriptions' => [ '3', 'x', '-2', '3', '0', '12' ],
				'identities'    => [ '7', '7', 'admin' ],
				'extra'         => '<script>',
			]
		);

		$this->assertSame(
			[
				'enabled'       => true,
				'subscriptions' => [ 3, 12 ],
				'identities'    => [ 7 ],
				'identity_urls' => [],
			],
			get_option( self::OPTION )
		);
	}

	public function test_unchecking_everything_clears_the_choice(): void {
		update_option( self::OPTION, [ 'present' => '1', 'enabled' => '1', 'subscriptions' => [ '3' ], 'identities' => [ '7' ] ] );
		update_option( self::OPTION, [ 'present' => '1' ] );

		$this->assertSame(
			[
				'enabled'       => false,
				'subscriptions' => [],
				'identities'    => [],
				'identity_urls' => [],
			],
			get_option( self::OPTION )
		);
	}

	public function test_settings_save_without_the_daymark_section_keeps_the_stored_choice(): void {
		update_option( self::OPTION, [ 'present' => '1', 'enabled' => '1', 'subscriptions' => [ '3' ], 'identities' => [ '7' ] ] );
		// options.php posts null for an option whose fields were not on the form.
		update_option( self::OPTION, null );

		$this->assertSame(
			[
				'enabled'       => true,
				'subscriptions' => [ 3 ],
				'identities'    => [ 7 ],
				'identity_urls' => [],
			],
			get_option( self::OPTION )
		);
	}

	/**
	 * Render the block with xfn-tooltip-N IDs renumbered by first appearance,
	 * since the IDs count up across renders.
	 */
	private function render_blogroll(): string {
		$map = [];
		return (string) preg_replace_callback(
			'/xfn-tooltip-(\d+)/',
			static function ( array $m ) use ( &$map ): string {
				$map[ $m[1] ] ??= count( $map ) + 1;
				return 'xfn-tooltip-' . $map[ $m[1] ];
			},
			do_blocks( '<!-- wp:xfn/blogroll /-->' )
		);
	}

	public function test_a_stored_choice_changes_nothing_while_daymark_is_absent(): void {
		$curated = $this->render_blogroll();
		$this->assertStringContainsString( 'https://friend.example/', $curated, 'the curated blogroll rendered' );

		update_option( self::OPTION, [ 'present' => '1', 'enabled' => '1', 'subscriptions' => [ '1', '2' ], 'identities' => [ '1' ] ] );

		$this->assertSame( $curated, $this->render_blogroll() );
	}

	public function test_settings_screen_has_no_daymark_section_while_daymark_is_absent(): void {
		require_once ABSPATH . 'wp-admin/includes/plugin.php';
		require_once ABSPATH . 'wp-admin/includes/template.php';
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'administrator' ] ) );
		\XFN_Link_Extension::get_instance()->register_settings();

		ob_start();
		do_settings_sections( 'xfn-link-extension' );
		$html = (string) ob_get_clean();

		$this->assertStringContainsString( 'Interface options', $html, 'the settings sections rendered' );
		$this->assertStringNotContainsString( 'Daymark', $html );
	}
}
