/**
 * WordPress dependencies
 */
import { __ } from '@wordpress/i18n';

/**
 * XFN Relationship definitions
 */
export const XFN_RELATIONSHIPS = {
	friendship: {
		type: 'radio',
		label: __( 'Friendship', 'link-extension-for-xfn' ),
		description: __(
			'Your friendship level (choose one)',
			'link-extension-for-xfn'
		),
		options: [
			{
				label: __( 'Contact', 'link-extension-for-xfn' ),
				value: 'contact',
			},
			{
				label: __( 'Acquaintance', 'link-extension-for-xfn' ),
				value: 'acquaintance',
			},
			{
				label: __( 'Friend', 'link-extension-for-xfn' ),
				value: 'friend',
			},
		],
	},
	physical: {
		type: 'checkbox',
		label: __( 'Physical', 'link-extension-for-xfn' ),
		description: __(
			'Have you met this person?',
			'link-extension-for-xfn'
		),
		options: [
			{
				label: __( 'Met', 'link-extension-for-xfn' ),
				value: 'met',
			},
		],
	},
	professional: {
		type: 'checkbox',
		label: __( 'Professional', 'link-extension-for-xfn' ),
		description: __(
			'Professional relationships',
			'link-extension-for-xfn'
		),
		options: [
			{
				label: __( 'Co-worker', 'link-extension-for-xfn' ),
				value: 'co-worker',
			},
			{
				label: __( 'Colleague', 'link-extension-for-xfn' ),
				value: 'colleague',
			},
		],
	},
	geographical: {
		type: 'radio',
		label: __( 'Geographical', 'link-extension-for-xfn' ),
		description: __(
			'Geographical relationship',
			'link-extension-for-xfn'
		),
		options: [
			{
				label: __( 'Co-resident', 'link-extension-for-xfn' ),
				value: 'co-resident',
			},
			{
				label: __( 'Neighbor', 'link-extension-for-xfn' ),
				value: 'neighbor',
			},
		],
	},
	family: {
		type: 'radio',
		label: __( 'Family', 'link-extension-for-xfn' ),
		description: __( 'Family relationship', 'link-extension-for-xfn' ),
		options: [
			{
				label: __( 'Child', 'link-extension-for-xfn' ),
				value: 'child',
			},
			{
				label: __( 'Parent', 'link-extension-for-xfn' ),
				value: 'parent',
			},
			{
				label: __( 'Sibling', 'link-extension-for-xfn' ),
				value: 'sibling',
			},
			{
				label: __( 'Spouse', 'link-extension-for-xfn' ),
				value: 'spouse',
			},
			{
				label: __( 'Kin', 'link-extension-for-xfn' ),
				value: 'kin',
			},
		],
	},
	romantic: {
		type: 'checkbox',
		label: __( 'Romantic', 'link-extension-for-xfn' ),
		description: __( 'Romantic relationships', 'link-extension-for-xfn' ),
		options: [
			{
				label: __( 'Muse', 'link-extension-for-xfn' ),
				value: 'muse',
			},
			{
				label: __( 'Crush', 'link-extension-for-xfn' ),
				value: 'crush',
			},
			{
				label: __( 'Date', 'link-extension-for-xfn' ),
				value: 'date',
			},
			{
				label: __( 'Sweetheart', 'link-extension-for-xfn' ),
				value: 'sweetheart',
			},
		],
	},
	identity: {
		type: 'checkbox',
		label: __( 'Identity', 'link-extension-for-xfn' ),
		description: __(
			'Is this your own content?',
			'link-extension-for-xfn'
		),
		options: [
			{
				label: __( 'Me', 'link-extension-for-xfn' ),
				value: 'me',
			},
		],
	},
};
