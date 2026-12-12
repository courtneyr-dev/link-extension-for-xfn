/* global jest, test, expect */
import { render, screen } from '@testing-library/react';
import Edit from '../blocks/relationship-directory/edit';

jest.mock( '@wordpress/block-editor', () => ( {
	useBlockProps: ( props ) => props,
	InspectorControls: () => null,
} ), { virtual: true } );

jest.mock( '@wordpress/components', () => ( {
	PanelBody: () => null,
	ToggleControl: () => null,
	RangeControl: () => null,
	Disabled: ( { children } ) => <div data-testid="disabled-preview">{ children }</div>,
} ) );

jest.mock( '@wordpress/server-side-render', () => ( {
	__esModule: true,
	default: ( { block, attributes, skipBlockSupportAttributes } ) => (
		<div
			data-testid="directory-preview"
			data-block={ block }
			data-attributes={ JSON.stringify( attributes ) }
			data-skip-support={ String( skipBlockSupportAttributes ) }
		/>
	),
} ), { virtual: true } );

test( 'previews the server-rendered directory with the selected settings', () => {
	const attributes = { showSearch: false, showFilters: true, limit: 15 };
	render( <Edit attributes={ attributes } setAttributes={ jest.fn() } /> );

	const preview = screen.getByTestId( 'directory-preview' );
	expect( screen.getByTestId( 'disabled-preview' ).contains( preview ) ).toBe( true );
	expect( preview.getAttribute( 'data-block' ) ).toBe( 'xfn/relationship-directory' );
	expect( JSON.parse( preview.getAttribute( 'data-attributes' ) ) ).toEqual( attributes );
	expect( preview.getAttribute( 'data-skip-support' ) ).toBe( 'true' );
} );
