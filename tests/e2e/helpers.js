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
		// Post the form. When someone is already signed in, the login page's script empties the
		// password field just after it loads, and a test that filled it in can't submit.
		await page.request.post( `${ BASE_URL }/wp-login.php`, {
			form: {
				log: process.env.XFN_E2E_USER,
				pwd: process.env.XFN_E2E_PASS,
				testcookie: '1',
			},
		} );
		await page.goto( `${ BASE_URL }/wp-admin/` );
		assert.match( page.url(), /\/wp-admin\//, 'The login failed' );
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
	await page.waitForFunction( ( id ) => {
		const current =
			window.wp?.data?.select( 'core/block-editor' ) &&
			window.wp.data.select( 'core/editor' ).getCurrentPostId();
		return id ? current === id : Boolean( current );
	}, postId ?? null );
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

/**
 * Contrast between the focused element's focus indicator and the first
 * opaque background behind it. Colors go through a canvas, so any CSS
 * color syntax (hex, rgb, oklch, color()) resolves to sRGB, and
 * translucent layers are composited over what they sit on. Running
 * transitions on the element finish first. Only what focus adds counts:
 * the element is measured again unfocused, and a shadow with no offset,
 * blur or spread is ignored.
 *
 * @param {Object} p Playwright page.
 * @return {Promise<{ratio: number, indicator: string, background: string}>} Measurement.
 */
export function focusIndicatorContrast( p ) {
	return p.evaluate( async () => {
		const ctx = new window.OffscreenCanvas( 1, 1 ).getContext( '2d' );
		const toRgba = ( css ) => {
			ctx.clearRect( 0, 0, 1, 1 );
			ctx.fillStyle = '#000';
			ctx.fillStyle = css;
			ctx.fillRect( 0, 0, 1, 1 );
			const [ r, g, b, a ] = ctx.getImageData( 0, 0, 1, 1 ).data;
			return [ r, g, b, a / 255 ];
		};
		// Wait for every finite animation and transition in the page, so
		// focus styles on the element and its ancestors are final.
		const settleAnimations = () =>
			Promise.all(
				document
					.getAnimations()
					.filter(
						( animation ) =>
							animation.effect?.getComputedTiming().endTime !==
							Infinity
					)
					.map( ( animation ) =>
						animation.finished.catch( () => {} )
					)
			);
		// eslint-disable-next-line @wordpress/no-global-active-element -- Runs in the page; the focused element is the subject.
		const el = document.activeElement;
		// Core animates the ring in; read it once the transition is done.
		await settleAnimations();
		const style = window.getComputedStyle( el );
		// The indicator is a visible outline, or else the box-shadow ring.
		// Core components set a transparent outline (it shows only in forced
		// colors) and draw the ring as a white gap plus a colored ring, so a
		// transparent outline doesn't count and the shadow layer that stands
		// out most from the background is the one judged.
		// Shadow layers that paint something visible. An outer shadow is
		// clipped to outside the border box, so it shows only where its
		// shape (box + spread, shifted, blurred) reaches past the box; an
		// inset one shows only with spread, blur or an offset. A layer is
		// hidden when an opaque layer drawn in front of it covers it.
		const paintedLayers = ( computed ) => {
			if ( computed.boxShadow === 'none' ) {
				return [];
			}
			const all = [
				...computed.boxShadow.matchAll(
					/((?:rgba?|oklch|oklab|lab|lch|color|hsla?)\([^)]*\))\s+(-?[\d.]+)px\s+(-?[\d.]+)px(?:\s+([\d.]+)px)?(?:\s+(-?[\d.]+)px)?(\s+inset)?/g
				),
			].map( ( m ) => {
				const [ x, y, blur, spread ] = [
					m[ 2 ],
					m[ 3 ],
					m[ 4 ],
					m[ 5 ],
				].map( ( n ) => parseFloat( n ?? '0' ) );
				const reach = spread + blur;
				return {
					text: m[ 0 ],
					color: m[ 1 ],
					alpha: toRgba( m[ 1 ] )[ 3 ],
					inset: Boolean( m[ 6 ] ),
					// How far the layer reaches on each side.
					sides: [ x + reach, -x + reach, y + reach, -y + reach ],
					visible: m[ 6 ]
						? reach > 0 || x !== 0 || y !== 0
						: Math.max( x, -x, y, -y ) + reach > 0,
				};
			} );
			return all
				.filter(
					( layer, index ) =>
						layer.alpha > 0 &&
						layer.visible &&
						! all
							.slice( 0, index )
							.some(
								( front ) =>
									front.alpha === 1 &&
									front.inset === layer.inset &&
									front.sides.every(
										( side, i ) => side >= layer.sides[ i ]
									)
							)
				)
				.map( ( { text, color, inset } ) => ( {
					text,
					color,
					inset,
				} ) );
		};
		const outlineOf = ( computed ) =>
			computed.outlineStyle !== 'none' &&
			parseFloat( computed.outlineWidth ) > 0 &&
			toRgba( computed.outlineColor )[ 3 ] > 0
				? `${ computed.outlineWidth } ${ computed.outlineColor }`
				: null;
		const focusedOutline = outlineOf( style );
		const focusedOutlineColor = style.outlineColor;
		const focusedLayers = paintedLayers( style );

		// Compare with the same element unfocused: only what focus adds
		// counts as the indicator.
		// Move focus to another button in the same popover: blurring to the
		// page would close the popover.
		const host = el.closest( '.components-popover' ) ?? document.body;
		const other = [
			...host.querySelectorAll( 'button:not([disabled])' ),
		].find( ( node ) => node !== el && node.offsetParent !== null );
		if ( ! other ) {
			throw new Error( 'No other button to move focus to.' );
		}
		other.focus();
		await settleAnimations();
		const unfocused = window.getComputedStyle( el );
		const unfocusedOutline = outlineOf( unfocused );
		const unfocusedLayers = paintedLayers( unfocused );
		el.focus();
		await settleAnimations();
		// eslint-disable-next-line @wordpress/no-global-active-element -- Runs in the page.
		if ( document.activeElement !== el || ! el.isConnected ) {
			throw new Error( 'Focus did not return to the measured element.' );
		}

		// Nothing paints if the element or an ancestor is fully
		// transparent, and a clip path on the element cuts away its outline
		// and outer shadows.
		for ( let node = el; node; node = node.parentElement ) {
			if ( parseFloat( window.getComputedStyle( node ).opacity ) === 0 ) {
				throw new Error( 'The focused element is not visible.' );
			}
		}
		const clipped = style.clipPath && style.clipPath !== 'none';

		const candidates = [];
		if (
			! clipped &&
			focusedOutline &&
			focusedOutline !== unfocusedOutline
		) {
			candidates.push( { color: focusedOutlineColor, inset: false } );
		} else {
			const before = unfocusedLayers.map( ( layer ) => layer.text );
			candidates.push(
				...focusedLayers.filter(
					( layer ) =>
						! before.includes( layer.text ) &&
						( layer.inset || ! clipped )
				)
			);
		}
		if ( ! candidates.length ) {
			const describe = ( node, pseudo ) => {
				const s = window.getComputedStyle( node, pseudo );
				return `${ node.tagName.toLowerCase() }.${ node.className }${
					pseudo ?? ''
				} outline: ${ s.outlineStyle } ${ s.outlineWidth } ${
					s.outlineColor
				}; box-shadow: ${ s.boxShadow }; border: ${ s.borderColor }`;
			};
			throw new Error(
				[
					'The focused element shows no focus indicator.',
					describe( el ),
					describe( el, '::before' ),
					describe( el, '::after' ),
					el.labels?.[ 0 ] && describe( el.labels[ 0 ] ),
					describe( el.parentElement ),
				]
					.filter( Boolean )
					.join( '\n' )
			);
		}

		// Walk out to the first opaque background; refuse to guess past a
		// gradient or image.
		const layers = [];
		for ( let node = el.parentElement; node; node = node.parentElement ) {
			const s = window.getComputedStyle( node );
			if ( s.backgroundImage !== 'none' ) {
				throw new Error(
					`Background image behind the focus ring on ${ node.className }: ${ s.backgroundImage }`
				);
			}
			const rgba = toRgba( s.backgroundColor );
			if ( rgba[ 3 ] > 0 ) {
				layers.push( rgba );
			}
			if ( rgba[ 3 ] === 1 ) {
				break;
			}
		}
		let bg = [ 255, 255, 255 ];
		for ( const [ r, g, b, a ] of layers.reverse() ) {
			bg = [
				r * a + bg[ 0 ] * ( 1 - a ),
				g * a + bg[ 1 ] * ( 1 - a ),
				b * a + bg[ 2 ] * ( 1 - a ),
			];
		}
		const lum = ( c ) => {
			const [ r, g, b ] = c.map( ( v ) => {
				const x = v / 255;
				return x <= 0.04045
					? x / 12.92
					: ( ( x + 0.055 ) / 1.055 ) ** 2.4;
			} );
			return 0.2126 * r + 0.7152 * g + 0.0722 * b;
		};
		// An inset ring is painted on the element's own background; an
		// outer one on what's behind the element.
		const own = window.getComputedStyle( el );
		if ( own.backgroundImage !== 'none' ) {
			throw new Error( 'Background image on the focused element.' );
		}
		const [ er, eg, eb, ea ] = toRgba( own.backgroundColor );
		const elementBg = [
			er * ea + bg[ 0 ] * ( 1 - ea ),
			eg * ea + bg[ 1 ] * ( 1 - ea ),
			eb * ea + bg[ 2 ] * ( 1 - ea ),
		];
		const measure = ( { color, inset } ) => {
			const surface = inset ? elementBg : bg;
			const [ ir, ig, ib, ia ] = toRgba( color );
			const fg = [
				ir * ia + surface[ 0 ] * ( 1 - ia ),
				ig * ia + surface[ 1 ] * ( 1 - ia ),
				ib * ia + surface[ 2 ] * ( 1 - ia ),
			];
			const [ hi, lo ] = [ lum( fg ), lum( surface ) ].sort(
				( a, b ) => b - a
			);
			return { ratio: ( hi + 0.05 ) / ( lo + 0.05 ), indicator: color };
		};
		const best = candidates
			.map( measure )
			.sort( ( a, b ) => b.ratio - a.ratio )[ 0 ];
		return {
			...best,
			background: `rgb(${ bg.map( Math.round ).join( ', ' ) })`,
		};
	} );
}

/**
 * Contrast between an element's text color and the first opaque background
 * behind it, the element's own background included. Translucent layers are
 * composited over what they sit on; a background image fails the check
 * rather than being guessed past.
 *
 * @param {Object} locator Playwright locator for one element.
 * @return {Promise<{ratio: number, color: string, background: string}>} Measurement.
 */
export function textContrast( locator ) {
	return locator.evaluate( ( el ) => {
		const ctx = new window.OffscreenCanvas( 1, 1 ).getContext( '2d' );
		const toRgba = ( css ) => {
			ctx.clearRect( 0, 0, 1, 1 );
			ctx.fillStyle = '#000';
			ctx.fillStyle = css;
			ctx.fillRect( 0, 0, 1, 1 );
			const [ r, g, b, a ] = ctx.getImageData( 0, 0, 1, 1 ).data;
			return [ r, g, b, a / 255 ];
		};
		const layers = [];
		for ( let node = el; node; node = node.parentElement ) {
			const s = window.getComputedStyle( node );
			if ( s.backgroundImage !== 'none' ) {
				throw new Error(
					`Background image behind the text on ${ node.className }`
				);
			}
			const rgba = toRgba( s.backgroundColor );
			if ( rgba[ 3 ] > 0 ) {
				layers.push( rgba );
			}
			if ( rgba[ 3 ] === 1 ) {
				break;
			}
		}
		let bg = [ 255, 255, 255 ];
		for ( const [ r, g, b, a ] of layers.reverse() ) {
			bg = [
				r * a + bg[ 0 ] * ( 1 - a ),
				g * a + bg[ 1 ] * ( 1 - a ),
				b * a + bg[ 2 ] * ( 1 - a ),
			];
		}
		const color = window.getComputedStyle( el ).color;
		const [ cr, cg, cb, ca ] = toRgba( color );
		const fg = [
			cr * ca + bg[ 0 ] * ( 1 - ca ),
			cg * ca + bg[ 1 ] * ( 1 - ca ),
			cb * ca + bg[ 2 ] * ( 1 - ca ),
		];
		const lum = ( c ) => {
			const [ r, g, b ] = c.map( ( v ) => {
				const x = v / 255;
				return x <= 0.04045
					? x / 12.92
					: ( ( x + 0.055 ) / 1.055 ) ** 2.4;
			} );
			return 0.2126 * r + 0.7152 * g + 0.0722 * b;
		};
		const [ hi, lo ] = [ lum( fg ), lum( bg ) ].sort( ( a, b ) => b - a );
		return {
			ratio: ( hi + 0.05 ) / ( lo + 0.05 ),
			color,
			background: `rgb(${ bg.map( Math.round ).join( ', ' ) })`,
		};
	} );
}

/**
 * The rel attribute of the link with this href, read from the editor's
 * blocks.
 *
 * @param {Object} page Playwright page.
 * @param {string} href Link URL.
 * @return {Promise<string|null>} The rel value, '' when absent, null when no such link.
 */
export function relInEditor( page, href ) {
	return page.evaluate( ( url ) => {
		for ( const block of window.wp.data
			.select( 'core/block-editor' )
			.getBlocks() ) {
			const doc = new window.DOMParser().parseFromString(
				String( block.attributes.content ?? '' ),
				'text/html'
			);
			const link = [ ...doc.querySelectorAll( 'a' ) ].find(
				( a ) => a.getAttribute( 'href' ) === url
			);
			if ( link ) {
				return link.getAttribute( 'rel' ) ?? '';
			}
		}
		return null;
	}, href );
}

/**
 * Split a rel value into sorted tokens, so order doesn't matter.
 *
 * @param {string|null} rel rel attribute value.
 * @return {string[]|null} Sorted tokens, or null when there was no link.
 */
export function relTokens( rel ) {
	return rel === null ? null : rel.split( /\s+/ ).filter( Boolean ).sort();
}

/**
 * Every link in the editor's blocks, in document order.
 *
 * @param {Object} page Playwright page.
 * @return {Promise<Object[]>} text, href, rel, class and target of each.
 */
export function anchorsInEditor( page ) {
	return page.evaluate( () =>
		window.wp.data
			.select( 'core/block-editor' )
			.getBlocks()
			.flatMap( ( block ) =>
				[
					...new window.DOMParser()
						.parseFromString(
							String( block.attributes.content ?? '' ),
							'text/html'
						)
						.querySelectorAll( 'a' ),
				].map( ( a ) => ( {
					text: a.textContent,
					href: a.getAttribute( 'href' ),
					rel: a.getAttribute( 'rel' ) ?? '',
					class: a.getAttribute( 'class' ) ?? '',
					target: a.getAttribute( 'target' ) ?? '',
				} ) )
			)
	);
}
