# Changelog

All notable changes to the Link Extension for XFN will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.3.0] - 2026-12-28

### Added

- Every `xfn/` ability declares `open_world`, the annotation WordPress 7.3 adds. It's true for `xfn/add-relationship` and `xfn/remove-relationship`, because saving a published post queues pingbacks, and for `xfn/suggest-relationship`, which can call an AI provider. It's false for the other six.
- Deleting the plugin removes its options and transients from every site in a network. It keeps your relationships: the `rel` values in posts, `_xfn_relationships`, `_xfn_meta_source` and Outpost's `_outpost_xfn`. Before this, the settings stayed in the database.

### Changed

- The Relationship Directory shows a read-only preview in the block editor. Change the search, filter and link limit settings in the sidebar.
- `xfn/get-relationships`, `xfn/get-meta-relationships` and `xfn/validate-relationships` declare `readonly`, so their REST run routes take GET. A POST to them now returns 405. `xfn/get-relationships` with no input scans the whole site.

### Fixed

- The Relationship Directory marks All as pressed before the page scripts load.
- The Relationship Directory's search box keeps its border and hint text visible in dark sections, on themes that set dark ink for form fields. The box is at least 44px tall.
- The relationship tooltip keeps its words when the link sits in a heading or paragraph whose background is clipped to its text, a WordPress 7.2 option. The tooltip used to show empty pills there.
- The five abilities that change a post answer 403 when the caller can't edit that post. They used to answer 200 with `success: false`, which looked like it worked (#75). PHP callers get a `WP_Error` instead of the array.
- `xfn/suggest-relationship` can use the site's AI provider. It called `wp_ai_client()`, a function WordPress doesn't have, so every suggestion came from the built-in guesses. It now calls `wp_ai_client_prompt()` (WordPress 7.0+), and only when the new `lexfn_enable_ai` option is on, because a prompt sends the URL and context to the provider and can cost money. Turn it on with `wp option update lexfn_enable_ai 1`. `0`, `false`, `no` and `off` keep it off.

## [1.2.0] - 2026-12-10

### Added

- Docs: the Works together page covers Games Collector: which XFN values fit gaming posts, why no game, publisher or catalog record is tagged for you, and what stays the same when Games Collector is removed.
- Daymark sources on Settings > Link Extension for XFN, shown while Daymark is active. Off by default. When on, the XFN Blogroll block adds the Daymark subscriptions and rel=me profile links you tick. A subscription is listed under Following with no `rel`, so following a feed never becomes an XFN relationship. A rel=me link is listed under `me` once, and skipped when a curated rel=me link has the same URL. Saving records each person's URL at that moment; if they change it in Daymark, the link stays off the page until you save again. A subscription that is inactive, deleted, or has login details or a token-like query in its site URL is left out.
- Turning the source off renders the curated Blogroll exactly as before and keeps your selection. Nothing in Daymark's subscriptions, user profiles or posts is written.
- Daymark's own Blogroll block, OPML file and `rel="blogroll"` link follow Daymark's settings, not this one. Daymark 0.23.0's Blogroll block lists every active subscription even when its OPML setting is off.
- A CI job that runs the Daymark tests against Daymark 0.23.0 with every outbound request blocked in process.

## [1.1.3] - 2026-11-16

### Added

- Block styles Pills (default) and Plain labels on the XFN Blogroll and Relationship Badge. A Blogroll grouped by relationship prints no pills, so both styles look the same there.
- CSS custom properties `--xfn-pill-bg`, `--xfn-pill-border` and `--xfn-pill-color` for pill colors, with the previous values as defaults. Override them from a selector that matches `.xfn-pill` with more than one class of specificity, such as `.wp-block-xfn-blogroll .xfn-pill`.
- Server-rendered editor previews for both blocks, and a forced-colors rule that keeps pill edges visible.
- A CI job that rebuilds the JavaScript and CSS and fails when `build/` differs from the sources.

### Changed

- The site-wide XFN scan (Blogroll, Badge, Directory, `xfn/get-relationships` without `post_id`) skips password-protected and non-public posts. Its cache clears on post saves, status changes, trash, untrash and delete, and drops any cached row whose post is no longer public.
- REST responses return `_xfn_relationships` as `[]` for a post that isn't published, password-free and publicly viewable, unless the caller can edit it.
- `xfn/get-meta-relationships` and per-post `xfn/get-relationships` refuse a non-public post for every caller, administrators included.
- Block versions are 1.1.3, so the block stylesheets get a new `?ver=`.

### Fixed

- The Relationship Badge is block-level, so it sits in the content column (#31).

### Removed

- `build/view.js`, `src/view.js` and `src/style.scss`: the front-end script was never enqueued.

## [1.1.2] - 2026-11-10

This is the first WordPress.org release since 1.0.5, so it also delivers 1.1.0 (GitHub only) through 1.1.1. No code changes.

### Changed

- readme.txt covers the three blocks, tooltips, the Outpost integration and the MCP abilities. It no longer says the plugin has no meta fields or loads no JavaScript on public pages: the `_xfn_relationships` post meta mirror and the tooltip script module and stylesheet (WordPress 7.0+) both exist.
- README.md, CONTRIBUTING.md and SUPPORT.md state WordPress 6.9+ (they said 6.4+); CONTRIBUTING.md states PHP 8.2+ (it said 7.4+); readme.txt states Node.js 18.12+ (it said 14+).
- README.md drops the removed floating toolbar and the lazy-loading claim.
- Screenshots 1, 5, 6 and 7 replaced with captures from WordPress 7.1.4.

## [1.1.1] - 2026-10-21

Version note: v1.1.0 was released on GitHub only on 2026-07-03; 1.0.6 to 1.0.8 followed it. 1.1.1 sits above every published version.

### Changed

- MCP exposure no longer depends on WP Pinch. The three read abilities (`xfn/get-relationships`, `xfn/validate-relationships`, `xfn/get-meta-relationships`) are public on the MCP Adapter's default server on every site; the writes and `xfn/suggest-relationship` (it can call an AI provider) carry an explicit `mcp.public: false`. Before, every XFN ability became public when WP Pinch was active, writes included, and none was public otherwise.

### Removed

- The WP Pinch integration: `XFN_Abilities_Manager::register_mcp_hooks()` and `filter_mcp_server_abilities()`, and the `wp_pinch_mcp_server_abilities` filter callback.

## [1.0.8] - 2026-09-24

### Fixed

- The Relationship Directory block's `<input type="search">` had no associated label, relying on the placeholder alone. A `wp_unique_id()`-generated id now links a `.screen-reader-text` `<label>` to the input via `for`.
- Frontend XFN tooltips were not associated with their trigger link for assistive tech. Each anchor now carries `aria-describedby` pointing at its tooltip's `wp_unique_id()`-generated id, and the tooltip carries a literal `hidden` attribute alongside the existing `data-wp-bind--hidden`, so it stays hidden before hydration and with JavaScript disabled.
- Tooltips disappeared the instant the pointer left the anchor to move toward the tooltip itself, and `pointer-events: none` made them unreachable even if a user tried — a WCAG 1.4.13 (hoverable content) failure. The `data-wp-on--mouseenter`/`data-wp-on--mouseleave` directives moved from the anchor to the wrapping `.xfn-tooltip-wrap` span, `pointer-events: none` was removed, and the tooltip now wraps (`max-width: min(20rem, 90vw); white-space: normal;`) instead of forcing `white-space: nowrap`.
- The family-relationship pills (child, parent, sibling, spouse, kin) rendered `#c75000` text on `#fff4ec` at 11px — 4.24:1 contrast, below the 4.5:1 WCAG AA floor for small text. Color is now `#9a3f00` at `0.75rem`.
- The Relationship Directory's filter chips didn't expose their pressed state to assistive tech and were smaller than the 24x24px minimum target size. They now bind `aria-pressed` to the active filter, and `min-height`/`min-width: 24px` were added. A screen-reader-only `role="status"` region now announces "N relationships shown" as the search or filter changes, backed by a new `resultsText` derived state in the Interactivity store.
- Blogroll, Relationship Directory, and Relationship Badge showed the raw URL as link text, which screen readers read out character by character. Visible link text now shows the host and path via `wp_parse_url()` (e.g. `example.com/about`); the underlying `href` is unchanged.

## [1.0.7] - 2026-09-22

### Fixed

- The 1.0.6 throttle on `xfn/suggest-relationship` incremented its per-user counter (`get_transient`/`set_transient`) before checking `function_exists( 'wp_ai_client' )`, so it also counted and capped calls that never reached a provider and fell straight through to the free local heuristics. The increment now happens only inside the AI branch, immediately before the provider call, so heuristic-only calls are never counted or limited. That branch is reachable only on a site that supplies its own `wp_ai_client()` function — WordPress core does not ship one; core ships `wp_ai_client_prompt()`. The throttle and the prompt quoting below are defense in depth for sites that add that integration, not a fix for a live exposure on courtneyr.dev or any stock WordPress install.
- The rate-limit key was a sliding window: `set_transient()` refreshed the expiry on every hit, so a caller who kept requesting at least once per hour would never actually be capped for a clock hour. The key is now bucketed by hour (`'xfn_suggest_rl_' . $user_id . '_' . floor( time() / HOUR_IN_SECONDS )`) with a `HOUR_IN_SECONDS` TTL, so the cap is 20 requests per clock hour.
- `context` was truncated with `substr( $context, 0, 500 )`, which counts bytes; a multi-byte character straddling the cutoff could be cut in half. It now uses `mb_substr( $context, 0, 500 )`, truncating by character.
- `execute_suggest_relationship()` had no native return type despite its docblock already declaring `@return array|\WP_Error`; it is now declared `array|\WP_Error` to match.

## [1.0.6] - 2026-09-22

### Fixed

- `xfn/suggest-relationship` required only `read`, so any authenticated user — not just someone who could edit content — could trigger the AI provider call behind it, with no cap on how often. The permission callback now requires `edit_posts`, matching the other content abilities in this file. The execute callback also caps callers at 20 requests per hour via a per-user transient, returning a `WP_Error` with `status => 429` once the cap is hit. The `url` and `context` inputs are now sanitized with `esc_url_raw()` and `wp_strip_all_tags()` before they reach the AI prompt, and `context` has its quote marks and line breaks stripped and is capped at 500 characters, closing a prompt-injection path where an unescaped quote in either input could break out of the quoted prompt string.

## [1.0.5] - 2026-08-20

### Changed

- The activation gate now enforces **PHP 8.2**, matching the `Requires PHP` header and the
  `>=8.2` composer constraint. It previously checked for 7.4 and would not have blocked PHP 8.0
  or 8.1 on its own. In practice WordPress reads the 8.2 header and refuses activation below it,
  so the weaker guard was masked rather than harmful — but the two disagreed in source, and the
  guard's error message advertised the wrong floor. Verified at the boundary: 8.1.31 is blocked,
  8.2.0 is allowed.
- **Tested up to WordPress 7.1.** Verified against WordPress 7.1 final on PHP 8.2.32 with `WP_DEBUG` and `SCRIPT_DEBUG` enabled: the PHPUnit suite passes (90 tests: 22 unit, 68 integration), PHPStan level 5 and PHPCS report no errors, all nine `xfn/*` abilities register under core's name grammar, the three blocks and four editor scripts register with every dependency resolving, and the Interactivity tooltip module and stylesheet both serve. No PHP notices or deprecations were raised. The supported floor stays at 6.9. The Interactivity tooltip gate stays at 7.0 and up — 7.1 satisfies it, so tooltips are on.

### Fixed

- The meta-backed abilities in `XFN_Core_Abilities` now register. Their names used underscores (`xfn/set_relationships`), and core's `WP_Abilities_Registry::register()` only accepts `/^[a-z0-9-]+\/[a-z0-9-]+$/`, so each was refused with a `_doing_it_wrong()` notice and nothing else — invisible with `WP_DEBUG` off. They are now `xfn/set-meta-relationships`, `xfn/get-meta-relationships`, `xfn/add-meta-relationship`, and `xfn/remove-meta-relationship`. The `-meta` qualifier is load-bearing: `XFN_Content_Abilities` already owns `xfn/get-relationships` and its siblings, and two abilities cannot share a name. No aliases, since the underscored names never registered.
- Three abilities declared `meta.mcp.type = resource` without a `meta.mcp.uri`, which `RegisterAbilityAsMcpResource` treats as fatal, so every WordPress load logged three errors from `McpResource::fromAbility`. A resource read only ever receives the JSON-RPC envelope, so an ability that needs caller input cannot work as one: `xfn/validate-relationships` requires `rels` and `xfn/suggest-relationship` requires `url`, and both are tools now. `xfn/get-relationships` keeps resource status and resolves at `xfn://relationships`, since `post_id` is optional and the no-`post_id` branch already scans every published post.
- The `wp_pinch_mcp_server_abilities` filter appended every declared XFN name unconditionally, including names core had refused at registration, and mcp-adapter logged one missing-ability error per name while building its tool list. The filter now checks `wp_has_ability()` and advertises only names actually registered, leaving incoming entries untouched.
- The five content abilities passed a top-level `type` property, which is not one of `WP_Ability`'s properties. Core discarded it and emitted a `_doing_it_wrong()` notice on every request that touched the registry. The tool/resource distinction now lives at `meta.mcp.type`, matching Post Formats for Block Themes.

### Removed

- The meta-backed `validate_relationships` ability. It took the same `rels` input as the content-backed `xfn/validate-relationships` and ran a strict subset of its checks, since content validation also rejects values outside the XFN 1.1 vocabulary. Dropped rather than renamed alongside the other four.

### Added

- `AbilitiesManagerTest` covers the MCP advertisement filter: only registered names are advertised, unregistered ones are dropped, and entries added by other plugins pass through untouched.
- `AbilitiesRegistrationTest` asserts every declared ability is present in `wp_get_abilities()` after init, that declared names are unique and satisfy core's grammar, and that the declared list and the registry agree in both directions.

### Planned Features

- User preferences for default collapsible states
- Customizable animation speeds
- Additional relationship validation rules
- REST API endpoint for XFN management
- Block pattern library with XFN examples
- Import/export functionality for XFN settings

## [1.0.4] - 2026-07-10

> **Version renumbering.** WordPress.org never published 1.1.0 (its listing continues from 1.0.3), so the public line resumes at 1.0.4. The 1.1.0 entry below records a GitHub-only release; everything in it ships to WordPress.org as part of 1.0.4.

### Fixed

- readme.txt header uses the standard `Contributors:` field — the nonstandard `Developers:` field kept WordPress.org from showing the plugin author
- The editor scripts declared by the Blogroll, Relationship Badge, and Relationship Directory blocks (`blocks/*/index.js`) now actually build and ship — every `block.json` declared an `editorScript`, but the old webpack config never emitted them
- Build system rebuilt on `@wordpress/scripts` native script-modules support (`WP_EXPERIMENTAL_MODULES`) — the hand-rolled config shared plugin instances between the script and module passes, forcing the script compile into module mode and breaking clean builds
- `deploy-to-wordpress-org.sh` reads the release version from readme.txt's stable tag instead of a hardcoded value

### Removed

- The "Floating Toolbar Button" setting. It was advertised from 1.0.x but the toolbar button it promised was never implemented — the checkbox did nothing. The Link Advanced panel (always on) and the Inspector Controls panel cover the same relationships. A leftover `enable_floating_toolbar` key in `xfn_link_extension_options` is ignored.
- The unused `xfn_link_extension` nonce from the editor script's localized data — no endpoint ever verified it.

### Changed

- Requires WordPress 6.9 or newer (script modules and the guarded Abilities API integration need it); tested up to 7.0
- The distributed plugin ships compiled build output only; uncompiled source stays in the GitHub repository

## [1.1.0] - 2026-07-03

### Added

- **Outpost mp-xfn bridge adapter** — consumes the `_outpost_xfn` post meta written by Outpost's Micropub endpoint, mirrors relationships into XFN metadata, and syncs `rel` attributes into post content immediately on save (completes the XFN wire-through)

### Fixed

- **Tooltips restored** — the Interactivity view module (`build/interactivity/tooltip.js`) was never built or committed, leaving tooltips inert on every 1.0.3 install; the built module now ships with the plugin
- Anchors nested inside multiple block levels were wrapped with duplicate tooltip markup, once per enclosing block
- `wp_http_validate_url()` misuse in the meta mirror dropped relationships for unresolvable hosts and offline saves

### Technical

- Canonical WordPress coding-standards ruleset adopted repo-wide, with a real PHPStan gate in CI

## [1.0.3] - 2024-12-09

### Fixed

- **WordPress Playground blueprint now works correctly**
  - Fixed JSON structure to use `runPHPWithOptions` with environment variables
  - Disabled WordPress content filters to preserve XFN rel attributes
  - Changed demo page to published status (was draft)
  - Set landing page to `/xfn-demo/` for immediate demo access
  - Added `login: true` for automatic authentication
  - Button blocks now correctly include rel attribute in rendered HTML (not just metadata)

### Improved

- **Enhanced demo content**
  - Added visual indicators (emojis) for better readability
  - Included comprehensive testing instructions
  - Added table showing expected XFN results
  - Improved inline link examples with multiple XFN attributes
  - Better explanation of how to inspect XFN in browser DevTools

### Technical

- Blueprint now uses proper WordPress Playground best practices
- Content preserved exactly as authored without filter modifications
- CORS-enabled development server for local blueprint testing

## [1.0.2] - 2024-12-09

### Added

- **Embed block support**: XFN relationships now work with all embed blocks (YouTube, Twitter, WordPress, etc.)
  - Added `core/embed` to supported blocks list in Inspector Controls
  - Server-side filter injects XFN attributes into frontend HTML
  - Embeds with links get `rel="..."` attribute
  - Embeds without links get `data-xfn-rel="..."` on figure element
- **WordPress Playground blueprint**: Live preview now available on WordPress.org
  - Comprehensive demo post with inline links, buttons, and embeds
  - Auto-enables Inspector Controls for immediate testing
  - Shows multiple XFN attributes on various block types
  - Includes instructions for inspecting XFN in browser
- **Documentation updates**: All docs now mention embed block support
  - Updated readme.txt and README.md
  - Added embed block section to "Integration with Popular Blocks"
  - Updated Quick Start guides to include embed blocks

### Fixed

- Blueprint.json now in correct location (`assets/blueprints/`) for WordPress.org
- Embed blocks now properly output XFN relationships to frontend HTML

### Technical

- Added `xfn_render_embed_block()` filter function
- Hooks into `render_block` to modify embed output
- Properly sanitizes and combines XFN with existing rel attributes
- Handles both linked and non-linked embed types

## [1.0.0] - 2024-12-08

### Added

- **Initial release** of Link Extension for XFN
- **Comprehensive user documentation** in `docs/` directory:
  - Getting Started guide with XFN overview and quick start
  - Plugin Settings guide for configuring interface options
  - Paragraph Links guide for inline text links
  - Button Links guide for Button block XFN
  - Image Links guide for clickable images
  - Other Block Links guide for Navigation, Site Logo, and more
- **Complete XFN 1.1 specification support** with all relationship categories:
  - Friendship relationships (contact, acquaintance, friend)
  - Physical relationships (met)
  - Professional relationships (co-worker, colleague)
  - Geographical relationships (co-resident, neighbor)
  - Family relationships (child, parent, sibling, spouse, kin)
  - Romantic relationships (muse, crush, date, sweetheart)
  - Identity relationships (me)
- **Triple interface integration** for maximum flexibility:
  - Floating Toolbar with XFN button and collapsible interface
  - Inspector Controls with comprehensive relationship panels
  - Link Advanced Panel with collapsible XFN section
- **Modern collapsible interface design** with:
  - Smooth expand/collapse animations
  - Count badges showing active relationship numbers
  - Visual relationship pills with color coding
  - Clean toggle buttons matching WordPress design patterns
- **Intelligent relationship management**:
  - Button groups for mutually exclusive relationships
  - Multi-selection support for compatible relationships
  - Real-time validation preventing invalid combinations
  - Automatic mutual exclusivity enforcement (friendship, geographical, family categories)
- **Seamless WordPress integration**:
  - Works with all link-supporting blocks (Paragraph, Button, Navigation, List, etc.)
  - Compatible with Post Editor and Site Editor
  - Preserves existing rel attributes (nofollow, noopener, noreferrer)
  - No configuration required - works immediately after activation
- **Accessibility excellence**:
  - Full keyboard navigation (Tab, Space, Enter, Arrow keys)
  - Comprehensive ARIA labels and descriptions
  - Screen reader support (NVDA, JAWS, VoiceOver tested)
  - High contrast mode compatibility
  - Proper focus management and visual indicators
  - WCAG 2.2 AA compliance
- **Performance optimization**:
  - Lightweight JavaScript bundle under 15KB gzipped
  - Lazy-loaded collapsible sections
  - No frontend performance impact (editor-only)
  - Uses WordPress core components for consistency
  - Smooth CSS animations without performance penalties
- **Developer-friendly features**:
  - Helper functions for relationship management
  - Rel attribute parsing and combination utilities
  - Relationship validation functions
  - Sanitization functions for security
  - Clean, well-documented code following WordPress standards
- **Internationalization**:
  - Translation-ready with all strings wrapped in translation functions
  - Text domain: `link-extension-for-xfn`
  - Support for WordPress translation system
- **Security features**:
  - Proper escaping of all output
  - Nonce verification for AJAX requests
  - Validation of relationship combinations
  - Sanitization of rel attribute values
  - Capability checks for admin functions

### Fixed

- **Panel synchronization** - Inspector sidebar and floating toolbar now display identical XFN values for block-level links
- **Block attribute reading** - Button, Image, and other block-level links now correctly read rel attributes from block attributes instead of HTML content
- **Inspector panel visibility** - XFN Relationships panel now opens by default for Button, Image, and Navigation blocks for improved discoverability

### Changed

- **Enhanced source code documentation** - Updated readme.txt with explicit documentation about uncompiled source code location, build tools, and GitHub repository
- **User documentation** - Replaced single USER-GUIDE.md with comprehensive docs/ directory containing separate guides for each link type

### Technical Implementation

- **PHP Version**: 7.4+ required
- **WordPress Version**: 6.4+ required
- **Build System**: @wordpress/scripts v30.15.0
- **Components**: Uses WordPress core UI components
- **Data Storage**: Standard HTML rel attributes (no custom tables)
- **Architecture**: Singleton pattern with clean separation of concerns

### Browser Support

- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+
- Modern browsers with ES6 support

### Block Compatibility

Tested and confirmed working with:

- Paragraph block (inline links)
- Button block
- Navigation block
- List block
- Cover block
- Media & Text block
- All other blocks supporting the link interface

---

## Version Number Guidelines

This project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html):

- **MAJOR version (X.0.0)**: Incompatible API changes or breaking changes
- **MINOR version (1.X.0)**: New features added in a backward-compatible manner
- **PATCH version (1.0.X)**: Backward-compatible bug fixes

## Types of Changes

- **Added**: New features
- **Changed**: Changes to existing functionality
- **Deprecated**: Soon-to-be removed features
- **Removed**: Removed features
- **Fixed**: Bug fixes
- **Security**: Security improvements or fixes

## Reporting Issues

If you discover any bugs or have feature requests, please report them on:

- [GitHub Issues](https://github.com/courtneyr-dev/link-extension-for-xfn/issues)
- [WordPress.org Support Forum](https://wordpress.org/support/plugin/link-extension-for-xfn/)

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines on how to contribute to this project.

---

[Unreleased]: https://github.com/courtneyr-dev/link-extension-for-xfn/compare/v1.0.3...HEAD
[1.0.3]: https://github.com/courtneyr-dev/link-extension-for-xfn/compare/v1.0.2...v1.0.3
[1.0.2]: https://github.com/courtneyr-dev/link-extension-for-xfn/compare/v1.0.0...v1.0.2
[1.0.0]: https://github.com/courtneyr-dev/link-extension-for-xfn/releases/tag/v1.0.0
