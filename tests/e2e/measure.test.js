/**
 * The focus-ring measurement in helpers.js, on fixed pages: it must reject
 * a shadow that paints nothing and a shadow that's there without focus,
 * and measure a ring that focus adds.
 *
 * Needs no WordPress site; run with `npm run test:e2e`.
 */
// eslint-disable-next-line vitest/no-import-node-test -- The plugin installs no test runner for e2e; Node's built-in one needs none.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

import { focusIndicatorContrast } from './helpers.js';

let browser;
let page;

before( async () => {
	browser = await chromium.launch();
	page = await browser.newPage();
} );

after( async () => {
	await browser?.close();
} );

/**
 * Focus a button styled with this CSS by keyboard and measure it.
 *
 * @param {string} css Styles for #b.
 * @return {Promise<Object|Error>} The measurement, or the error thrown.
 */
async function measure( css ) {
	await page.setContent(
		`<style>body { background: #fff; } #b { outline: none; } ${ css }</style><button id="b">B</button><button id="o">O</button>`
	);
	await page.keyboard.press( 'Tab' );
	return focusIndicatorContrast( page ).catch( ( error ) => error );
}

test( 'a shadow with no offset, blur or spread is no indicator', async () => {
	const result = await measure( '#b:focus { box-shadow: 0 0 0 0 #000; }' );
	assert.ok( result instanceof Error, JSON.stringify( result ) );
} );

test( 'a shadow present with and without focus is no indicator', async () => {
	const result = await measure( '#b { box-shadow: 0 0 0 2px #000; }' );
	assert.ok( result instanceof Error, JSON.stringify( result ) );
} );

test( 'a ring that focus adds is measured', async () => {
	const result = await measure( '#b:focus { box-shadow: 0 0 0 2px #000; }' );
	assert.ok( ! ( result instanceof Error ), String( result ) );
	assert.equal( Math.round( result.ratio ), 21 );
} );

test( 'a shadow pulled inside the box by negative spread is no indicator', async () => {
	const result = await measure( '#b:focus { box-shadow: 0 0 0 -2px #000; }' );
	assert.ok( result instanceof Error, JSON.stringify( result ) );
} );

test( 'a shadow covered by a wider opaque shadow in front is no indicator', async () => {
	const result = await measure(
		'#b:focus { box-shadow: 0 0 0 4px #fff, 0 0 0 2px #000; }'
	);
	assert.ok(
		result instanceof Error || result.ratio < 3,
		JSON.stringify( result )
	);
} );

test( 'an inset ring the same color as the control is no indicator', async () => {
	const result = await measure(
		'#b { background: #000; color: #fff; } #b:focus { box-shadow: inset 0 0 0 2px #000; }'
	);
	assert.ok(
		result instanceof Error || result.ratio < 3,
		JSON.stringify( result )
	);
} );

test( 'a ring cut away by a clip path is no indicator', async () => {
	const result = await measure(
		'#b { clip-path: inset(0); } #b:focus { box-shadow: 0 0 0 2px #000; }'
	);
	assert.ok( result instanceof Error, JSON.stringify( result ) );
} );

test( 'an outline on a fully transparent element is no indicator', async () => {
	const result = await measure(
		'#b { opacity: 0; } #b:focus { outline: 2px solid #000; }'
	);
	assert.ok( result instanceof Error, JSON.stringify( result ) );
} );
