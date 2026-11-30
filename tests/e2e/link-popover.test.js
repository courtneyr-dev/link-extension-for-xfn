/**
 * The XFN section in the block editor's link popover, in a real editor.
 *
 * Checks what assistive technology gets from the section: each category
 * is a named group, exclusive categories are radio groups, and every
 * option reports whether it's selected. Then walks it by keyboard and
 * measures the focus indicator against the background painted behind it.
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
	focusIndicatorContrast,
} from './helpers.js';

let browser;
let page;

before( async () => {
	( { browser, page } = await logIn() );
} );

after( async () => {
	await browser?.close();
} );

const RADIO_GROUPS = [ 'Friendship', 'Geographical', 'Family' ];
const CHECKBOX_GROUPS = [ 'Physical', 'Professional', 'Romantic', 'Identity' ];

const focused = ( p ) =>
	p.evaluate( () => {
		const el = document.activeElement;
		return {
			type: el.type,
			label: el.labels?.[ 0 ]?.textContent.trim(),
			checked: el.checked,
			group: el.closest( 'fieldset' )?.querySelector( 'legend' )
				?.textContent,
		};
	} );

test( 'paragraph link: categories are named groups and options report their state', async () => {
	await openEditor( page );
	await insertBlocks(
		page,
		'<!-- wp:paragraph --><p>Hello <a href="https://ada.example/" rel="friend met">Ada</a> there</p><!-- /wp:paragraph -->'
	);
	await openInlineLink( page, 'Ada' );
	const section = await openXfnSection( page );

	const toggle = section.getByRole( 'button', { name: 'XFN 2 selected' } );
	assert.equal( await toggle.getAttribute( 'aria-expanded' ), 'true' );
	const controls = await toggle.getAttribute( 'aria-controls' );
	assert.ok( controls, 'The XFN toggle names the region it controls.' );
	assert.equal(
		await section.locator( `#${ controls } input` ).count(),
		21,
		'The controlled region holds all 21 options, None included.'
	);

	for ( const name of RADIO_GROUPS ) {
		assert.equal(
			await section.getByRole( 'radiogroup', { name } ).count(),
			1,
			`${ name } is a radio group named by its legend.`
		);
	}
	for ( const name of CHECKBOX_GROUPS ) {
		assert.equal(
			( await section
				.getByRole( 'group', { name } )
				.getByRole( 'checkbox' )
				.count() ) > 0,
			true,
			`${ name } is a group of checkboxes named by its legend.`
		);
	}

	const friendship = section.getByRole( 'radiogroup', {
		name: 'Friendship',
	} );
	assert.equal(
		await friendship.getByRole( 'radio', { name: 'Friend' } ).isChecked(),
		true
	);
	assert.equal(
		await friendship
			.getByRole( 'radio', { name: 'Acquaintance' } )
			.isChecked(),
		false
	);
	assert.equal(
		await friendship.getByRole( 'radio', { name: 'None' } ).isChecked(),
		false
	);
	assert.equal(
		await section
			.getByRole( 'radiogroup', { name: 'Geographical' } )
			.getByRole( 'radio', { name: 'None' } )
			.isChecked(),
		true
	);
	assert.equal(
		await section.getByRole( 'checkbox', { name: 'Met' } ).isChecked(),
		true
	);
	assert.equal(
		await section
			.getByRole( 'checkbox', { name: 'Co-worker' } )
			.isChecked(),
		false
	);
} );

test( 'keyboard: Tab enters a group, arrows move within radios, Space toggles a checkbox', async () => {
	const section = page.locator(
		'.block-editor-link-control .xfn-collapsible-section'
	);
	await section.locator( '.xfn-section-toggle' ).focus();

	await page.keyboard.press( 'Tab' );
	assert.deepEqual( await focused( page ), {
		type: 'radio',
		label: 'Friend',
		checked: true,
		group: 'Friendship',
	} );
	const radioRing = await focusIndicatorContrast( page );
	assert.ok(
		radioRing.ratio >= 3,
		`Radio focus ring ${ radioRing.indicator } on ${ radioRing.background } is ${ radioRing.ratio.toFixed( 3 ) }:1`
	);

	await page.keyboard.press( 'ArrowLeft' );
	assert.deepEqual( await focused( page ), {
		type: 'radio',
		label: 'Acquaintance',
		checked: true,
		group: 'Friendship',
	} );
	assert.equal(
		await section
			.getByRole( 'radio', { name: 'Friend', exact: true } )
			.isChecked(),
		false
	);

	await page.keyboard.press( 'Tab' );
	assert.deepEqual( await focused( page ), {
		type: 'checkbox',
		label: 'Met',
		checked: true,
		group: 'Physical',
	} );
	const checkboxRing = await focusIndicatorContrast( page );
	assert.ok(
		checkboxRing.ratio >= 3,
		`Checkbox focus ring ${ checkboxRing.indicator } on ${ checkboxRing.background } is ${ checkboxRing.ratio.toFixed( 3 ) }:1`
	);

	await page.keyboard.press( 'Space' );
	assert.equal( ( await focused( page ) ).checked, false );
	assert.equal(
		await section.getByRole( 'button', { name: 'XFN 1 selected' } ).count(),
		1
	);
} );

test( 'Apply writes the relationships chosen by keyboard to the link', async () => {
	await page.locator( '.block-editor-link-control__search-submit' ).click();
	await page.waitForFunction( () =>
		window.wp.data
			.select( 'core/block-editor' )
			.getBlocks()
			.some( ( block ) =>
				String( block.attributes.content ).includes(
					'rel="acquaintance"'
				)
			)
	);
	await page.keyboard.press( 'Escape' );
} );

test( 'navigation link: the popover has the same groups and state', async () => {
	await openEditor( page );
	const [ navigationId ] = await insertBlocks(
		page,
		'<!-- wp:navigation --><!-- wp:navigation-link {"label":"Grace","url":"https://grace.example/","rel":"colleague","kind":"custom"} /--><!-- /wp:navigation -->'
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
	for ( const name of RADIO_GROUPS ) {
		assert.equal(
			await section.getByRole( 'radiogroup', { name } ).count(),
			1
		);
	}
	assert.equal(
		await section
			.getByRole( 'checkbox', { name: 'Colleague' } )
			.isChecked(),
		true
	);
	assert.equal(
		await section.getByRole( 'button', { name: 'XFN 1 selected' } ).count(),
		1
	);

	await page.keyboard.press( 'Escape' );
	await page.waitForTimeout( 300 );
	assert.equal(
		await page.locator( '.block-editor-link-control' ).count(),
		0,
		'Escape closes the popover.'
	);
} );

test( 'forced colors: a checked option keeps a visible tick', async () => {
	const context = await browser.newContext( {
		storageState: await page.context().storageState(),
		viewport: page.viewportSize(),
		forcedColors: 'active',
	} );
	const forced = await context.newPage();
	try {
		await openEditor( forced );
		await insertBlocks(
			forced,
			'<!-- wp:paragraph --><p>Hello <a href="https://lin.example/" rel="met">Lin</a> there</p><!-- /wp:paragraph -->'
		);
		await openInlineLink( forced, 'Lin' );
		const section = await openXfnSection( forced );
		const met = section.getByRole( 'checkbox', { name: 'Met' } );
		assert.equal( await met.isChecked(), true );
		// The tick is an SVG over the box; compare its color with the box.
		const ratio = await met.evaluate( ( input ) => {
			const tick = input.parentElement.querySelector( 'svg' );
			if ( ! tick ) {
				return 0;
			}
			const rgb = ( css ) =>
				css
					.match( /[\d.]+/g )
					.slice( 0, 3 )
					.map( Number );
			const lum = ( c ) => {
				const [ r, g, b ] = c.map( ( v ) => {
					const x = v / 255;
					return x <= 0.04045
						? x / 12.92
						: ( ( x + 0.055 ) / 1.055 ) ** 2.4;
				} );
				return 0.2126 * r + 0.7152 * g + 0.0722 * b;
			};
			const fg = lum( rgb( window.getComputedStyle( tick ).color ) );
			const bg = lum(
				rgb( window.getComputedStyle( input ).backgroundColor )
			);
			return (
				( Math.max( fg, bg ) + 0.05 ) / ( Math.min( fg, bg ) + 0.05 )
			);
		} );
		assert.ok( ratio >= 3, `Tick contrast in forced colors is ${ ratio }` );
	} finally {
		await context.close();
	}
} );
