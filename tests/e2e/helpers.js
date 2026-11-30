/**
 * Shared steps for the editor tests in tests/e2e.
 *
 * The tests drive a running WordPress site with this plugin active:
 *
 *   XFN_E2E_URL=http://127.0.0.1:8888 XFN_E2E_USER=admin \
 *   XFN_E2E_PASS=password npm run test:e2e
 *
 * XFN_E2E_WIDTH sets the viewport width (default 1280).
 *
 * They fail, never skip, when the site can't be reached or the editor
 * doesn't load.
 */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

export const BASE_URL = process.env.XFN_E2E_URL;

/**
 * Launch Chromium and log in.
 *
 * @param {Object} [contextOptions] Extra browser context options.
 * @return {Promise<{browser: Object, page: Object}>} Browser and page.
 */
export async function logIn( contextOptions = {} ) {
	assert.ok(
		BASE_URL && process.env.XFN_E2E_USER && process.env.XFN_E2E_PASS,
		'Set XFN_E2E_URL, XFN_E2E_USER and XFN_E2E_PASS to a site with the plugin active.'
	);
	const browser = await chromium.launch();
	const context = await browser.newContext( {
		viewport: {
			width: Number( process.env.XFN_E2E_WIDTH ) || 1280,
			height: 1000,
		},
		...contextOptions,
	} );
	const page = await context.newPage();
	page.setDefaultTimeout( 15000 );
	try {
		await page.goto( `${ BASE_URL }/wp-login.php` );
		await page.fill( '#user_login', process.env.XFN_E2E_USER );
		await page.fill( '#user_pass', process.env.XFN_E2E_PASS );
		await page.click( '#wp-submit' );
		await page.waitForURL( /\/wp-admin\// );
	} catch ( error ) {
		// Close the browser, or its process keeps the test run from exiting.
		await browser.close();
		throw error;
	}
	return { browser, page };
}

/**
 * Open the block editor on a new or existing post.
 *
 * @param {Object} page     Playwright page.
 * @param {number} [postId] Post to edit; a new post when omitted.
 */
export async function openEditor( page, postId ) {
	await page.goto(
		postId
			? `${ BASE_URL }/wp-admin/post.php?post=${ postId }&action=edit`
			: `${ BASE_URL }/wp-admin/post-new.php`
	);
	await page.waitForFunction(
		() =>
			window.wp?.data?.select( 'core/block-editor' ) &&
			window.wp.data.select( 'core/editor' ).getCurrentPostId()
	);
	await page.evaluate( () => {
		window.wp.data
			.dispatch( 'core/preferences' )
			.set( 'core/edit-post', 'welcomeGuide', false );
	} );
	assert.equal(
		await page.evaluate( () => Boolean( window.linkexfoData ) ),
		true,
		'The plugin editor script is not on the page; is the plugin active?'
	);
}

/**
 * Insert blocks from raw block markup.
 *
 * @param {Object} page Playwright page.
 * @param {string} html Serialized blocks.
 * @return {Promise<string[]>} Client IDs of the inserted top-level blocks.
 */
export function insertBlocks( page, html ) {
	return page.evaluate( ( markup ) => {
		const blocks = window.wp.blocks.parse( markup );
		window.wp.data.dispatch( 'core/block-editor' ).insertBlocks( blocks );
		return blocks.map( ( block ) => block.clientId );
	}, html );
}

/**
 * Open the link popover's editing form with Advanced settings expanded.
 *
 * @param {Object} page Playwright page.
 */
export async function openAdvancedSettings( page ) {
	const control = page.locator( '.block-editor-link-control' );
	await control.waitFor();
	const edit = control.locator( 'button[aria-label="Edit link"]' );
	if ( await edit.count() ) {
		await edit.click();
	}
	const advanced = control
		.locator( '.block-editor-link-control__tools button' )
		.first();
	await advanced.waitFor();
	if ( ( await advanced.getAttribute( 'aria-expanded' ) ) !== 'true' ) {
		await advanced.click();
	}
}

/**
 * Open the inline link popover for a link in the editor canvas.
 *
 * @param {Object} page     Playwright page.
 * @param {string} linkText Visible text of the link.
 */
export async function openInlineLink( page, linkText ) {
	await page
		.frameLocator( 'iframe[name="editor-canvas"]' )
		.locator( 'a', { hasText: linkText } )
		.click();
	await openAdvancedSettings( page );
}

/**
 * Open a Navigation Link block's link popover.
 *
 * @param {Object} page     Playwright page.
 * @param {string} clientId Navigation Link client ID.
 */
export async function openNavigationLink( page, clientId ) {
	await page.evaluate(
		( id ) =>
			window.wp.data.dispatch( 'core/block-editor' ).selectBlock( id ),
		clientId
	);
	await page
		.locator( '.block-editor-block-toolbar button[aria-label="Link"]' )
		.click();
	await openAdvancedSettings( page );
}

/**
 * Expand the XFN section in the open link popover.
 *
 * @param {Object} page Playwright page.
 * @return {Promise<Object>} Locator for the section.
 */
export async function openXfnSection( page ) {
	const section = page.locator(
		'.block-editor-link-control .xfn-collapsible-section'
	);
	await section.waitFor();
	const toggle = section.locator( '.xfn-section-toggle' );
	if ( ( await toggle.getAttribute( 'aria-expanded' ) ) !== 'true' ) {
		await toggle.click();
	}
	return section;
}
