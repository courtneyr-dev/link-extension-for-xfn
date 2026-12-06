<?php
/**
 * TASK-XFN-BLOGROLL: the XFN Blogroll block publishes only the Daymark
 * subscriptions and identity links the site owner selects, against real
 * Daymark 0.23.0.
 *
 * Every request goes through the bootstrap's pre_http_request recorder,
 * so nothing leaves the test process.
 *
 * @package LinkExtensionForXFN
 */

namespace LinkExtensionForXFN\Tests\IntegrationDaymark;

use Daymark_Blogroll;
use Daymark_Microformats;
use Daymark_Plugin;
use Daymark_Subscription_OPML;
use Daymark_Subscriptions;
use WP_HTML_Tag_Processor;
use WP_UnitTestCase;
use XFN_Content_Scanner;
use XFN_Link_Extension;
use XFN_Meta_Mirror;

/**
 * Curated XFN entries, selected Daymark sources and private subscriptions
 * across the XFN block, Daymark's block, Daymark's OPML and wp_head.
 */
class DaymarkBlogrollSourceTest extends WP_UnitTestCase {

	private const OPTION = 'lexfn_daymark_source';

	/** @var array<string, int> Subscription IDs by fixture key. */
	private array $subs = [];

	/** @var array<string, int> User IDs by fixture key. */
	private array $users = [];

	private int $curated_post = 0;

	public function set_up(): void {
		parent::set_up();

		global $wpdb;
		$table = Daymark_Subscriptions::table_name();
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching
		$this->assertSame( $table, $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $table ) ), 'Daymark subscriptions table exists' );

		delete_option( self::OPTION );
		remove_all_filters( 'daymark_blogroll_public' );
		update_option( 'daymark_blogroll_public', false );

		$store = Daymark_Plugin::instance()->subscriptions;
		$rows  = [
			'alpha'   => [ 'https://alpha.example/', 'https://alpha.example/feed/', 'Alpha Weblog', 'active' ],
			'bravo'   => [ 'https://bravo.example/', 'https://bravo.example/feed/?token=bravo-secret', 'Bravo Private Person', 'active' ],
			'charlie' => [ 'https://charlie.example/', 'https://charlie.example/feed/', 'Charlie Broken', 'error' ],
			'delta'   => [ 'https://reader:hunter2@delta.example/', 'https://delta.example/feed/', 'Delta Login', 'active' ],
			'echo'    => [ 'https://echo.example/?token=echo-secret', 'https://echo.example/feed/', 'Echo Token', 'active' ],
		];
		foreach ( $rows as $key => [ $site, $feed, $title, $status ] ) {
			$id = $store->create(
				[
					'site_url'   => $site,
					'feed_url'   => $feed,
					'site_title' => $title,
					'status'     => $status,
				]
			);
			$this->assertIsInt( $id, "fixture subscription $key saved" );
			$this->subs[ $key ] = $id;
		}

		$this->users['owner']   = self::factory()->user->create( [ 'role' => 'administrator' ] );
		$this->users['private'] = self::factory()->user->create( [ 'role' => 'author' ] );
		$this->users['dupe']    = self::factory()->user->create( [ 'role' => 'author' ] );
		update_user_meta( $this->users['owner'], Daymark_Microformats::REL_ME_META_KEY, 'https://social.example/@owner' );
		update_user_meta( $this->users['private'], Daymark_Microformats::REL_ME_META_KEY, 'https://social.example/@private-person' );
		update_user_meta( $this->users['dupe'], Daymark_Microformats::REL_ME_META_KEY, 'https://mastodon.example/@owner' );

		$this->curated_post = self::factory()->post->create(
			[
				'post_status'  => 'publish',
				'post_content' => '<!-- wp:paragraph --><p><a href="https://mastodon.example/@owner" rel="me">Me</a> and <a href="https://alpha.example/" rel="friend met">Alpha</a></p><!-- /wp:paragraph -->',
			]
		);
		XFN_Content_Scanner::invalidate_cache();

		// Count only requests made by the test body, not fixture creation.
		$GLOBALS['xfn_daymark_outbound'] = [];
	}

	/**
	 * Render a block and return every anchor as [href, rel|null], in order.
	 *
	 * @param string $markup Block markup.
	 * @return array{0: string, 1: array<int, array{0: string, 1: ?string}>}
	 */
	private function render( string $markup ): array {
		// Tooltip IDs count up per render; number them from the render's own order.
		$html    = self::stable_ids( do_blocks( $markup ) );
		$anchors = [];
		$p       = new WP_HTML_Tag_Processor( $html );
		while ( $p->next_tag( 'a' ) ) {
			$rel       = $p->get_attribute( 'rel' );
			$anchors[] = [ (string) $p->get_attribute( 'href' ), is_string( $rel ) ? $rel : null ];
		}
		return [ $html, $anchors ];
	}

	/**
	 * Renumber xfn-tooltip-N IDs by first appearance so two renders compare.
	 *
	 * @param string $html Rendered HTML.
	 */
	private static function stable_ids( string $html ): string {
		$map = [];
		return (string) preg_replace_callback(
			'/xfn-tooltip-(\d+)/',
			static function ( array $m ) use ( &$map ): string {
				$map[ $m[1] ] ??= count( $map ) + 1;
				return 'xfn-tooltip-' . $map[ $m[1] ];
			},
			$html
		);
	}

	/**
	 * Count anchors with this href and rel (null for no rel attribute).
	 *
	 * @param array<int, array{0: string, 1: ?string}> $anchors Anchors.
	 */
	private function count_anchor( array $anchors, string $href, ?string $rel ): int {
		return count(
			array_filter(
				$anchors,
				static fn( array $a ): bool => $a[0] === $href && $a[1] === $rel
			)
		);
	}

	/**
	 * Save a selection the way a form loaded just now would post it, with
	 * each listed person's current URL as the one shown.
	 */
	private function select( array $sub_keys, array $user_keys, bool $enabled = true ): void {
		$shown = [];
		foreach ( $this->users as $user_id ) {
			$shown[ (string) $user_id ] = (string) get_user_meta( $user_id, Daymark_Microformats::REL_ME_META_KEY, true );
		}
		update_option(
			self::OPTION,
			[
				'present'       => '1',
				'enabled'       => $enabled ? '1' : '',
				'subscriptions' => array_map( fn( $k ) => (string) $this->subs[ $k ], $sub_keys ),
				'identities'    => array_map( fn( $k ) => (string) $this->users[ $k ], $user_keys ),
				'identity_urls' => $shown,
			]
		);
	}

	/**
	 * Render the settings sections as the administrator sees them.
	 */
	private function settings_html(): string {
		require_once ABSPATH . 'wp-admin/includes/plugin.php';
		require_once ABSPATH . 'wp-admin/includes/template.php';
		wp_set_current_user( $this->users['owner'] );
		XFN_Link_Extension::get_instance()->register_settings();

		ob_start();
		do_settings_sections( 'xfn-link-extension' );
		return (string) ob_get_clean();
	}

	/**
	 * What a browser would post for this option from the rendered form:
	 * hidden inputs and checked checkboxes, nothing else.
	 *
	 * @param string $html Settings HTML.
	 * @return array<string, mixed>
	 */
	private static function form_post( string $html ): array {
		$pairs = [];
		$p     = new WP_HTML_Tag_Processor( $html );
		while ( $p->next_tag( 'input' ) ) {
			$name = (string) $p->get_attribute( 'name' );
			$type = strtolower( (string) $p->get_attribute( 'type' ) );
			if ( 0 !== strpos( $name, self::OPTION . '[' ) ) {
				continue;
			}
			if ( 'hidden' === $type || ( 'checkbox' === $type && null !== $p->get_attribute( 'checked' ) ) ) {
				$pairs[] = rawurlencode( $name ) . '=' . rawurlencode( (string) $p->get_attribute( 'value' ) );
			}
		}
		parse_str( implode( '&', $pairs ), $post );
		return is_array( $post[ self::OPTION ] ?? null ) ? $post[ self::OPTION ] : [];
	}

	private function head(): string {
		ob_start();
		do_action( 'wp_head' );
		return (string) ob_get_clean();
	}

	/**
	 * Strings that must never reach a public surface unless selected.
	 *
	 * @return string[]
	 */
	private function private_markers(): array {
		return [
			'bravo.example',
			'bravo-secret',
			'Bravo Private Person',
			'charlie.example',
			'delta.example',
			'hunter2',
			'echo.example',
			'echo-secret',
			'private-person',
			'alpha.example/feed',
		];
	}

	private function assert_no_outbound(): void {
		$this->assertSame( [], $GLOBALS['xfn_daymark_outbound'], 'no outbound HTTP request was attempted' );
	}

	public function test_nothing_selected_keeps_subscriptions_and_people_out_of_the_block_opml_and_head(): void {
		$this->select( [], [] );
		[ $html, $anchors ] = $this->render( '<!-- wp:xfn/blogroll /-->' );

		$this->assertSame( 2, $this->count_anchor( $anchors, 'https://alpha.example/', 'friend met' ), 'curated Alpha in friend and met' );
		$this->assertSame( 1, $this->count_anchor( $anchors, 'https://mastodon.example/@owner', 'me' ) );
		$this->assertCount( 3, $anchors );
		$this->assertStringNotContainsString( 'social.example', $html );
		$this->assertStringNotContainsString( 'Following', $html );

		$head = $this->head();
		$this->assertStringNotContainsString( 'rel="blogroll"', $head );

		$this->go_to( add_query_arg( Daymark_Blogroll::QUERY_VAR, 'opml', home_url( '/' ) ) );
		Daymark_Plugin::instance()->blogroll->maybe_serve_opml();
		$this->assertTrue( is_404(), 'Daymark OPML is a 404 while its blogroll is private' );

		foreach ( $this->private_markers() as $marker ) {
			$this->assertStringNotContainsString( $marker, $html, "block hides $marker" );
			$this->assertStringNotContainsString( $marker, $head, "head hides $marker" );
		}
		$this->assert_no_outbound();
	}

	public function test_selected_subscription_and_identity_are_published_without_xfn_rels(): void {
		$this->select( [ 'alpha', 'charlie', 'delta', 'echo' ], [ 'owner', 'dupe' ] );
		[ $html, $anchors ] = $this->render( '<!-- wp:xfn/blogroll /-->' );

		// Curated values stay as authored.
		$this->assertSame( 2, $this->count_anchor( $anchors, 'https://alpha.example/', 'friend met' ) );
		// The subscription appears once, with no XFN rel inferred.
		$this->assertSame( 1, $this->count_anchor( $anchors, 'https://alpha.example/', null ) );
		$this->assertMatchesRegularExpression( '#<dt class="xfn-blogroll__group-title">\s*Following\s*<span class="xfn-blogroll__count">\(1\)</span>#', $html );
		// Selected identity is published as rel="me"; the duplicate of the curated rel=me link is not repeated.
		$this->assertSame( 1, $this->count_anchor( $anchors, 'https://social.example/@owner', 'me' ) );
		$this->assertSame( 1, $this->count_anchor( $anchors, 'https://mastodon.example/@owner', 'me' ) );
		$this->assertCount( 5, $anchors );

		// Inactive, credentialed and tokened subscriptions, and unselected people, stay out.
		foreach ( $this->private_markers() as $marker ) {
			$this->assertStringNotContainsString( $marker, $html, "block hides $marker" );
		}
		$this->assertStringNotContainsString( 'rel="blogroll"', $this->head() );
		$this->assert_no_outbound();
	}

	public function test_domain_grouping_lists_selected_subscription_without_pills(): void {
		$this->select( [ 'alpha' ], [ 'owner' ], false );
		[ $off_html ] = $this->render( '<!-- wp:xfn/blogroll {"groupBy":"domain"} /-->' );

		$this->select( [ 'alpha' ], [ 'owner' ] );
		[ $html, $anchors ] = $this->render( '<!-- wp:xfn/blogroll {"groupBy":"domain"} /-->' );

		$this->assertSame( 1, $this->count_anchor( $anchors, 'https://alpha.example/', 'friend met' ) );
		$this->assertSame( 1, $this->count_anchor( $anchors, 'https://alpha.example/', null ) );
		$this->assertSame( 1, $this->count_anchor( $anchors, 'https://social.example/@owner', 'me' ) );
		// Pills print in the domain list and in each rel-bearing anchor's tooltip; the subscription adds neither.
		$this->assertGreaterThan( 0, substr_count( $off_html, 'xfn-pill-friend' ), 'the curated entry rendered pills' );
		$this->assertSame( substr_count( $off_html, 'xfn-pill-friend' ), substr_count( $html, 'xfn-pill-friend' ) );
		$this->assertSame( substr_count( $off_html, 'xfn-pill-met' ), substr_count( $html, 'xfn-pill-met' ) );
		$this->assertStringNotContainsString( 'bravo.example', $html );
		$this->assert_no_outbound();
	}

	public function test_daymark_block_and_opml_follow_daymark_settings_not_the_xfn_selection(): void {
		// Daymark-owned surfaces, exercised independently of the XFN choice.
		$this->select( [], [] );
		[ $daymark_off ] = $this->render( '<!-- wp:daymark/blogroll /-->' );
		$this->select( [ 'alpha' ], [ 'owner' ] );
		[ $daymark_on ] = $this->render( '<!-- wp:daymark/blogroll /-->' );

		$this->assertSame( $daymark_off, $daymark_on, 'the XFN selection leaves Daymark\'s block alone' );
		// Reported limit: Daymark 0.23.0 renders every active subscription in its own block,
		// whatever daymark_blogroll_public says. Only Daymark (or removing its block) hides them.
		$this->assertStringContainsString( 'https://bravo.example/', $daymark_on );

		// Daymark's OPML option, independently: private by default, public when turned on.
		$this->assertStringNotContainsString( 'rel="blogroll"', $this->head() );
		[ $xfn_private ] = $this->render( '<!-- wp:xfn/blogroll /-->' );

		update_option( 'daymark_blogroll_public', true );
		$this->assertStringContainsString( 'rel="blogroll"', $this->head() );
		$opml = ( new Daymark_Subscription_OPML() )->export_public( Daymark_Blogroll::sites(), 'Test' );
		$this->assertStringContainsString( 'xmlUrl="https://alpha.example/feed/"', $opml );
		$this->assertStringNotContainsString( 'bravo-secret', $opml, 'Daymark drops tokened feed URLs itself' );

		[ $xfn_public ] = $this->render( '<!-- wp:xfn/blogroll /-->' );
		$this->assertSame( $xfn_private, $xfn_public, 'Daymark\'s OPML option does not change the XFN block' );
		$this->assertStringNotContainsString( 'bravo.example', $xfn_public );
		$this->assert_no_outbound();
	}

	public function test_turning_the_source_off_restores_curated_output_and_changes_no_stored_data(): void {
		delete_option( self::OPTION );
		[ $curated ] = $this->render( '<!-- wp:xfn/blogroll /-->' );

		$store       = Daymark_Plugin::instance()->subscriptions;
		$subs_before = $store->get_all();
		$meta_before = get_user_meta( $this->users['owner'], Daymark_Microformats::REL_ME_META_KEY, true );
		$post_before = get_post_field( 'post_content', $this->curated_post );
		$rels_before = XFN_Meta_Mirror::get_relationships( $this->curated_post );

		$this->select( [ 'alpha' ], [ 'owner' ] );
		[ $selected ] = $this->render( '<!-- wp:xfn/blogroll /-->' );
		$this->assertNotSame( $curated, $selected );

		$this->select( [ 'alpha' ], [ 'owner' ], false );
		[ $off ] = $this->render( '<!-- wp:xfn/blogroll /-->' );
		$this->assertSame( $curated, $off, 'off renders exactly the curated blogroll' );

		$this->assertSame( $subs_before, $store->get_all(), 'subscriptions unchanged' );
		$this->assertSame( $meta_before, get_user_meta( $this->users['owner'], Daymark_Microformats::REL_ME_META_KEY, true ) );
		$this->assertSame( $post_before, get_post_field( 'post_content', $this->curated_post ) );
		$this->assertSame( $rels_before, XFN_Meta_Mirror::get_relationships( $this->curated_post ), 'no XFN relationship stored from a subscription' );

		$stored = get_option( self::OPTION );
		$this->assertSame( [ $this->subs['alpha'] ], $stored['subscriptions'], 'the selection survives being turned off' );
		$this->assertSame( [ $this->users['owner'] ], $stored['identities'] );
		$this->assertSame( [ $this->users['owner'] => 'https://social.example/@owner' ], $stored['identity_urls'] );
		$this->assert_no_outbound();
	}

	public function test_deleted_subscription_or_cleared_profile_drops_out(): void {
		$this->select( [ 'alpha' ], [ 'owner' ] );
		Daymark_Plugin::instance()->subscriptions->delete( $this->subs['alpha'] );
		delete_user_meta( $this->users['owner'], Daymark_Microformats::REL_ME_META_KEY );

		[ $html, $anchors ] = $this->render( '<!-- wp:xfn/blogroll /-->' );
		$this->assertSame( 0, $this->count_anchor( $anchors, 'https://alpha.example/', null ) );
		$this->assertStringNotContainsString( 'social.example', $html );
		$this->assertStringNotContainsString( 'Following', $html );
		$this->assert_no_outbound();
	}

	public function test_identity_url_changed_after_selection_waits_for_a_new_save(): void {
		$this->select( [], [ 'owner' ] );
		$this->assertSame( [ $this->users['owner'] => 'https://social.example/@owner' ], get_option( self::OPTION )['identity_urls'], 'the save records the URL the site owner saw' );

		update_user_meta( $this->users['owner'], Daymark_Microformats::REL_ME_META_KEY, 'https://social.example/@someone-else' );
		[ $html, $anchors ] = $this->render( '<!-- wp:xfn/blogroll /-->' );
		$this->assertStringNotContainsString( 'https://social.example/@someone-else', $html, 'a URL changed after approval is not published' );
		$this->assertSame( 0, $this->count_anchor( $anchors, 'https://social.example/@owner', 'me' ), 'the old URL is gone from Daymark, so it is not published either' );

		$this->select( [], [ 'owner' ] );
		[ , $anchors ] = $this->render( '<!-- wp:xfn/blogroll /-->' );
		$this->assertSame( 1, $this->count_anchor( $anchors, 'https://social.example/@someone-else', 'me' ), 'saving again approves the new URL' );
		$this->assert_no_outbound();
	}

	public function test_settings_offer_active_subscriptions_and_identity_links_to_an_administrator(): void {
		$html = $this->settings_html();

		$this->assertMatchesRegularExpression( '#<h2[^>]*>Daymark sources</h2>#', $html );
		$this->assertStringContainsString( 'name="lexfn_daymark_source[present]"', $html );
		$this->assertStringContainsString( 'name="lexfn_daymark_source[enabled]"', $html );
		foreach ( [ 'alpha', 'bravo', 'delta', 'echo' ] as $key ) {
			$this->assertStringContainsString( 'value="' . $this->subs[ $key ] . '"', $html, "active subscription $key offered" );
		}
		$this->assertStringNotContainsString( 'charlie.example', $html, 'inactive subscription not offered' );
		$this->assertStringContainsString( 'https://social.example/@owner', $html );
		$this->assertSame( 2, substr_count( $html, '<fieldset' ), 'one fieldset each for subscriptions and identity links' );
		$this->assertSame( 2, substr_count( $html, '<legend' ) );
		$this->assert_no_outbound();
	}

	public function test_a_save_approves_only_the_identity_url_the_owner_saw(): void {
		$owner = $this->users['owner'];

		// The owner loads the page while the URL is A and ticks the person.
		$form                 = self::form_post( $this->settings_html() );
		$form['enabled']      = '1';
		$form['identities'][] = (string) $owner;
		$this->assertSame( 'https://social.example/@owner', $form['identity_urls'][ $owner ] ?? null, 'the form posts the URL it showed' );

		// The person changes the URL to B before the owner saves.
		update_user_meta( $owner, Daymark_Microformats::REL_ME_META_KEY, 'https://social.example/@swapped' );
		update_option( self::OPTION, $form );

		[ $html ] = $this->render( '<!-- wp:xfn/blogroll /-->' );
		$this->assertStringNotContainsString( 'https://social.example/@swapped', $html, 'a URL the owner never saw is not published' );
		$this->assertSame( [ $owner ], get_option( self::OPTION )['identities'], 'the person stays selected' );
		$this->assertSame( [], get_option( self::OPTION )['identity_urls'], 'nothing is approved' );

		// The reloaded page shows B as waiting for approval; saving that page approves it.
		$page = $this->settings_html();
		$this->assertStringContainsString( 'https://social.example/@swapped', $page );
		$this->assertStringContainsString( 'not yet approved', $page );
		update_option( self::OPTION, self::form_post( $page ) );
		[ , $anchors ] = $this->render( '<!-- wp:xfn/blogroll /-->' );
		$this->assertSame( 1, $this->count_anchor( $anchors, 'https://social.example/@swapped', 'me' ), 'saving the page that showed B approves B' );
		$this->assert_no_outbound();
	}

	public function test_an_unrelated_save_or_a_programmatic_update_does_not_approve_an_unseen_url(): void {
		$owner = $this->users['owner'];
		$this->select( [], [ 'owner' ] );
		$form = self::form_post( $this->settings_html() );

		update_user_meta( $owner, Daymark_Microformats::REL_ME_META_KEY, 'https://social.example/@swapped' );

		// Saving the same form, loaded before the change, for another setting.
		update_option( self::OPTION, $form );
		[ $html ] = $this->render( '<!-- wp:xfn/blogroll /-->' );
		$this->assertStringNotContainsString( 'https://social.example/@swapped', $html, 'a form loaded before the change does not approve it' );
		$this->assertSame( [ $owner => 'https://social.example/@owner' ], get_option( self::OPTION )['identity_urls'], 'the earlier approval is kept, not replaced' );

		// A programmatic write, with no URL or with the old one, approves nothing new.
		update_option(
			self::OPTION,
			[
				'enabled'       => true,
				'subscriptions' => [],
				'identities'    => [ $owner ],
			]
		);
		$this->assertSame( [], get_option( self::OPTION )['identity_urls'], 'update_option without a URL approves nothing' );
		update_option(
			self::OPTION,
			[
				'enabled'       => true,
				'subscriptions' => [],
				'identities'    => [ $owner ],
				'identity_urls' => [ $owner => 'https://social.example/@owner' ],
			]
		);
		$this->assertSame( [], get_option( self::OPTION )['identity_urls'], 'update_option with a stale URL approves nothing' );

		[ $html ] = $this->render( '<!-- wp:xfn/blogroll /-->' );
		$this->assertStringNotContainsString( 'social.example', $html );
		$this->assert_no_outbound();
	}

	public function test_a_selected_subscription_daymark_marks_failing_stays_selected(): void {
		$store = Daymark_Plugin::instance()->subscriptions;
		$store->update( $this->subs['charlie'], [ 'status' => 'active' ] );
		$this->select( [ 'alpha', 'charlie' ], [] );

		// Daymark marks Charlie as failing; the owner saves the page for another reason.
		$store->update( $this->subs['charlie'], [ 'status' => 'error' ] );
		$page = $this->settings_html();
		$this->assertStringContainsString( 'charlie.example', $page, 'the selected failing subscription is listed' );
		$this->assertStringContainsString( 'not active in Daymark', $page );
		update_option( self::OPTION, self::form_post( $page ) );
		$this->assertSame( [ $this->subs['alpha'], $this->subs['charlie'] ], get_option( self::OPTION )['subscriptions'], 'the save keeps it selected' );

		[ $html ] = $this->render( '<!-- wp:xfn/blogroll /-->' );
		$this->assertStringNotContainsString( 'charlie.example', $html, 'not published while failing' );

		// Daymark recovers it; it is published again with no XFN rel.
		$store->update( $this->subs['charlie'], [ 'status' => 'active' ] );
		[ , $anchors ] = $this->render( '<!-- wp:xfn/blogroll /-->' );
		$this->assertSame( 1, $this->count_anchor( $anchors, 'https://charlie.example/', null ) );
		$this->assert_no_outbound();
	}

	public function test_empty_lists_say_there_is_nothing_to_select(): void {
		$store = Daymark_Plugin::instance()->subscriptions;
		foreach ( $this->subs as $id ) {
			$store->delete( $id );
		}
		foreach ( $this->users as $user_id ) {
			delete_user_meta( $user_id, Daymark_Microformats::REL_ME_META_KEY );
		}

		$html = $this->settings_html();
		$this->assertStringContainsString( 'No active Daymark subscriptions.', $html );
		$this->assertStringContainsString( 'No user has a Daymark rel=me link.', $html );
		$this->assertSame( 2, substr_count( $html, '<fieldset' ) );
		$this->assert_no_outbound();
	}
}
