import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASE_URL, logIn, openEditor } from './helpers.js';

test( 'directory preview follows settings after saving and reopening', async () => {
	assert.equal( process.env.GITHUB_ACTIONS, 'true' );
	assert.equal( BASE_URL, 'http://localhost:8888' );
	const { browser, page } = await logIn();
	try {
		await openEditor( page );
		const { id, link } = await page.evaluate( async () => {
			const publish = ( title, content ) => window.wp.apiFetch( {
				path: '/wp/v2/posts', method: 'POST', data: { status: 'publish', title, content },
			} );
			await publish( 'Directory source', '<p><a href="https://example.org/alex" rel="friend">Alex</a> <a href="https://example.org/sam" rel="met">Sam</a></p>' );
			return publish( 'Directory settings', '<!-- wp:xfn/relationship-directory /-->' );
		} );
		assert.equal( new URL( link ).origin, BASE_URL );
		const preview = page.frameLocator( 'iframe[name="editor-canvas"]' ).locator( '[data-type="xfn/relationship-directory"]' );
		const verify = async ( scope, enabled ) => {
			const links = scope.locator( '.xfn-directory__link' );
			await links.nth( 1 ).waitFor( { timeout: 15000 } );
			assert.deepEqual( await links.evaluateAll( nodes => nodes.map( n => n.href ).sort() ), [ 'https://example.org/alex', 'https://example.org/sam' ] );
			const input = scope.locator( '.xfn-directory__search-input' );
			const buttons = scope.locator( '.xfn-directory__filter-btn' );
			await input.waitFor( { state: enabled ? 'visible' : 'detached' } );
			await buttons.first().waitFor( { state: enabled ? 'visible' : 'detached' } );
			assert.equal( await buttons.count(), enabled ? 3 : 0 );
			assert.equal( await input.count(), enabled ? 1 : 0 );
		};
		await openEditor( page, id );
		await verify( preview, true );
		console.log( 'Initial editor preview rendered both links and controls' );
		for ( const enabled of [ false, true ] ) {
			await page.evaluate( value => {
				const [ block ] = window.wp.data.select( 'core/block-editor' ).getBlocks();
				window.wp.data.dispatch( 'core/block-editor' ).updateBlockAttributes( block.clientId, { showSearch: value, showFilters: value } );
			}, enabled );
			await verify( preview, enabled );
			await page.evaluate( () => window.wp.data.dispatch( 'core/editor' ).savePost() );
			await openEditor( page, id );
			await verify( preview, enabled );
			const view = await browser.newPage();
			const response = await view.goto( link );
			assert.equal( response.status(), 200 );
			await verify( view.locator( '.wp-block-xfn-relationship-directory' ), enabled );
			await view.close();
			console.log( 'Editor, reopened editor and visitor agree, controls enabled:', enabled );
		}
	} finally {
		await browser.close();
	}
} );
