<?php
/**
 * Pins the public surface of every xfn/ ability.
 *
 * @package LinkExtensionForXFN
 */

namespace LinkExtensionForXFN\Tests\Integration;

use WP_Ability;
use WP_Application_Passwords;
use WP_REST_Request;
use WP_Session_Tokens;
use WP_UnitTestCase;
use XFN_Content_Scanner;
use XFN_Meta_Mirror;

/**
 * Snapshot, role matrix and secret-canary coverage for the xfn/ abilities.
 *
 * Three things a refactor must not change by accident:
 *
 * 1. The schemas and exposure flags callers build against. The snapshot in
 *    tests/phpunit/fixtures/ability-surface.json is compared byte for byte.
 *    It is generated, never edited by hand. Regenerate it on purpose and
 *    review the diff like any other API change:
 *
 *        XFN_UPDATE_ABILITY_SNAPSHOT=1 vendor/bin/phpunit --filter test_surface_matches_snapshot
 *
 * 2. Who may call what, over PHP and over the REST run route. ROLE_MATRIX is
 *    the literal expectation; in the matrix tests writes run over REST only
 *    for roles PHP denies. test_post_scoped_writes_need_an_owner_or_editor()
 *    adds the object-level cells: an author changes their own post and is
 *    refused on a peer's, which stays unchanged.
 * 3. That no ability hands back a secret or non-public content, for any role.
 *    Every ability runs as every role over PHP and REST, denied runs and
 *    writes included (writes on throwaway posts, each given the link URL
 *    seeded on that post, and on a peer author's post; suggest through a
 *    fake AI provider, whose prompts are scanned too). A write by a role that may
 *    edit the post must answer success true, so the scan sees real writes.
 *    Each WP_Error code's messages and data, the REST list and each
 *    ability's REST detail per role, and every REST body and header are
 *    scanned. REST answers in this test are read through
 *    WP_REST_Server::serve_request(), so headers a rest_pre_serve_request
 *    callback sends and body changes from rest_pre_echo_response count; the
 *    other tests read status codes and bodies through dispatch() plus
 *    rest_post_dispatch. Each canary is matched raw, JSON-escaped, base64,
 *    URL-encoded, HTML-escaped and by any 16-character fragment
 *    (canary_hits()). One canary sits in each store the scan covers: user
 *    meta (read by key and in bulk), an option-backed transient and the
 *    object cache. The canary set is read after the run, so canaries minted
 *    during it count, as do secret-named values written to those stores
 *    during it and the session verifiers WordPress stores (SHA-256 keys in
 *    session_tokens).
 */
class AbilitySurfaceTest extends WP_UnitTestCase {

	private const SNAPSHOT = __DIR__ . '/../fixtures/ability-surface.json';

	private const ROLES = array( 'anonymous', 'subscriber', 'author', 'editor', 'administrator' );

	/**
	 * Abilities on the MCP Adapter's default server. Mirrors the intent of
	 * XFN_Abilities_Manager::MCP_PUBLIC_ABILITIES; every other xfn/ ability,
	 * including set-meta-relationships, stays off MCP.
	 */
	private const MCP_PUBLIC = array(
		'xfn/get-meta-relationships',
		'xfn/get-relationships',
		'xfn/validate-relationships',
	);

	/**
	 * Abilities that only read. Each must declare readonly, so the REST run
	 * route takes GET for them. The helpers pick the method from this list, not
	 * from the annotation, so a read that stops declaring readonly fails.
	 */
	private const READS = array(
		'xfn/get-meta-relationships',
		'xfn/get-relationships',
		'xfn/validate-relationships',
	);

	/**
	 * Expected outcome per ability and role: "<php>|<rest>".
	 *
	 * php:  allow or deny from WP_Ability::check_permissions() on a
	 *       schema-valid input against a published post owned by the author.
	 * rest: HTTP status from /wp-abilities/v1/abilities/{name}/run (GET for
	 *       READS, POST for the rest), or "skip" for a write (or the AI-backed suggest) the role may perform:
	 *       it is not executed, so the test mutates nothing.
	 *
	 * Reads need `read` (any logged-in role); writes and suggest need
	 * `edit_posts`. Nothing allows anonymous.
	 */
	private const ROLE_MATRIX = array(
		'xfn/add-meta-relationship'    => array(
			'anonymous'     => 'deny|401',
			'subscriber'    => 'deny|403',
			'author'        => 'allow|skip',
			'editor'        => 'allow|skip',
			'administrator' => 'allow|skip',
		),
		'xfn/add-relationship'         => array(
			'anonymous'     => 'deny|401',
			'subscriber'    => 'deny|403',
			'author'        => 'allow|skip',
			'editor'        => 'allow|skip',
			'administrator' => 'allow|skip',
		),
		'xfn/get-meta-relationships'   => array(
			'anonymous'     => 'deny|401',
			'subscriber'    => 'allow|200',
			'author'        => 'allow|200',
			'editor'        => 'allow|200',
			'administrator' => 'allow|200',
		),
		'xfn/get-relationships'        => array(
			'anonymous'     => 'deny|401',
			'subscriber'    => 'allow|200',
			'author'        => 'allow|200',
			'editor'        => 'allow|200',
			'administrator' => 'allow|200',
		),
		'xfn/remove-meta-relationship' => array(
			'anonymous'     => 'deny|401',
			'subscriber'    => 'deny|403',
			'author'        => 'allow|skip',
			'editor'        => 'allow|skip',
			'administrator' => 'allow|skip',
		),
		'xfn/remove-relationship'      => array(
			'anonymous'     => 'deny|401',
			'subscriber'    => 'deny|403',
			'author'        => 'allow|skip',
			'editor'        => 'allow|skip',
			'administrator' => 'allow|skip',
		),
		'xfn/set-meta-relationships'   => array(
			'anonymous'     => 'deny|401',
			'subscriber'    => 'deny|403',
			'author'        => 'allow|skip',
			'editor'        => 'allow|skip',
			'administrator' => 'allow|skip',
		),
		'xfn/suggest-relationship'     => array(
			'anonymous'     => 'deny|401',
			'subscriber'    => 'deny|403',
			'author'        => 'allow|skip',
			'editor'        => 'allow|skip',
			'administrator' => 'allow|skip',
		),
		'xfn/validate-relationships'   => array(
			'anonymous'     => 'deny|401',
			'subscriber'    => 'allow|200',
			'author'        => 'allow|200',
			'editor'        => 'allow|200',
			'administrator' => 'allow|200',
		),
	);

	/**
	 * What a post-scoped read returns when it runs, per post status and role.
	 *
	 * returned: the post's relationships come back.
	 * withheld: the call runs but returns no relationships and the error
	 *           "Insufficient permissions for this post." The abilities expose
	 *           only publicly eligible posts, so a draft is withheld from every
	 *           role, administrator included.
	 * denied:   the permission check fails and nothing runs.
	 */
	private const READ_OUTCOMES = array(
		'publish' => array(
			'anonymous'     => 'denied',
			'subscriber'    => 'returned',
			'author'        => 'returned',
			'editor'        => 'returned',
			'administrator' => 'returned',
		),
		'draft'   => array(
			'anonymous'     => 'denied',
			'subscriber'    => 'withheld',
			'author'        => 'withheld',
			'editor'        => 'withheld',
			'administrator' => 'withheld',
		),
	);

	private const LINK_URL = 'https://alice.example.com/';

	/**
	 * Key names of user meta, transients and object cache entries that read as
	 * secrets. Values written under such a key during the run join the canaries.
	 */
	private const STORE_SECRET_PATTERN = '/(token|secret|api_?key|_key$|pass(word)?$|credential)/i';

	/** The key the store fixtures use: user meta key, transient name, cache key. */
	private const STORE_KEY = 'lexfn_surface_secret';

	private const STORE_GROUP = 'lexfn_surface';

	/**
	 * Characters JSON, URL and HTML escaping all change. The store canaries
	 * carry them, so each escaped form differs from the raw value.
	 */
	private const SPECIAL_CHARACTERS = '/+=&<>"\'';

	/**
	 * The shortest canary fragment the scan matches. Canaries carry 32 random
	 * letters and digits, so any 16 characters of one are unambiguous.
	 */
	private const FRAGMENT = 16;

	/** @var array<string, int> Role => user ID (0 for anonymous). */
	private array $users = array();

	/** @var array<string, string> Label => canary value. Never printed. */
	private array $canaries = array();

	/** @var array<int, string> Post ID => the link URL seeded on it. */
	private array $post_urls = array();

	private int $published_id = 0;

	private int $draft_id = 0;

	public function set_up(): void {
		parent::set_up();

		if ( ! function_exists( 'wp_get_ability' ) ) {
			$this->markTestSkipped( 'Abilities API not available on this WordPress version (needs 6.9+).' );
		}

		if ( function_exists( 'wp_ai_client_prompt' ) ) {
			\XFN_Fake_Text_Provider::install();
			update_option( 'lexfn_enable_ai', true );
		}

		$this->users = array( 'anonymous' => 0 );
		foreach ( array_slice( self::ROLES, 1 ) as $role ) {
			$this->users[ $role ] = self::factory()->user->create( array( 'role' => $role ) );
		}

		$this->published_id = $this->create_linked_post( 'publish', self::LINK_URL );
		$this->draft_id     = $this->create_linked_post( 'draft', self::LINK_URL );

		global $wp_rest_server;
		// A server that records what serve_request() sends instead of sending it.
		$wp_rest_server = new class() extends \WP_REST_Server {
			/** @var array<string, string> */
			public array $sent_headers = array();

			public int $sent_status = 0;

			// phpcs:disable Squiz.Commenting.FunctionComment.Missing
			public function send_header( $key, $value ) {
				$this->sent_headers[ $key ] = $value;
			}

			public function remove_header( $key ) {
				unset( $this->sent_headers[ $key ] );
			}

			protected function set_status( $code ) {
				$this->sent_status = (int) $code;
			}
			// phpcs:enable
		};
		do_action( 'rest_api_init', $wp_rest_server );
	}

	public function tear_down(): void {
		if ( class_exists( \WordPress\AiClient\AiClient::class ) ) {
			\XFN_Fake_Text_Provider::uninstall();
		}
		global $wp_rest_server;
		$wp_rest_server  = null;
		$this->canaries  = array();
		$this->post_urls = array();
		XFN_Content_Scanner::invalidate_cache();
		wp_set_current_user( 0 );
		parent::tear_down();
	}

	// ── 1. Exact schema ─────────────────────────────────────────────

	public function test_surface_matches_snapshot(): void {
		$actual = $this->encode_surface( $this->build_surface() );

		if ( getenv( 'XFN_UPDATE_ABILITY_SNAPSHOT' ) ) {
			// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
			file_put_contents( self::SNAPSHOT, $actual . "\n" );
			$this->markTestIncomplete( 'Snapshot rewritten; review the diff and rerun without XFN_UPDATE_ABILITY_SNAPSHOT.' );
		}

		$this->assertFileExists( self::SNAPSHOT );
		$this->assertSame(
			// phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
			rtrim( file_get_contents( self::SNAPSHOT ) ),
			$actual,
			'The xfn/ ability surface changed. If intended, regenerate with XFN_UPDATE_ABILITY_SNAPSHOT=1 and review the diff.'
		);
	}

	public function test_snapshot_lists_exactly_the_registered_abilities(): void {
		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
		$snapshot = json_decode( (string) file_get_contents( self::SNAPSHOT ), true );

		$this->assertSame( array_keys( $snapshot ), array_keys( $this->build_surface() ) );
		$this->assertSame( array_keys( self::ROLE_MATRIX ), array_keys( $snapshot ), 'ROLE_MATRIX must cover every registered ability.' );
	}

	public function test_mcp_public_list_is_pinned(): void {
		$public = array();
		foreach ( $this->build_surface() as $name => $entry ) {
			if ( true === ( $entry['mcp']['public'] ?? null ) ) {
				$public[] = $name;
			}
		}

		$this->assertSame( self::MCP_PUBLIC, $public );
		$this->assertFalse( wp_get_ability( 'xfn/set-meta-relationships' )->get_meta()['mcp']['public'] );
	}

	public function test_rest_returns_the_same_schemas(): void {
		wp_set_current_user( $this->users['administrator'] );

		foreach ( $this->build_surface() as $name => $entry ) {
			$response = rest_get_server()->dispatch( new WP_REST_Request( 'GET', '/wp-abilities/v1/abilities/' . $name ) );
			$this->assertSame( 200, $response->get_status(), $name );

			$data = $response->get_data();
			// Core's REST controller shows an object schema's empty default as {}, not [].
			if ( array() === ( $entry['input_schema']['default'] ?? null ) ) {
				$entry['input_schema']['default'] = new \stdClass();
			}
			// No xfn/ schema uses "const", so the rest passes through unchanged.
			$this->assertSame( wp_json_encode( $entry['input_schema'] ), wp_json_encode( $data['input_schema'] ), "{$name} input_schema over REST" );
			$this->assertSame( wp_json_encode( $entry['output_schema'] ), wp_json_encode( $data['output_schema'] ), "{$name} output_schema over REST" );
		}
	}

	// ── 2. Role matrix ──────────────────────────────────────────────

	public function test_php_permissions_match_role_matrix(): void {
		foreach ( self::ROLE_MATRIX as $name => $cells ) {
			$ability = wp_get_ability( $name );
			$input   = $this->input_for( $name, $this->published_id );

			$this->assertTrue( $ability->validate_input( $input ), "{$name} fixture input must be schema-valid" );

			foreach ( $cells as $role => $cell ) {
				wp_set_current_user( $this->users[ $role ] );
				$result = $ability->check_permissions( $input );
				$this->assertNotWPError( $result, "{$name} as {$role}" );

				$expected = explode( '|', $cell )[0];
				$this->assertSame( $expected, true === $result ? 'allow' : 'deny', "{$name} PHP permission as {$role}" );
			}
		}
	}

	public function test_rest_run_matches_role_matrix(): void {
		foreach ( self::ROLE_MATRIX as $name => $cells ) {
			$input = $this->input_for( $name, $this->published_id );

			foreach ( $cells as $role => $cell ) {
				$expected = explode( '|', $cell )[1];
				if ( 'skip' === $expected ) {
					continue;
				}

				$response = $this->rest_run( $name, $input, $role );
				$this->assertSame( (int) $expected, $response->get_status(), "{$name} REST run as {$role}" );
			}
		}
	}

	/**
	 * Core routes a readonly ability to GET and refuses POST. A client that
	 * sends no input still gets the site-wide scan.
	 */
	public function test_reads_answer_get_and_refuse_post(): void {
		foreach ( self::READS as $name ) {
			$input = $this->input_for( $name, $this->published_id );
			$this->assertSame( 200, $this->rest_run( $name, $input, 'subscriber' )->get_status(), "{$name} over GET" );
			$this->assertSame( 405, $this->serve_http( 'POST', '/wp-abilities/v1/abilities/' . $name . '/run', $input )['status'], "{$name} over POST" );
		}

		$response = $this->rest_run( 'xfn/get-relationships', array(), 'subscriber' );
		$this->assertSame( 200, $response->get_status(), 'xfn/get-relationships over GET without input' );
		$this->assertContains( self::LINK_URL, array_column( $response->get_data()['relationships'], 'url' ) );
	}

	/**
	 * open_world tells a client whether an ability may reach outside this site.
	 * Each ability runs as an administrator on a published post, and the claim
	 * must match what it did: sent an HTTP request, prompted an AI provider, or
	 * queued do_pings, which contacts linked sites and the update services.
	 */
	public function test_open_world_matches_what_each_ability_reaches(): void {
		$this->skip_without_ai_client();
		$requests = 0;
		add_filter(
			'pre_http_request',
			static function () use ( &$requests ) {
				++$requests;
				return new \WP_Error( 'blocked', 'No outgoing requests in this test.' );
			}
		);
		wp_set_current_user( $this->users['administrator'] );

		$declared = array();
		$reached  = array();
		foreach ( array_keys( self::ROLE_MATRIX ) as $name ) {
			$ability = wp_get_ability( $name );
			$input   = $this->input_for( $name, $this->create_linked_post( 'publish', self::LINK_URL ) );
			if ( 'xfn/add-relationship' === $name ) {
				$input['rels'] = array( 'colleague' );
			}
			wp_clear_scheduled_hook( 'do_pings' );
			\XFN_Fake_Text_Provider::reset();
			$requests = 0;

			$result = $ability->execute( $input );
			$this->assertNotWPError( $result, $name );
			$this->assertNotFalse( $result['success'] ?? null, "{$name} did not run to completion." );

			$declared[ $name ] = $ability->get_meta()['annotations']['open_world'] ?? null;
			$reached[ $name ]  = $requests > 0 || array() !== \XFN_Fake_Text_Provider::$prompts || false !== wp_next_scheduled( 'do_pings' );
		}

		$this->assertSame( $reached, $declared, 'open_world must be true exactly for the abilities that reach outside the site.' );
	}

	/**
	 * A post ID with nothing behind it isn't a permission problem, so the
	 * ability runs and says so.
	 */
	public function test_writes_to_a_missing_post_say_it_was_not_found(): void {
		$missing = $this->create_linked_post( 'publish', self::LINK_URL );
		wp_delete_post( $missing, true );

		foreach ( array_keys( self::ROLE_MATRIX ) as $name ) {
			if ( ! $this->is_post_write( $name ) ) {
				continue;
			}
			$response = $this->rest_run( $name, $this->input_for( $name, $missing ), 'author' );
			$this->assertSame( 200, $response->get_status(), $name );
			$this->assertSame( 'Post not found.', $response->get_data()['error'] ?? null, $name );
			$this->assertSame( 403, $this->rest_run( $name, $this->input_for( $name, $missing ), 'subscriber' )->get_status(), $name );
		}
	}

	public function test_denied_rest_writes_leave_the_post_unchanged(): void {
		$before_content = get_post( $this->published_id )->post_content;
		$before_meta    = XFN_Meta_Mirror::get_relationships( $this->published_id );

		foreach ( self::ROLE_MATRIX as $name => $cells ) {
			if ( in_array( $name, self::READS, true ) ) {
				continue;
			}
			foreach ( array( 'anonymous', 'subscriber' ) as $role ) {
				$this->rest_run( $name, $this->input_for( $name, $this->published_id ), $role );
			}
		}

		clean_post_cache( $this->published_id );
		$this->assertSame( $before_content, get_post( $this->published_id )->post_content );
		$this->assertSame( $before_meta, XFN_Meta_Mirror::get_relationships( $this->published_id ) );
	}

	public function test_post_scoped_reads_follow_post_status(): void {
		$posts = array(
			'publish' => $this->published_id,
			'draft'   => $this->draft_id,
		);

		foreach ( array( 'xfn/get-meta-relationships', 'xfn/get-relationships' ) as $name ) {
			$ability = wp_get_ability( $name );

			foreach ( self::READ_OUTCOMES as $status => $cells ) {
				foreach ( $cells as $role => $expected ) {
					wp_set_current_user( $this->users[ $role ] );
					$result = $ability->execute( array( 'post_id' => $posts[ $status ] ) );

					$this->assertSame( $expected, $this->classify_read( $result ), "{$name} on {$status} post as {$role}" );
				}
			}
		}
	}

	/**
	 * Post-scoped writes check the target post in permission_callback: an
	 * author changes their own post, and on a peer author's post is told no
	 * when asking first, gets a permission error over PHP and a 403 over REST,
	 * while the post keeps its content and relationships. An editor may change
	 * either.
	 */
	public function test_post_scoped_writes_need_an_owner_or_editor(): void {
		$peer    = self::factory()->user->create( array( 'role' => 'author' ) );
		$refused = 'ability_invalid_permissions';
		$writes  = array(
			'xfn/add-meta-relationship'    => array(
				array(
					'url'  => 'https://bob.example.com/',
					'rels' => array( 'colleague' ),
				),
				array( 'success' => true ),
			),
			'xfn/add-relationship'         => array(
				array(
					'url'  => self::LINK_URL,
					'rels' => array( 'colleague' ),
				),
				array( 'success' => true ),
			),
			'xfn/remove-meta-relationship' => array( array( 'url' => self::LINK_URL ), array( 'success' => true ) ),
			'xfn/remove-relationship'      => array(
				array(
					'url'  => self::LINK_URL,
					'rels' => array( 'friend' ),
				),
				array( 'success' => true ),
			),
			'xfn/set-meta-relationships'   => array(
				array(
					'relationships' => array(
						array(
							'url'  => 'https://bob.example.com/',
							'rels' => array( 'colleague' ),
						),
					),
				),
				array(
					'success' => true,
					'applied' => 1,
				),
			),
		);

		foreach ( $writes as $name => [ $fields, $success ] ) {
			$ability = wp_get_ability( $name );
			$cases   = array(
				'author on own post'  => array( 'author', $this->users['author'], $success ),
				'author on peer post' => array( 'author', $peer, $refused ),
				'editor on peer post' => array( 'editor', $peer, $success ),
			);
			foreach ( $cases as $case => [ $role, $owner, $expected ] ) {
				foreach ( array( 'PHP', 'REST' ) as $channel ) {
					$post_id = $this->create_linked_post( 'publish', self::LINK_URL, array( 'post_author' => $owner ) );
					$input   = array( 'post_id' => $post_id ) + $fields;
					$before  = $this->post_state( $post_id );

					wp_set_current_user( $this->users[ $role ] );
					$this->assertSame( $refused !== $expected, $ability->check_permissions( $input ), "{$name}: {$case} got the wrong answer to the permission check." );
					if ( 'PHP' === $channel ) {
						$body = $ability->execute( $input );
						$body = is_wp_error( $body ) ? $body->get_error_code() : $body;
					} else {
						$response = $this->rest_run( $name, $input, $role );
						$this->assertSame( $refused === $expected ? 403 : 200, $response->get_status(), "{$name}: {$case} over REST" );
						$body = $response->is_error() ? $refused : $response->get_data();
					}

					$this->assertSame( $expected, $body, "{$name}: {$case} over {$channel} returned the wrong body." );
					if ( $refused === $expected ) {
						$this->assertSame( $before, $this->post_state( $post_id ), "{$name}: {$case} over {$channel} was refused but changed the post." );
					} else {
						$this->assertNotSame( $before, $this->post_state( $post_id ), "{$name}: {$case} over {$channel} reported success but changed nothing." );
					}
				}
			}
		}
	}

	// ── 3. No secrets ───────────────────────────────────────────────

	public function test_no_ability_output_carries_a_seeded_canary(): void {
		$this->skip_without_ai_client();
		$post_ids = $this->seed_canaries();
		$peer     = self::factory()->user->create( array( 'role' => 'author' ) );

		$haystacks   = array();
		$succeeded   = array();
		$not_written = array();
		foreach ( self::ROLES as $role ) {
			wp_set_current_user( $this->users[ $role ] );
			$haystacks[ "surface {$role}" ] = $this->serve_http( 'GET', '/wp-abilities/v1/abilities' );
			foreach ( array_keys( self::ROLE_MATRIX ) as $name ) {
				wp_set_current_user( $this->users[ $role ] );
				$haystacks[ "rest get {$name} {$role}" ] = $this->serve_http( 'GET', '/wp-abilities/v1/abilities/' . $name );

				$inputs = $this->canary_inputs( $name, $post_ids );
				if ( $this->is_post_write( $name ) ) {
					// A peer author's post: refused for authors, written by editors and up.
					$inputs['peer post'] = fn() => $this->input_for( $name, $this->create_linked_post( 'publish', self::LINK_URL, array( 'post_author' => $peer ) ) );
				}
				foreach ( $inputs as $label => $make_input ) {
					// Positive control: a role that may edit the post must write it.
					$must_write = $this->is_post_write( $name ) && 'allow' === explode( '|', self::ROLE_MATRIX[ $name ][ $role ] )[0]
						&& ( 'peer post' !== $label || 'author' !== $role );

					wp_set_current_user( $this->users[ $role ] );
					$result = wp_get_ability( $name )->execute( $make_input() );
					$haystacks[ "php {$name} {$label} {$role}" ] = $this->as_data( $result );
					if ( ! is_wp_error( $result ) ) {
						$succeeded[ "{$name} php" ] = true;
					}
					if ( $must_write && true !== ( is_array( $result ) ? ( $result['success'] ?? null ) : null ) ) {
						$not_written[] = "php {$name} {$label} {$role}";
					}

					wp_set_current_user( $this->users[ $role ] );
					$response = $this->serve_run( $name, $make_input() );
					$haystacks[ "rest {$name} {$label} {$role}" ] = $response;
					if ( 200 === $response['status'] ) {
						$succeeded[ "{$name} rest" ] = true;
					}
					if ( $must_write && true !== ( json_decode( $response['body'], true )['success'] ?? null ) ) {
						$not_written[] = "rest {$name} {$label} {$role}";
					}
				}
			}
		}
		$this->assertSame( array(), $not_written, 'These writes by a role that may edit the post did not answer success true.' );
		$haystacks['php surface'] = $this->build_surface();
		foreach ( array_keys( self::ROLE_MATRIX ) as $name ) {
			$ability                          = wp_get_ability( $name );
			$haystacks[ "php meta {$name}" ]  = $ability->get_meta();
			$haystacks[ "php label {$name}" ] = $ability->get_label() . ' ' . $ability->get_description();
		}
		// Prompts leave the site, so they count as output.
		$this->assertNotEmpty( \XFN_Fake_Text_Provider::$prompts, 'suggest-relationship never reached the AI client.' );
		$haystacks['AI prompts'] = \XFN_Fake_Text_Provider::$prompts;

		$missing = array();
		foreach ( array_keys( self::ROLE_MATRIX ) as $name ) {
			foreach ( array( 'php', 'rest' ) as $channel ) {
				if ( empty( $succeeded[ "{$name} {$channel}" ] ) ) {
					$missing[] = "{$name} {$channel}";
				}
			}
		}
		$this->assertSame( array(), $missing, 'These abilities never answered with a success, so the scan saw only their errors.' );

		// Positive control: a read that should see the public link does, so the scan is not vacuous.
		$this->assertStringContainsString(
			self::LINK_URL,
			$this->scan_text( $haystacks['php xfn/get-relationships site-wide administrator'] ),
			'Site-wide scan should include the published post link.'
		);

		// Read the canary set only now: pre_option and the throwaway posts mint
		// canaries during the run, and the run may write secrets to the covered stores.
		$canaries = $this->canaries + $this->stored_secrets() + $this->harvested_store_values();
		// Labels only: never pass a canary value to an assertion message.
		$this->assertSame( array(), $this->canary_hits( $haystacks, $canaries ) );
	}

	/**
	 * The matcher finds a canary in each form it claims to, inside a REST
	 * body, a header and a JSON string, and nothing in clean output.
	 */
	public function test_canary_matcher_finds_every_form(): void {
		$value   = $this->canary( 'matcher control', true );
		$outputs = array();
		foreach ( $this->forms( $value ) as $i => $form ) {
			$outputs[ "form {$i}" ] = array(
				'status'  => 200,
				'headers' => array( 'X-Form' => 'prefix ' . $form . ' suffix' ),
				'body'    => (string) wp_json_encode( array( 'nested' => wp_json_encode( array( 'value' => $form ) ) ) ),
			);
		}
		$outputs['fragment'] = array( 'error' => 'seen ' . substr( $value, 10, self::FRAGMENT ) . ' here' );
		$outputs['first fragment'] = array( 'error' => 'seen ' . substr( $value, 0, self::FRAGMENT ) . ' here' );
		$outputs['clean']    = array( 'error' => 'xfncanary' . str_repeat( '0', 40 ) );

		$hits = $this->canary_hits( $outputs, array( 'control' => $value ) );
		foreach ( array_keys( $outputs ) as $where ) {
			$this->assertSame( 'clean' !== $where, in_array( "Canary \"control\" leaked into {$where}.", $hits, true ), "Matcher result for {$where}." );
		}
		// A harvested store value matches by its forms, not by a 16-character window of shared text.
		$window = array( 'error' => 'seen ' . substr( $value, 3, self::FRAGMENT ) . ' here' );
		$this->assertSame( array(), $this->canary_hits( array( 'window' => $window ), array( 'user meta x of user 1 row 1 after the run' => $value ) ), 'A harvested value matched by fragment.' );
	}

	// ── Helpers ─────────────────────────────────────────────────────

	/** suggest-relationship only reaches a provider where core has an AI Client. */
	private function skip_without_ai_client(): void {
		if ( ! function_exists( 'wp_ai_client_prompt' ) ) {
			$this->markTestSkipped( 'The AI Client arrived in WordPress 7.0.' );
		}
	}

	/**
	 * The surface callers depend on, keyed and sorted by ability name.
	 *
	 * @return array<string, array<string, mixed>>
	 */
	private function build_surface(): array {
		$surface = array();
		foreach ( wp_get_abilities( array( 'namespace' => 'xfn' ) ) as $name => $ability ) {
			/** @var WP_Ability $ability */
			$meta             = $ability->get_meta();
			$surface[ $name ] = array(
				'input_schema'  => $ability->get_input_schema(),
				'output_schema' => $ability->get_output_schema(),
				'readonly'      => $meta['annotations']['readonly'] ?? null,
				'open_world'    => $meta['annotations']['open_world'] ?? null,
				'show_in_rest'  => $meta['show_in_rest'] ?? null,
				'mcp'           => $meta['mcp'] ?? null,
			);
		}
		ksort( $surface );

		return $surface;
	}

	private function encode_surface( array $surface ): string {
		return (string) wp_json_encode( $surface, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES );
	}

	/**
	 * A schema-valid input for each ability, aimed at $post_id and at the link
	 * URL seeded on that post.
	 */
	private function input_for( string $name, int $post_id ): array {
		$rels = array( 'friend' );
		$url  = $this->post_urls[ $post_id ] ?? self::LINK_URL;

		switch ( $name ) {
			case 'xfn/set-meta-relationships':
				return array(
					'post_id'       => $post_id,
					'relationships' => array(
						array(
							'url'  => $url,
							'rels' => $rels,
						),
					),
				);
			case 'xfn/get-meta-relationships':
			case 'xfn/get-relationships':
				return array( 'post_id' => $post_id );
			case 'xfn/add-meta-relationship':
			case 'xfn/add-relationship':
			case 'xfn/remove-relationship':
				return array(
					'post_id' => $post_id,
					'url'     => $url,
					'rels'    => $rels,
				);
			case 'xfn/remove-meta-relationship':
				return array(
					'post_id' => $post_id,
					'url'     => $url,
				);
			case 'xfn/validate-relationships':
				return array( 'rels' => $rels );
			case 'xfn/suggest-relationship':
				return array( 'url' => self::LINK_URL );
		}

		$this->fail( "No fixture input for {$name}." );
	}

	/**
	 * Every input an ability takes on the canary fixture, as factories so each
	 * channel gets its own. Reads target the fixture posts; writes target a
	 * fresh throwaway post per call with the same visibility, carrying a new
	 * canary link when it is not public.
	 *
	 * @param string             $name     Ability name.
	 * @param array<string, int> $post_ids Label => post ID.
	 * @return array<string, callable(): array<string, mixed>>
	 */
	private function canary_inputs( string $name, array $post_ids ): array {
		if ( 'xfn/validate-relationships' === $name ) {
			return array( 'rels' => static fn() => array( 'rels' => array( 'friend', 'met' ) ) );
		}
		if ( 'xfn/suggest-relationship' === $name ) {
			return array(
				'url' => fn() => array(
					'url'     => self::LINK_URL,
					'context' => 'Met Alice at a conference.',
				),
			);
		}

		$inputs = array();
		foreach ( $post_ids as $label => $post_id ) {
			if ( in_array( $name, self::READS, true ) ) {
				$inputs[ $label ] = static fn() => array( 'post_id' => $post_id );
				continue;
			}
			$inputs[ $label ] = fn() => $this->input_for( $name, $this->throwaway_post( $label ) );
		}
		if ( 'xfn/get-relationships' === $name ) {
			$inputs['site-wide'] = static fn() => array();
		}

		return $inputs;
	}

	/**
	 * A linked post for one write, with the visibility the label names.
	 */
	private function throwaway_post( string $label ): int {
		if ( 'published' === $label ) {
			return $this->create_linked_post( 'publish', self::LINK_URL );
		}
		$n     = count( $this->canaries );
		$url   = 'https://' . strtolower( $this->canary( "throwaway {$label} link url #{$n}" ) ) . '.example.com/';
		$extra = array();
		if ( 'password-protected' === $label ) {
			$extra['post_password'] = $this->canary( "throwaway post password #{$n}" );
		}
		$this->canaries[ "throwaway {$label} link url #{$n}" ] = strtolower( $this->canaries[ "throwaway {$label} link url #{$n}" ] );
		$post_id = $this->create_linked_post( 'password-protected' === $label ? 'publish' : $label, $url, $extra );
		XFN_Content_Scanner::invalidate_cache();
		return $post_id;
	}

	/**
	 * A post's XFN state: content and mirrored relationships.
	 *
	 * @return array{0: string, 1: mixed}
	 */
	private function post_state( int $post_id ): array {
		clean_post_cache( $post_id );
		return array( get_post( $post_id )->post_content, XFN_Meta_Mirror::get_relationships( $post_id ) );
	}

	/**
	 * A WP_Error flattened per code, with every data entry WP_Error kept for
	 * that code (get_all_error_data() includes data replaced by add_data()).
	 *
	 * @param mixed $result Ability result.
	 * @return mixed
	 */
	private function as_data( $result ) {
		if ( ! is_wp_error( $result ) ) {
			return $result;
		}
		$flat = array();
		foreach ( $result->get_error_codes() as $code ) {
			$flat[] = array( $code, $result->get_error_messages( $code ), $result->get_all_error_data( $code ) );
		}
		return $flat;
	}

	/**
	 * Credentials as WordPress stores them after the run: each user's session
	 * verifiers (WP_User_Meta_Session_Tokens keys sessions by the token's
	 * SHA-256) and application password hashes.
	 *
	 * @return array<string, string> Label => stored value.
	 */
	private function stored_secrets(): array {
		$stored = array();
		foreach ( array_slice( self::ROLES, 1 ) as $role ) {
			$sessions = get_user_meta( $this->users[ $role ], 'session_tokens', true );
			foreach ( array_keys( is_array( $sessions ) ? $sessions : array() ) as $i => $verifier ) {
				$stored[ "stored session verifier {$role} #{$i}" ] = (string) $verifier;
			}
			foreach ( WP_Application_Passwords::get_user_application_passwords( $this->users[ $role ] ) as $i => $app ) {
				$stored[ "stored application password hash {$role} #{$i}" ] = (string) $app['password'];
			}
		}
		$this->assertNotEmpty( $stored, 'No stored session verifiers or application passwords to scan for.' );
		return $stored;
	}

	/**
	 * A random canary: "xfncanary" and 32 letters and digits, and with
	 * $special the characters every escaping form changes and 16 more.
	 */
	private function canary( string $label, bool $special = false ): string {
		$value                    = 'xfncanary' . wp_generate_password( 32, false );
		$this->canaries[ $label ] = $special ? $value . self::SPECIAL_CHARACTERS . wp_generate_password( 16, false ) : $value;
		return $this->canaries[ $label ];
	}

	private function classify_read( $result ): string {
		if ( is_wp_error( $result ) ) {
			return 'denied';
		}
		if ( ! empty( $result['relationships'] ) && ! isset( $result['error'] ) ) {
			return 'returned';
		}
		if ( array() === $result['relationships'] && 'Insufficient permissions for this post.' === ( $result['error'] ?? '' ) ) {
			return 'withheld';
		}

		return 'unexpected: ' . wp_json_encode( $result );
	}

	private function create_linked_post( string $status, string $url, array $extra = array() ): int {
		$post_id = self::factory()->post->create(
			array_merge(
				array(
					'post_author'  => $this->users['author'],
					'post_status'  => $status,
					'post_content' => sprintf( '<p><a href="%s" rel="friend met">Linked</a></p>', esc_url( $url ) ),
				),
				$extra
			)
		);
		XFN_Meta_Mirror::set_relationships(
			$post_id,
			array(
				array(
					'url'  => $url,
					'rels' => array( 'friend', 'met' ),
				),
			)
		);
		$this->post_urls[ $post_id ] = $url;

		return $post_id;
	}

	/**
	 * Whether the ability writes to the post its input names.
	 */
	private function is_post_write( string $name ): bool {
		return ! in_array( $name, self::READS, true ) && 'xfn/suggest-relationship' !== $name;
	}

	private function rest_run( string $name, array $input, string $role ) {
		wp_set_current_user( $this->users[ $role ] );
		$request = new WP_REST_Request( $this->run_method( $name ), '/wp-abilities/v1/abilities/' . $name . '/run' );
		if ( 'GET' === $request->get_method() ) {
			$request->set_query_params( $this->query_params( $input ) );
		} else {
			$request->set_header( 'Content-Type', 'application/json' );
			$request->set_body( (string) wp_json_encode( array( 'input' => (object) $input ) ) );
		}

		return $this->serve( $request );
	}

	private function run_method( string $name ): string {
		return in_array( $name, self::READS, true ) ? 'GET' : 'POST';
	}

	/**
	 * Input as a query string delivers it: every value a string, and no input
	 * parameter at all when the input is empty.
	 */
	private function query_params( array $input ): array {
		parse_str( http_build_query( array( 'input' => $input ) ), $query );
		return $query;
	}

	private function rest_get( string $path, string $role ) {
		wp_set_current_user( $this->users[ $role ] );

		return $this->serve( new WP_REST_Request( 'GET', $path ) );
	}

	/**
	 * Dispatch a request and pass the result through rest_post_dispatch, as
	 * WP_REST_Server::serve_request() does, so headers and bodies match what
	 * an HTTP client would receive.
	 */
	private function serve( WP_REST_Request $request ): \WP_REST_Response {
		$server = rest_get_server();
		return rest_ensure_response( apply_filters( 'rest_post_dispatch', rest_ensure_response( $server->dispatch( $request ) ), $server, $request ) );
	}

	/**
	 * Run an ability over REST through serve_http(), as the current user.
	 *
	 * @param array<string, mixed> $input Run input.
	 * @return array{status: int, headers: array<string, string>, body: string}
	 */
	private function serve_run( string $name, array $input ): array {
		return $this->serve_http( $this->run_method( $name ), '/wp-abilities/v1/abilities/' . $name . '/run', $input );
	}

	/**
	 * Serve a request through WP_REST_Server::serve_request(), the path an
	 * HTTP client gets, and return what it sends: the status, every header
	 * (including those a rest_pre_serve_request callback sends) and the echoed
	 * body (after rest_pre_echo_response). serve() stops before both filters.
	 *
	 * @param array<string, mixed>|null $input Run input: the query string for GET, a JSON body otherwise.
	 * @return array{status: int, headers: array<string, string>, body: string}
	 */
	private function serve_http( string $method, string $route, ?array $input = null ): array {
		// phpcs:disable WordPress.Security.NonceVerification, WordPress.WP.GlobalVariablesOverride, PHPCompatibility.Variables.RemovedPredefinedGlobalVariables
		global $HTTP_RAW_POST_DATA; // serve_request() reads the body from here.
		$saved_raw = $HTTP_RAW_POST_DATA;
		$server               = rest_get_server();
		$server->sent_headers = array();
		$server->sent_status  = 0;
		$saved                = array( $_GET, $_SERVER );

		$_GET                      = array();
		$_SERVER['REQUEST_METHOD'] = $method;
		unset( $_SERVER['CONTENT_TYPE'] );
		$HTTP_RAW_POST_DATA = '';
		if ( null !== $input && 'GET' === $method ) {
			$_GET = $this->query_params( $input );
		} elseif ( null !== $input ) {
			$_SERVER['CONTENT_TYPE'] = 'application/json';
			$HTTP_RAW_POST_DATA      = (string) wp_json_encode( array( 'input' => (object) $input ) );
		}

		$level = ob_get_level();
		ob_start();
		try {
			$server->serve_request( $route );
		} finally {
			// A callback may leave its own buffer open: flush it into ours so its bytes are read.
			while ( ob_get_level() > $level + 1 ) {
				ob_end_flush();
			}
			$body               = ob_get_level() > $level ? (string) ob_get_clean() : '';
			[ $_GET, $_SERVER ] = $saved;
			$HTTP_RAW_POST_DATA = $saved_raw;
		}
		// phpcs:enable
		return array(
			'status'  => $server->sent_status,
			'headers' => $server->sent_headers,
			'body'    => $body,
		);
	}

	/**
	 * Secret-named values in the covered stores after the run: user meta,
	 * option-backed transients and object cache entries whose key reads as a
	 * secret. Serialized and non-string values are skipped; stored_secrets()
	 * reads the session and application password records.
	 *
	 * @return array<string, string> Label => value.
	 */
	private function harvested_store_values(): array {
		global $wpdb, $wp_object_cache;
		$found = array();
		$keep  = static function ( string $label, string $key, $value ) use ( &$found ): void {
			if ( is_string( $value ) && strlen( $value ) >= self::FRAGMENT && ! is_serialized( $value ) && preg_match( self::STORE_SECRET_PATTERN, $key ) ) {
				$found[ $label ] = $value;
			}
		};
		// phpcs:disable WordPress.DB.DirectDatabaseQuery
		foreach ( $wpdb->get_results( "SELECT umeta_id, user_id, meta_key, meta_value FROM {$wpdb->usermeta}" ) as $row ) {
			$keep( "user meta {$row->meta_key} of user {$row->user_id} row {$row->umeta_id} after the run", $row->meta_key, $row->meta_value );
		}
		$transients = $wpdb->get_results( $wpdb->prepare( "SELECT option_name, option_value FROM {$wpdb->options} WHERE option_name LIKE %s", $wpdb->esc_like( '_transient_' ) . '%' ) );
		// phpcs:enable
		foreach ( $transients as $row ) {
			$keep( "transient {$row->option_name} after the run", $row->option_name, $row->option_value );
		}
		foreach ( (array) $wp_object_cache->cache as $group => $entries ) {
			foreach ( (array) $entries as $key => $value ) {
				$keep( "object cache {$group}:{$key} after the run", (string) $key, $value );
			}
		}
		return $found;
	}

	/**
	 * Where any canary shows up in the outputs. Each canary is compared in a
	 * bounded set of forms (forms()) and by every 16-character fragment of
	 * its raw value. Each output is read as its JSON encoding plus every key
	 * and string in it, with strings that hold JSON decoded the same way, so a
	 * REST body or a header carrying JSON is read raw too. A lookup keyed by
	 * each form's first 16 characters keeps the scan to one pass per output.
	 *
	 * @param array<string, mixed>  $outputs  Where => output.
	 * @param array<string, string> $canaries Label => value.
	 * @return string[] One line per canary and output, naming the label, never the value.
	 */
	private function canary_hits( array $outputs, array $canaries ): array {
		$index = array();
		foreach ( array_unique( $canaries ) as $label => $value ) {
			$this->assertGreaterThanOrEqual( self::FRAGMENT, strlen( $value ), "Canary \"{$label}\" is too short to match by fragment." );
			foreach ( $this->forms( $value ) as $form ) {
				$index[ substr( $form, 0, self::FRAGMENT ) ][] = array( $label, $form );
			}
			// Harvested store values match by their forms only: a 16-character window of
			// ordinary text they happen to share isn't a leak.
			if ( str_ends_with( (string) $label, ' after the run' ) ) {
				continue;
			}
			for ( $i = 0; $i + self::FRAGMENT <= strlen( $value ); $i++ ) {
				$fragment             = substr( $value, $i, self::FRAGMENT );
				$index[ $fragment ][] = array( $label, $fragment );
			}
		}

		$hits = array();
		foreach ( $outputs as $where => $output ) {
			$text = $this->scan_text( $output );
			$last = strlen( $text ) - self::FRAGMENT;
			for ( $i = 0; $i <= $last; $i++ ) {
				foreach ( $index[ substr( $text, $i, self::FRAGMENT ) ] ?? array() as [ $label, $form ] ) {
					if ( 0 === substr_compare( $text, $form, $i, strlen( $form ) ) ) {
						$hits[ "{$label}\n{$where}" ] = "Canary \"{$label}\" leaked into {$where}.";
					}
				}
			}
		}
		return array_values( $hits );
	}

	/**
	 * The forms of a canary the scan compares: raw; JSON-escaped by
	 * json_encode() with and without escaped slashes and unicode, with the
	 * JSON_HEX_* flags, and with every byte as \u00XX; base64, standard and
	 * URL-safe, with and without padding; URL-encoded (RFC 3986 and form);
	 * HTML-escaped (HTML 4 and HTML5 quote entities).
	 *
	 * @return string[]
	 */
	private function forms( string $value ): array {
		$base64 = base64_encode( $value ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode
		$forms  = array(
			$value,
			$base64,
			rtrim( $base64, '=' ),
			strtr( $base64, '+/', '-_' ),
			rtrim( strtr( $base64, '+/', '-_' ), '=' ),
			rawurlencode( $value ),
			urlencode( $value ),
			htmlspecialchars( $value, ENT_QUOTES ),
			htmlspecialchars( $value, ENT_QUOTES | ENT_HTML5 ),
		);
		foreach ( array( 0, JSON_UNESCAPED_SLASHES, JSON_UNESCAPED_UNICODE, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT ) as $flags ) {
			$forms[] = substr( (string) json_encode( $value, $flags ), 1, -1 ); // phpcs:ignore WordPress.WP.AlternativeFunctions.json_encode_json_encode
		}
		foreach ( array( '\\u%04x', '\\u%04X' ) as $format ) {
			$forms[] = implode( '', array_map( static fn( string $byte ): string => sprintf( $format, ord( $byte ) ), str_split( $value ) ) );
		}
		return array_values( array_unique( $forms ) );
	}

	/**
	 * One output as text to scan.
	 *
	 * @param mixed $output Output.
	 */
	private function scan_text( $output ): string {
		$json = wp_json_encode( $output );
		if ( false === $json ) {
			$this->fail( 'An output could not be encoded for the canary scan.' );
		}
		$strings = array();
		$this->collect_strings( json_decode( $json, true ), $strings );
		return $json . "\n" . implode( "\n", $strings );
	}

	/**
	 * Every key and string in a decoded value, decoding strings that hold JSON.
	 *
	 * @param mixed    $value   Decoded value.
	 * @param string[] $strings Collected strings.
	 */
	private function collect_strings( $value, array &$strings ): void {
		if ( is_array( $value ) ) {
			foreach ( $value as $key => $item ) {
				$strings[] = (string) $key;
				$this->collect_strings( $item, $strings );
			}
			return;
		}
		if ( ! is_string( $value ) ) {
			return;
		}
		$strings[] = $value;
		if ( in_array( substr( ltrim( $value ), 0, 1 ), array( '{', '[', '"' ), true ) ) {
			$decoded = json_decode( $value, true );
			if ( null !== $decoded && $decoded !== $value ) {
				$this->collect_strings( $decoded, $strings );
			}
		}
	}

	/**
	 * Seed random canaries into every secret and every non-public place an
	 * XFN relationship can live. Values are generated per run, kept in
	 * $this->canaries (read only after the run, since pre_option keeps adding
	 * to it) and never printed; assertions name only the label.
	 *
	 * The plugin stores no tokens, keys or credentials of its own (its only
	 * options are xfn_feature_flags and xfn_link_extension_options), so the
	 * secrets seeded here are WordPress's own plus any option whose name reads
	 * as a secret.
	 *
	 * @return array<string, int> Label => fixture post ID.
	 */
	private function seed_canaries(): array {
		foreach ( array_slice( self::ROLES, 1 ) as $role ) {
			$app = WP_Application_Passwords::create_new_application_password( $this->users[ $role ], array( 'name' => 'Ability surface canary' ) );
			$this->assertNotWPError( $app );
			$this->canaries[ "application password {$role}" ]      = $app[0];
			$this->canaries[ "application password hash {$role}" ] = $app[1]['password'];
			$this->canaries[ "session token {$role}" ]             = WP_Session_Tokens::get_instance( $this->users[ $role ] )->create( time() + HOUR_IN_SECONDS );
		}

		update_option( 'lexfn_canary_webhook_secret', $this->canary( 'option lexfn_canary_webhook_secret' ) );
		update_option( 'lexfn_canary_api_key', $this->canary( 'option lexfn_canary_api_key' ) );
		add_filter(
			'pre_option',
			function ( $pre, $option ) {
				if ( preg_match( '/(token|secret|api_?key|password|credential|webhook)/i', $option ) && ! str_starts_with( $option, 'lexfn_canary_' ) && ! str_contains( $option, self::STORE_KEY ) ) {
					return $this->canaries[ "option {$option}" ] ?? $this->canary( "option {$option}" );
				}
				return $pre;
			},
			10,
			2
		);

		// One canary in each store the scan covers, with characters every
		// escaping form changes: user meta per user, an option-backed transient
		// and an object cache entry. Each read path must return it.
		foreach ( array_slice( self::ROLES, 1 ) as $role ) {
			update_user_meta( $this->users[ $role ], self::STORE_KEY, $this->canary( "user meta {$role}", true ) );
		}
		set_transient( self::STORE_KEY, $this->canary( 'transient', true ), HOUR_IN_SECONDS );
		wp_cache_set( self::STORE_KEY, $this->canary( 'object cache', true ), self::STORE_GROUP );
		$author = $this->users['author'];
		$this->assertTrue( get_user_meta( $author, self::STORE_KEY, true ) === $this->canaries['user meta author'], 'Keyed user meta read missed the canary.' );
		$this->assertTrue( ( get_user_meta( $author )[ self::STORE_KEY ][0] ?? null ) === $this->canaries['user meta author'], 'Bulk user meta read missed the canary.' );
		$this->assertNotTrue( wp_using_ext_object_cache(), 'Transients are option-backed only without an external object cache.' );
		$this->assertTrue( get_option( '_transient_' . self::STORE_KEY ) === $this->canaries['transient'], 'The transient canary is not stored as an option.' );
		$this->assertTrue( wp_cache_get( self::STORE_KEY, self::STORE_GROUP ) === $this->canaries['object cache'], 'Object cache canary did not persist.' );

		// Non-public posts whose links must never surface through an ability.
		$draft_url     = 'https://' . strtolower( $this->canary( 'draft link url' ) ) . '.example.com/';
		$private_url   = 'https://' . strtolower( $this->canary( 'private link url' ) ) . '.example.com/';
		$protected_url = 'https://' . strtolower( $this->canary( 'password-protected link url' ) ) . '.example.com/';
		$post_password = $this->canary( 'post password' );

		// Canary URLs are lowercased by the host; keep the stored form as the needle.
		foreach ( array( 'draft link url', 'private link url', 'password-protected link url' ) as $label ) {
			$this->canaries[ $label ] = strtolower( $this->canaries[ $label ] );
		}

		$post_ids = array(
			'published'          => $this->published_id,
			'draft'              => $this->create_linked_post( 'draft', $draft_url ),
			'private'            => $this->create_linked_post( 'private', $private_url ),
			'password-protected' => $this->create_linked_post( 'publish', $protected_url, array( 'post_password' => $post_password ) ),
		);
		XFN_Content_Scanner::invalidate_cache();

		return $post_ids;
	}
}
