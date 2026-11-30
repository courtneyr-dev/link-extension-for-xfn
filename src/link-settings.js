/**
 * XFN section for the link popover's Advanced settings.
 *
 * Friendship, Geographical and Family allow one choice each, so they are
 * radio groups with a "None" option. Physical, Professional, Romantic and
 * Identity allow several, so they are checkbox groups. Every group is a
 * fieldset named by its legend, so assistive technology announces the
 * group, the option and whether it is selected.
 */

/**
 * WordPress dependencies
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	BaseControl,
	Button,
	CheckboxControl,
	RadioControl,
	VisuallyHidden,
} from '@wordpress/components';
import { useInstanceId } from '@wordpress/compose';
import { useState } from '@wordpress/element';
import { chevronDown, chevronUp } from '@wordpress/icons';

/**
 * Internal dependencies
 */
import { XFN_RELATIONSHIPS } from './relationships';
import { nextXfnValues } from './rel';

/**
 * Collapsible XFN relationship controls.
 *
 * @param {Object}                     props               Component props.
 * @param {string[]}                   props.initialValues XFN tokens already on the link.
 * @param {(values: string[]) => void} props.onChange      Called with the new XFN tokens.
 * @return {Element} The XFN section.
 */
export default function XFNLinkSettings( { initialValues = [], onChange } ) {
	const [ values, setValues ] = useState( initialValues );
	const [ isOpen, setIsOpen ] = useState( false );
	const contentId = useInstanceId(
		XFNLinkSettings,
		'xfn-link-settings-content'
	);

	const choose = ( category, value, isChecked ) => {
		const next = nextXfnValues( values, category, value, isChecked );
		setValues( next );
		onChange( next );
	};

	return (
		<>
			<Button
				className="xfn-section-toggle"
				aria-expanded={ isOpen }
				aria-controls={ contentId }
				onClick={ () => setIsOpen( ! isOpen ) }
				icon={ isOpen ? chevronUp : chevronDown }
				iconPosition="right"
				variant="tertiary"
				__next40pxDefaultSize
			>
				{ __( 'XFN', 'link-extension-for-xfn' ) }
				{ values.length > 0 && (
					<span className="xfn-count-badge">
						<span aria-hidden="true">{ values.length }</span>
						<VisuallyHidden>
							{ sprintf(
								/* translators: %d: number of selected XFN relationships. */
								_n(
									'%d selected',
									'%d selected',
									values.length,
									'link-extension-for-xfn'
								),
								values.length
							) }
						</VisuallyHidden>
					</span>
				) }
			</Button>

			<div
				id={ contentId }
				className="xfn-section-content"
				hidden={ ! isOpen }
			>
				<p className="xfn-section-description">
					{ __(
						'Describe your relationship to this person or organization',
						'link-extension-for-xfn'
					) }
				</p>

				{ Object.entries( XFN_RELATIONSHIPS ).map(
					( [ categoryKey, category ] ) => {
						if ( category.type === 'radio' ) {
							const selected =
								category.options.find( ( option ) =>
									values.includes( option.value )
								)?.value || '';

							return (
								<RadioControl
									key={ categoryKey }
									className="xfn-link-settings__group"
									label={ category.label }
									selected={ selected }
									options={ [
										{
											label: __(
												'None',
												'link-extension-for-xfn'
											),
											value: '',
										},
										...category.options,
									] }
									onChange={ ( value ) =>
										choose( category, value, true )
									}
								/>
							);
						}

						return (
							<fieldset
								key={ categoryKey }
								className="xfn-link-settings__group"
							>
								<BaseControl.VisualLabel as="legend">
									{ category.label }
								</BaseControl.VisualLabel>
								<div className="xfn-link-settings__options">
									{ category.options.map( ( option ) => (
										<CheckboxControl
											key={ option.value }
											label={ option.label }
											checked={ values.includes(
												option.value
											) }
											onChange={ ( isChecked ) =>
												choose(
													category,
													option.value,
													isChecked
												)
											}
										/>
									) ) }
								</div>
							</fieldset>
						);
					}
				) }

				{ values.length > 0 && (
					<div className="xfn-summary">
						<h4>
							{ __(
								'Active Relationships:',
								'link-extension-for-xfn'
							) }
						</h4>
						<div className="xfn-pills">
							{ values.map( ( rel ) => (
								<span
									key={ rel }
									className={ `xfn-pill xfn-pill-${ rel }` }
								>
									{ rel }
								</span>
							) ) }
						</div>
					</div>
				) }
			</div>
		</>
	);
}
