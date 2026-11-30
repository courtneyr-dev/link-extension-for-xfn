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
} from '../rel.js';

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
