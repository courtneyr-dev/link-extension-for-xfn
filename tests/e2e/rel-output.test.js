/**
 * Saved rel output for a fixed set of relationship choices.
 *
 * The choices are made through the link popover by clicking each option's
 * visible label, which works on the old button chips and on the radio and
 * checkbox groups alike. The result is compared byte for byte with
 * fixtures/rel-output.json, recorded from main before the controls were
 * rebuilt, with one change: choosing Sweetheart then Me saves only Me,
 * because XFN 1.1 doesn't allow Me with other relationships
 * (https://gmpg.org/xfn/11#identity). To re-record against a build you
 * trust:
 *
 *   XFN_E2E_RECORD=1 npm run test:e2e -- tests/e2e/rel-output.test.js
 *
 * Run with `npm run test:e2e`; see tests/e2e/helpers.js for the site it
 * needs.
 */
// eslint-disable-next-line vitest/no-import-node-test -- The plugin installs no test runner for e2e; Node's built-in one needs none.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

import {
	logIn,
	openEditor,
	insertBlocks,
	openInlineLink,
	openNavigationLink,
	openXfnSection,
} from './helpers.js';

const FIXTURE = new URL( './fixtures/rel-output.json', import.meta.url );
const RECORD = process.env.XFN_E2E_RECORD === '1';

// Each link starts with the rel shown and gets the labels clicked in order.
const PARAGRAPH_CASES = [
	{
		html: '<a href="https://p1.example/">P one</a>',
		text: 'P one',
		click: [ 'Friend', 'Met', 'Co-worker' ],
	},
	{
		html: '<a href="https://p2.example/" target="_blank" rel="noreferrer noopener">P two</a>',
		text: 'P two',
		click: [ 'Sweetheart', 'Me' ],
	},
	{
		html: '<a href="https://p3.example/" rel="friend">P three</a>',
		text: 'P three',
		click: [ 'Acquaintance', 'Neighbor' ],
	},
	{
		html: '<a href="https://p4.example/" rel="nofollow co-worker met">P four</a>',
		text: 'P four',
		click: [ 'Met', 'Colleague', 'Kin' ],
	},
];

let browser;
let page;
const results = {};

before( async () => {
	( { browser, page } = await logIn() );
} );

after( async () => {
	await browser?.close();
} );

async function choose( labels ) {
	const section = await openXfnSection( page );
	for ( const label of labels ) {
		await section.getByText( label, { exact: true } ).click();
	}
	await page.locator( '.block-editor-link-control__search-submit' ).click();
	// Apply writes rel in the click itself; the wait leaves room for the
	// editor to settle before the result is read.
	await page.waitForTimeout( 1500 );
	await page.keyboard.press( 'Escape' );
	await page.waitForTimeout( 300 );
}

test( 'paragraph links save the same rel values', async () => {
	await openEditor( page );
	await insertBlocks(
		page,
		PARAGRAPH_CASES.map(
			( c ) =>
				`<!-- wp:paragraph --><p>Case ${ c.html } end</p><!-- /wp:paragraph -->`
		).join( '' )
	);
	for ( const c of PARAGRAPH_CASES ) {
		await openInlineLink( page, c.text );
		await choose( c.click );
	}
	await page.evaluate( () =>
		window.wp.data.dispatch( 'core/editor' ).savePost()
	);
	await page.waitForFunction(
		() =>
			! window.wp.data.select( 'core/editor' ).isSavingPost() &&
			! window.wp.data.select( 'core/editor' ).isEditedPostDirty()
	);
	results.paragraphContent = await page.evaluate( async () => {
		const id = window.wp.data.select( 'core/editor' ).getCurrentPostId();
		const post = await window.wp.apiFetch( {
			path: `/wp/v2/posts/${ id }?context=edit`,
		} );
		return post.content.raw;
	} );
} );

test( 'a navigation link saves the same rel attribute', async () => {
	await openEditor( page );
	const [ navigationId ] = await insertBlocks(
		page,
		'<!-- wp:navigation --><!-- wp:navigation-link {"label":"N one","url":"https://n1.example/","kind":"custom"} /--><!-- /wp:navigation -->'
	);
	const linkId = await page.evaluate(
		( id ) =>
			window.wp.data
				.select( 'core/block-editor' )
				.getBlockOrder( id )[ 0 ],
		navigationId
	);
	await openNavigationLink( page, linkId );
	await choose( [ 'Colleague', 'Spouse' ] );
	// The Navigation block may re-create its inner blocks, so find the link
	// by its URL rather than by client ID.
	results.navigationLink = await page.evaluate( () => {
		const editor = window.wp.data.select( 'core/block-editor' );
		const links = editor
			.getBlocksByName( 'core/navigation-link' )
			.map( ( id ) => editor.getBlockAttributes( id ) )
			.filter(
				( attributes ) => attributes?.url === 'https://n1.example/'
			);
		if ( links.length !== 1 ) {
			throw new Error( `Found ${ links.length } N one links` );
		}
		const { rel, metadata } = links[ 0 ];
		return { rel, metadata };
	} );
} );

test( 'stored XFN links load as valid blocks and serialize unchanged', async () => {
	await openEditor( page );
	const stored = await page.evaluate( async () => {
		const { createBlock, serialize } = window.wp.blocks;
		const content = serialize( [
			createBlock( 'core/paragraph', {
				content:
					'See <a href="https://s1.example/" rel="friend met">S one</a> and <a href="https://s2.example/" target="_blank" rel="noreferrer noopener sweetheart">S two</a>.',
			} ),
			createBlock( 'core/buttons', {}, [
				createBlock( 'core/button', {
					text: 'S three',
					url: 'https://s3.example/',
					rel: 'co-worker colleague',
				} ),
			] ),
		] );
		const post = await window.wp.apiFetch( {
			path: '/wp/v2/posts',
			method: 'POST',
			data: { title: 'Stored XFN', content, status: 'draft' },
		} );
		return { id: post.id, content: post.content.raw };
	} );
	await openEditor( page, stored.id );
	const loaded = await page.evaluate( () => {
		const blocks = window.wp.data.select( 'core/block-editor' ).getBlocks();
		const invalid = [];
		const walk = ( list ) =>
			list.forEach( ( block ) => {
				if ( ! block.isValid ) {
					invalid.push( block.name );
				}
				walk( block.innerBlocks );
			} );
		walk( blocks );
		return { invalid, serialized: window.wp.blocks.serialize( blocks ) };
	} );
	assert.deepEqual( loaded.invalid, [] );
	assert.equal( loaded.serialized, stored.content );
	results.storedContent = stored.content;
} );

test( 'saved output matches the recording from main, with Me alone (XFN 1.1)', () => {
	assert.deepEqual( Object.keys( results ).sort(), [
		'navigationLink',
		'paragraphContent',
		'storedContent',
	] );
	if ( RECORD ) {
		writeFileSync( FIXTURE, JSON.stringify( results, null, '\t' ) + '\n' );
		return;
	}
	const expected = JSON.parse( readFileSync( FIXTURE, 'utf8' ) );
	assert.equal( results.paragraphContent, expected.paragraphContent );
	// Compare as stored: JSON drops attributes that are undefined.
	assert.deepEqual(
		JSON.parse( JSON.stringify( results.navigationLink ) ),
		expected.navigationLink
	);
	assert.equal( results.storedContent, expected.storedContent );
} );
