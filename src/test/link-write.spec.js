/**
 * Which link the XFN section writes to, and when, in jsdom.
 *
 * Link controls are stand-ins with Core's class names, rendered by React
 * inside the plugin's owner markers (or none). The block editor and notices
 * stores are small stand-ins registered in @wordpress/data; the rich-text
 * changes come from @wordpress/rich-text itself.
 *
 * Run with `npx jest --config jest.config.js src/test/link-write.spec.js`.
 */
/* global jest, test, expect, beforeAll, beforeEach */
import { act, fireEvent, screen, within } from '@testing-library/react';
import { createRoot } from '@wordpress/element';
import {
	createReduxStore,
	register,
	dispatch,
	select,
} from '@wordpress/data';
import { applyFormat, create } from '@wordpress/rich-text';

import {
	BlockOwner,
	InlineOwner,
	mountSections,
	wrapBlockUpdates,
	withXfnInLinkChange,
} from '../link-format';

jest.mock(
	'@wordpress/blocks',
	() => ( {
		getBlockType: () => ( { attributes: { rel: { type: 'string' } } } ),
	} ),
	{ virtual: true }
);

// Stand-in block editor store: attributes by client ID, and a count of
// updateBlockAttributes calls.
const blockStore = createReduxStore( 'core/block-editor', {
	reducer: ( state = { blocks: {}, updates: 0 }, action ) => {
		switch ( action.type ) {
			case 'RESET':
				return { blocks: action.blocks, updates: 0 };
			case 'UPDATE':
				return {
					blocks: {
						...state.blocks,
						[ action.clientId ]: {
							...state.blocks[ action.clientId ],
							...action.attributes,
						},
					},
					updates: state.updates + 1,
				};
		}
		return state;
	},
	actions: {
		reset: ( blocks ) => ( { type: 'RESET', blocks } ),
		updateBlockAttributes: ( clientIds, attributes ) => ( {
			type: 'UPDATE',
			clientId: Array.isArray( clientIds ) ? clientIds[ 0 ] : clientIds,
			attributes,
		} ),
	},
	selectors: {
		getBlockAttributes: ( state, clientId ) =>
			state.blocks[ clientId ] ?? null,
		updates: ( state ) => state.updates,
	},
} );
const noticeStore = createReduxStore( 'core/notices', {
	reducer: ( state = [], action ) =>
		action.type === 'NOTICE'
			? [ ...state, action.id ]
			: action.type === 'CLEAR'
			? []
			: state,
	actions: {
		createNotice: ( status, message, options ) => ( {
			type: 'NOTICE',
			id: options.id,
		} ),
		clear: () => ( { type: 'CLEAR' } ),
	},
	selectors: { getNotices: ( state ) => state },
} );

beforeAll( () => {
	register( blockStore );
	register( noticeStore );
	wrapBlockUpdates( dispatch( 'core/block-editor' ) );
} );

beforeEach( () => {
	document.body.innerHTML = '';
	dispatch( 'core/notices' ).clear();
	dispatch( 'core/block-editor' ).reset( {
		alpha: { url: 'https://same.test/', rel: 'sponsored friend' },
		bravo: { url: 'https://same.test/', rel: 'ugc kin' },
	} );
} );

/**
 * A stand-in for Core's LinkControl in edit mode with Advanced open.
 *
 * @param {Object}   props
 * @param {string}   props.label   Accessible name for the control.
 * @param {boolean}  props.pending Whether Core has a pending change, which
 *                                 is what enables Core's Apply.
 * @param {Function} props.onApply What Core does when Apply is enabled.
 */
function FakeLinkControl( { label, pending = false, onApply = () => {} } ) {
	return (
		<div
			className="block-editor-link-control"
			role="group"
			aria-label={ label }
		>
			<div className="block-editor-link-control__search-input">
				<input aria-label="URL" defaultValue="https://same.test/" />
			</div>
			<div className="block-editor-link-control__tools">
				<button className="components-button" aria-expanded="true">
					Advanced
				</button>
			</div>
			<div className="block-editor-link-control__settings">
				<input aria-label="CSS classes" defaultValue="" />
			</div>
			<button
				className="block-editor-link-control__search-submit"
				aria-disabled={ ! pending }
				onClick={ pending ? onApply : () => {} }
			>
				Apply
			</button>
		</div>
	);
}

/**
 * Render an element into its own React root, as a separate popover would be.
 *
 * @param {Element} element React element.
 */
function renderRoot( element ) {
	const host = document.createElement( 'div' );
	document.body.appendChild( host );
	act( () => createRoot( host ).render( element ) );
}

const blockOwner = ( clientId ) => ( {
	kind: 'block',
	clientId,
	name: 'core/navigation-link',
	enabled: true,
} );

async function mountAll() {
	await act( async () => mountSections( document ) );
}

const control = ( name ) => screen.getByRole( 'group', { name } );

async function choose( controlName, optionName ) {
	const section = control( controlName ).querySelector(
		'.xfn-collapsible-section'
	);
	await act( async () =>
		fireEvent.click( within( section ).getByRole( 'button', { name: /^XFN/ } ) )
	);
	await act( async () =>
		fireEvent.click(
			within( section ).getByRole( 'checkbox', { name: optionName } )
		)
	);
}

const relOf = ( clientId ) =>
	select( 'core/block-editor' )
		.getBlockAttributes( clientId )
		.rel.split( ' ' )
		.sort();

test( 'item 1: two controls each write only their own block (Navigation)', async () => {
	renderRoot(
		<BlockOwner owner={ blockOwner( 'alpha' ) }>
			<FakeLinkControl label="Alpha" />
		</BlockOwner>
	);
	renderRoot(
		<BlockOwner owner={ blockOwner( 'bravo' ) }>
			<FakeLinkControl label="Bravo" />
		</BlockOwner>
	);
	await mountAll();
	expect(
		document.querySelectorAll( '.xfn-collapsible-section' )
	).toHaveLength( 2 );

	await choose( 'Alpha', 'Met' );
	await act( async () =>
		fireEvent.click(
			within( control( 'Alpha' ) ).getByRole( 'button', { name: 'Apply' } )
		)
	);
	expect( relOf( 'alpha' ) ).toEqual( [ 'friend', 'met', 'sponsored' ] );
	expect( relOf( 'bravo' ) ).toEqual( [ 'kin', 'ugc' ] );
} );

test( 'item 1: two inline controls each write only their own rich text', async () => {
	const link = ( rel ) => ( {
		type: 'core/link',
		attributes: { url: 'https://same.test/', rel },
	} );
	const owners = [ 'Alpha', 'Bravo' ].map( ( text, index ) => {
		const format = link( index ? 'ugc kin' : 'sponsored friend' );
		const value = create( { text } );
		value.formats = Array( text.length ).fill( [ format ] );
		value.start = value.end = 1;
		const owner = {
			kind: 'inline',
			rel: format.attributes.rel,
			base: index ? [ 'kin' ] : [ 'friend' ],
			xfn: null,
			activeFormat: format,
			value,
			onChange: jest.fn(),
		};
		renderRoot(
			<InlineOwner owner={ owner }>
				<FakeLinkControl label={ text } />
			</InlineOwner>
		);
		return owner;
	} );
	await mountAll();

	await choose( 'Alpha', 'Met' );
	await act( async () =>
		fireEvent.click(
			within( control( 'Alpha' ) ).getByRole( 'button', { name: 'Apply' } )
		)
	);
	expect( owners[ 1 ].onChange ).not.toHaveBeenCalled();
	expect( owners[ 0 ].onChange ).toHaveBeenCalledTimes( 1 );
	const written = owners[ 0 ].onChange.mock.calls[ 0 ][ 0 ];
	expect( written.formats[ 0 ][ 0 ].attributes.rel ).toBe(
		'sponsored friend met'
	);
} );

test( 'item 1: a control with no provable owner gets no XFN section', async () => {
	renderRoot( <FakeLinkControl label="Foreign" /> );
	renderRoot(
		<BlockOwner owner={ { ...blockOwner( 'alpha' ), enabled: false } }>
			<FakeLinkControl label="Not a link block" />
		</BlockOwner>
	);
	await mountAll();
	expect( document.querySelectorAll( '.xfn-collapsible-section' ) ).toHaveLength(
		0
	);
} );

test( 'item 2: Core has a pending change but applies nothing: no XFN write, a notice', async () => {
	renderRoot(
		<BlockOwner owner={ blockOwner( 'alpha' ) }>
			<FakeLinkControl label="Alpha" pending />
		</BlockOwner>
	);
	await mountAll();
	await choose( 'Alpha', 'Met' );
	await act( async () =>
		fireEvent.click(
			within( control( 'Alpha' ) ).getByRole( 'button', { name: 'Apply' } )
		)
	);
	expect( relOf( 'alpha' ) ).toEqual( [ 'friend', 'sponsored' ] );
	expect( select( 'core/notices' ).getNotices() ).toContain(
		'link-extension-for-xfn/not-saved'
	);
} );

test( "item 2: Enter in one of Core's inputs never writes XFN on its own", async () => {
	renderRoot(
		<BlockOwner owner={ blockOwner( 'alpha' ) }>
			<FakeLinkControl label="Alpha" />
		</BlockOwner>
	);
	await mountAll();
	await choose( 'Alpha', 'Met' );
	for ( const name of [ 'CSS classes', 'URL' ] ) {
		await act( async () =>
			fireEvent.keyDown(
				within( control( 'Alpha' ) ).getByRole( 'textbox', { name } ),
				{ key: 'Enter' }
			)
		);
	}
	expect( relOf( 'alpha' ) ).toEqual( [ 'friend', 'sponsored' ] );
	expect( select( 'core/block-editor' ).updates() ).toBe( 0 );
} );

test( 'item 3: links that stay separate under different formatting keep and gain XFN', () => {
	const strong = { type: 'core/bold' };
	const em = { type: 'core/italic' };
	const alpha = {
		type: 'core/link',
		attributes: { url: 'https://e.test/a', rel: 'friend' },
	};
	const bravo = { type: 'core/link', attributes: { url: 'https://e.test/b' } };
	const value = create( { text: 'AlphaBravo' } );
	value.formats = [
		...Array( 5 ).fill( [ strong, alpha ] ),
		...Array( 5 ).fill( [ em, bravo ] ),
	];
	value.start = value.end = 2;
	// Core edits Alpha's URL to Bravo's: rich text may reuse Bravo's link
	// object, but the serializer still writes two anchors.
	const coreValue = applyFormat(
		value,
		{ type: 'core/link', attributes: { url: 'https://e.test/b' } },
		0,
		5
	);
	const owner = {
		kind: 'inline',
		rel: 'friend',
		base: [ 'friend' ],
		xfn: [ 'friend', 'met' ],
	};
	const result = withXfnInLinkChange( owner, value, coreValue, alpha );
	expect( result.joined ).toBe( false );
	const alphaLink = result.value.formats[ 0 ].find(
		( f ) => f.type === 'core/link'
	);
	const bravoLink = result.value.formats[ 7 ].find(
		( f ) => f.type === 'core/link'
	);
	expect( alphaLink.attributes.rel ).toBe( 'friend met' );
	expect( bravoLink.attributes.rel ).toBeUndefined();
} );

test( 'item 3: a real join still refuses XFN and keeps what Core produced', () => {
	const alpha = {
		type: 'core/link',
		attributes: { url: 'https://e.test/a', rel: 'friend' },
	};
	const bravo = { type: 'core/link', attributes: { url: 'https://e.test/b' } };
	const value = create( { text: 'AlphaBravo' } );
	value.formats = [
		...Array( 5 ).fill( [ alpha ] ),
		...Array( 5 ).fill( [ bravo ] ),
	];
	value.start = value.end = 2;
	const coreValue = applyFormat(
		value,
		{ type: 'core/link', attributes: { url: 'https://e.test/b' } },
		0,
		5
	);
	const owner = {
		kind: 'inline',
		rel: 'friend',
		base: [ 'friend' ],
		xfn: [ 'friend', 'met' ],
	};
	const result = withXfnInLinkChange( owner, value, coreValue, alpha );
	expect( result.joined ).toBe( true );
	expect( result.value ).toBe( coreValue );
} );

test( "item 4: Core's direct block update (Unsync and edit) carries XFN in one update", async () => {
	renderRoot(
		<BlockOwner owner={ blockOwner( 'alpha' ) }>
			<FakeLinkControl
				label="Alpha"
				pending
				onApply={ () =>
					dispatch( 'core/block-editor' ).updateBlockAttributes(
						'alpha',
						{ url: 'https://custom.test/', kind: 'custom', id: undefined }
					)
				}
			/>
		</BlockOwner>
	);
	await mountAll();
	await choose( 'Alpha', 'Met' );
	await act( async () =>
		fireEvent.click(
			within( control( 'Alpha' ) ).getByRole( 'button', { name: 'Apply' } )
		)
	);
	const attributes = select( 'core/block-editor' ).getBlockAttributes( 'alpha' );
	expect( attributes.url ).toBe( 'https://custom.test/' );
	expect( relOf( 'alpha' ) ).toEqual( [ 'friend', 'met', 'sponsored' ] );
	expect( select( 'core/block-editor' ).updates() ).toBe( 1 );
	expect( select( 'core/notices' ).getNotices() ).toEqual( [] );
} );
