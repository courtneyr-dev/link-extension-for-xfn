/**
 * Jest runs the React component tests (src/test/*.spec.js) in jsdom.
 * Node's built-in runner keeps the plain-module tests (src/test/*.test.js).
 */
module.exports = {
	testEnvironment: 'jsdom',
	testMatch: [ '<rootDir>/src/test/**/*.spec.js' ],
	setupFiles: [ '<rootDir>/src/test/jest-setup.js' ],
	transform: {
		'\\.m?[jt]sx?$': [
			'babel-jest',
			{ presets: [ '@wordpress/babel-preset-default' ] },
		],
	},
	// uuid and some @wordpress .mjs files ship only as ES modules; compile
	// those and leave the rest of node_modules as it is.
	transformIgnorePatterns: [ '/node_modules/(?!uuid/)(?!.*\\.mjs$)' ],
};
