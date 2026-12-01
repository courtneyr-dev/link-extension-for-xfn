<?php
/**
 * XFN-02: the settings screen's title, section and field label are in
 * sentence case.
 *
 * @package LinkExtensionForXFN
 */

/**
 * Renders the real settings registrations and reads the copy back.
 */
class SettingsCopyTest extends WP_UnitTestCase {

	public function set_up() {
		parent::set_up();
		require_once ABSPATH . 'wp-admin/includes/plugin.php';
		require_once ABSPATH . 'wp-admin/includes/template.php';
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'administrator' ] ) );
	}

	public function test_page_title_is_in_sentence_case() {
		global $submenu;
		XFN_Link_Extension::get_instance()->add_settings_page();

		$titles = [];
		foreach ( $submenu['options-general.php'] ?? [] as $item ) {
			if ( 'xfn-link-extension' === $item[2] ) {
				$titles[] = $item[3];
			}
		}
		$this->assertSame( [ 'Link Extension for XFN settings' ], $titles );
	}

	public function test_section_and_field_are_in_sentence_case() {
		XFN_Link_Extension::get_instance()->register_settings();

		ob_start();
		do_settings_sections( 'xfn-link-extension' );
		$html = (string) ob_get_clean();

		$this->assertNotSame( '', trim( $html ), 'the settings sections rendered' );
		$this->assertMatchesRegularExpression( '#<h2[^>]*>Interface options</h2>#', $html );
		$this->assertStringNotContainsString( 'Interface Options', $html );
		$this->assertMatchesRegularExpression( '#<th scope="row">\s*(<label[^>]*>)?Inspector controls(</label>)?\s*</th>#', $html );
	}
}
