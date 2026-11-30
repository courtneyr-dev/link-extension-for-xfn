/**
 * Write XFN rel on links at the moment the author applies the link popover.
 *
 * Inline links: Core's link format edit is wrapped so the rich-text change
 * Core makes on Apply carries the rel. The new link format object is the
 * exact anchor, whatever its URL, and its rel is built from the anchor's
 * own rel before the edit, what Core emitted, and the chosen XFN tokens.
 * When only XFN changed, Core's Apply does nothing (LinkControl submits
 * only when its own fields changed), so the plugin makes the same kind of
 * change on the active link format itself.
 *
 * Block-level links (Navigation Link, Button and the like): after Core has
 * handled Apply, the block's current rel gets the chosen XFN tokens and
 * keeps every other token.
 *
 * Nothing is deferred: both writes happen inside the Apply event.
 */

/**
 * WordPress dependencies
 */
import {
	getActiveFormat,
	registerFormatType,
	unregisterFormatType,
} from '@wordpress/rich-text';
import { select, dispatch } from '@wordpress/data';
import { getBlockType } from '@wordpress/blocks';
import { useRef } from '@wordpress/element';

/**
 * Internal dependencies
 */
import {
	parseRelAttribute,
	mergeRel,
	linkFormatsAddedBy,
	withRel,
	replaceFormat,
	setBlockXfn,
	getBlockRel,
} from './rel';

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
			session.rel = activeFormat?.attributes?.rel ?? '';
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
			const added = linkFormatsAddedBy( props.value, newValue );
			let next = newValue;
			if ( added.length ) {
				const xfn = session.xfn ?? parseRelAttribute( session.rel ).xfn;
				added.forEach( ( format ) => {
					next = replaceFormat(
						next,
						format,
						withRel(
							format,
							mergeRel(
								session.rel,
								format.attributes?.rel ?? '',
								xfn
							)
						)
					);
				} );
				session.applied = true;
			}
			props.onChange( next );
		};

		return <CoreEdit { ...props } onChange={ onChange } />;
	};
}

/**
 * Re-register Core's link format with the wrapped edit.
 */
export function wrapCoreLinkFormat() {
	const settings = unregisterFormatType( 'core/link' );
	if ( ! settings ) {
		return;
	}
	const { name, edit, ...rest } = settings;
	registerFormatType( name, { ...rest, edit: withXfnRel( edit ) } );
}

/**
 * Start a session for a newly opened XFN section.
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
		const block = blockEditor.getBlock( clientId );
		session = {
			kind: 'block',
			clientId,
			blockName: block.name,
			rel: getBlockRel( getBlockType( block.name ), block.attributes ),
		};
	}
	if ( session ) {
		session.xfn = null;
		session.applied = false;
		session.control = control;
	}
	sectionSession = session;
	( window.__xfnDebug ??= [] ).push( {
		at: 'start',
		kind: session?.kind,
		clientId,
		isBlockLevelLink,
	} );
	return session;
}

/**
 * Write the open section's XFN choice after Core has handled Apply.
 *
 * @param {Element} target Element the Apply click or Enter came from.
 */
export function writeOnApply( target ) {
	const session = sectionSession;
	( window.__xfnDebug ??= [] ).push( {
		at: 'apply',
		kind: session?.kind,
		sameControl:
			target.closest?.( '.block-editor-link-control' ) ===
			session?.control,
		xfn: session?.xfn,
		applied: session?.applied,
		exists: Boolean(
			session &&
			select( 'core/block-editor' ).getBlock( session.clientId )
		),
		selected: select( 'core/block-editor' ).getSelectedBlock()?.name,
	} );
	if (
		! session ||
		target.closest?.( '.block-editor-link-control' ) !== session.control
	) {
		return;
	}
	const applied = session.applied;
	session.applied = false;
	if ( session.xfn === null ) {
		return;
	}

	if ( session.kind === 'block' ) {
		const blockEditor = select( 'core/block-editor' );
		let block = blockEditor.getBlock( session.clientId );
		// The Navigation block can replace its inner blocks with new client
		// IDs while the popover is open. The popover then belongs to the
		// selected block, if it's the same kind of link.
		if ( ! block ) {
			const selected = blockEditor.getSelectedBlock();
			block = selected?.name === session.blockName ? selected : null;
		}
		if ( ! block ) {
			return;
		}
		dispatch( 'core/block-editor' ).updateBlockAttributes(
			block.clientId,
			setBlockXfn(
				getBlockType( block.name ),
				block.attributes,
				session.xfn
			)
		);
		return;
	}

	// Core already wrote this link's rel in its own change.
	if ( applied || ! session.activeFormat ) {
		return;
	}
	const format = session.activeFormat;
	const current = format.attributes?.rel ?? '';
	const rel = mergeRel( current, current, session.xfn );
	if ( rel !== current ) {
		session.onChange(
			replaceFormat( session.value, format, withRel( format, rel ) )
		);
	}
}
