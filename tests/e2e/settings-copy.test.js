/**
 * XFN-02: the settings screen's title, section and field label are in
 * sentence case, as rendered in wp-admin.
 *
 * Needs the site described in helpers.js; run with `npm run test:e2e`.
 */
// eslint-disable-next-line vitest/no-import-node-test -- The plugin installs no test runner for e2e; Node's built-in one needs none.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { BASE_URL, logIn } from './helpers.js';

test( 'XFN settings copy is in sentence case', async () => {
	const { browser, page } = await logIn();
	try {
		const response = await page.goto(
			`${ BASE_URL }/wp-admin/options-general.php?page=xfn-link-extension`
		);
		assert.equal( response.status(), 200, 'the settings screen loads' );

		const wrap = page.locator( '#wpbody-content .wrap' ).first();
		assert.equal(
			( await wrap.locator( 'h1' ).innerText() ).trim(),
			'Link Extension for XFN settings'
		);
		const sections = await wrap.locator( 'h2' ).allInnerTexts();
		assert.ok(
			sections.map( ( s ) => s.trim() ).includes( 'Interface options' ),
			`section headings: ${ JSON.stringify( sections ) }`
		);
		const labels = await wrap
			.locator( 'table.form-table th' )
			.allInnerTexts();
		assert.ok(
			labels.map( ( s ) => s.trim() ).includes( 'Inspector controls' ),
			`field labels: ${ JSON.stringify( labels ) }`
		);
	} finally {
		await browser.close();
	}
} );
