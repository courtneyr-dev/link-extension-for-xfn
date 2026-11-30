/**
 * Write XFN rel on links only inside the change Core applies.
 *
 * Inline links: Core's link format edit is wrapped, so the rich-text change
 * Core makes when it accepts the popover carries the rel, on the link format
 * object it creates. If that change merges the link into a neighbor (rich
 * text joins adjacent links with equal attributes), no XFN is written and a
 * notice says so.
 *
 * Block-level links: each block's setAttributes is wrapped. While the author
 * is acting in that block's popover, the attribute update Core makes for
 * that block carries the rel, so a link edit is one update and one undo step.
 *
 * When Core applies nothing (only XFN changed, and Core's Apply is a no-op
 * then), the plugin writes the XFN change alone, but only for the link the
 * section opened on and only when the URL field still holds that link's URL.
 * Anything else (Core rejected the URL, or the link's block is gone) writes
 * nothing and shows a notice.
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
import { useRef, useCallback } from '@wordpress/element';
import { createHigherOrderComponent } from '@wordpress/compose';

/**
 * Internal dependencies
 */
import {
	parseRelAttribute,
	mergeRel,
	linkFormatsAddedBy,
	linkEditMerged,
	linkRuns,
	withRel,
	replaceFormat,
	setBlockXfn,
	getBlockRel,
} from './rel';

/**
 * Link format attribute that holds rel, read from Core's registration.
 */
let relKey = 'rel';

/**
 * The session of the inline link edit that rendered last. Format edits
 * render only for the selected rich text, so this is the one whose link
 * popover can be open.
 */
let latestInlineSession = null;

/**
 * The session the open XFN section writes its choices to.
 */
let sectionSession = null;

const NOTICE_ID = 'link-extension-for-xfn/not-saved';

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

/**
 * @param {Object|null} session Session.
 * @return {boolean} Whether the author chose relationships in this session.
 */
const hasXfnChoice = ( session ) => Boolean( session && session.xfn !== null );

/**
 * Wrap Core's link format edit so its rich-text changes carry XFN rel.
 *
 * @param {(props: Object) => Element} CoreEdit Core's link format edit component.
 * @return {(props: Object) => Element} Wrapped edit component.
 */
function withXfnRel( CoreEdit ) {
	return function XfnLinkEdit( props ) {
		const sessionRef = useRef( null );
		if ( ! sessionRef.current ) {
			sessionRef.current = { kind: 'inline', key: undefined };
		}
		const session = sessionRef.current;
		const activeFormat = props.isActive
			? ( getActiveFormat( props.value, 'core/link' ) ?? null )
			: null;

		// A different anchor, or this one after a write: start over from
		// its rel as it is now.
		if ( session.key !== activeFormat ) {
			session.key = activeFormat;
			session.rel = activeFormat?.attributes?.[ relKey ] ?? '';
			session.url = activeFormat?.attributes?.url ?? '';
			session.xfn = null;
			session.applied = false;
		}
		session.activeFormat = activeFormat;
		session.value = props.value;
		session.onChange = props.onChange;
		session.clientId =
			select( 'core/block-editor' ).getSelectedBlockClientId();
		latestInlineSession = session;

		const onChange = ( newValue ) => {
			// Core applied a change during the author's action in the
			// popover: whatever happens to XFN below, the Apply that caused
			// it needs no write of its own.
			if ( session.armed ) {
				session.applied = true;
			}

			const editedStart = activeFormat
				? ( linkRuns( props.value ).find(
						( run ) =>
							run.format === activeFormat &&
							run.start <= props.value.start &&
							props.value.start <= run.end
					)?.start ?? props.value.start )
				: props.value.start;
			if (
				linkEditMerged(
					props.value,
					newValue,
					Boolean( activeFormat ),
					editedStart
				)
			) {
				if (
					hasXfnChoice( session ) ||
					parseRelAttribute( session.rel ).xfn.length
				) {
					notifyNotSaved(
						__(
							'XFN relationships were not saved: this link now joins the next link with the same address.',
							'link-extension-for-xfn'
						)
					);
				}
				props.onChange( newValue );
				return;
			}

			let next = newValue;
			const xfn = session.xfn ?? parseRelAttribute( session.rel ).xfn;
			linkFormatsAddedBy( props.value, newValue ).forEach( ( format ) => {
				next = replaceFormat(
					next,
					format,
					withRel(
						format,
						mergeRel(
							session.rel,
							format.attributes?.[ relKey ] ?? '',
							xfn
						),
						relKey
					)
				);
			} );
			props.onChange( next );
		};

		return <CoreEdit { ...props } onChange={ onChange } />;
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
 * Start (or resume) the session for an XFN section mounted in a link
 * control. Remounting the section in the same control keeps the choice.
 *
 * @param {Element} control          The link control the section is in.
 * @param {boolean} isBlockLevelLink Whether the selected block is a link
 *                                   as a whole.
 * @return {Object|null} The session, or null when there's no link to edit.
 */
export function startSectionSession( control, isBlockLevelLink ) {
	const blockEditor = select( 'core/block-editor' );
	const clientId = blockEditor.getSelectedBlockClientId();
	const inline = latestInlineSession;

	let session = null;
	if (
		inline &&
		inline.clientId === clientId &&
		( inline.activeFormat || ! isBlockLevelLink )
	) {
		session = inline;
	} else if ( clientId && isBlockLevelLink ) {
		session =
			sectionSession?.kind === 'block' &&
			sectionSession.clientId === clientId &&
			sectionSession.control === control
				? sectionSession
				: null;
		if ( ! session ) {
			const block = blockEditor.getBlock( clientId );
			session = {
				kind: 'block',
				clientId,
				rel: getBlockRel(
					getBlockType( block.name ),
					block.attributes
				),
				url: block.attributes.url ?? '',
				xfn: null,
			};
		}
	}
	if ( session && session.control !== control ) {
		session.xfn = null;
		session.control = control;
	}
	if ( session ) {
		session.applied = false;
		session.armed = false;
	}
	sectionSession = session;
	return session;
}

/**
 * The XFN tokens the section shows when it mounts.
 *
 * @param {Object} session Section session.
 * @return {string[]} Tokens.
 */
export function sectionValues( session ) {
	return session.xfn ?? parseRelAttribute( session.rel ).xfn;
}

/**
 * Add XFN to the attribute update Core makes for a block-level link, when
 * the author is acting in that block's popover.
 *
 * @param {string} clientId   Block the update is for.
 * @param {string} name       Block name.
 * @param {Object} attributes The block's attributes now.
 * @param {Object} update     The update Core is making.
 * @return {Object} The update to make.
 */
function withXfnInUpdate( clientId, name, attributes, update ) {
	const session = sectionSession;
	if (
		! session ||
		session.kind !== 'block' ||
		! session.armed ||
		session.clientId !== clientId
	) {
		return update;
	}
	session.applied = true;
	if ( ! hasXfnChoice( session ) && ! ( 'rel' in update ) ) {
		return update;
	}
	const blockType = getBlockType( name );
	const previousRel = getBlockRel( blockType, attributes );
	const xfn = session.xfn ?? parseRelAttribute( previousRel ).xfn;
	const next = { ...attributes, ...update };
	if ( 'rel' in update ) {
		next.rel = mergeRel( previousRel, update.rel ?? '', xfn );
	}
	return { ...update, ...setBlockXfn( blockType, next, xfn ) };
}

/**
 * Block edit wrapper whose setAttributes carries XFN for the block whose
 * popover the author is acting in. Other blocks get their props unchanged.
 *
 * @param {(block: Object) => boolean} isBlockLevelLink Which blocks are
 *                                                      links as a whole.
 * @return {(BlockEdit: Object) => Object} Higher-order component for editor.BlockEdit.
 */
export const createXfnBlockWrites = ( isBlockLevelLink ) =>
	createHigherOrderComponent(
		( BlockEdit ) => ( props ) => {
			const latest = useRef( props );
			latest.current = props;
			const setAttributes = useCallback( ( update ) => {
				const { clientId, name, attributes } = latest.current;
				latest.current.setAttributes(
					update && typeof update === 'object'
						? withXfnInUpdate( clientId, name, attributes, update )
						: update
				);
			}, [] );
			if ( ! isBlockLevelLink( props ) ) {
				return <BlockEdit { ...props } />;
			}
			return <BlockEdit { ...props } setAttributes={ setAttributes } />;
		},
		'withXfnBlockWrites'
	);

/**
 * Write the XFN choice alone when Core applied nothing.
 *
 * @param {{control: Element, url: string}} event What the capture phase saw.
 */
function writeIfCoreAppliedNothing( { control, url } ) {
	const session = sectionSession;
	if ( ! session || control !== session.control ) {
		return;
	}
	const applied = session.applied;
	session.applied = false;
	if ( applied || ! hasXfnChoice( session ) ) {
		return;
	}

	const notSaved = () =>
		notifyNotSaved(
			__(
				'XFN relationships were not saved because the link change was not applied. Check the link and apply again.',
				'link-extension-for-xfn'
			)
		);

	// Core applied nothing. If the URL field no longer holds the link's
	// URL, Core rejected the edit (or never ran it): write nothing.
	if ( ( url ?? '' ).trim() !== ( session.url ?? '' ).trim() ) {
		notSaved();
		return;
	}

	if ( session.kind === 'block' ) {
		const block = select( 'core/block-editor' ).getBlock(
			session.clientId
		);
		if ( ! block ) {
			notSaved();
			return;
		}
		dispatch( 'core/block-editor' ).updateBlockAttributes(
			session.clientId,
			setBlockXfn(
				getBlockType( block.name ),
				block.attributes,
				session.xfn
			)
		);
		return;
	}

	const format = session.activeFormat;
	if ( ! format ) {
		notSaved();
		return;
	}
	const current = format.attributes?.[ relKey ] ?? '';
	const rel = mergeRel( current, current, session.xfn );
	if ( rel !== current ) {
		session.onChange(
			replaceFormat(
				session.value,
				format,
				withRel( format, rel, relKey )
			)
		);
	}
}

/**
 * React roots already carrying the listeners.
 */
const listeningRoots = new WeakSet();

/**
 * Whether an event submits the link control: a click on Apply, or Enter in
 * one of Core's text fields.
 *
 * @param {Event} event Click or keydown.
 * @return {boolean} True for a submission.
 */
function isSubmit( event ) {
	const { target } = event;
	if ( event.type === 'click' ) {
		return Boolean(
			target.closest?.( '.block-editor-link-control__search-submit' )
		);
	}
	return (
		event.key === 'Enter' &&
		Boolean(
			target.matches?.(
				'input:not([type="checkbox"]):not([type="radio"]), textarea'
			)
		) &&
		! target.closest( '.xfn-collapsible-section' )
	);
}

/**
 * Listen on the React root that renders the link popover.
 *
 * The capture listener runs before React handles the event, while the DOM is
 * intact: it notes the link control and the URL field, and arms the session
 * so the block update Core makes during this event carries XFN. The bubble
 * listener, added after React's on the same node, runs after Core has
 * handled the event and disarms it.
 *
 * @param {Element} linkControls A link control in that root.
 */
export function listenForApply( linkControls ) {
	let root = linkControls;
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
				const control = event.target.closest?.(
					'.block-editor-link-control'
				);
				const session = sectionSession;
				if ( ! control || ! session || control !== session.control ) {
					return;
				}
				session.armed = true;
				seen.set( event, {
					control,
					url: control.querySelector(
						'.block-editor-link-control__search-input input'
					)?.value,
					submit: isSubmit( event ),
				} );
			},
			true
		);
		root.addEventListener( type, ( event ) => {
			const record = seen.get( event );
			if ( ! record ) {
				return;
			}
			if ( sectionSession ) {
				sectionSession.armed = false;
			}
			if ( record.submit ) {
				writeIfCoreAppliedNothing( record );
			} else if ( sectionSession ) {
				// A change Core applied outside a submission (a suggestion
				// click) already carried XFN; don't count it for a later
				// Apply.
				sectionSession.applied = false;
			}
		} );
	} );
}
