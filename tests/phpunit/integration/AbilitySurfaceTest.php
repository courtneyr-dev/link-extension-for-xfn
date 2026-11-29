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
 *    Regenerate it on purpose with XFN_UPDATE_ABILITY_SNAPSHOT=1 and review
 *    the diff like any other API change.
 * 2. Who may call what, over PHP and over the REST run route. ROLE_MATRIX is
 *    the literal expectation; writes run over REST only for roles PHP denies,
 *    so nothing mutates.
 * 3. That no read hands back a secret or non-public content, for any role.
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
	 * Abilities that only read. None carries a readonly annotation (see the
	 * snapshot), so the REST run route takes POST for them too.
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
	 * rest: HTTP status from POST /wp-abilities/v1/abilities/{name}/run, or
	 *       "skip" for a write (or the AI-backed suggest) the role may perform:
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

	/** @var array<string, int> Role => user ID (0 for anonymous). */
	private array $users = array();

	private int $published_id = 0;

	private int $draft_id = 0;

	public function set_up(): void {
		parent::set_up();

		if ( ! function_exists( 'wp_get_ability' ) ) {
			$this->markTestSkipped( 'Abilities API not available on this WordPress version (needs 6.9+).' );
		}

		\XFN_Test_AI_Client_Stub::reset();

		$this->users = array( 'anonymous' => 0 );
		foreach ( array_slice( self::ROLES, 1 ) as $role ) {
			$this->users[ $role ] = self::factory()->user->create( array( 'role' => $role ) );
		}

		$this->published_id = $this->create_linked_post( 'publish', self::LINK_URL );
		$this->draft_id     = $this->create_linked_post( 'draft', self::LINK_URL );

		rest_get_server();
	}

	public function tear_down(): void {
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
			// No xfn/ schema uses "const", so core's REST controller passes them through unchanged.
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

	// ── 3. No secrets ───────────────────────────────────────────────

	public function test_reads_never_return_a_seeded_canary(): void {
		$canaries = $this->seed_canaries();

		$haystacks = array();
		foreach ( self::ROLES as $role ) {
			$haystacks[ "surface {$role}" ] = $this->rest_get( '/wp-abilities/v1/abilities', $role )->get_data();
			foreach ( array_keys( self::ROLE_MATRIX ) as $name ) {
				$haystacks[ "rest get {$name} {$role}" ] = $this->rest_get( '/wp-abilities/v1/abilities/' . $name, $role )->get_data();
			}

			foreach ( self::READS as $name ) {
				foreach ( $this->read_inputs( $name, $canaries['post_ids'] ) as $label => $input ) {
					wp_set_current_user( $this->users[ $role ] );
					$haystacks[ "php {$name} {$label} {$role}" ] = wp_get_ability( $name )->execute( $input );
					$haystacks[ "rest {$name} {$label} {$role}" ] = $this->rest_run( $name, $input, $role )->get_data();
				}
			}
		}
		$haystacks['php surface'] = $this->build_surface();
		foreach ( array_keys( self::ROLE_MATRIX ) as $name ) {
			$ability                          = wp_get_ability( $name );
			$haystacks[ "php meta {$name}" ]  = $ability->get_meta();
			$haystacks[ "php label {$name}" ] = $ability->get_label() . ' ' . $ability->get_description();
		}

		$encoded = array_map( 'wp_json_encode', $haystacks );

		// Positive control: a read that should see the public link does, so the scan is not vacuous.
		$this->assertStringContainsString(
			wp_json_encode( self::LINK_URL ),
			$encoded['php xfn/get-relationships site-wide administrator'],
			'Site-wide scan should include the published post link.'
		);

		foreach ( $canaries['values'] as $label => $value ) {
			foreach ( $encoded as $where => $blob ) {
				// Never pass the canary value to an assertion message.
				$this->assertFalse( str_contains( (string) $blob, $value ), "Canary \"{$label}\" leaked into {$where}." );
			}
		}
	}

	// ── Helpers ─────────────────────────────────────────────────────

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
	 * A schema-valid input for each ability, aimed at $post_id.
	 */
	private function input_for( string $name, int $post_id ): array {
		$rels = array( 'friend' );

		switch ( $name ) {
			case 'xfn/set-meta-relationships':
				return array(
					'post_id'       => $post_id,
					'relationships' => array(
						array(
							'url'  => self::LINK_URL,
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
					'url'     => self::LINK_URL,
					'rels'    => $rels,
				);
			case 'xfn/remove-meta-relationship':
				return array(
					'post_id' => $post_id,
					'url'     => self::LINK_URL,
				);
			case 'xfn/validate-relationships':
				return array( 'rels' => $rels );
			case 'xfn/suggest-relationship':
				return array( 'url' => self::LINK_URL );
		}

		$this->fail( "No fixture input for {$name}." );
	}

	/**
	 * Every input a read can take on the canary fixture.
	 *
	 * @param string             $name     Ability name.
	 * @param array<string, int> $post_ids Label => post ID.
	 * @return array<string, array<string, mixed>>
	 */
	private function read_inputs( string $name, array $post_ids ): array {
		if ( 'xfn/validate-relationships' === $name ) {
			return array( 'rels' => array( 'rels' => array( 'friend', 'met' ) ) );
		}

		$inputs = array();
		foreach ( $post_ids as $label => $post_id ) {
			$inputs[ $label ] = array( 'post_id' => $post_id );
		}
		if ( 'xfn/get-relationships' === $name ) {
			$inputs['site-wide'] = array();
		}

		return $inputs;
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

		return $post_id;
	}

	private function rest_run( string $name, array $input, string $role ) {
		wp_set_current_user( $this->users[ $role ] );
		$request = new WP_REST_Request( 'POST', '/wp-abilities/v1/abilities/' . $name . '/run' );
		$request->set_header( 'Content-Type', 'application/json' );
		$request->set_body( (string) wp_json_encode( array( 'input' => (object) $input ) ) );

		return rest_get_server()->dispatch( $request );
	}

	private function rest_get( string $path, string $role ) {
		wp_set_current_user( $this->users[ $role ] );

		return rest_get_server()->dispatch( new WP_REST_Request( 'GET', $path ) );
	}

	/**
	 * Seed random canaries into every secret and every non-public place an
	 * XFN relationship can live. Values are generated per run and never
	 * printed; assertions name only the label.
	 *
	 * The plugin stores no tokens, keys or credentials of its own (its only
	 * options are xfn_feature_flags and xfn_link_extension_options), so the
	 * secrets seeded here are WordPress's own plus any option whose name reads
	 * as a secret.
	 *
	 * @return array{values: array<string, string>, post_ids: array<string, int>}
	 */
	private function seed_canaries(): array {
		$values = array();
		$make   = static function ( string $label ) use ( &$values ): string {
			$values[ $label ] = 'xfncanary' . wp_generate_password( 24, false );
			return $values[ $label ];
		};

		foreach ( array_slice( self::ROLES, 1 ) as $role ) {
			$app = WP_Application_Passwords::create_new_application_password( $this->users[ $role ], array( 'name' => 'Ability surface canary' ) );
			$this->assertNotWPError( $app );
			$values[ "application password {$role}" ]      = $app[0];
			$values[ "application password hash {$role}" ] = $app[1]['password'];
			$values[ "session token {$role}" ]             = WP_Session_Tokens::get_instance( $this->users[ $role ] )->create( time() + HOUR_IN_SECONDS );
		}

		update_option( 'lexfn_canary_webhook_secret', $make( 'option lexfn_canary_webhook_secret' ) );
		update_option( 'lexfn_canary_api_key', $make( 'option lexfn_canary_api_key' ) );
		$option_canaries = array();
		add_filter(
			'pre_option',
			static function ( $pre, $option ) use ( $make, &$option_canaries ) {
				if ( preg_match( '/(token|secret|api_?key|password|credential|webhook)/i', $option ) && ! str_starts_with( $option, 'lexfn_canary_' ) ) {
					$option_canaries[ $option ] ??= $make( "option {$option}" );
					return $option_canaries[ $option ];
				}
				return $pre;
			},
			10,
			2
		);

		// Non-public posts whose links must never surface through an ability.
		$draft_url     = 'https://' . strtolower( $make( 'draft link url' ) ) . '.example.com/';
		$private_url   = 'https://' . strtolower( $make( 'private link url' ) ) . '.example.com/';
		$protected_url = 'https://' . strtolower( $make( 'password-protected link url' ) ) . '.example.com/';
		$post_password = $make( 'post password' );

		// Canary URLs are lowercased by the host; keep the stored form as the needle.
		foreach ( array( 'draft link url', 'private link url', 'password-protected link url' ) as $label ) {
			$values[ $label ] = strtolower( $values[ $label ] );
		}

		$post_ids = array(
			'published'          => $this->published_id,
			'draft'              => $this->create_linked_post( 'draft', $draft_url ),
			'private'            => $this->create_linked_post( 'private', $private_url ),
			'password-protected' => $this->create_linked_post( 'publish', $protected_url, array( 'post_password' => $post_password ) ),
		);
		XFN_Content_Scanner::invalidate_cache();

		return array(
			'values'   => $values,
			'post_ids' => $post_ids,
		);
	}
}
