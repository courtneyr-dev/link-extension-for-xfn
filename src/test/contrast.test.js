/**
 * Computed text contrast of the XFN front-end styles over real theme palettes.
 *
 * Renders the built block stylesheets in headless Chromium and checks that
 * pill labels, the hovered and active directory filters, and the search
 * placeholder keep at least 4.5:1 (WCAG 2.2 SC 1.4.3) against what is
 * painted behind them. The page colors come from the themes and style
 * variations the plugin is tested on; the last case puts Twenty
 * Twenty-Five's Accent 4 text on its Accent 1 background through block
 * color supports, a pair that itself sits just above 4.5:1.
 *
 * Run with `npm run test:unit`. Needs Playwright's Chromium
 * (`npx playwright install chromium`).
 */
// eslint-disable-next-line vitest/no-import-node-test -- The plugin installs no test runner; Node's built-in one needs none.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const css = [ 'relationship-directory', 'relationship-badge', 'blogroll' ]
	.map( ( block ) =>
		readFileSync(
			new URL(
				`../../build/blocks/${ block }/style-index.css`,
				import.meta.url
			),
			'utf8'
		)
	)
	.join( '\n' );

// Page background and text color as each theme renders them.
const palettes = {
	'Twenty Twenty-Five': [ 'rgb(255, 255, 255)', 'rgb(17, 17, 17)' ],
	'Twenty Twenty-Five Evening': [ 'rgb(27, 27, 27)', 'rgb(203, 203, 203)' ],
	'Twenty Twenty-Five Midnight': [ 'rgb(68, 51, 166)', 'rgb(121, 243, 177)' ],
	Ollie: [ 'rgb(255, 255, 255)', 'rgb(30, 30, 38)' ],
	Metis: [ 'rgb(250, 250, 250)', 'rgb(26, 26, 26)' ],
	'Metis Cimmeria': [ 'rgb(0, 0, 0)', 'rgb(255, 255, 255)' ],
	Ipsum: [ 'rgb(252, 252, 252)', 'rgba(0, 0, 0, 0.75)' ],
	'Ipsum Evening': [ 'rgb(0, 0, 0)', 'rgb(250, 250, 250)' ],
	'Twenty Twenty-Five Accent 4 on Accent 1 (block colors)': [
		'rgb(255, 255, 255)',
		'rgb(17, 17, 17)',
		{ background: 'rgb(255, 238, 88)', color: 'rgb(104, 104, 104)' },
	],
};

const markup = ( block ) => `
<div class="wp-block-xfn-relationship-directory xfn-directory"${
	block
		? ` style="background:${ block.background };color:${ block.color }"`
		: ''
}>
	<div class="xfn-directory__search">
		<input type="search" class="xfn-directory__search-input" placeholder="Search relationships…">
	</div>
	<div class="xfn-directory__filters xfn-pills">
		<button type="button" class="xfn-pill xfn-directory__filter-btn xfn-pill--active" aria-pressed="true">All</button>
		<button type="button" class="xfn-pill xfn-pill-friend xfn-directory__filter-btn" aria-pressed="false">friend</button>
	</div>
	<ul class="xfn-directory__list" role="list">
		<li class="xfn-directory__item"><a class="xfn-directory__link" href="#a">example.org/ana</a>
			<span class="xfn-pills"><span class="xfn-pill xfn-pill-colleague">colleague</span></span></li>
	</ul>
</div>`;

// Runs in the page: contrast of an element's text (or pseudo-element) against
// the composited background behind it.
function measure( [ selector, pseudo ] ) {
	// A 1x1 canvas resolves any CSS color (rgb, oklab, color()) to sRGB bytes.
	const canvas = document.createElement( 'canvas' );
	canvas.width = canvas.height = 1;
	const context = canvas.getContext( '2d', { willReadFrequently: true } );
	const parse = ( value ) => {
		context.clearRect( 0, 0, 1, 1 );
		context.fillStyle = value;
		context.fillRect( 0, 0, 1, 1 );
		const [ r, g, b, a ] = context.getImageData( 0, 0, 1, 1 ).data;
		return { r, g, b, a: a / 255 };
	};
	const over = ( top, bottom ) => ( {
		r: top.r * top.a + bottom.r * ( 1 - top.a ),
		g: top.g * top.a + bottom.g * ( 1 - top.a ),
		b: top.b * top.a + bottom.b * ( 1 - top.a ),
		a: 1,
	} );
	const luminance = ( c ) => {
		const f = ( v ) => {
			const s = v / 255;
			return s <= 0.03928
				? s / 12.92
				: Math.pow( ( s + 0.055 ) / 1.055, 2.4 );
		};
		return 0.2126 * f( c.r ) + 0.7152 * f( c.g ) + 0.0722 * f( c.b );
	};
	const element = document.querySelector( selector );
	const layers = [];
	for ( let node = element; node; node = node.parentElement ) {
		const layer = parse( window.getComputedStyle( node ).backgroundColor );
		if ( layer.a > 0 ) {
			layers.push( layer );
		}
		if ( layer.a >= 1 ) {
			break;
		}
	}
	let background = { r: 255, g: 255, b: 255, a: 1 };
	for ( let i = layers.length - 1; i >= 0; i-- ) {
		background = over( layers[ i ], background );
	}
	const text = over(
		parse( window.getComputedStyle( element, pseudo ).color ),
		background
	);
	const [ light, dark ] = [ luminance( text ), luminance( background ) ].sort(
		( x, y ) => y - x
	);
	return ( light + 0.05 ) / ( dark + 0.05 );
}

let browser;

before( async () => {
	browser = await chromium.launch();
} );

after( async () => {
	await browser?.close();
} );

for ( const [ name, [ background, color, block ] ] of Object.entries(
	palettes
) ) {
	test( `text inside XFN controls keeps 4.5:1 on ${ name }`, async () => {
		const page = await browser.newPage();
		await page.setContent(
			`<!doctype html><html><head><style>body{margin:2rem;background:${ background };color:${ color };font:16px/1.5 sans-serif}</style><style>${ css }</style></head><body>${ markup( block ) }</body></html>`
		);
		await page.hover( '.xfn-pill-friend' );

		const ratios = {
			pill: await page.evaluate( measure, [
				'.xfn-directory__item .xfn-pill',
				null,
			] ),
			'active filter': await page.evaluate( measure, [
				'.xfn-pill--active',
				null,
			] ),
			'hovered filter': await page.evaluate( measure, [
				'.xfn-pill-friend',
				null,
			] ),
			placeholder: await page.evaluate( measure, [
				'.xfn-directory__search-input',
				'::placeholder',
			] ),
		};
		await page.close();

		const failures = Object.entries( ratios )
			.filter( ( [ , ratio ] ) => ratio < 4.5 )
			.map(
				( [ element, ratio ] ) =>
					`${ element } ${ ratio.toFixed( 2 ) }:1`
			);
		assert.deepEqual(
			failures,
			[],
			`Below 4.5:1 on ${ name }: ${ failures.join( ', ' ) }`
		);
	} );
}

// WordPress 7.2 can clip a heading's background to its text, which makes the
// text fill transparent. The tooltip sits inside the link, so it inherits that.
test( 'tooltip words stay visible in a heading clipped to its text', async () => {
	const tooltipCss = readFileSync(
		new URL( '../../build/interactivity/tooltip.css', import.meta.url ),
		'utf8'
	);
	const page = await browser.newPage();
	await page.setContent(
		`<style>${ tooltipCss }</style>
		<h2 style="background-image:linear-gradient(90deg,#b00020,#0040c0);background-clip:text;-webkit-background-clip:text;-webkit-text-fill-color:transparent;">
			<a class="xfn-tooltip-anchor" href="#a">Alice<span class="xfn-tooltip" role="tooltip"><span class="xfn-tooltip__content xfn-pills"><span class="xfn-pill xfn-pill-friend">friend</span></span></span></a>
		</h2>`
	);
	const [ fill, color ] = await page
		.locator( '.xfn-pill' )
		.evaluate( ( pill ) => [
			window.getComputedStyle( pill ).webkitTextFillColor,
			window.getComputedStyle( pill ).color,
		] );
	const ratio = await page.evaluate( measure, [ '.xfn-pill', null ] );
	await page.close();
	assert.equal( fill, color, 'The words are painted in their own color.' );
	assert.ok( ratio >= 4.5, `Tooltip text is ${ ratio.toFixed( 2 ) }:1` );
} );

test( 'transparent directory search keeps the surrounding ink in dark sections', async () => {
	const page = await browser.newPage();
	await page.setContent(
		`<style>${ css }</style>
		<style>
			body { background: #251f1c; color: #fff; }
			:root[data-theme="dark"] .section input[type="search"]:not(.submit) { color: #251f1c; }
		</style>
		<section class="section">${ markup() }</section>`
	);
	await page.evaluate( () => {
		document.documentElement.dataset.theme = 'dark';
	} );
	const colors = await page
		.locator( '.xfn-directory__search-input' )
		.evaluate( ( input ) => [
			window.getComputedStyle( input ).color,
			window.getComputedStyle( input ).borderTopColor,
			window.getComputedStyle( input, '::placeholder' ).color,
		] );
	await page.close();
	assert.deepEqual( colors, Array( 3 ).fill( 'rgb(255, 255, 255)' ) );
} );
