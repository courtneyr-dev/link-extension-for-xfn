<?php
namespace LinkExtensionForXFN\Tests\Integration;

use WP_UnitTestCase;

/**
 * The XFN blocks inherit the active theme: block supports reach the front
 * end, and the front-end stylesheets carry no color, font-family, or pixel
 * font-size literals of their own.
 */
class ThemeNeutralBlocksTest extends WP_UnitTestCase {

	public function blocks(): array {
		return array(
			'badge'     => array( 'xfn/relationship-badge' ),
			'blogroll'  => array( 'xfn/blogroll' ),
			'directory' => array( 'xfn/relationship-directory' ),
		);
	}

	/**
	 * @dataProvider blocks
	 */
	public function test_block_supports_render_on_the_front_end( string $name ): void {
		$attributes = array(
			'backgroundColor' => 'accent-1',
			'textColor'       => 'contrast',
			'fontSize'        => 'small',
			'style'           => array(
				'spacing' => array( 'padding' => array( 'top' => '11px' ) ),
				'border'  => array(
					'width' => '3px',
					'style' => 'solid',
				),
			),
		);

		$html = do_blocks( sprintf( '<!-- wp:%s %s /-->', $name, wp_json_encode( $attributes ) ) );

		$this->assertStringContainsString( 'has-accent-1-background-color', $html );
		$this->assertStringContainsString( 'has-contrast-color', $html );
		$this->assertStringContainsString( 'has-small-font-size', $html );
		$this->assertStringContainsString( 'padding-top:11px', $html );
		$this->assertStringContainsString( 'border-width:3px', $html );
	}

	public function front_stylesheets(): array {
		return array(
			'badge'     => array( 'build/blocks/relationship-badge/style-index.css' ),
			'blogroll'  => array( 'build/blocks/blogroll/style-index.css' ),
			'directory' => array( 'build/blocks/relationship-directory/style-index.css' ),
			'tooltip'   => array( 'build/interactivity/tooltip.css' ),
		);
	}

	/**
	 * @dataProvider front_stylesheets
	 */
	public function test_front_stylesheet_has_no_color_or_font_literals( string $path ): void {
		$css = (string) file_get_contents( dirname( __DIR__, 3 ) . '/' . $path ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local build file.
		$css = (string) preg_replace( '#/\*.*?\*/#s', '', $css );
		// Forced-colors rules use system colors on purpose.
		$css = (string) preg_replace( '/@media\s*\(forced-colors:\s*active\)\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/', '', $css );

		$this->assertDoesNotMatchRegularExpression( '/#[0-9a-f]{3,8}\b/i', $css, 'Hex color literal' );
		$this->assertDoesNotMatchRegularExpression( '/\b(?:rgba?|hsla?)\(/i', $css, 'Functional color literal' );
		$this->assertDoesNotMatchRegularExpression( '/font-family\s*:\s*(?!inherit\b)/i', $css, 'Hard-coded font family' );
		$this->assertDoesNotMatchRegularExpression( '/font-size\s*:\s*[\d.]+px/i', $css, 'Pixel font size' );
	}
}
