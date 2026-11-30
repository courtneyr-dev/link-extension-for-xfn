/**
 * Which anchor gets which rel when the link popover is applied.
 *
 * Each case starts from a link with a known rel, makes one kind of edit in
 * the popover and checks every anchor afterwards: two anchors with the same
 * URL, a URL change together with an XFN change, a newer edit after a block
 * switch, None, Core's new-tab and nofollow settings, a CSS class that
 * looks like an XFN value, a URL with a query string, and Enter in the
 * link text field.
 *
 * Run with `npm run test:e2e`; see tests/e2e/helpers.js for the site it
 * needs.
 */
// eslint-disable-next-line vitest/no-import-node-test -- The plugin installs no test runner for e2e; Node's built-in one needs none.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import {
	logIn,
	openEditor,
	insertBlocks,
	openInlineLink,
	openNavigationLink,
	openXfnSection,
	anchorsInEditor,
	relTokens,
} from './helpers.js';

let browser;
let page;

before( async () => {
	( { browser, page } = await logIn() );
} );

after( async () => {
	await browser?.close();
} );

const APPLY = '.block-editor-link-control__search-submit';

// Long enough for the old delayed writes (up to 1000 ms) to land, so a
// case fails on what gets written, not on when.
const settle = () => page.waitForTimeout( 1200 );
const control = () => page.locator( '.block-editor-link-control' );
const option = ( section, role, name ) =>
	section.getByRole( role, { name, exact: true } );

const paragraph = ( html ) =>
	`<!-- wp:paragraph --><p>${ html }</p><!-- /wp:paragraph -->`;

/**
 * The rel tokens of the link with this text, sorted.
 *
 * @param {string} text Link text.
 * @return {Promise<string[]>} Tokens.
 */
async function relOfText( text ) {
	const anchor = ( await anchorsInEditor( page ) ).find(
		( a ) => a.text === text
	);
	assert.ok( anchor, `There is a link with the text "${ text }".` );
	return relTokens( anchor.rel );
}

test( 'two links with the same URL: only the one edited changes', async () => {
	await openEditor( page );
	await insertBlocks(
		page,
		paragraph(
			'<a href="https://same.example/a" rel="sponsored friend">First</a> and <a href="https://same.example/a" rel="ugc kin">Second</a>'
		)
	);
	await openInlineLink( page, 'Second' );
	const section = await openXfnSection( page );
	assert.equal( await option( section, 'radio', 'Kin' ).isChecked(), true );
	assert.equal(
		await option( section, 'radio', 'Friend' ).isChecked(),
		false,
		'The section shows the edited link, not the first one with its URL.'
	);
	await option( section, 'checkbox', 'Met' ).check();
	await page.locator( APPLY ).click();
	await settle();

	assert.deepEqual( await relOfText( 'First' ), [ 'friend', 'sponsored' ] );
	assert.deepEqual( await relOfText( 'Second' ), [ 'kin', 'met', 'ugc' ] );
} );

test( 'inline link: a new URL and an XFN choice applied together both land', async () => {
	await openEditor( page );
	await insertBlocks(
		page,
		paragraph(
			'<a href="https://url-a.example/" rel="sponsored">U link</a>'
		)
	);
	await openInlineLink( page, 'U link' );
	const section = await openXfnSection( page );
	await control()
		.locator( '.block-editor-link-control__search-input input' )
		.fill( 'https://url-b.example/' );
	await option( section, 'radio', 'Friend' ).check();
	await page.locator( APPLY ).click();
	await settle();

	const [ anchor ] = await anchorsInEditor( page );
	assert.equal( anchor.href, 'https://url-b.example/' );
	assert.deepEqual( relTokens( anchor.rel ), [ 'friend', 'sponsored' ] );
} );

test( 'navigation link: a new URL and an XFN choice applied together both land', async () => {
	await openEditor( page );
	const [ navigationId ] = await insertBlocks(
		page,
		'<!-- wp:navigation --><!-- wp:navigation-link {"label":"Nav A","url":"https://nav-a.example/","rel":"sponsored","kind":"custom"} /--><!-- /wp:navigation -->'
	);
	const linkId = await page.evaluate(
		( id ) =>
			window.wp.data
				.select( 'core/block-editor' )
				.getBlockOrder( id )[ 0 ],
		navigationId
	);
	await openNavigationLink( page, linkId );
	const section = await openXfnSection( page );
	await control()
		.locator( '.block-editor-link-control__search-input input' )
		.fill( 'https://nav-b.example/' );
	await option( section, 'radio', 'Friend' ).check();
	await page.locator( APPLY ).click();
	await settle();

	// The Navigation block may re-create its inner blocks, so find the link
	// among all Navigation Links.
	const links = await page.evaluate( () => {
		const editor = window.wp.data.select( 'core/block-editor' );
		return editor
			.getBlocksByName( 'core/navigation-link' )
			.map( ( id ) => editor.getBlockAttributes( id ) );
	} );
	assert.equal( links.length, 1, JSON.stringify( links ) );
	const [ attributes ] = links;
	assert.equal( attributes.url, 'https://nav-b.example/' );
	assert.deepEqual(
		relTokens( attributes.rel ),
		[ 'friend', 'sponsored' ],
		JSON.stringify( await page.evaluate( () => window.__xfnDebug ) )
	);
} );

test( 'a newer edit made after Apply and a block switch is kept', async () => {
	await openEditor( page );
	const [ aId, bId ] = await insertBlocks(
		page,
		paragraph( '<a href="https://late-a.example/" rel="kin">Late A</a>' ) +
			paragraph(
				'<a href="https://late-b.example/" rel="met">Late B</a>'
			)
	);
	await openInlineLink( page, 'Late A' );
	const section = await openXfnSection( page );
	await option( section, 'radio', 'Friend' ).check();

	// Apply, select B and save a newer rel on A, all in one task.
	await page.evaluate(
		( [ apply, a, b ] ) => {
			document.querySelector( apply ).click();
			const editor = window.wp.data.dispatch( 'core/block-editor' );
			editor.selectBlock( b );
			editor.updateBlockAttributes( a, {
				content:
					'<a href="https://late-a.example/" rel="kin colleague">Late A</a>',
			} );
		},
		[ APPLY, aId, bId ]
	);
	await page.waitForTimeout( 1500 );

	assert.deepEqual( await relOfText( 'Late A' ), [ 'colleague', 'kin' ] );
	assert.deepEqual( await relOfText( 'Late B' ), [ 'met' ] );
} );

test( 'None removes the last XFN relationship', async () => {
	await openEditor( page );
	await insertBlocks(
		page,
		paragraph(
			'<a href="https://none.example/" rel="nofollow friend">None link</a>'
		)
	);
	await openInlineLink( page, 'None link' );
	const section = await openXfnSection( page );
	await section
		.getByRole( 'radiogroup', { name: 'Friendship' } )
		.getByRole( 'radio', { name: 'None' } )
		.check();
	await page.locator( APPLY ).click();
	await settle();

	assert.deepEqual( await relOfText( 'None link' ), [ 'nofollow' ] );
} );

test( "Open in new tab with XFN keeps the link's sponsored and ugc", async () => {
	await openEditor( page );
	await insertBlocks(
		page,
		paragraph(
			'<a href="https://tab.example/" rel="sponsored ugc">Tab link</a>'
		)
	);
	await openInlineLink( page, 'Tab link' );
	const section = await openXfnSection( page );
	await control()
		.getByRole( 'checkbox', { name: 'Open in new tab' } )
		.check();
	await option( section, 'radio', 'Friend' ).check();
	await page.locator( APPLY ).click();
	await settle();

	const anchor = ( await anchorsInEditor( page ) ).find(
		( a ) => a.text === 'Tab link'
	);
	assert.equal( anchor.target, '_blank' );
	assert.deepEqual(
		relTokens( anchor.rel ).filter( ( t ) => t !== 'noreferrer' ),
		[ 'friend', 'noopener', 'sponsored', 'ugc' ]
	);
} );

test( 'turning off Mark as nofollow while choosing XFN removes nofollow', async () => {
	await openEditor( page );
	await insertBlocks(
		page,
		paragraph(
			'<a href="https://follow.example/" rel="nofollow">Follow link</a>'
		)
	);
	await openInlineLink( page, 'Follow link' );
	const section = await openXfnSection( page );
	await control()
		.getByRole( 'checkbox', { name: 'Mark as nofollow' } )
		.uncheck();
	await option( section, 'radio', 'Friend' ).check();
	await page.locator( APPLY ).click();
	await settle();

	assert.deepEqual( await relOfText( 'Follow link' ), [ 'friend' ] );
} );

test( 'a CSS class that looks like an XFN value never becomes rel', async () => {
	await openEditor( page );
	await insertBlocks(
		page,
		paragraph(
			'<a href="https://class.example/" class="friend button-style">Class link</a>'
		)
	);
	await openInlineLink( page, 'Class link' );
	const section = await openXfnSection( page );
	assert.equal(
		await option( section, 'radio', 'Friend' ).isChecked(),
		false,
		'The class "friend" is not read as a relationship.'
	);
	await option( section, 'checkbox', 'Met' ).check();
	await page.locator( APPLY ).click();
	await settle();

	const anchor = ( await anchorsInEditor( page ) ).find(
		( a ) => a.text === 'Class link'
	);
	assert.deepEqual( relTokens( anchor.rel ), [ 'met' ] );
	assert.equal( anchor.class, 'friend button-style' );
} );

test( 'a URL with a query string is read and written', async () => {
	await openEditor( page );
	await insertBlocks(
		page,
		paragraph(
			'<a href="https://query.example/a?x=1&amp;y=2" rel="kin">Query link</a>'
		)
	);
	await openInlineLink( page, 'Query link' );
	const section = await openXfnSection( page );
	assert.equal( await option( section, 'radio', 'Kin' ).isChecked(), true );
	await option( section, 'checkbox', 'Met' ).check();
	await page.locator( APPLY ).click();
	await settle();

	assert.deepEqual( await relOfText( 'Query link' ), [ 'kin', 'met' ] );
} );

test( 'Enter in the link text field applies the XFN choice too', async () => {
	await openEditor( page );
	await insertBlocks(
		page,
		paragraph( '<a href="https://enter.example/" rel="kin">Enter link</a>' )
	);
	await openInlineLink( page, 'Enter link' );
	const section = await openXfnSection( page );
	await option( section, 'checkbox', 'Met' ).check();
	const text = control().locator(
		'.block-editor-link-control__text-content input'
	);
	await text.fill( 'Entered link' );
	await text.press( 'Enter' );
	await settle();

	assert.deepEqual( await relOfText( 'Entered link' ), [ 'kin', 'met' ] );
} );

test( 'a post saved by 1.1.3 loads valid, serializes unchanged and reads back', async () => {
	await openEditor( page );
	// 1.1.3 kept Navigation Link XFN in metadata.rel; the untouched
	// "sweetheart me" link predates the XFN 1.1 rule and keeps its bytes.
	const stored = await page.evaluate( async () => {
		const { createBlock, serialize } = window.wp.blocks;
		const content = serialize( [
			createBlock( 'core/paragraph', {
				content:
					'Old <a href="https://old.example/" target="_blank" rel="noreferrer noopener sweetheart me">Old link</a>',
			} ),
			createBlock( 'core/navigation', {}, [
				createBlock( 'core/navigation-link', {
					label: 'Old nav',
					url: 'https://old-nav.example/',
					kind: 'custom',
					metadata: { rel: 'friend' },
				} ),
			] ),
		] );
		const post = await window.wp.apiFetch( {
			path: '/wp/v2/posts',
			method: 'POST',
			data: { title: 'Stored by 1.1.3', content, status: 'draft' },
		} );
		return { id: post.id, content: post.content.raw };
	} );
	await openEditor( page, stored.id );
	const loaded = await page.evaluate( () => {
		const { select } = window.wp.data;
		const blocks = select( 'core/block-editor' ).getBlocks();
		const invalid = [];
		const walk = ( list ) =>
			list.forEach( ( block ) => {
				if ( ! block.isValid ) {
					invalid.push( block.name );
				}
				walk( block.innerBlocks );
			} );
		walk( blocks );
		const navigation = blocks.find(
			( block ) => block.name === 'core/navigation'
		);
		return {
			invalid,
			serialized: window.wp.blocks.serialize( blocks ),
			navLinkId: navigation?.innerBlocks[ 0 ]?.clientId,
		};
	} );
	assert.deepEqual( loaded.invalid, [] );
	assert.equal( loaded.serialized, stored.content );

	await openInlineLink( page, 'Old link' );
	let section = await openXfnSection( page );
	assert.equal(
		await option( section, 'checkbox', 'Sweetheart' ).isChecked(),
		true
	);
	assert.equal( await option( section, 'checkbox', 'Me' ).isChecked(), true );
	await page.keyboard.press( 'Escape' );

	await openNavigationLink( page, loaded.navLinkId );
	section = await openXfnSection( page );
	assert.equal(
		await option( section, 'radio', 'Friend' ).isChecked(),
		true,
		"The Navigation Link's metadata.rel reads back."
	);
	await page.keyboard.press( 'Escape' );
} );
