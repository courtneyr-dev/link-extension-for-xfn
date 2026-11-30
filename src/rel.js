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
	const rel = combineRelValues( xfnValues, other ) || undefined;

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
	if ( category.type === 'radio' ) {
		const categoryValues = category.options.map( ( opt ) => opt.value );
		const kept = xfnValues.filter(
			( val ) => ! categoryValues.includes( val )
		);
		return value ? [ ...kept, value ] : kept;
	}

	if ( isChecked ) {
		return xfnValues.includes( value )
			? xfnValues
			: [ ...xfnValues, value ];
	}
	return xfnValues.filter( ( val ) => val !== value );
}
