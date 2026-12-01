/**
 * Write XFN rel on links only inside the change Core accepts, on the link
 * the open control edits.
 *
 * Ownership: an XFN section is mounted only in a link control whose owner
 * the plugin can prove. Core's link format edit is wrapped in an
 * InlineOwner, and every block edit in a BlockOwner. The section walks the
 * control's React ancestors to the nearest one. A control with no owner
 * (some other LinkControl) gets no section, and nothing is written for it.
 *
 * Inline links: the rich-text change Core applies carries the rel, set on
 * the edited anchor's characters only. If the edit made that link swallow
 * another anchor's characters (rich text merges equal adjacent links),
 * no XFN is written and a notice says so.
 *
 * Block-level links: the block editor's updateBlockAttributes action is
 * wrapped. While the author acts in a block's link control, every update
 * Core makes for that block ID carries the rel, whether it comes through
 * setAttributes or directly (Navigation's "Unsync and edit"). One Apply is
 * one undo step.
 *
 * When Core applies nothing, the plugin writes the XFN change alone only if
 * Core's own fields have no pending change (Core's Apply is disabled) and
 * the author pressed Apply or Enter inside the XFN section. Otherwise
 * nothing is written and a notice says so.
 */

/**
 * WordPress dependencies
 */
import { __ } from '@wordpress/i18n';
import {
	getActiveFormat,
	registerFormatType,
	unregisterFormatType,
} from '@wordpress/rich-text';
import { select, dispatch } from '@wordpress/data';
import { getBlockType } from '@wordpress/blocks';
import { createRoot, useRef } from '@wordpress/element';
import { createHigherOrderComponent } from '@wordpress/compose';

/**
 * Internal dependencies
 */
import {
	parseRelAttribute,
	mergeRel,
	anchorAt,
	replaceLinkInRange,
	applyXfnChange,
	withRel,
	setBlockXfn,
	getBlockRel,
} from './rel';
import { XFN_RELATIONSHIPS } from './relationships';
import XFNLinkSettings from './link-settings';

/**
 * Link format attribute that holds rel, read from Core's registration.
 */
let relKey = 'rel';

const NOTICE_ID = 'link-extension-for-xfn/not-saved';

/**
 * Sessions by the link control their section is mounted in.
 */
const sessions = new WeakMap();

/**
 * Sessions whose control the author is acting in right now.
 */
const armed = new Set();

/**
 * Marks the owner of an inline link control in the React tree.
 *
 * @param {Object} props          Props.
 * @param {Object} props.children Children.
 * @return {Object} The children.
 */
export function InlineOwner( { children } ) {
	return children;
}

/**
 * Marks the owner of a block's link controls in the React tree.
 *
 * @param {Object} props          Props.
 * @param {Object} props.children Children.
 * @return {Object} The children.
 */
export function BlockOwner( { children } ) {
	return children;
}

/**
 * The owner of a link control: the nearest InlineOwner or BlockOwner among
 * its React ancestors (portals included).
 *
 * @param {Element} control Link control element.
 * @return {Object|null} The owner, or null when it can't be proven.
 */
export function ownerOfControl( control ) {
	const key = Object.keys( control ).find( ( name ) =>
		name.startsWith( '__reactFiber$' )
	);
	for ( let fiber = key && control[ key ]; fiber; fiber = fiber.return ) {
		if ( fiber.type === InlineOwner ) {
			return fiber.memoizedProps.owner;
		}
		if ( fiber.type === BlockOwner ) {
			const owner = fiber.memoizedProps.owner;
			return owner.enabled ? owner : null;
		}
	}
	return null;
}

/**
 * Tell the author the XFN choice wasn't saved.
 *
 * @param {string} message Notice text.
 */
function notifyNotSaved( message ) {
	dispatch( 'core/notices' ).createNotice( 'warning', message, {
		id: NOTICE_ID,
		type: 'snackbar',
	} );
}

const notApplied = () =>
	notifyNotSaved(
		__(
			'XFN relationships were not saved because the link change was not applied. Check the link and choose Apply again.',
			'link-extension-for-xfn'
		)
	);

/**
 * The XFN tokens to write: the author's change applied to the link's
 * tokens now, or the link's tokens unchanged when the author chose nothing.
 *
 * @param {Object} session    Session.
 * @param {string} currentRel The link's rel now.
 * @return {string[]} XFN tokens.
 */
function xfnToWrite( session, currentRel ) {
	const current = parseRelAttribute( currentRel ).xfn;
	return session.xfn === null
		? current
		: applyXfnChange(
				session.base,
				session.xfn,
				current,
				XFN_RELATIONSHIPS
			);
}

/**
 * The anchor being edited in a rich-text value: the one around the caret,
 * or the selection when a new link is being added.
 *
 * @param {Object}      value        Rich-text value.
 * @param {Object|null} activeFormat Active link format.
 * @return {{start: number, end: number}} Range.
 */
function editedRange( value, activeFormat ) {
	if ( activeFormat ) {
		const index = value.formats?.[ value.start ]?.includes( activeFormat )
			? value.start
			: value.start - 1;
		const anchor = anchorAt( value, index );
		if ( anchor ) {
			return { start: anchor.start, end: anchor.end };
		}
	}
	return { start: value.start, end: value.end };
}

/**
 * Carry XFN in a rich-text change Core made to a link.
 *
 * The rel is set on the edited anchor's characters only. If the edit made
 * the link take over another anchor's characters, the change is passed on
 * as Core made it and `joined` reports that XFN was dropped.
 *
 * @param {Object}      owner        Inline owner (session).
 * @param {Object}      oldValue     Rich-text value before Core's change.
 * @param {Object}      newValue     Rich-text value Core produced.
 * @param {Object|null} activeFormat Link format that was being edited.
 * @return {{value: Object, joined: boolean}} Value to commit, and whether
 *                                           the XFN choice was dropped.
 */
export function withXfnInLinkChange( owner, oldValue, newValue, activeFormat ) {
	const range = editedRange( oldValue, activeFormat );
	const delta =
		( newValue.text?.length ?? 0 ) - ( oldValue.text?.length ?? 0 );
	const after = anchorAt( newValue, range.start );
	if ( ! after ) {
		// The link was removed.
		return { value: newValue, joined: false };
	}
	if ( after.start < range.start || after.end > range.end + delta ) {
		return {
			value: newValue,
			joined:
				owner.xfn !== null ||
				parseRelAttribute( owner.rel ).xfn.length > 0,
		};
	}
	const previousRel = activeFormat?.attributes?.[ relKey ] ?? '';
	const rel = mergeRel(
		previousRel,
		after.format.attributes?.[ relKey ] ?? '',
		xfnToWrite( owner, previousRel )
	);
	return {
		value: replaceLinkInRange(
			newValue,
			after.start,
			after.end,
			withRel( after.format, rel, relKey )
		),
		joined: false,
	};
}

/**
 * Wrap Core's link format edit so its rich-text changes carry XFN rel.
 *
 * @param {(props: Object) => Element} CoreEdit Core's link format edit component.
 * @return {(props: Object) => Element} Wrapped edit component.
 */
function withXfnRel( CoreEdit ) {
	return function XfnLinkEdit( props ) {
		const ownerRef = useRef( null );
		if ( ! ownerRef.current ) {
			ownerRef.current = { kind: 'inline', key: undefined };
		}
		const owner = ownerRef.current;
		const activeFormat = props.isActive
			? ( getActiveFormat( props.value, 'core/link' ) ?? null )
			: null;

		// A different anchor, or this one after a write: start over from
		// its rel as it is now.
		if ( owner.key !== activeFormat ) {
			owner.key = activeFormat;
			owner.rel = activeFormat?.attributes?.[ relKey ] ?? '';
			owner.base = parseRelAttribute( owner.rel ).xfn;
			owner.xfn = null;
			owner.applied = false;
		}
		owner.activeFormat = activeFormat;
		owner.value = props.value;
		owner.onChange = props.onChange;

		const onChange = ( newValue ) => {
			if ( owner.armed ) {
				owner.applied = true;
			}
			const result = withXfnInLinkChange(
				owner,
				props.value,
				newValue,
				activeFormat
			);
			if ( result.joined ) {
				notifyNotSaved(
					__(
						'XFN relationships were not saved: this link now joins an adjacent link with the same address.',
						'link-extension-for-xfn'
					)
				);
			}
			props.onChange( result.value );
		};

		return (
			<InlineOwner owner={ owner }>
				<CoreEdit { ...props } onChange={ onChange } />
			</InlineOwner>
		);
	};
}

/**
 * Re-register Core's link format with the wrapped edit. If Core's link
 * format has no attribute mapped to rel, it is left alone.
 */
export function wrapCoreLinkFormat() {
	const settings = unregisterFormatType( 'core/link' );
	if ( ! settings ) {
		return;
	}
	const { name, edit, ...rest } = settings;
	const key = Object.keys( rest.attributes ?? {} ).find(
		( attribute ) => rest.attributes[ attribute ] === 'rel'
	);
	if ( ! key ) {
		registerFormatType( name, { ...rest, edit } );
		return;
	}
	relKey = key;
	registerFormatType( name, { ...rest, edit: withXfnRel( edit ) } );
}

/**
 * Block edit wrapper that marks the owner of the block's link controls.
 * Always rendered, so the tree doesn't change shape when a block becomes a
 * link; `enabled` says whether the block is a link as a whole.
 *
 * @param {(props: Object) => boolean} isBlockLevelLink Which blocks are
 *                                                      links as a whole.
 * @return {(BlockEdit: Object) => Object} Higher-order component for editor.BlockEdit.
 */
export const createBlockOwners = ( isBlockLevelLink ) =>
	createHigherOrderComponent(
		( BlockEdit ) => ( props ) => {
			const ownerRef = useRef( null );
			if ( ! ownerRef.current ) {
				ownerRef.current = { kind: 'block' };
			}
			const owner = ownerRef.current;
			owner.clientId = props.clientId;
			owner.name = props.name;
			owner.enabled = isBlockLevelLink( props );
			return (
				<BlockOwner owner={ owner }>
					<BlockEdit { ...props } />
				</BlockOwner>
			);
		},
		'withXfnBlockOwner'
	);

/**
 * Add the session's XFN to an attribute update for its block.
 *
 * @param {Object} session Block session.
 * @param {Object} update  Attributes Core is writing.
 * @return {Object} Attributes to write.
 */
function withXfnInUpdate( session, update ) {
	const attributes =
		select( 'core/block-editor' ).getBlockAttributes( session.clientId ) ??
		{};
	if ( session.xfn === null && ! ( 'rel' in update ) ) {
		return update;
	}
	const blockType = getBlockType( session.name );
	const previousRel = getBlockRel( blockType, attributes );
	const xfn = xfnToWrite( session, previousRel );
	const next = { ...attributes, ...update };
	if ( 'rel' in update ) {
		next.rel = mergeRel( previousRel, update.rel ?? '', xfn );
	}
	return { ...update, ...setBlockXfn( blockType, next, xfn ) };
}

/**
 * Wrap the block editor's updateBlockAttributes action so an update Core
 * makes for the block whose link control the author is acting in carries
 * XFN. Every other call passes through unchanged.
 *
 * @param {Object} actions The block editor store's actions object.
 */
export function wrapBlockUpdates( actions ) {
	const original = actions.updateBlockAttributes;
	if ( typeof original !== 'function' || original.xfnWrapped ) {
		return;
	}
	const wrapped = ( clientIds, update, uniqueByBlock, ...rest ) => {
		const id =
			Array.isArray( clientIds ) && clientIds.length === 1
				? clientIds[ 0 ]
				: clientIds;
		const session =
			typeof id === 'string' && ! uniqueByBlock && update
				? [ ...armed ].find(
						( item ) =>
							item.kind === 'block' && item.clientId === id
					)
				: null;
		if ( ! session || typeof update !== 'object' ) {
			return original( clientIds, update, uniqueByBlock, ...rest );
		}
		session.applied = true;
		return original(
			clientIds,
			withXfnInUpdate( session, update ),
			uniqueByBlock,
			...rest
		);
	};
	wrapped.xfnWrapped = true;
	wrapped.original = original;
	actions.updateBlockAttributes = wrapped;
}

/**
 * Write the XFN change alone, when Core applied nothing and allowed it.
 *
 * @param {Object} session Session.
 */
function writeXfnOnly( session ) {
	if ( session.kind === 'block' ) {
		const attributes = select( 'core/block-editor' ).getBlockAttributes(
			session.clientId
		);
		if ( ! attributes ) {
			notApplied();
			return;
		}
		const blockType = getBlockType( session.name );
		const xfn = xfnToWrite( session, getBlockRel( blockType, attributes ) );
		dispatch( 'core/block-editor' ).updateBlockAttributes(
			session.clientId,
			setBlockXfn( blockType, attributes, xfn )
		);
		session.base = xfn;
		session.xfn = null;
		return;
	}

	const format = session.activeFormat;
	if ( ! format ) {
		notApplied();
		return;
	}
	const range = editedRange( session.value, format );
	const current = format.attributes?.[ relKey ] ?? '';
	const rel = mergeRel( current, current, xfnToWrite( session, current ) );
	if ( rel !== current ) {
		session.onChange(
			replaceLinkInRange(
				session.value,
				range.start,
				range.end,
				withRel( format, rel, relKey )
			)
		);
	}
}

/**
 * What a click or key press in a link control asks for.
 *
 * @param {Event}   event   Click or keydown.
 * @param {Element} control The control it happened in.
 * @return {Object} trigger ('apply', 'xfn-enter', 'core-enter' or null),
 *                  whether Core has a pending change, and whether the URL
 *                  field is empty.
 */
function readEvent( event, control ) {
	const { target } = event;
	let trigger = null;
	if ( event.type === 'click' ) {
		if ( target.closest?.( '.block-editor-link-control__search-submit' ) ) {
			trigger = 'apply';
		}
	} else if ( event.key === 'Enter' ) {
		trigger = target.closest?.( '.xfn-collapsible-section' )
			? 'xfn-enter'
			: 'core-enter';
	}

	// Core's Apply is disabled exactly when none of Core's fields has a
	// pending change; read that from the props React rendered it with.
	const button = control.querySelector(
		'.block-editor-link-control__search-submit'
	);
	const propsKey =
		button &&
		Object.keys( button ).find( ( name ) =>
			name.startsWith( '__reactProps$' )
		);
	const corePending = propsKey
		? button[ propsKey ][ 'aria-disabled' ] !== true
		: true;
	const url = control.querySelector(
		'.block-editor-link-control__search-input input'
	)?.value;

	return { trigger, corePending, urlEmpty: ! ( url ?? '' ).trim() };
}

/**
 * React roots already carrying the listeners.
 */
const listeningRoots = new WeakSet();

/**
 * Stop treating a session's control as active.
 *
 * @param {Object} session Session.
 */
function disarm( session ) {
	session.armed = false;
	armed.delete( session );
}

/**
 * Listen on the React root that renders a link control.
 *
 * Capture runs before React handles the event, while the DOM is intact: it
 * reads what the event asks for and arms the control's session, so a change
 * Core applies during this event carries XFN. Bubble, added after React's
 * listener on the same node, runs after Core has handled it. A zero-delay
 * timeout disarms the session even if something stopped the event.
 *
 * @param {Element} control A link control in that root.
 */
export function listenForApply( control ) {
	let root = control;
	while (
		root.parentElement &&
		! Object.keys( root ).some( ( key ) =>
			key.startsWith( '_reactListening' )
		)
	) {
		root = root.parentElement;
	}
	if ( listeningRoots.has( root ) ) {
		return;
	}
	listeningRoots.add( root );

	const seen = new WeakMap();
	[ 'click', 'keydown' ].forEach( ( type ) => {
		root.addEventListener(
			type,
			( event ) => {
				const owningControl = event.target.closest?.(
					'.block-editor-link-control'
				);
				const session = owningControl && sessions.get( owningControl );
				if ( ! session ) {
					return;
				}
				session.armed = true;
				armed.add( session );
				setTimeout( () => disarm( session ), 0 );
				seen.set( event, {
					session,
					...readEvent( event, owningControl ),
				} );
			},
			true
		);
		root.addEventListener( type, ( event ) => {
			const record = seen.get( event );
			if ( ! record ) {
				return;
			}
			const { session, trigger, corePending, urlEmpty } = record;
			disarm( session );
			const applied = session.applied;
			session.applied = false;
			if ( ! trigger || applied || session.xfn === null ) {
				return;
			}
			if (
				! corePending &&
				! urlEmpty &&
				( trigger === 'apply' || trigger === 'xfn-enter' )
			) {
				writeXfnOnly( session );
				return;
			}
			notApplied();
		} );
	} );
}

/**
 * React roots mounted into link controls, keyed by their container.
 */
const mountedRoots = new Map();

/**
 * Unmount the roots whose control has closed and taken the container with it.
 */
export function unmountDetachedRoots() {
	mountedRoots.forEach( ( root, container ) => {
		if ( ! container.isConnected ) {
			root.unmount();
			mountedRoots.delete( container );
		}
	} );
}

/**
 * Let Apply be clicked when only XFN changed. Core keeps it aria-disabled
 * until one of its own fields changes; its React props still say so, which
 * is what the write decision reads.
 *
 * @param {Element} control The link control.
 */
function enableApply( control ) {
	control
		.querySelectorAll( '.block-editor-link-control__search-submit' )
		.forEach( ( button ) => {
			button.removeAttribute( 'aria-disabled' );
			button.classList.add( 'xfn-apply-ready' );
		} );
}

/**
 * Mount an XFN section in one link control, if its owner can be proven and
 * its Advanced settings are open. Each control gets its own section.
 *
 * @param {Element} control Link control element.
 * @return {Object|null} The session the section writes to, or null.
 */
export function mountSection( control ) {
	const advanced = control.querySelector(
		'.block-editor-link-control__tools .components-button'
	);
	const settings = control.querySelector(
		'.block-editor-link-control__settings'
	);
	if (
		advanced?.getAttribute( 'aria-expanded' ) !== 'true' ||
		! settings ||
		settings.querySelector( '.xfn-collapsible-section' )
	) {
		return null;
	}

	const owner = ownerOfControl( control );
	if ( ! owner ) {
		return null;
	}
	if ( owner.kind === 'block' ) {
		const attributes = select( 'core/block-editor' ).getBlockAttributes(
			owner.clientId
		);
		if ( ! attributes ) {
			return null;
		}
		if ( owner.control !== control ) {
			owner.rel = getBlockRel( getBlockType( owner.name ), attributes );
			owner.base = parseRelAttribute( owner.rel ).xfn;
		}
	}
	// A remount in the same control keeps the pending choice.
	if ( owner.control !== control ) {
		owner.xfn = null;
		owner.control = control;
	}
	owner.applied = false;
	sessions.set( control, owner );
	listenForApply( control );

	const container = document.createElement( 'div' );
	container.className = 'xfn-collapsible-section';
	settings.appendChild( container );
	const root = createRoot( container );
	mountedRoots.set( container, root );
	root.render(
		<XFNLinkSettings
			initialValues={ owner.xfn ?? owner.base }
			onChange={ ( next ) => {
				owner.xfn = next;
				enableApply( control );
			} }
		/>
	);
	return owner;
}

/**
 * Mount sections in every eligible link control in a document.
 *
 * @param {Document} doc Document to scan.
 */
export function mountSections( doc ) {
	doc.querySelectorAll( '.block-editor-link-control' ).forEach(
		mountSection
	);
}
