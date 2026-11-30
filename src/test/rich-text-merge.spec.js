/**
 * Premise check for round 3, blocker 1: Core's applyFormat() merges an
 * edited link into an adjacent link whose attributes become equal, before
 * any change handler sees the value.
 */
/* global test, expect */
import { applyFormat, create } from '@wordpress/rich-text';

const link = ( url, rel ) => ( {
	type: 'core/link',
	attributes: rel ? { url, rel } : { url },
} );

function adjacent( firstUrl, secondUrl ) {
	const first = link( firstUrl, firstUrl.endsWith( 'a' ) ? 'friend' : '' );
	const second = link( secondUrl );
	const value = create( { text: 'AlphaBravo' } );
	value.formats = [
		...Array( 5 ).fill( [ first ] ),
		...Array( 5 ).fill( [ second ] ),
	];
	return { value, first, second };
}

test( 'Alpha first: Bravo takes the new Alpha format object', () => {
	const { value, second } = adjacent( 'https://e.test/a', 'https://e.test/b' );
	const edited = link( 'https://e.test/b' );
	const next = applyFormat( value, edited, 0, 5 );
	const refs = new Set( next.formats.map( ( list ) => list[ 0 ] ) );
	expect( refs.size ).toBe( 1 );
	expect( next.formats[ 9 ][ 0 ] ).not.toBe( second );
} );

test( 'Bravo first: Alpha takes the old Bravo format object, so nothing looks new', () => {
	const bravo = link( 'https://e.test/b' );
	const alpha = link( 'https://e.test/a', 'friend' );
	const value = create( { text: 'BravoAlpha' } );
	value.formats = [
		...Array( 5 ).fill( [ bravo ] ),
		...Array( 5 ).fill( [ alpha ] ),
	];
	const next = applyFormat( value, link( 'https://e.test/b' ), 5, 10 );
	expect( next.formats[ 9 ][ 0 ] ).toBe( bravo );
} );
