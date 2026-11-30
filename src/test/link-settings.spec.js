/**
 * XFNLinkSettings, the XFN section of the link popover.
 *
 * Run with `npm run test:component` (Jest and React Testing Library).
 */
/* global jest, test, expect */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import XFNLinkSettings from '../link-settings';

const RADIO_GROUPS = [ 'Friendship', 'Geographical', 'Family' ];
const CHECKBOX_GROUPS = [ 'Physical', 'Professional', 'Romantic', 'Identity' ];

async function setup( initialValues = [] ) {
	const onChange = jest.fn();
	const user = userEvent.setup();
	render(
		<XFNLinkSettings
			initialValues={ initialValues }
			onChange={ onChange }
		/>
	);
	await user.click( screen.getByRole( 'button', { name: /^XFN/ } ) );
	return { onChange, user };
}

test( 'the toggle controls a region that starts hidden', async () => {
	const user = userEvent.setup();
	render( <XFNLinkSettings initialValues={ [] } onChange={ jest.fn() } /> );
	const toggle = screen.getByRole( 'button', { name: 'XFN' } );
	expect( toggle.getAttribute( 'aria-expanded' ) ).toBe( 'false' );
	const region = document.getElementById(
		toggle.getAttribute( 'aria-controls' )
	);
	expect( region ).not.toBeNull();
	expect( region.hidden ).toBe( true );
	expect( screen.queryByRole( 'radiogroup' ) ).toBeNull();

	await user.click( toggle );
	expect( toggle.getAttribute( 'aria-expanded' ) ).toBe( 'true' );
	expect( region.hidden ).toBe( false );
} );

test( 'each category is a group named by its legend', async () => {
	await setup();
	for ( const name of RADIO_GROUPS ) {
		const group = screen.getByRole( 'radiogroup', { name } );
		expect(
			within( group ).getByRole( 'radio', { name: 'None' } ).checked
		).toBe( true );
	}
	for ( const name of CHECKBOX_GROUPS ) {
		const group = screen.getByRole( 'group', { name } );
		expect(
			within( group ).getAllByRole( 'checkbox' ).length
		).toBeGreaterThan( 0 );
	}
	// One name per radio group, so arrow keys stay inside the category.
	const names = RADIO_GROUPS.map(
		( name ) =>
			within( screen.getByRole( 'radiogroup', { name } ) ).getAllByRole(
				'radio'
			)[ 0 ].name
	);
	expect( new Set( names ).size ).toBe( 3 );
} );

test( 'tokens already on the link show as checked', async () => {
	await setup( [ 'friend', 'met', 'kin' ] );
	const friendship = screen.getByRole( 'radiogroup', {
		name: 'Friendship',
	} );
	expect(
		within( friendship ).getByRole( 'radio', { name: 'Friend' } ).checked
	).toBe( true );
	expect(
		within( friendship ).getByRole( 'radio', { name: 'None' } ).checked
	).toBe( false );
	expect( screen.getByRole( 'checkbox', { name: 'Met' } ).checked ).toBe(
		true
	);
	expect(
		screen.getByRole( 'checkbox', { name: 'Co-worker' } ).checked
	).toBe( false );
	expect( screen.getByRole( 'radio', { name: 'Kin' } ).checked ).toBe( true );
	expect(
		screen.getByRole( 'button', { name: 'XFN 3 selected' } )
	).toBeTruthy();
} );

test( 'a radio choice replaces the category token; None clears it', async () => {
	const { onChange, user } = await setup( [ 'friend', 'met' ] );
	await user.click( screen.getByRole( 'radio', { name: 'Acquaintance' } ) );
	expect( onChange ).toHaveBeenLastCalledWith( [ 'met', 'acquaintance' ] );
	expect(
		screen.getByRole( 'radio', { name: 'Acquaintance' } ).checked
	).toBe( true );
	expect( screen.getByRole( 'radio', { name: 'Friend' } ).checked ).toBe(
		false
	);

	const friendship = screen.getByRole( 'radiogroup', {
		name: 'Friendship',
	} );
	await user.click(
		within( friendship ).getByRole( 'radio', { name: 'None' } )
	);
	expect( onChange ).toHaveBeenLastCalledWith( [ 'met' ] );
	expect(
		screen.getByRole( 'button', { name: 'XFN 1 selected' } )
	).toBeTruthy();
} );

test( 'keyboard: Tab enters the group at its checked radio, arrows choose, Space toggles a checkbox', async () => {
	const { onChange, user } = await setup( [ 'friend' ] );
	expect( document.activeElement ).toBe(
		screen.getByRole( 'button', { name: /^XFN/ } )
	);

	await user.tab();
	expect( document.activeElement ).toBe(
		screen.getByRole( 'radio', { name: 'Friend' } )
	);

	await user.keyboard( '{ArrowLeft}' );
	const acquaintance = screen.getByRole( 'radio', { name: 'Acquaintance' } );
	expect( document.activeElement ).toBe( acquaintance );
	expect( acquaintance.checked ).toBe( true );
	expect( onChange ).toHaveBeenLastCalledWith( [ 'acquaintance' ] );

	await user.tab();
	const met = screen.getByRole( 'checkbox', { name: 'Met' } );
	expect( document.activeElement ).toBe( met );
	await user.keyboard( ' ' );
	expect( met.checked ).toBe( true );
	expect( onChange ).toHaveBeenLastCalledWith( [ 'acquaintance', 'met' ] );
	await user.keyboard( ' ' );
	expect( met.checked ).toBe( false );
	expect( onChange ).toHaveBeenLastCalledWith( [ 'acquaintance' ] );
} );

test( 'Me is exclusive: choosing it clears the others, and choosing another clears Me', async () => {
	const { onChange, user } = await setup();
	const checkbox = ( name ) => screen.getByRole( 'checkbox', { name } );

	await user.click( checkbox( 'Sweetheart' ) );
	await user.click( checkbox( 'Me' ) );
	expect( onChange ).toHaveBeenLastCalledWith( [ 'me' ] );
	expect( checkbox( 'Me' ).checked ).toBe( true );
	expect( checkbox( 'Sweetheart' ).checked ).toBe( false );

	await user.click( screen.getByRole( 'radio', { name: 'Friend' } ) );
	expect( onChange ).toHaveBeenLastCalledWith( [ 'friend' ] );
	expect( checkbox( 'Me' ).checked ).toBe( false );
} );
