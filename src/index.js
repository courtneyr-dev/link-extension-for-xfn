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
import { createRoot } from '@wordpress/element';
// Loads after Core registers its link format, so it can be wrapped.
import '@wordpress/format-library';
import { getBlockType } from '@wordpress/blocks';

/**
 * Internal dependencies
 */
import './editor.scss';
import {
	parseRelAttribute,
	getBlockRel,
	setBlockXfn,
	submenuRendersLink,
	nextXfnValues,
} from './rel';
import { XFN_RELATIONSHIPS } from './relationships';
import XFNLinkSettings from './link-settings';
import {
	wrapCoreLinkFormat,
	startSectionSession,
	writeOnApply,
} from './link-format';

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
		updateXFNValues(
			nextXfnValues(
				xfnValues,
				XFN_RELATIONSHIPS[ category ],
				value,
				isChecked
			)
		);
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
 * Inject the XFN section into the open link popover's Advanced settings.
 *
 * Core has no slot for extra controls in the link popover, so the section
 * mounts as its own React root inside the settings panel.
 */
function injectXFNControls() {
	// Wait for the popover's settings to render.
	setTimeout( () => {
		const linkControls = document.querySelector(
			'.block-editor-link-control'
		);
		const advancedToggle = linkControls?.querySelector(
			'.block-editor-link-control__tools .components-button'
		);
		if ( advancedToggle?.getAttribute( 'aria-expanded' ) !== 'true' ) {
			return;
		}
		const settingsPanel = linkControls.querySelector(
			'.block-editor-link-control__settings'
		);
		if (
			! settingsPanel ||
			settingsPanel.querySelector( '.xfn-collapsible-section' )
		) {
			return;
		}

		const selectedBlock = wp.data
			.select( 'core/block-editor' )
			.getSelectedBlock();
		const session = startSectionSession(
			linkControls,
			Boolean( selectedBlock && isBlockLevelLink( selectedBlock ) )
		);
		if ( ! session ) {
			return;
		}
		listenForApply( linkControls );

		const xfnContainer = document.createElement( 'div' );
		xfnContainer.className = 'xfn-collapsible-section';
		settingsPanel.appendChild( xfnContainer );

		const root = createRoot( xfnContainer );
		mountedRoots.set( xfnContainer, root );
		root.render(
			<XFNLinkSettings
				initialValues={ parseRelAttribute( session.rel ).xfn }
				onChange={ ( nextValues ) => {
					session.xfn = nextValues;
					enableApply( linkControls );
				} }
			/>
		);
	}, 100 );
}

/**
 * Whether a block is a link as a whole rather than holding inline links.
 *
 * @param {Object} block Block.
 * @return {boolean} True for block-level links.
 */
function isBlockLevelLink( block ) {
	const attributes = block.attributes ?? {};
	return (
		BLOCK_LEVEL_LINKS.includes( block.name ) ||
		attributes.hasOwnProperty( 'eventUrl' ) ||
		Boolean( attributes.url || attributes.href || attributes.eventUrl )
	);
}

/**
 * Let Apply be clicked when only XFN changed. Core keeps it aria-disabled
 * until one of its own fields changes.
 *
 * @param {Element} linkControls The link control.
 */
function enableApply( linkControls ) {
	const applyButton = linkControls.querySelector(
		'.block-editor-link-control__search-submit'
	);
	if ( applyButton ) {
		applyButton.removeAttribute( 'aria-disabled' );
		applyButton.removeAttribute( 'disabled' );
		applyButton.classList.add( 'xfn-apply-ready' );
	}
}

/**
 * React roots already carrying the Apply listener.
 */
const listeningRoots = new WeakSet();

/**
 * Listen for Apply on the React root that renders the link popover.
 *
 * The bubble listener is added after React's own on the same node, so it
 * runs after Core has handled the click or Enter, even when Core stops
 * the event from bubbling further. One listener per root, so reopening the
 * popover or its Advanced section never adds a second write.
 *
 * @param {Element} linkControls The link control.
 */
function listenForApply( linkControls ) {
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

	// Note the link control in the capture phase, while the DOM is intact:
	// by the bubble phase Core may have left edit mode and removed Apply.
	const controls = new WeakMap();
	const isSubmit = ( event ) => {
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
	};
	[ 'click', 'keydown' ].forEach( ( type ) => {
		root.addEventListener(
			type,
			( event ) => {
				if ( isSubmit( event ) ) {
					controls.set(
						event,
						event.target.closest( '.block-editor-link-control' )
					);
				}
			},
			true
		);
		root.addEventListener( type, ( event ) => {
			if ( controls.has( event ) ) {
				writeOnApply( controls.get( event ) );
			}
		} );
	} );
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

		return props;
	}
);

// Write XFN rel inside Core's own inline link changes.
wrapCoreLinkFormat();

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
