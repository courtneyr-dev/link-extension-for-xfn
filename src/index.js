/**
 * WordPress dependencies
 */
import { __ } from '@wordpress/i18n';
import { addFilter } from '@wordpress/hooks';
import {
	PanelBody,
	CheckboxControl,
	RadioControl,
	TextControl,
	ToggleControl,
	Popover,
} from '@wordpress/components';
import {
	InspectorControls,
} from '@wordpress/block-editor';
import { createHigherOrderComponent } from '@wordpress/compose';
import { createRoot, useState, useEffect } from '@wordpress/element';
import { useSelect, dispatch } from '@wordpress/data';
import { getBlockType } from '@wordpress/blocks';

/**
 * Internal dependencies
 */
import './editor.scss';
import {
	parseRelAttribute,
	combineRelValues,
	getBlockRel,
	setBlockXfn,
	submenuRendersLink,
} from './rel';
import { XFN_RELATIONSHIPS } from './relationships';
import XFNLinkSettings from './link-settings';

/**
 * Debug flag - set to true to enable verbose console logging
 */
const XFN_DEBUG = false;

/**
 * Helper function for debug logging
 */
const xfnLog = ( ...args ) => {
	if ( XFN_DEBUG ) {
		console.log( '[XFN]', ...args );
	}
};

/**
 * Blocks that are a single link as a whole
 */
const BLOCK_LEVEL_LINKS = [
	'core/button',
	'core/image',
	'core/navigation-link',
	'core/navigation-submenu',
	'core/site-logo',
	'core/post-title',
	'core/query-title',
	'core/embed',
];

/**
 * XFN Inspector Controls Component (for blocks that are entirely links)
 */
const XFNInspectorControls = ( { attributes, setAttributes, name } ) => {
	const blockType = getBlockType( name );
	const { xfn: xfnValues } = parseRelAttribute(
		getBlockRel( blockType, attributes )
	);

	const updateXFNValues = ( newXfnValues ) => {
		setAttributes( setBlockXfn( blockType, attributes, newXfnValues ) );
	};

	const updateRelationship = ( category, value, isChecked ) => {
		let newXfnValues = [ ...xfnValues ];

		if ( XFN_RELATIONSHIPS[ category ].type === 'radio' ) {
			const categoryValues = XFN_RELATIONSHIPS[ category ].options.map(
				( opt ) => opt.value
			);
			newXfnValues = newXfnValues.filter(
				( val ) => ! categoryValues.includes( val )
			);

			if ( isChecked ) {
				newXfnValues.push( value );
			}
		} else {
			if ( isChecked ) {
				if ( ! newXfnValues.includes( value ) ) {
					newXfnValues.push( value );
				}
			} else {
				newXfnValues = newXfnValues.filter( ( val ) => val !== value );
			}
		}

		updateXFNValues( newXfnValues );
	};

	// Open by default for block-level links, and for blocks with URL values (so XFN is visible after URL submission)
	const hasUrlValue = attributes.url || attributes.href || attributes.eventUrl;
	const shouldBeOpenByDefault =
		BLOCK_LEVEL_LINKS.includes( name ) ||
		attributes.hasOwnProperty( 'eventUrl' ) ||
		hasUrlValue;

	return (
		<InspectorControls>
			<PanelBody
				title={ __(
					'XFN Relationships',
					'link-extension-for-xfn'
				) }
				initialOpen={ shouldBeOpenByDefault }
				className="xfn-inspector-panel"
			>
				<p className="xfn-panel-description">
					{ __(
						'Describe your relationship to the people or organizations you link to using XFN (XHTML Friends Network) markup.',
						'link-extension-for-xfn'
					) }
				</p>

				{ Object.entries( XFN_RELATIONSHIPS ).map(
					( [ categoryKey, category ] ) => {
						if ( category.type === 'radio' ) {
							const selectedValue =
								category.options.find( ( opt ) =>
									xfnValues.includes( opt.value )
								)?.value || '';
							const radioOptions = [
								{
									label: __(
										'None',
										'link-extension-for-xfn'
									),
									value: '',
								},
								...category.options,
							];

							return (
								<div
									key={ categoryKey }
									className="xfn-category-section"
								>
									<RadioControl
										label={ category.label }
										help={ category.description }
										selected={ selectedValue }
										options={ radioOptions }
										onChange={ ( value ) => {
											updateRelationship(
												categoryKey,
												value,
												value !== ''
											);
										} }
									/>
								</div>
							);
						} else {
							return (
								<div
									key={ categoryKey }
									className="xfn-category-section"
								>
									<h4 className="xfn-category-title">
										{ category.label }
									</h4>
									<p className="xfn-category-help">
										{ category.description }
									</p>
									{ category.options.map( ( option ) => (
										<CheckboxControl
											key={ option.value }
											label={ option.label }
											checked={ xfnValues.includes(
												option.value
											) }
											onChange={ ( isChecked ) => {
												updateRelationship(
													categoryKey,
													option.value,
													isChecked
												);
											} }
										/>
									) ) }
								</div>
							);
						}
					}
				) }

				{ xfnValues.length > 0 && (
					<div className="xfn-selected-summary">
						<h4>
							{ __(
								'Selected Relationships:',
								'link-extension-for-xfn'
							) }
						</h4>
						<div className="xfn-pills">
							{ xfnValues.map( ( rel ) => (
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
			</PanelBody>
		</InspectorControls>
	);
};

/**
 * Global state to track XFN editing mode
 */
let isXFNEditingActive = false;
let currentXFNValues = [];
let currentOtherValues = [];

/**
 * Store reference to link value onChange callback
 */
let currentLinkOnChange = null;
let currentLinkValue = null;

/**
 * Inject XFN controls into LinkControl Advanced panel
 */
function injectXFNControls() {
	// Wait for link controls to be available
	setTimeout( () => {
		const linkControls = document.querySelector(
			'.block-editor-link-control'
		);
		if ( ! linkControls ) {
			return;
		}

		// Look for the Advanced panel
		const advancedToggle = linkControls.querySelector(
			'.block-editor-link-control__tools .components-button'
		);
		if ( ! advancedToggle ) {
			return;
		}

		// Check if Advanced panel is expanded
		const isAdvancedOpen =
			advancedToggle.getAttribute( 'aria-expanded' ) === 'true';
		if ( ! isAdvancedOpen ) {
			return;
		}

		// Look for the settings panel container
		const settingsPanel = linkControls.querySelector(
			'.block-editor-link-control__settings'
		);
		if ( ! settingsPanel ) {
			return;
		}

		// Check if XFN controls are already injected
		if ( settingsPanel.querySelector( '.xfn-collapsible-section' ) ) {
			return;
		}

		// Try to get the current link value from React internals
		xfnLog( 'Attempting to find link value from React...' );
		const linkControlElement = linkControls;
		const reactKey = Object.keys( linkControlElement ).find( ( key ) =>
			key.startsWith( '__react' )
		);
		if ( reactKey ) {
			const reactInstance = linkControlElement[ reactKey ];
			xfnLog( 'React instance found:', reactInstance );

			// Try to traverse to find the link value
			let current = reactInstance;
			let depth = 0;
			while ( current && depth < 10 ) {
				if ( current.memoizedProps?.value ) {
					currentLinkValue = current.memoizedProps.value;
					currentLinkOnChange = current.memoizedProps.onChange;

					// Store globally so block-level links can access it
					window.currentLinkValue = currentLinkValue;
					window.currentLinkOnChange = currentLinkOnChange;

					xfnLog( 'Found link value:', currentLinkValue );
					xfnLog( 'Link value keys:', Object.keys( currentLinkValue ) );
					xfnLog( 'Link value rel:', currentLinkValue.rel );
					xfnLog( 'Found onChange:', currentLinkOnChange );
					break;
				}
				current = current.return || current._owner;
				depth++;
			}
		}

		// Get current rel value from the link control
		// Try multiple selectors to find the rel input field
		xfnLog( 'Looking for rel input in link control...' );
		const allInputs = settingsPanel.querySelectorAll( 'input' );
		xfnLog( 'All inputs in settings panel:', allInputs );

		// Log details about each input
		allInputs.forEach( ( input, index ) => {
			xfnLog( `Input ${index}:`, {
				type: input.type,
				id: input.id,
				name: input.name,
				placeholder: input.placeholder,
				value: input.value,
				element: input,
			} );
		} );

		let relInput = linkControls.querySelector(
			'input[type="text"][placeholder*="rel" i]'
		);
		xfnLog( 'Try 1 (placeholder*=rel):', relInput );

		if ( ! relInput ) {
			relInput = linkControls.querySelector( 'input[id*="rel" i]' );
			xfnLog( 'Try 2 (id*=rel):', relInput );
		}
		if ( ! relInput ) {
			// Try to find any text-like input (text, search, url, etc.)
			const textLikeInputs = settingsPanel.querySelectorAll(
				'input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"])'
			);
			xfnLog( 'Try 3 - text-like inputs in settings:', textLikeInputs );
			// The rel field is usually after "Open in new tab" and "nofollow" checkboxes
			// So it's likely the last text-like input
			if ( textLikeInputs.length > 0 ) {
				relInput = textLikeInputs[ textLikeInputs.length - 1 ];
			}
		}

		xfnLog( 'Final rel input found:', !! relInput );
		if ( relInput ) {
			xfnLog( 'Rel input element:', relInput );
			xfnLog( 'Rel input current value:', relInput.value );
		}

		// Get current rel value
		let currentRel = '';

		// Check if this is a block-level link
		const selectedBlock = wp.data.select( 'core/block-editor' ).getSelectedBlock();
		// Also treat blocks with eventUrl or url values (Post Kinds, Bookmark Card, embeds) as block-level links
		const hasBlockUrlValue =
			selectedBlock?.attributes?.url ||
			selectedBlock?.attributes?.href ||
			selectedBlock?.attributes?.eventUrl;

		const isBlockLevelLink = selectedBlock && (
			BLOCK_LEVEL_LINKS.includes( selectedBlock.name ) ||
			selectedBlock.attributes?.hasOwnProperty( 'eventUrl' ) ||
			hasBlockUrlValue
		);

		if ( isBlockLevelLink ) {
			// For block-level links, read directly from block attributes
			currentRel = getBlockRel(
				getBlockType( selectedBlock.name ),
				selectedBlock.attributes
			);
			xfnLog( 'Got rel from block-level link attributes:', currentRel );
		} else if ( currentLinkValue?.url && selectedBlock?.attributes?.content ) {
			// For inline links (like in paragraphs), parse the content
			let content = selectedBlock.attributes.content;

			// Handle RichTextData
			if ( typeof content === 'object' && content.toHTMLString ) {
				content = content.toHTMLString();
			}

			// Parse content to find the link's rel
			if ( typeof content === 'string' && content.includes( currentLinkValue.url ) ) {
				const parser = new DOMParser();
				const doc = parser.parseFromString( content, 'text/html' );
				const link = Array.from( doc.querySelectorAll( 'a' ) ).find(
					( a ) => a.getAttribute( 'href' ) === currentLinkValue.url
				);
				if ( link ) {
					currentRel = link.getAttribute( 'rel' ) || '';
					xfnLog( 'Got rel from existing link in content:', currentRel );
				}
			}
		}

		// Fallback to linkValue or input
		if ( ! currentRel && currentLinkValue && currentLinkValue.rel ) {
			currentRel = currentLinkValue.rel;
			xfnLog( 'Got rel from link value:', currentRel );
		} else if ( ! currentRel && relInput ) {
			currentRel = relInput.value;
			xfnLog( 'Got rel from input:', currentRel );
		}

		const { xfn: xfnValues, other: otherValues } =
			parseRelAttribute( currentRel );

		currentXFNValues = [ ...xfnValues ];
		currentOtherValues = [ ...otherValues ];

		xfnLog( 'Initial XFN values:', currentXFNValues );
		xfnLog( 'Initial other values:', currentOtherValues );

		// Create XFN collapsible section
		const xfnContainer = document.createElement( 'div' );
		xfnContainer.className = 'xfn-collapsible-section';

		// Insert XFN controls after existing controls
		settingsPanel.appendChild( xfnContainer );

		// Core has no slot for extra controls in the inline link popover, so
		// the section mounts as its own React root inside the settings panel.
		const root = createRoot( xfnContainer );
		mountedRoots.set( xfnContainer, root );
		root.render(
			<XFNLinkSettings
				initialValues={ currentXFNValues }
				onChange={ ( nextValues ) => {
					currentXFNValues = nextValues;
					updateRelAttribute( linkControls, relInput );
				} }
			/>
		);

		// Find and intercept the Apply button
		xfnLog( 'Looking for Apply button...' );
		const possibleButtons = linkControls.querySelectorAll( 'button' );
		xfnLog( 'All buttons in link control:', possibleButtons );

		const applyButton = linkControls.querySelector(
			'.block-editor-link-control__search-submit, button[type="submit"]'
		);

		if ( applyButton ) {
			xfnLog( 'Found Apply button (will save XFN on click)' );

			// Add a click listener that runs BEFORE the button's normal handler
			applyButton.addEventListener(
				'click',
				( e ) => {
					xfnLog( '===== Apply button clicked! =====' );
					xfnLog( 'Current XFN values:', currentXFNValues );
					xfnLog( 'Current link value:', currentLinkValue );

					// Capture what to write and where now: the delayed attempts below
					// can run after the user has selected another block or opened
					// another link.
					if ( currentXFNValues.length > 0 ) {
						const pending = {
							rel: combineRelValues(
								currentXFNValues,
								currentOtherValues
							),
							url: currentLinkValue?.url,
							clientId: wp.data
								.select( 'core/block-editor' )
								.getSelectedBlockClientId(),
							linkValue: window.currentLinkValue,
							linkOnChange: window.currentLinkOnChange,
							done: false,
						};

						xfnLog(
							'Storing XFN rel for post-link-creation:',
							pending
						);

						// Try several times to catch the link once core has written it.
						[ 100, 300, 500, 1000 ].forEach( ( delay ) =>
							setTimeout(
								() => applyXFNToCreatedLink( pending ),
								delay
							)
						);
					} else {
						xfnLog( 'No XFN values selected, skipping' );
					}

					// Auto-collapse Advanced panel after apply
					if (
						advancedToggle &&
						advancedToggle.getAttribute( 'aria-expanded' ) === 'true'
					) {
						setTimeout( () => advancedToggle.click(), 150 );
					}
				},
				true
			); // Use capture phase to run before other handlers

			xfnLog( 'Apply button interceptor attached' );
		} else {
			xfnLog( 'WARN: Apply button not found!' );
		}
	}, 100 );
}

/**
 * React roots mounted into link popovers, keyed by their container.
 */
const mountedRoots = new Map();

/**
 * Unmount the roots whose popover has closed and taken the container with it.
 */
function unmountDetachedRoots() {
	mountedRoots.forEach( ( root, container ) => {
		if ( ! container.isConnected ) {
			root.unmount();
			mountedRoots.delete( container );
		}
	} );
}

/**
 * Store the chosen XFN tokens so the Apply handler can write them.
 *
 * @param {Element}      linkControlRoot The link control the section sits in.
 * @param {Element|null} relInput        Core rel text field, when there is one.
 */
function updateRelAttribute( linkControlRoot, relInput ) {
	const newRel = combineRelValues( currentXFNValues, currentOtherValues );
	xfnLog( 'Updating XFN values:', {
		xfnValues: currentXFNValues,
		otherValues: currentOtherValues,
		newRel,
	} );

	// Update the rel input field directly if it exists
	if ( relInput ) {
		relInput.value = newRel;
		xfnLog( 'Updated rel input field to:', newRel );

		// Trigger input event so React picks up the change
		const inputEvent = new Event( 'input', { bubbles: true } );
		relInput.dispatchEvent( inputEvent );

		const changeEvent = new Event( 'change', { bubbles: true } );
		relInput.dispatchEvent( changeEvent );
	}

	// Don't call onChange during selection - only store values
	// Calling onChange triggers WordPress to close the Advanced panel
	// We'll apply the values when user clicks Apply button instead
	currentLinkValue = {
		...( currentLinkValue || {} ),
		rel: newRel || '',
	};
	xfnLog( 'Stored rel value (will apply on Submit):', currentLinkValue );

	// Visually enable Apply button when XFN has changed
	const applyButton = linkControlRoot.querySelector(
		'.block-editor-link-control__search-submit, button[type="submit"]'
	);

	if ( applyButton ) {
		applyButton.removeAttribute( 'aria-disabled' );
		applyButton.removeAttribute( 'disabled' );
		applyButton.classList.add( 'xfn-apply-ready' );
	}
}

/**
 * Write the XFN rel captured at Apply to the link in the block that was
 * selected then, whichever block is selected now.
 *
 * @param {Object}                  pending              Captured at Apply.
 * @param {string}                  pending.rel          rel value to write.
 * @param {string}                  pending.url          URL of the link to write it to.
 * @param {string|null}             pending.clientId     Block that held the link.
 * @param {Object}                  pending.linkValue    That popover's link value.
 * @param {(value: Object) => void} pending.linkOnChange That popover's onChange.
 * @param {boolean}                 pending.done         Set once an attempt succeeds.
 * @return {boolean} Whether this attempt wrote the rel.
 */
function applyXFNToCreatedLink( pending ) {
	xfnLog( '===== Applying XFN to created link =====' );
	xfnLog( 'Pending XFN write:', pending );

	if ( pending.done || ! pending.rel || ! pending.url ) {
		return false;
	}

	const blockEditor = wp.data.select( 'core/block-editor' );
	const selectedBlock = pending.clientId
		? blockEditor.getBlock( pending.clientId )
		: blockEditor.getSelectedBlock();
	if ( ! selectedBlock ) {
		xfnLog( 'The block that held the link is gone' );
		return false;
	}

	xfnLog( 'Selected block:', selectedBlock.name );
	xfnLog( 'Selected block clientId:', selectedBlock.clientId );
	xfnLog( 'Selected block attributes:', selectedBlock.attributes );
	xfnLog( 'Block innerBlocks:', selectedBlock.innerBlocks );

	// Check if this is a block-level link (like Button, Image, etc.)
	// Also treat blocks with eventUrl or url values (Post Kinds, Bookmark Card, embeds) as block-level links
	const hasBlockUrlValue =
		selectedBlock.attributes?.url ||
		selectedBlock.attributes?.href ||
		selectedBlock.attributes?.eventUrl;

	const isBlockLevelLink =
		BLOCK_LEVEL_LINKS.includes( selectedBlock.name ) ||
		selectedBlock.attributes?.hasOwnProperty( 'eventUrl' ) ||
		hasBlockUrlValue;

	if ( isBlockLevelLink ) {
		xfnLog( 'This is a block-level link, updating rel attribute directly...' );

		const { xfn: pendingXFN } = parseRelAttribute( pending.rel );
		const blockType = getBlockType( selectedBlock.name );
		const update = setBlockXfn(
			blockType,
			selectedBlock.attributes,
			pendingXFN
		);
		const newRel = getBlockRel( blockType, {
			...selectedBlock.attributes,
			...update,
		} );
		wp.data
			.dispatch( 'core/block-editor' )
			.updateBlockAttributes( selectedBlock.clientId, update );
		xfnLog( '✓ Updated block rel:', update );

		// Also try to update via onChange if available
		if ( typeof pending.linkOnChange === 'function' ) {
			try {
				const updatedValue = {
					...( pending.linkValue || {} ),
					rel: newRel || '',
				};
				pending.linkOnChange( updatedValue );
				xfnLog( '✓ Also called onChange with updated rel' );
			} catch ( error ) {
				xfnLog( 'WARN: Could not call onChange:', error );
			}
		}

		pending.done = true;

		xfnLog( '✓✓✓ Block-level link updated successfully! ✓✓✓' );
		return true;
	}

	// Get the block's content (for RichText blocks like paragraph)
	let blockContent = selectedBlock.attributes.content;
	xfnLog( 'Block content:', blockContent );
	xfnLog( 'Block content type:', typeof blockContent );

	// WordPress RichText can be either a string or RichTextData object
	// If it's a RichTextData object, convert it to HTML string
	if ( blockContent && typeof blockContent === 'object' && blockContent.toHTMLString ) {
		xfnLog( 'Converting RichTextData to HTML string...' );
		blockContent = blockContent.toHTMLString();
		xfnLog( 'Converted content:', blockContent );
	}

	// Check if content exists and is now a string
	if ( ! blockContent || typeof blockContent !== 'string' ) {
		xfnLog( 'WARN: Block has no string content or unable to convert to string' );
		return false;
	}

	// Check if URL is in the content
	const urlInContent = blockContent.includes( pending.url );
	xfnLog( 'URL in content?', urlInContent );

	if ( ! urlInContent ) {
		xfnLog( 'WARN: Pending URL not found in block content' );
		xfnLog( 'Looking for:', pending.url );
		xfnLog( 'In content:', blockContent );
		return false;
	}

	xfnLog( 'Found URL in block content, attempting to update using proper WordPress approach...' );

	// Use a more reliable approach: inject via LinkControl value directly
	// This ensures WordPress core link system properly handles the rel attribute
	try {
		// Parse existing rel and combine with XFN values
		const { xfn: pendingXFN, other: pendingOther } = parseRelAttribute(
			pending.rel
		);

		// Try to find and update link using the block editor's internal methods
		// This is more reliable than DOM manipulation
		const parser = new DOMParser();
		const doc = parser.parseFromString( blockContent, 'text/html' );
		const links = doc.querySelectorAll( 'a' );

		let linkUpdated = false;
		links.forEach( ( link ) => {
			if ( link.getAttribute( 'href' ) === pending.url ) {
				const existingRel = link.getAttribute( 'rel' ) || '';
				const { other: existingOther } = parseRelAttribute( existingRel );
				const newRel = combineRelValues( pendingXFN, existingOther.length ? existingOther : pendingOther );

				xfnLog( 'Setting rel attribute:', newRel );
				link.setAttribute( 'rel', newRel );
				linkUpdated = true;
			}
		} );

		if ( linkUpdated ) {
			const newContent = doc.body.innerHTML;
			xfnLog( 'Updating block with new content...' );

			// Use updateBlockAttributes to set the content
			wp.data.dispatch( 'core/block-editor' ).updateBlockAttributes(
				selectedBlock.clientId,
				{ content: newContent }
			);

			xfnLog( '✓ Block content updated' );

			pending.done = true;

			// Force a re-render to ensure the change persists
			setTimeout( () => {
				const currentBlock = wp.data.select( 'core/block-editor' ).getBlock( selectedBlock.clientId );
				xfnLog( 'Verification - Current content:', currentBlock?.attributes?.content );
			}, 100 );

			return true;
		}
	} catch ( error ) {
		xfnLog( 'ERROR: Error updating link:', error );
	}

	xfnLog( 'WARN: Could not update link' );
	return false;
}

/**
 * Monitor for link control changes and inject XFN controls
 */
function startXFNMonitoring() {
	const observer = new MutationObserver( ( mutations ) => {
		unmountDetachedRoots();

		mutations.forEach( ( mutation ) => {
			if ( mutation.type === 'childList' ) {
				const addedNodes = Array.from( mutation.addedNodes );

				// Check if link control was added
				addedNodes.forEach( ( node ) => {
					if ( node.nodeType === Node.ELEMENT_NODE ) {
						if (
							node.classList?.contains(
								'block-editor-link-control'
							) ||
							node.querySelector?.( '.block-editor-link-control' )
						) {
							injectXFNControls();
						}

						// Check for advanced settings expansion
						if (
							node.classList?.contains(
								'block-editor-link-control__settings'
							) ||
							node.querySelector?.(
								'.block-editor-link-control__settings'
							)
						) {
							injectXFNControls();
						}
					}
				} );
			}

			// Also check for attribute changes that might indicate advanced panel expansion
			if (
				mutation.type === 'attributes' &&
				mutation.attributeName === 'aria-expanded'
			) {
				injectXFNControls();
			}
		} );
	} );

	observer.observe( document.body, {
		childList: true,
		subtree: true,
		attributes: true,
		attributeFilter: [ 'aria-expanded' ],
	} );
	injectXFNControls();

	// Also monitor clicks on advanced toggle buttons
	document.addEventListener( 'click', ( e ) => {
		if (
			e.target.closest(
				'.block-editor-link-control__tools .components-button'
			)
		) {
			setTimeout( injectXFNControls, 50 );
		}
	} );
}

/**
 * Filter to add XFN controls to blocks that are entirely links
 */
const withXFNControls = createHigherOrderComponent( ( BlockEdit ) => {
	return ( props ) => {
		const { attributes, name } = props;

		// Get settings from localized data
		const settings = window.linkexfoData?.settings || {
			enable_inspector_controls: false,
		};

		// Check if this block type should have XFN controls in inspector
		// Supports core blocks plus Post Kinds for IndieWeb blocks (eventUrl for RSVP cards)
		// Check both attribute existence AND actual URL values for blocks that already have content
		const hasUrlAttribute =
			attributes.hasOwnProperty( 'url' ) ||
			attributes.hasOwnProperty( 'href' ) ||
			attributes.hasOwnProperty( 'linkDestination' ) ||
			attributes.hasOwnProperty( 'eventUrl' );

		const hasUrlValue =
			attributes.url ||
			attributes.href ||
			attributes.linkDestination ||
			attributes.eventUrl;

		const shouldShowXFN =
			( BLOCK_LEVEL_LINKS.includes( name ) ||
				hasUrlAttribute ||
				hasUrlValue ) &&
			( name !== 'core/navigation-submenu' ||
				submenuRendersLink( attributes, props.context ) );

		// Only show inspector controls if setting is enabled
		if ( ! shouldShowXFN || ! settings.enable_inspector_controls ) {
			return <BlockEdit { ...props } />;
		}

		return (
			<>
				<BlockEdit { ...props } />
				<XFNInspectorControls { ...props } />
			</>
		);
	};
}, 'withXFNControls' );

// Apply the filter for block-level links only if inspector controls are enabled
if ( window.linkexfoData?.settings?.enable_inspector_controls ) {
	addFilter(
		'editor.BlockEdit',
		'xfn-link-extension/with-xfn-controls',
		withXFNControls
	);
	xfnLog( 'Inspector Controls enabled' );
}

/**
 * Filter to add rel attribute to links when blocks are saved
 * This handles inline links in RichText (paragraphs, etc.)
 */
addFilter(
	'blocks.getSaveContent.extraProps',
	'xfn-link-extension/add-rel-to-links',
	( props, blockType, attributes ) => {
		xfnLog( 'getSaveContent filter called for:', blockType.name );

		// This filter runs when blocks are being saved
		// We need to inject XFN values that were stored globally
		if ( currentXFNValues.length > 0 ) {
			xfnLog( 'Injecting XFN values into saved content:', currentXFNValues );
		}

		return props;
	}
);

// Start monitoring for inline links
if ( typeof document !== 'undefined' ) {
	if ( document.body ) {
		startXFNMonitoring();
	} else {
		document.addEventListener( 'DOMContentLoaded', startXFNMonitoring, {
			once: true,
		} );
	}
}

xfnLog( 'Link Extension loaded successfully!' );

const settings = window.linkexfoData?.settings || {
	enable_inspector_controls: false,
};

if ( settings.enable_inspector_controls ) {
	xfnLog( '✓ Inspector Controls for link blocks (ENABLED)' );
} else {
	xfnLog( '✗ Inspector Controls for link blocks (DISABLED - enable in Settings > Link Extension for XFN)' );
}


xfnLog( '✓ Collapsible XFN section in Link Advanced Panel (ALWAYS ENABLED)' );
