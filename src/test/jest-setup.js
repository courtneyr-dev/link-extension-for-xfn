/**
 * jsdom has no CSS.escape; user-event calls it to find the other radios
 * in a group when an arrow key moves the selection.
 */
if ( ! globalThis.CSS?.escape ) {
	globalThis.CSS = {
		...globalThis.CSS,
		escape: ( value ) =>
			String( value ).replace( /[^a-zA-Z0-9_-]/g, ( c ) => `\\${ c }` ),
	};
}
