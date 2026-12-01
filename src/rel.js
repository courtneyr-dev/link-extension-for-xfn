/**
 * Rel token helpers shared by the XFN editor controls.
 */

const XFN_VALUES = [
	'contact',
	'acquaintance',
	'friend',
	'met',
	'co-worker',
	'colleague',
	'co-resident',
	'neighbor',
	'child',
	'parent',
	'sibling',
	'spouse',
	'kin',
	'muse',
	'crush',
	'date',
	'sweetheart',
	'me',
];

/**
 * Parse rel attribute to separate XFN and non-XFN values
 *
 * @param {string} relString Space-separated rel tokens.
 * @return {{xfn: string[], other: string[]}} XFN tokens and every other token.
 */
export function parseRelAttribute( relString ) {
	if ( ! relString ) {
		return { xfn: [], other: [] };
	}

	const relParts = relString.split( /\s+/ ).filter( Boolean );
	const xfn = [];
	const other = [];

	relParts.forEach( ( part ) => {
		if ( XFN_VALUES.includes( part ) ) {
			xfn.push( part );
		} else {
			other.push( part );
		}
	} );

	return { xfn, other };
}

/**
 * Combine XFN and other rel values
 *
 * @param {string[]} xfnValues   XFN tokens.
 * @param {string[]} otherValues Non-XFN tokens, kept first.
 * @return {string} Space-separated rel value.
 */
export function combineRelValues( xfnValues, otherValues ) {
	const allValues = [ ...otherValues, ...xfnValues ].filter( Boolean );
	return [ ...new Set( allValues ) ].join( ' ' );
}

/**
 * Whether the block type declares its own `rel` attribute.
 *
 * Navigation Link, Navigation Submenu, Button and Image declare one and
 * render it on their anchor. The block's attributes can't answer this:
 * the editor leaves unset attributes out, so a new Navigation Link has no
 * `rel` key until something writes one.
 *
 * @param {Object} blockType Registered block type.
 * @return {boolean} True when rel belongs in the `rel` attribute.
 */
const hasRelAttribute = ( blockType ) => Boolean( blockType?.attributes?.rel );

/**
 * Read a block's current rel value.
 *
 * A block with its own `rel` attribute falls back to `metadata.rel` while
 * `rel` is unset, because the old control saved Navigation Link XFN there.
 *
 * @param {Object} blockType  Registered block type.
 * @param {Object} attributes Block attributes.
 * @return {string} The block's rel value.
 */
export function getBlockRel( blockType, attributes ) {
	return (
		( hasRelAttribute( blockType ) && attributes.rel ) ||
		attributes.metadata?.rel ||
		''
	);
}

/**
 * Build the attribute update that sets a block's XFN tokens and keeps its
 * other rel tokens.
 *
 * @param {Object}   blockType  Registered block type.
 * @param {Object}   attributes Block attributes.
 * @param {string[]} xfnValues  XFN tokens the block should carry.
 * @return {Object} Attributes to pass to setAttributes().
 */
export function setBlockXfn( blockType, attributes, xfnValues ) {
	const { other } = parseRelAttribute( getBlockRel( blockType, attributes ) );
	const rel =
		combineRelValues( normalizeXfn( xfnValues ), other ) || undefined;

	if ( ! hasRelAttribute( blockType ) ) {
		return { metadata: { ...attributes.metadata, rel } };
	}
	if ( attributes.metadata?.rel === undefined ) {
		return { rel };
	}

	// Clear the old control's metadata.rel in the same update that writes rel.
	const metadata = { ...attributes.metadata };
	delete metadata.rel;
	return {
		rel,
		metadata: Object.keys( metadata ).length ? metadata : undefined,
	};
}

/**
 * Whether core renders a Navigation Submenu's label as a hyperlink.
 *
 * Mirrors core's render: a submenu that opens on click renders a
 * <button>, and an <a> without a URL is no hyperlink. The legacy
 * openSubmenusOnClick context wins over submenuVisibility, as in
 * block_core_navigation_submenu_get_submenu_visibility().
 *
 * @param {Object} attributes Submenu attributes.
 * @param {Object} context    Block context from the parent Navigation.
 * @return {boolean} True when the label renders as a link.
 */
export function submenuRendersLink( attributes, context = {} ) {
	const legacy = context.openSubmenusOnClick;
	const opensOnClick =
		legacy === null || legacy === undefined
			? context.submenuVisibility === 'click'
			: Boolean( legacy );

	return ! opensOnClick && Boolean( attributes.url );
}

/**
 * Apply one relationship choice to a list of XFN tokens.
 *
 * A radio category holds at most one of its tokens: choosing one replaces
 * the others, and choosing the empty value ("None") clears them. A checkbox
 * category adds or removes just the one token. New tokens go last, so the
 * saved rel keeps the order the author picked them in.
 *
 * @param {string[]} xfnValues Current XFN tokens.
 * @param {Object}   category  Category definition from XFN_RELATIONSHIPS.
 * @param {string}   value     Token chosen, or '' for a radio "None".
 * @param {boolean}  isChecked Whether the token is now selected.
 * @return {string[]} The new list of XFN tokens.
 */
export function nextXfnValues( xfnValues, category, value, isChecked ) {
	// XFN 1.1: "me" can't be combined with any other XFN value.
	if ( value === 'me' && isChecked ) {
		return [ 'me' ];
	}
	const values =
		value && isChecked
			? xfnValues.filter( ( val ) => val !== 'me' )
			: xfnValues;

	if ( category.type === 'radio' ) {
		const categoryValues = category.options.map( ( opt ) => opt.value );
		const kept = values.filter(
			( val ) => ! categoryValues.includes( val )
		);
		return value ? [ ...kept, value ] : kept;
	}

	if ( isChecked ) {
		return values.includes( value ) ? values : [ ...values, value ];
	}
	return values.filter( ( val ) => val !== value );
}

/**
 * XFN tokens as they may be written: no repeats, and "me" alone when it's
 * there (XFN 1.1, https://gmpg.org/xfn/11#identity).
 *
 * @param {string[]} xfnValues XFN tokens.
 * @return {string[]} Tokens safe to write.
 */
export function normalizeXfn( xfnValues ) {
	const unique = [ ...new Set( xfnValues ) ];
	return unique.includes( 'me' ) ? [ 'me' ] : unique;
}

/**
 * Tokens Core's inline link settings own: "Open in new tab" writes
 * noopener (older Core wrote "noreferrer noopener" too) and "Mark as
 * nofollow" writes nofollow.
 */
const CORE_LINK_TOKENS = [ 'noopener', 'noreferrer', 'nofollow' ];

/**
 * Build the rel to write on a link.
 *
 * Every non-XFN token on the link before the edit stays, unless it's one
 * Core's settings own and Core no longer emits it (the author turned that
 * setting off). Tokens Core emits now are added. The XFN tokens are
 * replaced with the chosen ones.
 *
 * @param {string}   previousRel rel on the link before the edit.
 * @param {string}   emittedRel  rel Core wrote for this edit; pass
 *                               previousRel when Core wrote nothing.
 * @param {string[]} xfnValues   XFN tokens the link should carry.
 * @return {string} The rel value, '' when nothing is left.
 */
export function mergeRel( previousRel, emittedRel, xfnValues ) {
	const previous = parseRelAttribute( previousRel ).other;
	const emitted = parseRelAttribute( emittedRel ).other;
	const kept = previous.filter(
		( token ) =>
			! CORE_LINK_TOKENS.includes( token ) ||
			emitted.includes( token ) ||
			( token === 'noreferrer' && emitted.includes( 'noopener' ) )
	);
	return combineRelValues( normalizeXfn( xfnValues ), [
		...kept,
		...emitted,
	] );
}

/**
 * The link formats a rich-text change created: link format objects in
 * the new value that aren't in the old one.
 *
 * @param {Object} oldValue Rich-text value before the change.
 * @param {Object} newValue Rich-text value after the change.
 * @return {Object[]} New link format objects.
 */
export function linkFormatsAddedBy( oldValue, newValue ) {
	const before = new Set();
	( oldValue?.formats ?? [] ).forEach( ( list ) =>
		list?.forEach( ( format ) => before.add( format ) )
	);
	const added = new Set();
	( newValue?.formats ?? [] ).forEach( ( list ) =>
		list?.forEach( ( format ) => {
			if ( format?.type === 'core/link' && ! before.has( format ) ) {
				added.add( format );
			}
		} )
	);
	return [ ...added ];
}

/**
 * A copy of a link format with its rel set, or removed when empty.
 *
 * @param {Object} format Link format.
 * @param {string} rel    rel value.
 * @param {string} key    Format attribute that holds rel.
 * @return {Object} New format object.
 */
export function withRel( format, rel, key = 'rel' ) {
	const { [ key ]: previous, ...attributes } = format.attributes ?? {};
	return {
		...format,
		attributes: rel ? { ...attributes, [ key ]: rel } : attributes,
	};
}

/**
 * The anchor a character belongs to, as the serializer will write it: the
 * stretch around the index where the link format and every format outside
 * it are the same objects. Two links with equal attributes but different
 * outer formatting (say one in <strong>, one in <em>) stay separate
 * anchors even when they share a link format object.
 *
 * @param {Object} value Rich-text value.
 * @param {number} index Character index.
 * @return {{start: number, end: number, format: Object}|null} The anchor, or null when the character isn't in a link.
 */
export function anchorAt( value, index ) {
	const chain = ( i ) => {
		const list = value?.formats?.[ i ] ?? [];
		const at = list.findIndex( ( format ) => format?.type === 'core/link' );
		return at === -1 ? null : list.slice( 0, at + 1 );
	};
	const same = ( x, y ) =>
		x && y && x.length === y.length && x.every( ( f, i ) => f === y[ i ] );
	const own = chain( index );
	if ( ! own ) {
		return null;
	}
	let start = index;
	while ( start > 0 && same( chain( start - 1 ), own ) ) {
		start--;
	}
	let end = index + 1;
	const length = value.formats.length;
	while ( end < length && same( chain( end ), own ) ) {
		end++;
	}
	return { start, end, format: own[ own.length - 1 ] };
}

/**
 * Whether a link edit made the edited link swallow characters that
 * belonged to another anchor before the edit (rich text merges adjacent
 * links whose attributes and outer formatting are equal).
 *
 * @param {Object}                       newValue Rich-text value after the edit.
 * @param {{start: number, end: number}} edited   The edited link's range
 *                                                before the edit.
 * @param {number}                       delta    Change in text length.
 * @return {boolean} True when the edited link now extends into another
 *                   anchor's characters.
 */
export function linkEditJoined( newValue, edited, delta ) {
	const after = anchorAt( newValue, edited.start );
	if ( ! after ) {
		return false;
	}
	return after.start < edited.start || after.end > edited.end + delta;
}

/**
 * Put a format in place of the link format, only within one range.
 *
 * @param {Object} value       Rich-text value.
 * @param {number} start       First index.
 * @param {number} end         Index after the last.
 * @param {Object} replacement Link format to use there.
 * @return {Object} New rich-text value.
 */
export function replaceLinkInRange( value, start, end, replacement ) {
	const formats = value.formats.slice();
	for ( let i = start; i < end; i++ ) {
		formats[ i ] = formats[ i ]?.map( ( format ) =>
			format?.type === 'core/link' ? replacement : format
		);
	}
	const activeFormats = value.activeFormats?.map( ( format ) =>
		format?.type === 'core/link' &&
		value.start >= start &&
		value.start <= end
			? replacement
			: format
	);
	return {
		...value,
		formats,
		...( activeFormats && { activeFormats } ),
	};
}

/**
 * Apply the author's XFN change to a link's current XFN tokens.
 *
 * Only what the author changed since the section opened is applied:
 * tokens they removed go, tokens they added come in (replacing the rest
 * of a one-choice category, and Me stays alone). Tokens added to the link
 * meanwhile by someone else stay.
 *
 * @param {string[]} base    XFN tokens when the section opened.
 * @param {string[]} chosen  XFN tokens the author chose.
 * @param {string[]} current XFN tokens on the link now.
 * @param {Object}   groups  XFN_RELATIONSHIPS.
 * @return {string[]} XFN tokens to write.
 */
export function applyXfnChange( base, chosen, current, groups ) {
	const removed = base.filter( ( token ) => ! chosen.includes( token ) );
	const added = chosen.filter( ( token ) => ! base.includes( token ) );
	let result = current.filter( ( token ) => ! removed.includes( token ) );
	added.forEach( ( token ) => {
		const category = Object.values( groups ).find( ( group ) =>
			group.options.some( ( option ) => option.value === token )
		);
		result = category
			? nextXfnValues( result, category, token, true )
			: [ ...result, token ];
	} );
	return normalizeXfn( result );
}

/**
 * Swap one format object for another wherever it appears in a rich-text
 * value. Only that object changes, so another link with the same URL or
 * the same attributes keeps its own format.
 *
 * @param {Object} value       Rich-text value.
 * @param {Object} target      Format object to replace.
 * @param {Object} replacement Format object to put in its place.
 * @return {Object} New rich-text value.
 */
export function replaceFormat( value, target, replacement ) {
	const swap = ( list ) =>
		list?.map( ( format ) => ( format === target ? replacement : format ) );
	return {
		...value,
		formats: value.formats.map( swap ),
		...( value.activeFormats && {
			activeFormats: swap( value.activeFormats ),
		} ),
	};
}
