/**
 * XFN on Navigation Links in the Site Editor.
 *
 * Each case points the active theme's header template part at a fresh
 * Navigation menu, edits a link in the Site Editor through its popover,
 * saves the menu, and reads the saved wp_navigation post over REST.
 *
 * Run with `npm run test:e2e`; see tests/e2e/helpers.js for the site it
 * needs.
 */
// eslint-disable-next-line vitest/no-import-node-test -- The plugin installs no test runner for e2e; Node's built-in one needs none.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import {
	BASE_URL,
	logIn,
	openEditor,
	openAdvancedSettings,
	openXfnSection,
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
const option = ( section, role, name ) =>
	section.getByRole( role, { name, exact: true } );
const canvas = () => page.frameLocator( 'iframe[name="editor-canvas"]' );

/**
 * Create a Navigation menu, point the header template part at it, and open
 * the header in the Site Editor.
 *
 * @param {string} links Navigation Link block markup.
 * @return {Promise<number>} The menu's post ID.
 */
async function openHeaderWithMenu( links ) {
	// The post editor loads wp.apiFetch; set things up from there.
	await openEditor( page );
	const { menuId, partId } = await page.evaluate( async ( content ) => {
		const { apiFetch } = window.wp;
		const menu = await apiFetch( {
			path: '/wp/v2/navigation',
			method: 'POST',
			data: { title: 'XFN header menu', content, status: 'publish' },
		} );
		const parts = await apiFetch( {
			path: '/wp/v2/template-parts?context=edit&per_page=100',
		} );
		const header = parts.find( ( part ) => part.slug === 'header' );
		await apiFetch( {
			path: `/wp/v2/template-parts/${ header.id }`,
			method: 'POST',
			data: {
				content: `<!-- wp:group {"layout":{"type":"constrained"}} --><div class="wp-block-group"><!-- wp:navigation {"ref":${ menu.id },"overlayMenu":"never"} /--></div><!-- /wp:group -->`,
			},
		} );
		window.wp.data
			.dispatch( 'core/preferences' )
			.set( 'core/edit-site', 'welcomeGuide', false );
		window.wp.data
			.dispatch( 'core/preferences' )
			.set( 'core/edit-site', 'welcomeGuideTemplate', false );
		return { menuId: menu.id, partId: header.id };
	}, links );

	await page.goto(
		`${ BASE_URL }/wp-admin/site-editor.php?postType=wp_template_part&postId=${ encodeURIComponent(
			partId
		) }&canvas=edit`
	);
	await page.locator( 'iframe[name="editor-canvas"]' ).waitFor();
	const guide = page.getByRole( 'dialog' ).getByRole( 'button', {
		name: 'Close',
	} );
	if ( await guide.count() ) {
		await guide.first().click();
	}
	return menuId;
}

/**
 * Open a Navigation Link's popover in the Site Editor canvas, in edit mode
 * with Advanced open.
 *
 * @param {string} label The link's label.
 */
async function openSiteNavigationLink( label ) {
	const item = canvas()
		.locator( '[data-type="core/navigation-link"]' )
		.filter( { hasText: label } )
		.first();
	await item.waitFor();
	const clientId = await item.getAttribute( 'data-block' );
	// Links inside a Navigation block in a template part are inert in the
	// canvas, so select the link through the block editor store, or the
	// Document Overview tree if that store doesn't hold it.
	const selected = await page.evaluate( ( id ) => {
		const store = 'core/block-editor';
		if ( ! window.wp.data.select( store ).getBlock( id ) ) {
			return false;
		}
		window.wp.data.dispatch( store ).selectBlock( id );
		return window.wp.data.select( store ).getSelectedBlockClientId() === id;
	}, clientId );
	if ( ! selected ) {
		await page.getByRole( 'button', { name: 'Document Overview' } ).click();
		await page
			.locator( '.block-editor-list-view-tree' )
			.getByRole( 'link', { name: label } )
			.first()
			.click();
	}
	await page
		.locator( '.block-editor-block-toolbar button[aria-label="Link"]' )
		.click();
	await openAdvancedSettings( page );
}

/**
 * Save the menu and read its Navigation Links back from the server.
 *
 * @param {number} menuId Menu post ID.
 * @return {Promise<Object[]>} Each link's block attributes.
 */
async function saveAndReadMenu( menuId ) {
	return page.evaluate( async ( id ) => {
		const { dispatch, select } = window.wp.data;
		if (
			select( 'core' ).hasEditsForEntityRecord(
				'postType',
				'wp_navigation',
				id
			)
		) {
			await dispatch( 'core' ).saveEditedEntityRecord(
				'postType',
				'wp_navigation',
				id
			);
		}
		const saved = await window.wp.apiFetch( {
			path: `/wp/v2/navigation/${ id }?context=edit`,
		} );
		return [
			...saved.content.raw.matchAll(
				/<!-- wp:navigation-link (\{.*?\}) \/-->/g
			),
		].map( ( match ) => JSON.parse( match[ 1 ] ) );
	}, menuId );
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

test( 'Site Editor: Met and Friend on a header Navigation Link save to the menu, and only there', async () => {
	const menuId = await openHeaderWithMenu(
		'<!-- wp:navigation-link {"label":"Alpha","url":"https://site.example/a","rel":"sponsored","kind":"custom"} /--><!-- wp:navigation-link {"label":"Bravo","url":"https://site.example/b","rel":"ugc kin","kind":"custom"} /-->'
	);
	await openSiteNavigationLink( 'Alpha' );
	const section = await openXfnSection( page );
	await option( section, 'radio', 'Friend' ).check();
	await option( section, 'checkbox', 'Met' ).check();
	await page.locator( APPLY ).last().click();
	await page.waitForTimeout( 1200 );

	const links = await saveAndReadMenu( menuId );
	const alpha = links.find( ( link ) => link.label === 'Alpha' );
	const bravo = links.find( ( link ) => link.label === 'Bravo' );
	assert.deepEqual(
		relTokens( alpha?.rel ?? '' ),
		[ 'friend', 'met', 'sponsored' ],
		JSON.stringify( links )
	);
	assert.deepEqual( relTokens( bravo.rel ), [ 'kin', 'ugc' ] );
	assert.equal( bravo.url, 'https://site.example/b' );
} );

test( 'Site Editor: Unsync and edit on a bound header link saves the new URL and XFN, with no notice', async () => {
	await openEditor( page );
	const pageRecord = await page.evaluate( async () => {
		const created = await window.wp.apiFetch( {
			path: '/wp/v2/pages',
			method: 'POST',
			data: { title: 'Site bound page', status: 'publish' },
		} );
		return { id: created.id, link: created.link };
	} );
	const bound = {
		label: 'Bound',
		type: 'page',
		id: pageRecord.id,
		url: pageRecord.link,
		kind: 'post-type',
		rel: 'sponsored',
		metadata: {
			bindings: {
				url: { source: 'core/post-data', args: { field: 'link' } },
			},
		},
	};
	const menuId = await openHeaderWithMenu(
		`<!-- wp:navigation-link ${ JSON.stringify( bound ) } /-->`
	);
	await openSiteNavigationLink( 'Bound' );
	const section = await openXfnSection( page );
	await option( section, 'radio', 'Friend' ).check();
	const control = page.locator( '.block-editor-link-control' );
	await control.getByRole( 'button', { name: 'Unsync and edit' } ).click();
	await control
		.locator( '.block-editor-link-control__search-input input' )
		.fill( 'https://site-unsynced.example/' );
	await page.locator( APPLY ).last().click();
	await page.waitForTimeout( 1200 );
	assert.equal( await notSavedNotice(), false );

	const [ link ] = await saveAndReadMenu( menuId );
	assert.equal( link.url, 'https://site-unsynced.example/' );
	assert.equal( link.metadata?.bindings?.url, undefined );
	assert.deepEqual(
		relTokens( link.rel ?? '' ),
		[ 'friend', 'sponsored' ],
		JSON.stringify( link )
	);
} );

test( 'Site Editor: with a second link control open on the same URL, Apply writes only the owning link', async () => {
	const menuId = await openHeaderWithMenu(
		'<!-- wp:navigation-link {"label":"Alpha","url":"https://shared.example/","rel":"sponsored friend","kind":"custom"} /--><!-- wp:navigation-link {"label":"Bravo","url":"https://shared.example/","rel":"ugc kin","kind":"custom"} /-->'
	);
	await openSiteNavigationLink( 'Alpha' );
	await openXfnSection( page );

	// A second control on the same URL that no block or rich text owns.
	await page.evaluate( () => {
		const { createElement, createRoot } = window.wp.element;
		const LinkControl =
			window.wp.blockEditor.LinkControl ??
			window.wp.blockEditor.__experimentalLinkControl;
		const host = document.createElement( 'div' );
		host.id = 'xfn-foreign-control';
		document.body.prepend( host );
		createRoot( host ).render(
			createElement( LinkControl, {
				value: { url: 'https://shared.example/' },
				forceIsEditingLink: true,
				onChange: () => {},
			} )
		);
	} );
	const foreign = page.locator(
		'#xfn-foreign-control .block-editor-link-control'
	);
	await foreign.waitFor();
	const advanced = foreign
		.locator( '.block-editor-link-control__tools button' )
		.first();
	if ( ( await advanced.getAttribute( 'aria-expanded' ) ) !== 'true' ) {
		await advanced.click();
	}
	await page.waitForTimeout( 400 );
	assert.equal(
		await foreign.locator( '.xfn-collapsible-section' ).count(),
		0,
		'No XFN section in the control no link owns.'
	);

	const own = page.locator(
		'.block-editor-link-control:not(#xfn-foreign-control *)'
	);
	await option(
		own.locator( '.xfn-collapsible-section' ),
		'checkbox',
		'Met'
	).check();
	await own.locator( APPLY ).last().click();
	await page.waitForTimeout( 1200 );

	const links = await saveAndReadMenu( menuId );
	assert.deepEqual(
		relTokens(
			links.find( ( link ) => link.label === 'Alpha' )?.rel ?? ''
		),
		[ 'friend', 'met', 'sponsored' ],
		JSON.stringify( links )
	);
	assert.deepEqual(
		relTokens( links.find( ( link ) => link.label === 'Bravo' ).rel ),
		[ 'kin', 'ugc' ]
	);
} );
