<?php
namespace LinkExtensionForXFN\Tests\Integration;

use WP_UnitTestCase;
use XFN_Content_Scanner;
use XFN_Daymark_Source;
use XFN_Meta_Mirror;

/**
 * Deleting the plugin removes its settings and caches, and keeps every
 * relationship a person tagged.
 */
class UninstallTest extends WP_UnitTestCase {

	private const CONTENT = '<!-- wp:paragraph --><p><a href="https://example.com/sam" rel="friend met">Sam</a></p><!-- /wp:paragraph -->';

	/**
	 * Run uninstall.php the way WordPress does.
	 */
	private function uninstall(): void {
		if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
			define( 'WP_UNINSTALL_PLUGIN', 'link-extension-for-xfn/link-extension-for-xfn.php' );
		}

		$file = dirname( __DIR__, 3 ) . '/uninstall.php';
		$this->assertFileExists( $file );

		include $file;
		wp_cache_flush();
	}

	/**
	 * Save every option and transient the plugin uses on the current site.
	 */
	private function store_settings_and_caches(): void {
		update_option( 'xfn_link_extension_options', array( 'enable_inspector_controls' => true ) );
		update_option( 'xfn_feature_flags', array( 'meta_mirror' => true ) );
		update_option( 'lexfn_enable_ai', '1' );
		update_option(
			XFN_Daymark_Source::OPTION,
			array(
				'enabled'       => true,
				'subscriptions' => array( 7 ),
				'identities'    => array(),
				'identity_urls' => array(),
			)
		);

		XFN_Content_Scanner::scan_all_posts_for_xfn();

		$hour = (int) floor( time() / HOUR_IN_SECONDS );
		set_transient( 'xfn_suggest_rl_1_' . $hour, 3, HOUR_IN_SECONDS );
		set_transient( 'xfn_suggest_rl_42_' . $hour, 20, HOUR_IN_SECONDS );
	}

	/**
	 * Names of the plugin's rows in the options table, read from the database.
	 *
	 * @return string[]
	 */
	private function stored_options(): array {
		global $wpdb;

		return $wpdb->get_col( "SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE '%xfn%' ORDER BY option_name" );
	}

	public function test_uninstall_removes_every_option_and_transient(): void {
		self::factory()->post->create( array( 'post_content' => self::CONTENT ) );
		$this->store_settings_and_caches();

		$before = $this->stored_options();
		$this->assertContains( '_transient_xfn_rels_all', $before );
		$this->assertContains( 'lexfn_daymark_source', $before );
		$this->assertCount( 10, $before, 'Four options, and three transients with a timeout row each.' );

		$this->uninstall();

		$this->assertSame( array(), $this->stored_options() );
	}

	public function test_uninstall_keeps_the_relationships_people_tagged(): void {
		$post_id = self::factory()->post->create( array( 'post_content' => self::CONTENT ) );
		update_post_meta( $post_id, '_outpost_xfn', array( 'https://example.com/ana' => array( 'colleague' ) ) );

		// No link in the post has this URL, so the meta is the only copy.
		XFN_Meta_Mirror::add_relationship( $post_id, 'https://example.com/lee', array( 'co-worker' ) );

		$content = get_post( $post_id )->post_content;
		$meta    = get_post_meta( $post_id );
		$this->assertArrayHasKey( '_xfn_relationships', $meta );
		$this->assertArrayHasKey( '_xfn_meta_source', $meta );

		$this->store_settings_and_caches();
		$this->uninstall();

		$this->assertStringContainsString( 'rel="friend met"', $content );
		$this->assertSame( $content, get_post( $post_id )->post_content );
		$this->assertSame( $meta, get_post_meta( $post_id ) );
	}

	public function test_uninstall_keeps_what_other_plugins_store(): void {
		update_option( 'blogname', 'My site' );
		update_option( 'outpost_settings', array( 'syndicate' => true ) );
		set_transient( 'outpost_cache', 'kept', HOUR_IN_SECONDS );

		$this->store_settings_and_caches();
		$this->uninstall();

		$this->assertSame( 'My site', get_option( 'blogname' ) );
		$this->assertSame( array( 'syndicate' => true ), get_option( 'outpost_settings' ) );
		$this->assertSame( 'kept', get_transient( 'outpost_cache' ) );
	}

	public function test_uninstall_cleans_every_site_in_a_network(): void {
		if ( ! is_multisite() ) {
			$this->markTestSkipped( 'Needs a network. Run PHPUnit with WP_MULTISITE=1.' );
		}

		$start = get_current_blog_id();
		$other = self::factory()->blog->create();

		$this->store_settings_and_caches();
		switch_to_blog( $other );
		$this->store_settings_and_caches();
		restore_current_blog();

		$this->uninstall();

		$this->assertSame( $start, get_current_blog_id(), 'Uninstall left WordPress on another site.' );
		$this->assertSame( array(), $this->stored_options() );

		switch_to_blog( $other );
		$left = $this->stored_options();
		restore_current_blog();
		$this->assertSame( array(), $left );
	}
}
