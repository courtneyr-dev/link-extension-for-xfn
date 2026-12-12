import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASE_URL, logIn, openEditor } from './helpers.js';

test( 'directory marks All before hydration and resets the filtered list', async () => {
	assert.equal( BASE_URL, 'http://localhost:8888' );
	assert.equal( process.env.GITHUB_ACTIONS, 'true' );
	const { browser, page } = await logIn();
	try {
		await openEditor( page );
		const url = await page.evaluate( async () => {
			const post = await window.wp.apiFetch( {
				path: '/wp/v2/posts',
				method: 'POST',
				data: {
					status: 'publish',
					title: 'Directory test',
					content: '<p><a rel="friend" href="https://friend.example/">Alex</a> <a rel="neighbor" href="https://neighbor.example/">River</a></p><!-- wp:xfn/relationship-directory /-->',
				},
			} );
			return post.link;
		} );
		assert.equal( new URL( url ).origin, BASE_URL );
		for ( const javaScriptEnabled of [ false, true ] ) {
			const view = await browser.newPage( { javaScriptEnabled } );
			await view.goto( url );
			const directory = view.locator( '.xfn-directory' );
			const all = directory.getByRole( 'button', { name: /^All$/i } );
			const friend = directory.getByRole( 'button', { name: /^friend$/i } );
			const check = async ( active, inactive, count ) => {
				await active.and( view.locator( '.xfn-pill--active[aria-pressed="true"]' ) ).waitFor();
				await inactive.and( view.locator( '[aria-pressed="false"]:not(.xfn-pill--active)' ) ).waitFor();
				assert.equal( await directory.locator( '.xfn-directory__item:visible' ).count(), count );
				assert.ok( await directory.locator( 'a[href="https://friend.example/"]' ).isVisible() );
			};
			await check( all, friend, 2 );
			if ( javaScriptEnabled ) {
				await friend.click();
				await check( friend, all, 1 );
				await all.click();
				await check( all, friend, 2 );
			}
			await view.close();
		}
	} finally {
		await browser.close();
	}
} );
