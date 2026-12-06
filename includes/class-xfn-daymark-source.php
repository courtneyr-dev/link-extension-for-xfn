<?php
/**
 * Daymark as an optional, explicitly selected source for the XFN Blogroll.
 *
 * Daymark keeps the sites a person follows in its own subscriptions table
 * and a rel=me profile URL in user meta. Both are private unless someone
 * chooses to publish them. This adapter reads them, never writes them, and
 * adds to the XFN Blogroll block only the subscriptions and identity links
 * the site owner ticked on Settings -> Link Extension for XFN:
 *
 * - A selected subscription is listed under "Following" with no rel
 *   attribute. Following a feed says nothing about a social relationship,
 *   so no XFN value is inferred from it.
 * - A selected person's Daymark rel=me URL is listed under "me" with
 *   rel="me", unless a curated rel=me link already has that exact URL.
 *   The settings form posts the URL it showed beside each person, and a
 *   save approves a URL only when that matches the person's current one.
 *   A URL changed later, or between page load and save, stays off the
 *   page until the site owner saves a page that showed it.
 *
 * Turning the source off renders the curated blogroll exactly as before and
 * keeps the selection for next time. Daymark's own Blogroll block, OPML file
 * and rel="blogroll" head link follow Daymark's settings, not this one.
 *
 * @package LinkExtensionForXFN
 * @since   1.2.0
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Reads selected Daymark subscriptions and rel=me links for the XFN Blogroll.
 */
final class XFN_Daymark_Source {

	/**
	 * Option holding the site owner's choice.
	 */
	public const OPTION = 'lexfn_daymark_source';

	/**
	 * Daymark's user meta key for a rel=me URL (Daymark_Microformats::REL_ME_META_KEY in 0.23.0).
	 */
	private const REL_ME_META_KEY = 'daymark_rel_me_url';

	/**
	 * Settings page and section the fields render on.
	 */
	private const PAGE    = 'xfn-link-extension';
	private const SECTION = 'xfn_daymark_sources';

	/**
	 * Register the option so its sanitizer runs on every write.
	 */
	public static function init(): void {
		add_action( 'init', [ __CLASS__, 'register_setting' ] );
	}

	/**
	 * Register the option in the plugin's settings group.
	 */
	public static function register_setting(): void {
		register_setting(
			'xfn_link_extension_settings',
			self::OPTION,
			[
				'type'              => 'object',
				'sanitize_callback' => [ __CLASS__, 'sanitize' ],
				'default'           => self::defaults(),
				'show_in_rest'      => false,
			]
		);
	}

	/**
	 * The choice before anyone saves one: off, nothing selected.
	 *
	 * @return array{enabled: bool, subscriptions: int[], identities: int[], identity_urls: array<int, string>}
	 */
	public static function defaults(): array {
		return [
			'enabled'       => false,
			'subscriptions' => [],
			'identities'    => [],
			'identity_urls' => [],
		];
	}

	/**
	 * Sanitize a saved choice.
	 *
	 * The settings form always posts `present` with the Daymark section. A
	 * save without it (the form rendered while Daymark was inactive) keeps
	 * the stored choice rather than clearing it. A value that already has a
	 * boolean `enabled` was sanitized once: on a first save, update_option()
	 * sanitizes and then add_option() sanitizes the result again.
	 *
	 * A selected person's current Daymark rel=me URL is approved only when
	 * the input carries that same URL: the one the form showed, or the one
	 * an already-clean value recorded. Otherwise a form save keeps the
	 * previous approval, and an already-clean value approves nothing.
	 *
	 * @param mixed $input Raw value.
	 * @return array{enabled: bool, subscriptions: int[], identities: int[], identity_urls: array<int, string>}
	 */
	public static function sanitize( $input ): array {
		$from_form     = is_array( $input ) && isset( $input['present'] );
		$already_clean = is_array( $input ) && ! $from_form && isset( $input['enabled'] ) && is_bool( $input['enabled'] );

		if ( ! $from_form && ! $already_clean ) {
			return self::get_settings();
		}

		$identities    = self::sanitize_ids( $input['identities'] ?? [] );
		$claimed       = is_array( $input['identity_urls'] ?? null ) ? $input['identity_urls'] : [];
		$previous      = $from_form ? self::get_settings()['identity_urls'] : [];
		$identity_urls = [];
		foreach ( $identities as $user_id ) {
			$url = self::rel_me_url( $user_id );
			if ( '' !== $url && ( $claimed[ $user_id ] ?? null ) === $url ) {
				$identity_urls[ $user_id ] = $url;
			} elseif ( isset( $previous[ $user_id ] ) ) {
				$identity_urls[ $user_id ] = $previous[ $user_id ];
			}
		}

		return [
			'enabled'       => ! empty( $input['enabled'] ),
			'subscriptions' => self::sanitize_ids( $input['subscriptions'] ?? [] ),
			'identities'    => $identities,
			'identity_urls' => $identity_urls,
		];
	}

	/**
	 * Keep positive integer IDs, once each, in the order given.
	 *
	 * @param mixed $ids Raw IDs.
	 * @return int[]
	 */
	private static function sanitize_ids( $ids ): array {
		$clean = [];
		foreach ( (array) $ids as $id ) {
			if ( is_int( $id ) || ( is_string( $id ) && ctype_digit( $id ) ) ) {
				$id = (int) $id;
				if ( $id > 0 ) {
					$clean[ $id ] = $id;
				}
			}
		}
		return array_values( $clean );
	}

	/**
	 * The stored choice, normalized.
	 *
	 * @return array{enabled: bool, subscriptions: int[], identities: int[], identity_urls: array<int, string>}
	 */
	public static function get_settings(): array {
		$stored = get_option( self::OPTION, [] );
		$stored = is_array( $stored ) ? $stored : [];

		$identities    = self::sanitize_ids( $stored['identities'] ?? [] );
		$stored_urls   = is_array( $stored['identity_urls'] ?? null ) ? $stored['identity_urls'] : [];
		$identity_urls = [];
		foreach ( $identities as $user_id ) {
			if ( isset( $stored_urls[ $user_id ] ) && is_string( $stored_urls[ $user_id ] ) && '' !== $stored_urls[ $user_id ] ) {
				$identity_urls[ $user_id ] = $stored_urls[ $user_id ];
			}
		}

		return [
			'enabled'       => ! empty( $stored['enabled'] ),
			'subscriptions' => self::sanitize_ids( $stored['subscriptions'] ?? [] ),
			'identities'    => $identities,
			'identity_urls' => $identity_urls,
		];
	}

	/**
	 * Daymark's subscriptions store, or null when Daymark isn't loaded.
	 *
	 * @return object|null
	 */
	private static function store() {
		if ( ! is_callable( [ 'Daymark_Plugin', 'instance' ] ) ) {
			return null;
		}

		$plugin = call_user_func( [ 'Daymark_Plugin', 'instance' ] );
		$store  = is_object( $plugin ) && isset( $plugin->subscriptions ) ? $plugin->subscriptions : null;

		return is_object( $store ) && method_exists( $store, 'get_active' ) ? $store : null;
	}

	/**
	 * Whether Daymark is loaded with a subscriptions store this adapter can read.
	 */
	public static function is_available(): bool {
		return null !== self::store();
	}

	/**
	 * Daymark's active subscriptions keyed by ID, read-only.
	 *
	 * @return array<int, array<string, mixed>>
	 */
	private static function active_subscriptions(): array {
		$store = self::store();
		if ( null === $store ) {
			return [];
		}

		$rows = [];
		foreach ( (array) $store->get_active() as $row ) {
			if ( is_array( $row ) && isset( $row['id'] ) ) {
				$rows[ (int) $row['id'] ] = $row;
			}
		}
		return $rows;
	}

	/**
	 * Selected subscriptions Daymark still has but doesn't mark active,
	 * keyed by ID, so a save doesn't drop one that is failing for now.
	 *
	 * @param int[] $ids    Selected IDs.
	 * @param array $active Active subscriptions keyed by ID.
	 * @return array<int, array<string, mixed>>
	 */
	private static function inactive_selected( array $ids, array $active ): array {
		$store = self::store();
		if ( null === $store || ! method_exists( $store, 'get' ) ) {
			return [];
		}

		$rows = [];
		foreach ( $ids as $id ) {
			if ( isset( $active[ $id ] ) ) {
				continue;
			}
			$row = $store->get( $id );
			if ( is_array( $row ) ) {
				$rows[ $id ] = $row;
			}
		}
		return $rows;
	}

	/**
	 * A URL that may be published: http or https, a host, no login details,
	 * and, through Daymark's own check when present, no token-like query.
	 *
	 * @param string $url Candidate URL.
	 * @return string Sanitized URL, or '' when it may not be published.
	 */
	private static function public_url( string $url ): string {
		$parts = wp_parse_url( $url );
		if ( ! is_array( $parts ) || empty( $parts['host'] ) || isset( $parts['user'] ) || isset( $parts['pass'] )
			|| ! in_array( strtolower( (string) ( $parts['scheme'] ?? '' ) ), [ 'http', 'https' ], true )
		) {
			return '';
		}

		if ( is_callable( [ 'Daymark_Subscription_OPML', 'is_public_feed_url' ] ) ) {
			if ( ! call_user_func( [ 'Daymark_Subscription_OPML', 'is_public_feed_url' ], $url ) ) {
				return '';
			}
		} elseif ( ! empty( $parts['query'] ) ) {
			return '';
		}

		return esc_url_raw( $url, [ 'http', 'https' ] );
	}

	/**
	 * The rel=me URL a user saved in Daymark, if any.
	 *
	 * @param int $user_id User ID.
	 */
	private static function rel_me_url( int $user_id ): string {
		$key   = defined( 'Daymark_Microformats::REL_ME_META_KEY' ) ? (string) constant( 'Daymark_Microformats::REL_ME_META_KEY' ) : self::REL_ME_META_KEY;
		$value = get_user_meta( $user_id, $key, true );

		return is_string( $value ) ? $value : '';
	}

	/**
	 * Selected Daymark subscriptions that are active and publishable.
	 *
	 * @return array<int, array{url: string, rels: string[]}>
	 */
	public static function subscription_entries(): array {
		$settings = self::get_settings();
		if ( ! $settings['enabled'] || empty( $settings['subscriptions'] ) ) {
			return [];
		}

		$active  = self::active_subscriptions();
		$entries = [];
		foreach ( $settings['subscriptions'] as $id ) {
			if ( ! isset( $active[ $id ] ) ) {
				continue;
			}
			$url = self::public_url( (string) ( $active[ $id ]['site_url'] ?? '' ) );
			if ( '' !== $url ) {
				$entries[] = [
					'url'  => $url,
					'rels' => [],
				];
			}
		}
		return $entries;
	}

	/**
	 * Selected people's Daymark rel=me URLs, once each, while each still
	 * matches the URL recorded when the selection was saved.
	 *
	 * @param string[] $exclude URLs already listed as rel=me, compared exactly.
	 * @return array<int, array{url: string, rels: string[]}>
	 */
	public static function identity_entries( array $exclude = [] ): array {
		$settings = self::get_settings();
		if ( ! $settings['enabled'] || empty( $settings['identities'] ) || ! self::is_available() ) {
			return [];
		}

		$seen    = array_fill_keys( $exclude, true );
		$entries = [];
		foreach ( $settings['identities'] as $user_id ) {
			$current = self::rel_me_url( $user_id );
			if ( ! get_userdata( $user_id ) || '' === $current || ( $settings['identity_urls'][ $user_id ] ?? '' ) !== $current ) {
				continue;
			}
			$url = self::public_url( $current );
			if ( '' === $url || isset( $seen[ $url ] ) ) {
				continue;
			}
			$seen[ $url ] = true;
			$entries[]    = [
				'url'  => $url,
				'rels' => [ 'me' ],
			];
		}
		return $entries;
	}

	/**
	 * Add the settings section while Daymark is available.
	 */
	public static function add_settings_fields(): void {
		if ( ! self::is_available() ) {
			return;
		}

		add_settings_section(
			self::SECTION,
			__( 'Daymark sources', 'link-extension-for-xfn' ),
			[ __CLASS__, 'render_section' ],
			self::PAGE
		);

		add_settings_field(
			'lexfn_daymark_source_enabled',
			__( 'XFN Blogroll', 'link-extension-for-xfn' ),
			[ __CLASS__, 'render_enabled_field' ],
			self::PAGE,
			self::SECTION
		);

		add_settings_field(
			'lexfn_daymark_source_subscriptions',
			__( 'Subscriptions', 'link-extension-for-xfn' ),
			[ __CLASS__, 'render_subscriptions_field' ],
			self::PAGE,
			self::SECTION
		);

		add_settings_field(
			'lexfn_daymark_source_identities',
			__( 'Identity links', 'link-extension-for-xfn' ),
			[ __CLASS__, 'render_identities_field' ],
			self::PAGE,
			self::SECTION
		);
	}

	/**
	 * Section description.
	 */
	public static function render_section(): void {
		?>
		<p><?php esc_html_e( 'Daymark subscriptions and rel=me links stay private unless you select them here. Selected subscriptions appear under Following with no XFN relationship. Daymark\'s own Blogroll block, OPML file and blogroll link follow Daymark\'s settings, not these.', 'link-extension-for-xfn' ); ?></p>
		<input type="hidden" name="<?php echo esc_attr( self::OPTION ); ?>[present]" value="1" />
		<?php
	}

	/**
	 * The on/off switch.
	 */
	public static function render_enabled_field(): void {
		$settings = self::get_settings();
		?>
		<label>
			<input type="checkbox" name="<?php echo esc_attr( self::OPTION ); ?>[enabled]" value="1" <?php checked( $settings['enabled'] ); ?> />
			<?php esc_html_e( 'Add the selected Daymark sources to the XFN Blogroll block', 'link-extension-for-xfn' ); ?>
		</label>
		<?php
	}

	/**
	 * One checkbox per active subscription, labeled by title and host only,
	 * then any selected subscription Daymark doesn't mark active.
	 */
	public static function render_subscriptions_field(): void {
		$ids      = self::get_settings()['subscriptions'];
		$selected = array_fill_keys( $ids, true );
		$active   = self::active_subscriptions();
		$inactive = self::inactive_selected( $ids, $active );
		?>
		<fieldset>
			<legend class="screen-reader-text"><?php esc_html_e( 'Subscriptions to publish', 'link-extension-for-xfn' ); ?></legend>
			<?php if ( empty( $active ) && empty( $inactive ) ) : ?>
				<p><?php esc_html_e( 'No active Daymark subscriptions.', 'link-extension-for-xfn' ); ?></p>
			<?php endif; ?>
			<?php foreach ( $active + $inactive as $id => $row ) : ?>
				<?php
				$host  = wp_parse_url( (string) ( $row['site_url'] ?? '' ), PHP_URL_HOST );
				$host  = is_string( $host ) ? $host : '';
				$title = trim( (string) ( $row['site_title'] ?? '' ) );
				$label = '' !== $title && '' !== $host ? $title . ' (' . $host . ')' : ( '' !== $title ? $title : $host );
				?>
				<label>
					<input type="checkbox" name="<?php echo esc_attr( self::OPTION ); ?>[subscriptions][]" value="<?php echo esc_attr( (string) $id ); ?>" <?php checked( isset( $selected[ $id ] ) ); ?> />
					<?php echo esc_html( $label ); ?>
					<?php if ( isset( $inactive[ $id ] ) ) : ?>
						<?php esc_html_e( '(not active in Daymark; kept selected and published again once Daymark marks it active)', 'link-extension-for-xfn' ); ?>
					<?php endif; ?>
				</label><br />
			<?php endforeach; ?>
		</fieldset>
		<?php
	}

	/**
	 * One checkbox per user with a Daymark rel=me URL, plus a hidden field
	 * with the URL shown, so a save approves only what the owner saw.
	 */
	public static function render_identities_field(): void {
		$settings = self::get_settings();
		$selected = array_fill_keys( $settings['identities'], true );
		$key      = defined( 'Daymark_Microformats::REL_ME_META_KEY' ) ? (string) constant( 'Daymark_Microformats::REL_ME_META_KEY' ) : self::REL_ME_META_KEY;
		$users    = get_users(
			[
				'meta_key'     => $key, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- Admin screen only; lists the few users with a rel=me URL.
				'meta_compare' => 'EXISTS',
				'fields'       => [ 'ID', 'display_name' ],
				'number'       => 200,
			]
		);
		?>
		<fieldset>
			<legend class="screen-reader-text"><?php esc_html_e( 'Identity links to publish', 'link-extension-for-xfn' ); ?></legend>
			<?php $listed = 0; ?>
			<?php foreach ( $users as $user ) : ?>
				<?php
				$url = self::rel_me_url( (int) $user->ID );
				if ( '' === $url ) {
					continue;
				}
				++$listed;
				?>
				<input type="hidden" name="<?php echo esc_attr( self::OPTION ); ?>[identity_urls][<?php echo esc_attr( (string) $user->ID ); ?>]" value="<?php echo esc_attr( $url ); ?>" />
				<label>
					<input type="checkbox" name="<?php echo esc_attr( self::OPTION ); ?>[identities][]" value="<?php echo esc_attr( (string) $user->ID ); ?>" <?php checked( isset( $selected[ (int) $user->ID ] ) ); ?> />
					<?php echo esc_html( $user->display_name . ': ' . $url ); ?>
					<?php if ( isset( $selected[ (int) $user->ID ] ) && ( $settings['identity_urls'][ (int) $user->ID ] ?? '' ) !== $url ) : ?>
						<?php esc_html_e( '(not yet approved; save this page to publish this URL)', 'link-extension-for-xfn' ); ?>
					<?php endif; ?>
				</label><br />
			<?php endforeach; ?>
			<?php if ( 0 === $listed ) : ?>
				<p><?php esc_html_e( 'No user has a Daymark rel=me link.', 'link-extension-for-xfn' ); ?></p>
			<?php endif; ?>
		</fieldset>
		<?php
	}
}
