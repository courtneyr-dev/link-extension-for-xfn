/**
 * Run with `npm run test:unit` (Node's built-in test runner).
 */
// eslint-disable-next-line vitest/no-import-node-test -- The plugin installs no test runner; Node's built-in one needs none.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
	getBlockRel,
	nextXfnValues,
	setBlockXfn,
	submenuRendersLink,
	mergeRel,
	linkFormatsAddedBy,
	replaceFormat,
	withRel,
	linkEditMerged,
} from '../rel.js';
import { XFN_RELATIONSHIPS } from '../relationships.js';

// Core's Navigation Link and Navigation Submenu declare a string `rel`
// attribute and render it on their anchor; Embed declares none.
const navigationLink = { attributes: { rel: { type: 'string' } } };
const navigationSubmenu = { attributes: { rel: { type: 'string' } } };
const embed = { attributes: { url: { type: 'string' } } };

test( 'writes XFN to a Navigation Link rel attribute it has not set yet', () => {
	for ( const blockType of [ navigationLink, navigationSubmenu ] ) {
		assert.deepEqual(
			setBlockXfn(
				blockType,
				{ label: 'Ada', url: 'https://example.com' },
				[ 'colleague' ]
			),
			{ rel: 'colleague' }
		);
	}
} );

test( 'keeps unrelated tokens when XFN is added, swapped or removed', () => {
	assert.deepEqual(
		setBlockXfn( navigationLink, { rel: 'nofollow external' }, [
			'colleague',
		] ),
		{ rel: 'nofollow external colleague' }
	);
	assert.deepEqual(
		setBlockXfn( navigationLink, { rel: 'noopener friend' }, [
			'acquaintance',
		] ),
		{ rel: 'noopener acquaintance' }
	);
	assert.deepEqual(
		setBlockXfn( navigationLink, { rel: 'nofollow noopener friend' }, [] ),
		{ rel: 'nofollow noopener' }
	);
} );

test( 'clears rel when its last token is removed', () => {
	assert.deepEqual( setBlockXfn( navigationLink, { rel: 'friend' }, [] ), {
		rel: undefined,
	} );
} );

test( 'reads a Navigation Link rel from the attribute core renders', () => {
	assert.equal(
		getBlockRel( navigationLink, { rel: 'nofollow colleague' } ),
		'nofollow colleague'
	);
	assert.equal(
		getBlockRel( navigationLink, {
			rel: 'nofollow',
			metadata: { rel: 'friend' },
		} ),
		'nofollow'
	);
} );

test( 'reads XFN the old control left in metadata.rel when rel is unset', () => {
	assert.equal(
		getBlockRel( navigationLink, { metadata: { rel: 'nofollow friend' } } ),
		'nofollow friend'
	);
} );

test( 'moves metadata.rel into rel on the first edit', () => {
	assert.deepEqual(
		setBlockXfn(
			navigationLink,
			{ metadata: { name: 'Ada', rel: 'nofollow friend' } },
			[ 'friend', 'colleague' ]
		),
		{ rel: 'nofollow friend colleague', metadata: { name: 'Ada' } }
	);
	assert.deepEqual(
		setBlockXfn( navigationSubmenu, { metadata: { rel: 'friend' } }, [] ),
		{ rel: undefined, metadata: undefined }
	);
} );

test( 'keeps XFN in metadata.rel for blocks without a rel attribute', () => {
	assert.deepEqual(
		setBlockXfn(
			embed,
			{ url: 'https://example.com', metadata: { name: 'Card' } },
			[ 'friend' ]
		),
		{ metadata: { name: 'Card', rel: 'friend' } }
	);
	assert.equal(
		getBlockRel( embed, { metadata: { rel: 'nofollow friend' } } ),
		'nofollow friend'
	);
} );

test( 'offers XFN on a submenu only when core renders its label as a link', () => {
	const url = 'https://example.com';
	assert.equal( submenuRendersLink( { url }, {} ), true );
	assert.equal(
		submenuRendersLink( { url }, { submenuVisibility: 'always' } ),
		true
	);
	assert.equal(
		submenuRendersLink( { url }, { submenuVisibility: 'click' } ),
		false
	);
	assert.equal(
		submenuRendersLink( { url: '' }, { submenuVisibility: 'hover' } ),
		false
	);
	// Core reads the legacy openSubmenusOnClick context first.
	assert.equal(
		submenuRendersLink(
			{ url },
			{ openSubmenusOnClick: true, submenuVisibility: 'hover' }
		),
		false
	);
	assert.equal(
		submenuRendersLink(
			{ url },
			{ openSubmenusOnClick: false, submenuVisibility: 'click' }
		),
		true
	);
} );

// Shaped like XFN_RELATIONSHIPS entries.
const friendship = {
	type: 'radio',
	options: [
		{ value: 'contact' },
		{ value: 'acquaintance' },
		{ value: 'friend' },
	],
};
const professional = {
	type: 'checkbox',
	options: [ { value: 'co-worker' }, { value: 'colleague' } ],
};

test( 'a radio choice replaces its category token and goes last', () => {
	assert.deepEqual(
		nextXfnValues( [ 'friend', 'met' ], friendship, 'acquaintance', true ),
		[ 'met', 'acquaintance' ]
	);
	assert.deepEqual( nextXfnValues( [ 'met' ], friendship, 'contact', true ), [
		'met',
		'contact',
	] );
} );

test( 'a radio None clears its category and keeps the rest in order', () => {
	assert.deepEqual(
		nextXfnValues( [ 'co-worker', 'friend', 'met' ], friendship, '', true ),
		[ 'co-worker', 'met' ]
	);
} );

test( 'a checkbox adds its token once and removes only that token', () => {
	assert.deepEqual(
		nextXfnValues( [ 'friend' ], professional, 'colleague', true ),
		[ 'friend', 'colleague' ]
	);
	assert.deepEqual(
		nextXfnValues(
			[ 'friend', 'colleague' ],
			professional,
			'colleague',
			true
		),
		[ 'friend', 'colleague' ]
	);
	assert.deepEqual(
		nextXfnValues(
			[ 'co-worker', 'friend', 'colleague' ],
			professional,
			'co-worker',
			false
		),
		[ 'friend', 'colleague' ]
	);
} );

test( 'does not change the list it was given', () => {
	const values = [ 'friend', 'met' ];
	nextXfnValues( values, friendship, 'contact', true );
	nextXfnValues( values, professional, 'colleague', true );
	assert.deepEqual( values, [ 'friend', 'met' ] );
} );

const tokens = ( rel ) => rel.split( ' ' ).filter( Boolean ).sort();

test( 'me can only be chosen alone (XFN 1.1)', () => {
	const identity = XFN_RELATIONSHIPS.identity;
	const romantic = XFN_RELATIONSHIPS.romantic;
	const friendshipGroup = XFN_RELATIONSHIPS.friendship;
	assert.deepEqual(
		nextXfnValues( [ 'sweetheart', 'met' ], identity, 'me', true ),
		[ 'me' ]
	);
	assert.deepEqual( nextXfnValues( [ 'me' ], romantic, 'sweetheart', true ), [
		'sweetheart',
	] );
	assert.deepEqual(
		nextXfnValues( [ 'me' ], friendshipGroup, 'friend', true ),
		[ 'friend' ]
	);
	assert.deepEqual( nextXfnValues( [ 'me' ], friendshipGroup, '', true ), [
		'me',
	] );
	assert.equal(
		mergeRel( 'noopener ugc', '', [ 'sweetheart', 'me' ] ),
		'ugc me'
	);
	assert.deepEqual(
		setBlockXfn( navigationLink, { rel: 'nofollow' }, [ 'friend', 'me' ] ),
		{ rel: 'nofollow me' }
	);
} );

test( 'None clears every XFN token and keeps the rest', () => {
	assert.equal(
		mergeRel( 'nofollow friend', 'nofollow friend', [] ),
		'nofollow'
	);
	assert.equal( mergeRel( 'friend', 'friend', [] ), '' );
} );

test( "Core's new-tab and nofollow settings change only their own tokens", () => {
	// Open in new tab turned on: Core emits noopener and nothing else.
	assert.deepEqual(
		tokens( mergeRel( 'sponsored ugc', 'noopener', [ 'friend' ] ) ),
		[ 'friend', 'noopener', 'sponsored', 'ugc' ]
	);
	// Mark as nofollow turned off: Core emits no rel.
	assert.equal( mergeRel( 'nofollow', '', [ 'friend' ] ), 'friend' );
	// New tab kept on: noreferrer stays with noopener, unknown tokens stay.
	assert.equal(
		mergeRel( 'noreferrer noopener x-custom kin', 'noopener', [ 'kin' ] ),
		'noreferrer noopener x-custom kin'
	);
	// New tab turned off drops noreferrer and noopener together.
	assert.equal( mergeRel( 'noreferrer noopener', '', [ 'met' ] ), 'met' );
} );

test( 'a rel write changes one link format, not others with the same URL', () => {
	const a = {
		type: 'core/link',
		attributes: { url: 'https://same.test/', rel: 'sponsored friend' },
	};
	const b = {
		type: 'core/link',
		attributes: { url: 'https://same.test/', rel: 'ugc kin' },
	};
	const value = {
		text: 'A and B',
		formats: [ [ a ], , , , , , [ b ] ],
		replacements: [],
	};
	const patched = withRel(
		b,
		mergeRel( 'ugc kin', 'ugc kin', [ 'kin', 'met' ] )
	);
	const next = replaceFormat( value, b, patched );
	assert.equal( next.formats[ 0 ][ 0 ], a );
	assert.equal( next.formats[ 6 ][ 0 ].attributes.rel, 'ugc kin met' );
	assert.equal( value.formats[ 6 ][ 0 ], b, 'The old value is untouched.' );
	assert.deepEqual( linkFormatsAddedBy( value, next ), [ patched ] );
	assert.deepEqual(
		withRel( a, '' ).attributes,
		{ url: 'https://same.test/' },
		'An empty rel removes the attribute.'
	);
} );

const linkTo = ( url, rel ) => ( {
	type: 'core/link',
	attributes: rel ? { url, rel } : { url },
} );
const valueOf = ( text, runs ) => {
	const formats = [];
	runs.forEach( ( [ format, start, end ] ) => {
		for ( let i = start; i < end; i++ ) {
			formats[ i ] = [ format ];
		}
	} );
	return { text, formats, replacements: [], start: 0, end: 0 };
};

test( 'an edit that joins two adjacent links counts as a merge', () => {
	const alpha = linkTo( 'https://e.test/a', 'friend' );
	const bravo = linkTo( 'https://e.test/b' );
	const before = valueOf( 'AlphaBravo', [
		[ alpha, 0, 5 ],
		[ bravo, 5, 10 ],
	] );
	const joined = linkTo( 'https://e.test/b' );
	const after = valueOf( 'AlphaBravo', [ [ joined, 0, 10 ] ] );
	assert.equal( linkEditMerged( before, after, true, 0 ), true );

	const kept = valueOf( 'AlphaBravo', [
		[ linkTo( 'https://e.test/c' ), 0, 5 ],
		[ bravo, 5, 10 ],
	] );
	assert.equal( linkEditMerged( before, kept, true, 0 ), false );

	const unlinked = valueOf( 'AlphaBravo', [ [ bravo, 5, 10 ] ] );
	assert.equal(
		linkEditMerged( before, unlinked, true, 0 ),
		false,
		'Removing the link is not a merge.'
	);

	const added = valueOf( 'AlphaBravo', [ [ bravo, 0, 10 ] ] );
	const plain = valueOf( 'AlphaBravo', [ [ bravo, 5, 10 ] ] );
	assert.equal(
		linkEditMerged( plain, added, false, 0 ),
		true,
		'A new link that joins its neighbor is a merge.'
	);
} );

test( 'withRel writes to the attribute Core maps to rel', () => {
	const format = {
		type: 'core/link',
		attributes: { url: 'u', relationship: 'kin' },
	};
	assert.deepEqual( withRel( format, 'kin met', 'relationship' ).attributes, {
		url: 'u',
		relationship: 'kin met',
	} );
} );
