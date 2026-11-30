<?php
namespace LinkExtensionForXFN\Tests\Unit;

use PHPUnit\Framework\TestCase;

class PillCustomPropertiesTest extends TestCase {

	private string $css;

	protected function setUp(): void {
		$path      = dirname( __DIR__, 3 ) . '/build/blocks/blogroll/style-index.css';
		$this->css = strtolower( preg_replace( '/\s+/', '', file_get_contents( $path ) ) );
	}

	public function test_base_pill_rule_uses_custom_properties_with_text_color_fallbacks(): void {
		$body = $this->get_rule_body( '.xfn-pill' );

		$this->assertStringContainsString( 'background:var(--xfn-pill-bg,color-mix(insrgb,currentcolor8%,transparent))', $body );
		$this->assertStringContainsString( 'border:1pxsolidvar(--xfn-pill-border,currentcolor)', $body );
		$this->assertStringContainsString( 'color:var(--xfn-pill-color,currentcolor)', $body );
		$this->assertStringContainsString( 'display:inline-flex', $body );
	}

	public function test_relationship_classes_leave_colors_to_the_theme(): void {
		foreach ( array( 'friend', 'met', 'co-worker', 'neighbor', 'kin', 'muse', 'me' ) as $relationship ) {
			$this->assertStringNotContainsString( '.xfn-pill-' . $relationship . '{', $this->css, $relationship );
			$this->assertStringNotContainsString( '.xfn-pill-' . $relationship . ',', $this->css, $relationship );
		}
	}

	private function get_rule_body( string $selector ): string {
		$matches = array();
		$this->assertSame(
			1,
			preg_match( '/(?:^|})' . preg_quote( $selector, '/' ) . '\{([^{}]*)\}/', $this->css, $matches ),
			'Selector not found: ' . $selector
		);

		return $matches[1];
	}
}
