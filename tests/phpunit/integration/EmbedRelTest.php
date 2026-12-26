<?php
namespace LinkExtensionForXFN\Tests\Integration;

use WP_HTML_Tag_Processor;
use WP_UnitTestCase;

/**
 * Relationships on Embed blocks. WordPress 7.2 added padding and minimum
 * size to the block, so its figure can carry an inline style beside the class.
 */
class EmbedRelTest extends WP_UnitTestCase {

	private const STYLE = 'min-height:300px;padding-top:12px';

	public function styled_figures(): array {
		return array(
			'class first' => array( '<figure class="wp-block-embed is-type-rich" style="' . self::STYLE . '">' ),
			'style first' => array( '<figure style="' . self::STYLE . '" class="wp-block-embed is-type-rich">' ),
		);
	}

	/**
	 * @dataProvider styled_figures
	 */
	public function test_styled_embed_keeps_its_style_and_gets_the_relationship( string $figure ): void {
		$tags = new WP_HTML_Tag_Processor( $this->render( $figure, '<iframe src="https://example.com/embed"></iframe>' ) );

		$this->assertTrue( $tags->next_tag( 'figure' ) );
		$this->assertSame( 'friend met', $tags->get_attribute( 'data-xfn-rel' ) );
		$this->assertSame( self::STYLE, $tags->get_attribute( 'style' ) );
		$this->assertTrue( $tags->has_class( 'wp-block-embed' ) );
		$this->assertTrue( $tags->next_tag( 'iframe' ) );
	}

	/**
	 * @dataProvider styled_figures
	 */
	public function test_styled_embed_with_a_link_puts_the_relationship_on_the_link( string $figure ): void {
		$tags = new WP_HTML_Tag_Processor( $this->render( $figure, '<a href="https://example.com/post" rel="nofollow">Post</a>' ) );

		$this->assertTrue( $tags->next_tag( 'figure' ) );
		$this->assertSame( self::STYLE, $tags->get_attribute( 'style' ) );
		$this->assertNull( $tags->get_attribute( 'data-xfn-rel' ) );

		$this->assertTrue( $tags->next_tag( 'a' ) );
		$this->assertEqualsCanonicalizing(
			array( 'friend', 'met', 'nofollow' ),
			explode( ' ', (string) $tags->get_attribute( 'rel' ) )
		);
	}

	private function render( string $figure, string $inner ): string {
		$attributes = array(
			'url'      => 'https://example.com/post',
			'type'     => 'rich',
			'metadata' => array( 'rel' => 'friend met' ),
			'style'    => array(
				'dimensions' => array( 'minHeight' => '300px' ),
				'spacing'    => array( 'padding' => array( 'top' => '12px' ) ),
			),
		);

		return do_blocks(
			'<!-- wp:embed ' . wp_json_encode( $attributes ) . ' -->'
			. $figure . '<div class="wp-block-embed__wrapper">' . $inner . '</div></figure>'
			. '<!-- /wp:embed -->'
		);
	}
}
