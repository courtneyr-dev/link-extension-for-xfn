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
	assert.deepEqual( relTokens( attributes.rel ), [ 'friend', 'sponsored' ] );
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

	// Apply, read A, select B and save a newer rel on A, all in one task.
	const relAfterApply = await page.evaluate(
		( [ apply, a, b ] ) => {
			document.querySelector( apply ).click();
			const editor = window.wp.data.dispatch( 'core/block-editor' );
			const applied = window.wp.data
				.select( 'core/block-editor' )
				.getBlockAttributes( a ).content;
			editor.selectBlock( b );
			editor.updateBlockAttributes( a, {
				content:
					'<a href="https://late-a.example/" rel="kin colleague">Late A</a>',
			} );
			return String( applied ).match( /rel="([^"]*)"/ )?.[ 1 ] ?? '';
		},
		[ APPLY, aId, bId ]
	);
	assert.deepEqual(
		relTokens( relAfterApply ),
		[ 'friend', 'kin' ],
		'Apply writes A in the same event.'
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

/**
 * Count changes to one block's content from now on.
 *
 * @param {string} clientId Block.
 */
function countWrites( clientId ) {
	return page.evaluate( ( id ) => {
		const { select, subscribe } = window.wp.data;
		const read = () =>
			String(
				select( 'core/block-editor' ).getBlockAttributes( id ).content
			);
		let last = read();
		window.xfnTestWrites = 0;
		subscribe( () => {
			const now = read();
			if ( now !== last ) {
				last = now;
				window.xfnTestWrites++;
			}
		} );
	}, clientId );
}

const notSavedNotice = () =>
	page.evaluate( () =>
		window.wp.data
			.select( 'core/notices' )
			.getNotices()
			.some(
				( notice ) => notice.id === 'link-extension-for-xfn/not-saved'
			)
	);

for ( const order of [ 'Alpha first', 'Bravo first' ] ) {
	test( `adjacent links, ${ order }: a URL edit that joins them writes no XFN and says so`, async () => {
		await openEditor( page );
		const alpha =
			'<a href="https://adjacent.example/a" rel="friend">Alpha</a>';
		const bravo = '<a href="https://adjacent.example/b">Bravo</a>';
		const [ id ] = await insertBlocks(
			page,
			paragraph( order === 'Alpha first' ? alpha + bravo : bravo + alpha )
		);
		await openInlineLink( page, 'Alpha' );
		const section = await openXfnSection( page );
		await control()
			.locator( '.block-editor-link-control__search-input input' )
			.fill( 'https://adjacent.example/b' );
		await option( section, 'checkbox', 'Met' ).check();
		await countWrites( id );
		await page.locator( APPLY ).click();
		await settle();

		const anchors = await anchorsInEditor( page );
		assert.ok(
			anchors.every( ( a ) => a.href === 'https://adjacent.example/b' ),
			`The URL edit stays: ${ JSON.stringify( anchors ) }`
		);
		assert.ok(
			anchors.every( ( a ) =>
				relTokens( a.rel ).every(
					( token ) => ! [ 'friend', 'met' ].includes( token )
				)
			),
			`No XFN lands on the joined link: ${ JSON.stringify( anchors ) }`
		);
		assert.equal(
			await page.evaluate( () => window.xfnTestWrites ),
			1,
			"One write: Core's."
		);
		assert.equal( await notSavedNotice(), true );
	} );
}

test( 'a URL Core rejects writes no XFN, by Apply or by Enter', async () => {
	for ( const submit of [ 'Apply', 'Enter' ] ) {
		await openEditor( page );
		await insertBlocks(
			page,
			paragraph(
				'<a href="https://reject.example/a" rel="kin">Reject</a>'
			)
		);
		await openInlineLink( page, 'Reject' );
		const section = await openXfnSection( page );
		const url = control().locator(
			'.block-editor-link-control__search-input input'
		);
		await url.fill( 'bad url' );
		await option( section, 'checkbox', 'Met' ).check();
		if ( submit === 'Apply' ) {
			await page.locator( APPLY ).click();
		} else {
			await url.press( 'Enter' );
		}
		await settle();

		const [ anchor ] = await anchorsInEditor( page );
		assert.equal( anchor.href, 'https://reject.example/a', submit );
		assert.deepEqual( relTokens( anchor.rel ), [ 'kin' ], submit );
	}
} );

/**
 * Insert a Navigation block backed by a saved menu and wait for its links.
 *
 * @param {string} content Navigation Link block markup.
 * @param {number} count   Number of links in it.
 * @return {Promise<{navigationId: string, linkIds: string[]}>} Client IDs.
 */
async function insertSavedNavigation( content, count ) {
	const ref = await page.evaluate(
		async ( markup ) =>
			(
				await window.wp.apiFetch( {
					path: '/wp/v2/navigation',
					method: 'POST',
					data: {
						title: 'XFN test menu',
						content: markup,
						status: 'publish',
					},
				} )
			).id,
		content
	);
	const [ navigationId ] = await insertBlocks(
		page,
		`<!-- wp:navigation {"ref":${ ref }} /-->`
	);
	await page.waitForFunction(
		( [ id, n ] ) =>
			window.wp.data.select( 'core/block-editor' ).getBlockOrder( id )
				.length === n,
		[ navigationId, count ]
	);
	const linkIds = await page.evaluate(
		( id ) =>
			window.wp.data.select( 'core/block-editor' ).getBlockOrder( id ),
		navigationId
	);
	return { navigationId, linkIds };
}

const navLinks = () =>
	page.evaluate( () => {
		const editor = window.wp.data.select( 'core/block-editor' );
		return editor
			.getBlocksByName( 'core/navigation-link' )
			.map( ( id ) => editor.getBlockAttributes( id ) );
	} );

test( 'navigation: a sibling selected while its neighbor is replaced keeps its own rel', async () => {
	await openEditor( page );
	const { navigationId, linkIds } = await insertSavedNavigation(
		'<!-- wp:navigation-link {"label":"Alpha","url":"https://swap.example/a","rel":"sponsored","kind":"custom"} /--><!-- wp:navigation-link {"label":"Bravo","url":"https://swap.example/other","rel":"ugc kin","kind":"custom"} /-->',
		2
	);
	const [ alphaId, bravoId ] = linkIds;
	await openNavigationLink( page, alphaId );
	const section = await openXfnSection( page );
	await control()
		.locator( '.block-editor-link-control__search-input input' )
		.fill( 'https://swap.example/b' );
	await option( section, 'radio', 'Friend' ).check();

	// When Core's update for Alpha lands, replace Alpha with a copy and
	// select Bravo, before the Apply event finishes.
	await page.evaluate(
		( [ navId, aId, bId ] ) => {
			const { select, dispatch, subscribe } = window.wp.data;
			let done = false;
			const unsubscribe = subscribe( () => {
				const alpha =
					select( 'core/block-editor' ).getBlockAttributes( aId );
				if ( done || ! alpha?.url?.includes( 'swap.example/b' ) ) {
					return;
				}
				done = true;
				unsubscribe();
				const blocks = select( 'core/block-editor' )
					.getBlocks( navId )
					.map( ( block ) =>
						block.clientId === aId
							? window.wp.blocks.cloneBlock( block )
							: block
					);
				dispatch( 'core/block-editor' ).replaceInnerBlocks(
					navId,
					blocks,
					false
				);
				dispatch( 'core/block-editor' ).selectBlock( bId );
			} );
		},
		[ navigationId, alphaId, bravoId ]
	);
	await page.locator( APPLY ).click();
	await settle();

	const links = await navLinks();
	const bravo = links.find( ( a ) => a.label === 'Bravo' );
	assert.equal( bravo.url, 'https://swap.example/other' );
	assert.deepEqual( relTokens( bravo.rel ), [ 'kin', 'ugc' ] );
	const alpha = links.find( ( a ) => a.url === 'https://swap.example/b' );
	assert.ok( alpha, JSON.stringify( links ) );
	assert.deepEqual( relTokens( alpha.rel ), [ 'friend', 'sponsored' ] );
} );

test( 'navigation: XFN-only Apply after the link was replaced writes nothing and says so', async () => {
	await openEditor( page );
	const { navigationId, linkIds } = await insertSavedNavigation(
		'<!-- wp:navigation-link {"label":"Alpha","url":"https://gone.example/a","rel":"sponsored","kind":"custom"} /--><!-- wp:navigation-link {"label":"Bravo","url":"https://gone.example/other","rel":"ugc kin","kind":"custom"} /-->',
		2
	);
	const [ alphaId, bravoId ] = linkIds;
	await openNavigationLink( page, alphaId );
	const section = await openXfnSection( page );
	await option( section, 'radio', 'Friend' ).check();

	// Replace Alpha and select Bravo as Apply is pressed, before any
	// handler on the editor runs.
	await page.evaluate(
		( [ apply, navId, aId, bId ] ) => {
			const { select, dispatch } = window.wp.data;
			document.addEventListener(
				'click',
				( event ) => {
					if ( ! event.target.closest( apply ) ) {
						return;
					}
					const blocks = select( 'core/block-editor' )
						.getBlocks( navId )
						.map( ( block ) =>
							block.clientId === aId
								? window.wp.blocks.cloneBlock( block )
								: block
						);
					dispatch( 'core/block-editor' ).replaceInnerBlocks(
						navId,
						blocks,
						false
					);
					dispatch( 'core/block-editor' ).selectBlock( bId );
				},
				{ capture: true, once: true }
			);
		},
		[ APPLY, navigationId, alphaId, bravoId ]
	);
	await page.locator( APPLY ).click();
	await settle();

	const links = await navLinks();
	assert.deepEqual(
		relTokens( links.find( ( a ) => a.label === 'Bravo' ).rel ),
		[ 'kin', 'ugc' ]
	);
	assert.deepEqual(
		relTokens( links.find( ( a ) => a.label === 'Alpha' ).rel ),
		[ 'sponsored' ]
	);
	assert.equal( await notSavedNotice(), true );
} );

test( 'navigation: one Apply of URL, label and XFN is one undo step', async () => {
	await openEditor( page );
	const { linkIds } = await insertSavedNavigation(
		'<!-- wp:navigation-link {"label":"Alpha","url":"https://undo.example/a","rel":"sponsored","kind":"custom"} /-->',
		1
	);
	await openNavigationLink( page, linkIds[ 0 ] );
	const section = await openXfnSection( page );
	await control()
		.locator( '.block-editor-link-control__search-input input' )
		.fill( 'https://undo.example/b' );
	await control()
		.locator( '.block-editor-link-control__text-content input' )
		.fill( 'Alpha changed' );
	await option( section, 'radio', 'Friend' ).check();
	await page.locator( APPLY ).click();
	await settle();

	let [ link ] = await navLinks();
	assert.equal( link.url, 'https://undo.example/b' );
	assert.equal( link.label, 'Alpha changed' );
	assert.deepEqual( relTokens( link.rel ), [ 'friend', 'sponsored' ] );

	await page.evaluate( () =>
		window.wp.data.dispatch( 'core/editor' ).undo()
	);
	await page.waitForTimeout( 500 );
	[ link ] = await navLinks();
	assert.deepEqual(
		{ url: link.url, label: link.label, rel: link.rel },
		{ url: 'https://undo.example/a', label: 'Alpha', rel: 'sponsored' },
		'One undo restores URL, label and rel together.'
	);
} );
