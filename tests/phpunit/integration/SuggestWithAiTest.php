<?php
/**
 * xfn/suggest-relationship through WordPress core's own AI Client.
 *
 * @package LinkExtensionForXFN
 */

namespace LinkExtensionForXFN\Tests\Integration;

use WP_Error;
use WP_UnitTestCase;
use XFN_Content_Scanner;
use XFN_Fake_Text_Provider;

/**
 * Only the provider at the far end is fake, so these run the same core code a
 * paid call would. A filter refuses and counts any real request.
 */
class SuggestWithAiTest extends WP_UnitTestCase {

	private const URL = 'https://github.com/alice';

	private int $user_id = 0;

	private int $requests = 0;

	public function set_up(): void {
		parent::set_up();
		if ( ! function_exists( 'wp_ai_client_prompt' ) ) {
			$this->markTestSkipped( 'The AI Client arrived in WordPress 7.0.' );
		}
		$this->requests = 0;
		add_filter(
			'pre_http_request',
			function () {
				++$this->requests;
				return new WP_Error( 'offline', 'No outgoing requests in this test.' );
			}
		);
		$this->user_id = self::factory()->user->create( array( 'role' => 'author' ) );
		wp_set_current_user( $this->user_id );
		XFN_Fake_Text_Provider::install();
		update_option( 'lexfn_enable_ai', true );
	}

	public function tear_down(): void {
		if ( class_exists( \WordPress\AiClient\AiClient::class ) ) {
			XFN_Fake_Text_Provider::uninstall();
		}
		parent::tear_down();
	}

	public function test_returns_the_providers_suggestions(): void {
		$this->answer_with(
			array(
				array(
					'rel'        => 'friend',
					'confidence' => 0.9,
					'reason'     => 'They met at a conference.',
				),
			)
		);

		$this->assertSame(
			array(
				'suggestions' => array(
					array(
						'rel'        => 'friend',
						'confidence' => 0.9,
						'reason'     => 'They met at a conference.',
					),
				),
				'source'      => 'ai',
			),
			$this->suggest()
		);
		$this->assertCount( 1, XFN_Fake_Text_Provider::$prompts );
		$this->assertStringContainsString( self::URL, XFN_Fake_Text_Provider::$prompts[0] );
		$this->assertSame(
			XFN_Content_Scanner::VALID_XFN,
			XFN_Fake_Text_Provider::$schemas[0]['properties']['suggestions']['items']['properties']['rel']['enum']
		);
		$this->assertSame( 0, $this->requests );
	}

	/** A value outside XFN 1.1 is dropped, and the rest still comes back as a list. */
	public function test_drops_values_that_are_not_xfn(): void {
		$this->answer_with(
			array(
				array(
					'rel'        => 'bestie',
					'confidence' => 1,
					'reason'     => 'Not an XFN value.',
				),
				'not an object',
				array(
					'rel'        => 'met',
					'confidence' => 7,
					'reason'     => array( 'not text' ),
				),
			)
		);

		$this->assertSame(
			array(
				array(
					'rel'        => 'met',
					'confidence' => 1.0,
					'reason'     => '',
				),
			),
			$this->suggest()['suggestions']
		);
	}

	/**
	 * With AI off, nothing is sent and nothing counts toward the hourly limit.
	 *
	 * @dataProvider ways_to_have_no_ai
	 */
	public function test_uses_heuristics_without_ai( callable $turn_off ): void {
		$turn_off();

		$this->assertSame( 'heuristics', $this->suggest()['source'] );
		$this->assertSame( array(), XFN_Fake_Text_Provider::$prompts );
		$this->assertFalse( $this->count_this_hour() );
		$this->assertSame( 0, $this->requests );
	}

	public static function ways_to_have_no_ai(): array {
		return array(
			'no provider is set up'        => array( static fn() => XFN_Fake_Text_Provider::install( false ) ),
			'the site turns AI off'        => array( static fn() => add_filter( 'wp_supports_ai', '__return_false' ) ),
			'a filter prevents the prompt' => array( static fn() => add_filter( 'wp_ai_client_prevent_prompt', '__return_true' ) ),
		);
	}

	/**
	 * WP-CLI stores what someone types as text, so `wp option update
	 * lexfn_enable_ai false` stores the word "false". That must read as off:
	 * a prompt sends data out and can cost money.
	 *
	 * @dataProvider switch_values
	 *
	 * @param mixed $value    Stored value, or null for no option at all.
	 * @param bool  $sends_it Whether a prompt reaches the provider.
	 */
	public function test_the_switch_reads_what_people_type( $value, bool $sends_it ): void {
		delete_option( 'lexfn_enable_ai' );
		if ( null !== $value ) {
			update_option( 'lexfn_enable_ai', $value );
			// Read it back from the database, as the next request would.
			wp_cache_flush();
		}

		$this->suggest();

		$this->assertCount( $sends_it ? 1 : 0, XFN_Fake_Text_Provider::$prompts );
		$this->assertSame( $sends_it ? 1 : 0, (int) $this->count_this_hour() );
		$this->assertSame( 0, $this->requests );
	}

	public static function switch_values(): array {
		return array(
			'never set'       => array( null, false ),
			'the word false'  => array( 'false', false ),
			'the word no'     => array( 'no', false ),
			'the word off'    => array( 'off', false ),
			'a typed 0'       => array( '0', false ),
			'false from code' => array( false, false ),
			'an unknown word' => array( 'maybe', false ),
			'a typed 1'       => array( '1', true ),
			'the word true'   => array( 'true', true ),
			'true from code'  => array( true, true ),
		);
	}

	/** A call that reached the provider counts, even when the answer is no use. */
	public function test_falls_back_when_the_provider_fails(): void {
		XFN_Fake_Text_Provider::$throw = 'Provider said sk-secret-123';
		$result                        = $this->suggest();
		$this->assertSame( 'heuristics', $result['source'] );
		$this->assertStringNotContainsString( 'sk-secret-123', (string) wp_json_encode( $result ) );

		XFN_Fake_Text_Provider::reset();
		XFN_Fake_Text_Provider::$response = 'Sure! Here are some ideas.';
		$this->assertSame( 'heuristics', $this->suggest()['source'] );

		$this->assertSame( 2, (int) $this->count_this_hour() );
	}

	private function answer_with( array $suggestions ): void {
		XFN_Fake_Text_Provider::$response = (string) wp_json_encode( array( 'suggestions' => $suggestions ) );
	}

	private function suggest(): array {
		$result = wp_get_ability( 'xfn/suggest-relationship' )->execute( array( 'url' => self::URL ) );
		$this->assertNotWPError( $result );
		return $result;
	}

	private function count_this_hour() {
		return get_transient( 'xfn_suggest_rl_' . $this->user_id . '_' . floor( time() / HOUR_IN_SECONDS ) );
	}
}
