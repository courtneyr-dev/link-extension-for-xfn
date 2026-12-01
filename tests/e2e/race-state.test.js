/**
 * Race and state cases for the XFN section in the link popover.
 *
 * - A late rel write: Apply on one link, then select another block before
 *   the plugin's delayed write runs.
 * - Moving from one link to another in the same paragraph.
 * - Two tabs editing two posts and saving at once.
 * - Asset URLs that change when the built script or stylesheet changes, so
 *   a cached copy can't outlive an update.
 * - Author-set block colors (text only, background only, both, link color)
 *   and the OS dark preference: the focus ring and the section text keep
 *   their contrast over the background actually painted behind them.
 * - A plugin script that never loads or throws while rendering: core's link
 *   popover still works and the stored rel is untouched.
 *
 * Run with `npm run test:e2e`; see tests/e2e/helpers.js for the site it
 * needs.
 */
// eslint-disable-next-line vitest/no-import-node-test -- The plugin installs no test runner for e2e; Node's built-in one needs none.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

import {
	logIn,
	openEditor,
	insertBlocks,
	openInlineLink,
	openXfnSection,
	focusIndicatorContrast,
	textContrast,
	relInEditor,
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
const PLUGIN_SCRIPT = /\/link-extension-for-xfn\/build\/index\.js/;

const option = ( section, role, name ) =>
	section.getByRole( role, { name, exact: true } );

/**
 * A second page that shares the logged-in session, for cases that need
 * their own routes or media settings.
 *
 * @param {Object} [options] Extra browser context options.
 * @return {Promise<Object>} The new page.
 */
async function sessionPage( options = {} ) {
	const context = await browser.newContext( {
		storageState: await page.context().storageState(),
		viewport: page.viewportSize(),
		...options,
	} );
	const p = await context.newPage();
	p.setDefaultTimeout( 15000 );
	return p;
}

/**
 * Tab from the XFN toggle to the Friend radio, then check that the focus
 * ring and the section description keep their contrast and the blocks stay
 * valid.
 *
 * @param {Object} p       Playwright page with the XFN section open.
 * @param {Object} section Locator for the section.
 */
async function assertPaintedContrast( p, section ) {
	await section.locator( '.xfn-section-toggle' ).focus();
	await p.keyboard.press( 'Tab' );
	assert.deepEqual(
		await p.evaluate( () => ( {
			type: document.activeElement.type,
			label: document.activeElement.labels?.[ 0 ]?.textContent.trim(),
			checked: document.activeElement.checked,
		} ) ),
		{ type: 'radio', label: 'Friend', checked: true }
	);
	const ring = await focusIndicatorContrast( p );
	assert.ok(
		ring.ratio >= 3,
		`Focus ring ${ ring.indicator } on ${ ring.background } is ${ ring.ratio.toFixed( 3 ) }:1`
	);
	const text = await textContrast(
		section.locator( '.xfn-section-description' )
	);
	assert.ok(
		text.ratio >= 4.5,
		`Description ${ text.color } on ${ text.background } is ${ text.ratio.toFixed( 3 ) }:1`
	);
	assert.equal(
		await p.evaluate( () =>
			window.wp.data
				.select( 'core/block-editor' )
				.getBlocks()
				.every( ( block ) => block.isValid )
		),
		true,
		'Every block is still valid.'
	);
}

test( 'late write: Apply on one link, then another block is selected before the write runs', async () => {
	await openEditor( page );
	const [ , , bId ] = await insertBlocks(
		page,
		'<!-- wp:paragraph --><p>One <a href="https://a.example/">A link</a></p><!-- /wp:paragraph -->' +
			'<!-- wp:spacer {"height":"900px"} --><div style="height:900px" aria-hidden="true" class="wp-block-spacer"></div><!-- /wp:spacer -->' +
			'<!-- wp:paragraph --><p>Two <a href="https://b.example/" rel="kin">B link</a></p><!-- /wp:paragraph -->'
	);
	await openInlineLink( page, 'A link' );
	const a = await openXfnSection( page );
	await option( a, 'radio', 'Friend' ).check();

	// Apply and move the selection in one task, so every delayed write the
	// Apply handler schedules runs with B selected.
	await page.evaluate(
		( [ apply, id ] ) => {
			document.querySelector( apply ).click();
			window.wp.data.dispatch( 'core/block-editor' ).selectBlock( id );
		},
		[ APPLY, bId ]
	);

	await openInlineLink( page, 'B link' );
	const b = await openXfnSection( page );
	assert.equal( await option( b, 'radio', 'Kin' ).isChecked(), true );
	assert.equal( await option( b, 'radio', 'Friend' ).isChecked(), false );

	await page.waitForTimeout( 1500 );
	assert.deepEqual(
		relTokens( await relInEditor( page, 'https://a.example/' ) ),
		[ 'friend' ],
		'A gets the relationship applied to it.'
	);
	assert.deepEqual(
		relTokens( await relInEditor( page, 'https://b.example/' ) ),
		[ 'kin' ],
		'B keeps its own relationship.'
	);

	await page.keyboard.press( 'Escape' );
	await page.waitForTimeout( 300 );
	assert.deepEqual(
		relTokens( await relInEditor( page, 'https://b.example/' ) ),
		[ 'kin' ],
		'Closing B without applying leaves it unchanged.'
	);
} );

test( 'two links in one paragraph: each shows and gets its own relationships', async () => {
	await openEditor( page );
	await insertBlocks(
		page,
		'<!-- wp:paragraph --><p>See <a href="https://c1.example/" rel="friend">C one</a> and <a href="https://c2.example/">C two</a></p><!-- /wp:paragraph -->'
	);
	await openInlineLink( page, 'C one' );
	let section = await openXfnSection( page );
	assert.equal(
		await option( section, 'radio', 'Friend' ).isChecked(),
		true
	);

	// A click in the canvas only closes an open link popover, so close C
	// one's first, the way a click outside it would.
	await page.keyboard.press( 'Escape' );
	await page
		.locator( '.block-editor-link-control' )
		.waitFor( { state: 'detached' } );
	await openInlineLink( page, 'C two' );
	section = await openXfnSection( page );
	assert.equal(
		await page
			.locator( '.block-editor-link-control .xfn-collapsible-section' )
			.count(),
		1,
		'The popover has one XFN section.'
	);
	assert.equal(
		await section
			.getByRole( 'button', { name: 'XFN', exact: true } )
			.count(),
		1,
		'C two starts with nothing selected.'
	);
	assert.equal(
		await option( section, 'radio', 'Friend' ).isChecked(),
		false
	);

	await option( section, 'checkbox', 'Met' ).check();
	await page.locator( APPLY ).click();
	await page.waitForTimeout( 1500 );
	assert.deepEqual(
		relTokens( await relInEditor( page, 'https://c2.example/' ) ),
		[ 'met' ]
	);
	assert.deepEqual(
		relTokens( await relInEditor( page, 'https://c1.example/' ) ),
		[ 'friend' ]
	);
	await page.keyboard.press( 'Escape' );
} );

test( 'two tabs editing two posts and saving at once keep their own relationships', async () => {
	const second = await page.context().newPage();
	second.setDefaultTimeout( 15000 );
	try {
		await openEditor( page );
		await openEditor( second );
		await insertBlocks(
			page,
			'<!-- wp:paragraph --><p>Tab one <a href="https://t1.example/">T one</a></p><!-- /wp:paragraph -->'
		);
		await insertBlocks(
			second,
			'<!-- wp:paragraph --><p>Tab two <a href="https://t2.example/">T two</a></p><!-- /wp:paragraph -->'
		);
		await openInlineLink( page, 'T one' );
		const one = await openXfnSection( page );
		await openInlineLink( second, 'T two' );
		const two = await openXfnSection( second );

		await option( one, 'radio', 'Friend' ).check();
		await option( two, 'checkbox', 'Colleague' ).check();
		await option( one, 'checkbox', 'Met' ).check();
		await second.locator( APPLY ).click();
		await page.locator( APPLY ).click();
		await page.waitForTimeout( 1500 );

		const saveAndRead = ( p ) =>
			p.evaluate( async () => {
				await window.wp.data.dispatch( 'core/editor' ).savePost();
				const id = window.wp.data
					.select( 'core/editor' )
					.getCurrentPostId();
				const post = await window.wp.apiFetch( {
					path: `/wp/v2/posts/${ id }?context=edit`,
				} );
				return post.content.raw;
			} );
		const [ savedOne, savedTwo ] = await Promise.all( [
			saveAndRead( page ),
			saveAndRead( second ),
		] );
		const relIn = ( html, href ) =>
			relTokens(
				html
					.match(
						new RegExp( `<a [^>]*href="${ href }"[^>]*>` )
					)?.[ 0 ]
					.match( /\brel="([^"]*)"/ )?.[ 1 ] ?? ''
			);
		assert.deepEqual( relIn( savedOne, 'https://t1.example/' ), [
			'friend',
			'met',
		] );
		assert.deepEqual( relIn( savedTwo, 'https://t2.example/' ), [
			'colleague',
		] );
	} finally {
		await second.close();
	}
} );

test( 'the editor script and stylesheet URLs change when the built file changes', async () => {
	await openEditor( page );
	const assets = await page.evaluate( () => ( {
		script: document.querySelector(
			'script[src*="link-extension-for-xfn/build/index.js"]'
		)?.src,
		stylesheet: document.querySelector(
			'link[href*="link-extension-for-xfn/build/index.css"]'
		)?.href,
	} ) );
	for ( const [ kind, url ] of Object.entries( assets ) ) {
		assert.ok( url, `The plugin's editor ${ kind } is on the page.` );
		const response = await page.request.get( url );
		assert.equal( response.status(), 200, `${ url } loads.` );
		const hash = createHash( 'md5' )
			.update( await response.body() )
			.digest( 'hex' )
			.slice( 0, 8 );
		const version = new URL( url ).searchParams.get( 'ver' ) ?? '';
		assert.ok(
			version.includes( hash ),
			`The ${ kind } version "${ version }" doesn't carry the served file's hash ${ hash }, so a cached copy would outlive a change.`
		);
	}
} );

const AUTHOR_COLORS = {
	'text only': { style: { color: { text: '#f5f5f5' } } },
	'background only': { style: { color: { background: '#1a1a1a' } } },
	both: { style: { color: { text: '#ffffff', background: '#2b2b6b' } } },
	'link color': {
		style: { elements: { link: { color: { text: '#ffd400' } } } },
	},
};

for ( const [ name, attributes ] of Object.entries( AUTHOR_COLORS ) ) {
	test( `author colors, ${ name }: the popover keeps its contrast and the block stays valid`, async () => {
		await openEditor( page );
		await page.evaluate( ( attrs ) => {
			window.wp.data.dispatch( 'core/block-editor' ).insertBlocks(
				window.wp.blocks.createBlock( 'core/paragraph', {
					content:
						'Hi <a href="https://k.example/" rel="friend">K link</a>',
					...attrs,
				} )
			);
		}, attributes );
		await openInlineLink( page, 'K link' );
		await assertPaintedContrast( page, await openXfnSection( page ) );
		await page.keyboard.press( 'Escape' );
	} );
}

test( 'OS dark preference: the popover keeps its contrast', async () => {
	const dark = await sessionPage( { colorScheme: 'dark' } );
	try {
		await openEditor( dark );
		await insertBlocks(
			dark,
			'<!-- wp:paragraph --><p>Hi <a href="https://d.example/" rel="friend met">D link</a></p><!-- /wp:paragraph -->'
		);
		await openInlineLink( dark, 'D link' );
		await assertPaintedContrast( dark, await openXfnSection( dark ) );
	} finally {
		await dark.context().close();
	}
} );

test( 'plugin script never loads: the link popover works and rel is untouched', async () => {
	const p = await sessionPage();
	try {
		let blocked = 0;
		await p.route( PLUGIN_SCRIPT, ( route ) => {
			blocked++;
			return route.abort();
		} );
		await openEditor( p );
		await insertBlocks(
			p,
			'<!-- wp:paragraph --><p>Hi <a href="https://n.example/" rel="nofollow friend met">N link</a></p><!-- /wp:paragraph -->'
		);
		await openInlineLink( p, 'N link' );
		assert.ok( blocked > 0, 'The plugin script request was blocked.' );
		assert.equal(
			await p.locator( '.xfn-collapsible-section' ).count(),
			0,
			'No XFN section without the plugin script.'
		);
		await p.keyboard.press( 'Escape' );
		await p.waitForTimeout( 300 );
		assert.equal(
			await relInEditor( p, 'https://n.example/' ),
			'nofollow friend met'
		);
	} finally {
		await p.context().close();
	}
} );

test( 'plugin section throws while rendering: core link settings still work and rel is untouched', async () => {
	const p = await sessionPage();
	const errors = [];
	p.on( 'pageerror', ( error ) => errors.push( error.message ) );
	p.on( 'console', ( message ) => {
		if ( message.type() === 'error' ) {
			errors.push( message.text() );
		}
	} );
	try {
		// Give the plugin bundle its own wp.components whose RadioControl
		// throws. Core already holds the real one, so only the plugin's
		// render fails.
		await p.route( PLUGIN_SCRIPT, async ( route ) => {
			const response = await route.fetch();
			const body = await response.text();
			await route.fulfill( {
				response,
				body:
					'window.wp.components = Object.assign( {}, window.wp.components, { RadioControl() { throw new Error( "planted XFN render failure" ); } } );\n' +
					body,
			} );
		} );
		await openEditor( p );
		await insertBlocks(
			p,
			'<!-- wp:paragraph --><p>Hi <a href="https://e.example/" rel="nofollow friend met">E link</a></p><!-- /wp:paragraph -->'
		);
		await openInlineLink( p, 'E link' );
		await p.waitForTimeout( 800 );
		assert.ok(
			errors.some( ( e ) => e.includes( 'planted XFN render failure' ) ),
			'The planted render failure fired.'
		);
		assert.equal(
			await p
				.locator(
					'.block-editor-link-control .xfn-collapsible-section input'
				)
				.count(),
			0
		);
		assert.ok(
			( await p
				.locator( '.block-editor-link-control__settings input' )
				.count() ) > 0,
			"Core's own link settings still render."
		);
		await p.keyboard.press( 'Escape' );
		await p.waitForTimeout( 300 );
		assert.equal(
			await relInEditor( p, 'https://e.example/' ),
			'nofollow friend met'
		);
	} finally {
		await p.context().close();
	}
} );
