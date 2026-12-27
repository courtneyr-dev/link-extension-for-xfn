// Uses the plugin in a real browser: gives a link a relationship in the link popover, adds the
// plugin's blocks, publishes, reloads, and checks what came back.
//
// Usage: node tests/minimum-editor.mjs <site address>
// Run by tests/minimum-editor.sh against the oldest supported WordPress.
import assert from 'node:assert/strict';

// The helpers read the site from the environment when they load.
process.env.XFN_E2E_URL = process.argv[ 2 ];
process.env.XFN_E2E_USER ??= 'admin';
process.env.XFN_E2E_PASS ??= 'password';
const {
	anchorsInEditor,
	insertBlocks,
	logIn,
	openEditor,
	openInlineLink,
	openXfnSection,
	relTokens,
} = await import( './e2e/helpers.js' );

const OWN_BLOCKS = [
	'xfn/blogroll',
	'xfn/relationship-badge',
	'xfn/relationship-directory',
];
const errors = [];
const { browser, page } = await logIn();
try {
	page.on( 'pageerror', ( error ) => errors.push( error.message ) );

	await openEditor( page );
	await insertBlocks(
		page,
		'<!-- wp:paragraph --><p><a href="https://friend.example/">A friend</a></p><!-- /wp:paragraph -->'
	);
	await openInlineLink( page, 'A friend' );
	const section = await openXfnSection( page );
	await section.getByRole( 'radio', { name: 'Friend', exact: true } ).check();
	await section.getByRole( 'checkbox', { name: 'Met', exact: true } ).check();
	await page.locator( '.block-editor-link-control__search-submit' ).click();
	await page.waitForFunction( () =>
		window.wp.data
			.select( 'core/editor' )
			.getEditedPostContent()
			.includes( 'rel="' )
	);

	const post = await page.evaluate( async ( names ) => {
		const { dispatch, select } = window.wp.data;
		dispatch( 'core/block-editor' ).insertBlocks(
			names.map( ( name ) => window.wp.blocks.createBlock( name ) )
		);
		dispatch( 'core/editor' ).editPost( {
			title: 'Oldest WordPress',
			status: 'publish',
		} );
		await Promise.race( [
			dispatch( 'core/editor' ).savePost(),
			new Promise( ( resolve, reject ) =>
				setTimeout( () => reject( new Error( 'The post took over 30 seconds to save' ) ), 30_000 )
			),
		] );
		return {
			saved: select( 'core/editor' ).didPostSaveRequestSucceed(),
			id: select( 'core/editor' ).getCurrentPostId(),
			link: select( 'core/editor' ).getPermalink(),
		};
	}, OWN_BLOCKS );
	assert.equal( post.saved, true, 'The post did not save' );

	await openEditor( page, post.id );
	await page.waitForFunction(
		() => window.wp.data.select( 'core/block-editor' ).getBlocks().length
	);
	const blocks = await page.evaluate( () =>
		window.wp.data
			.select( 'core/block-editor' )
			.getBlocks()
			.map( ( { name, isValid } ) => ( { name, isValid } ) )
	);
	assert.deepEqual(
		blocks,
		[ 'core/paragraph', ...OWN_BLOCKS ].map( ( name ) => ( {
			name,
			isValid: true,
		} ) )
	);
	const [ anchor ] = await anchorsInEditor( page );
	assert.deepEqual( relTokens( anchor.rel ), [ 'friend', 'met' ] );
	// A block whose edit code crashes shows a warning in place of itself.
	const canvas = page.frameLocator( 'iframe[name="editor-canvas"]' );
	for ( const name of OWN_BLOCKS ) {
		await canvas.locator( `[data-type="${ name }"]` ).waitFor();
	}
	assert.equal( await canvas.locator( '.block-editor-warning' ).count(), 0 );
	assert.deepEqual( errors, [], 'JavaScript errors in the editor' );

	await page.goto( post.link );
	assert.deepEqual(
		relTokens(
			await page
				.locator( 'a[href="https://friend.example/"]' )
				.first()
				.getAttribute( 'rel' )
		),
		[ 'friend', 'met' ]
	);
} catch ( error ) {
	console.error( error.message, '\nJavaScript errors in the editor:', errors );
	process.exitCode = 1;
} finally {
	await browser.close();
}
