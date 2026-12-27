=== Link Extension for XFN ===

Contributors:      courane01
Tags:              xfn, links, relationships, accessibility, gutenberg
Tested up to:      7.2
Stable tag:        1.3.0
License:           GPLv2 or later
License URI:       https://www.gnu.org/licenses/gpl-2.0.html
Requires at least: 6.9
Requires PHP:      8.2

Mark how you know the people you link to. Adds XFN relationship options to editor links, plus blogroll, badge, and directory blocks.

== Description ==

The XFN Relationship Link Extension seamlessly integrates XFN (XHTML Friends Network) relationship options into WordPress's native link interface. This plugin enhances every block that supports links—including Paragraph, Button, Navigation, List, and more—with comprehensive relationship tagging capabilities through an intuitive collapsible interface.

XFN is a simple way to represent human relationships using hyperlinks. By adding XFN relationships to your links, you can indicate how you're connected to the people and organizations you link to, creating a more semantic and meaningful web.

## Key Features

### Complete XFN 1.1 Specification Support
This plugin implements the full XFN 1.1 specification with all relationship categories:

* **Friendship relationships**: contact, acquaintance, friend
* **Physical relationships**: met (have you met this person?)
* **Professional relationships**: co-worker, colleague
* **Geographical relationships**: co-resident, neighbor
* **Family relationships**: child, parent, sibling, spouse, kin
* **Romantic relationships**: muse, crush, date, sweetheart
* **Identity relationships**: me (link to yourself)

### Dual Interface Integration with Collapsible Design
The plugin provides XFN controls in two convenient locations, both featuring a clean collapsible interface:

* **Link Advanced Panel** (Always enabled): Collapsible XFN section in link popovers for inline links - works immediately after installation
* **Inspector Controls** (Optional): Panel in the block sidebar for Button, Image, Navigation Link, Site Logo, Post Title, Query Title, and Embed blocks, plus other blocks with a link URL attribute - enable in Settings → Link Extension for XFN

### Blocks and frontend display

* **XFN Blogroll**: lists every XFN-tagged link on the site, grouped by relationship or domain.
* **Relationship Badge**: shows the relationships for one URL as pills.
* **Relationship Directory**: a searchable list with relationship filters.
* **Tooltips** (WordPress 7.0+): hover or focus an XFN link to see its relationships.

The Blogroll and Relationship Badge offer two block styles, Pills (default) and Plain labels; a Blogroll grouped by relationship prints no pills, so it looks the same in both styles.
Pills and the block text, borders, and filters take their colors and type from the active theme, and each block offers color, typography, spacing, and border controls. Themes can recolor pills with the custom properties `--xfn-pill-bg`, `--xfn-pill-border` and `--xfn-pill-color`, on `.xfn-pill` or per relationship (`.xfn-pill-friend`, `.xfn-pill-met`, and so on).

### For developers and AI clients

* Nine `xfn/*` abilities register with the Abilities API. Three read abilities (`xfn/get-relationships`, `xfn/validate-relationships`, `xfn/get-meta-relationships`) are public on the MCP Adapter's default server. The writes and `xfn/suggest-relationship` are not.
* `xfn/suggest-relationship` guesses from the URL and context on your own site. To use the AI provider set up in WordPress 7.0+ instead, turn it on with `wp option update lexfn_enable_ai 1`. It then sends the URL and up to 500 characters of context to that provider, at most 20 times per user per hour. WordPress adds your site's address and WordPress version to the request. Off by default.
* Outpost's Micropub `mp-xfn` property becomes XFN relationships on the matching link.

### Seamless Integration with WordPress
The plugin extends the existing link interfaces without disrupting your workflow:

* Works with Paragraph, Button, Navigation, List, Embed, and all other link-supporting blocks
* Compatible with both Post Editor and Site Editor
* Preserves existing rel attributes (nofollow, noopener, noreferrer)
* No configuration required - works immediately after activation
* Clean collapsible interface matches WordPress design patterns

### Advanced User Interface with Collapsible Sections
The relationship selection interface is designed for optimal usability with modern collapsible design:

* **Collapsible XFN sections**: Clean toggle buttons with expand/collapse animation
* **Visual relationship pills**: Labeled indicators show active relationships at a glance
* **Count badges**: Quickly see how many relationships are active without expanding
* **Intelligent grouping**: Related options are logically organized by category within sections
* **Button groups**: Modern toggle-style buttons for easy relationship selection
* **Mutual exclusivity**: Button groups prevent conflicting relationships (e.g., can't be both "friend" and "acquaintance")
* **Multi-selection support**: Checkbox-style groups allow multiple compatible relationships
* **Real-time validation**: Prevents invalid relationship combinations
* **Smooth animations**: Fluid expand/collapse transitions

## How to Add XFN Relationships to Links

### Quick Start

After installation, XFN options are immediately available for inline links (links within paragraphs, headings, lists).

To use XFN with block-level links (Button, Image, Navigation Link, Site Logo, Post Title, Query Title, Embed), go to **Settings → Link Extension for XFN** and enable **Inspector Controls**.

### Method 1: Using Link Advanced Panel (Always Available)
1. Create or edit an inline link in any block (Paragraph, List, etc.)
2. In the link popover, click "Advanced" to expand additional options
3. Find the "XFN" collapsible section and click to expand
4. Select relationships using the organized button groups
5. See your active relationships in the summary pills
6. Click "Apply" to save your XFN relationships

### Method 2: Using Inspector Controls (Enable in Settings)
1. Go to Settings → Link Extension for XFN and enable Inspector Controls
2. Select a Button, Image, Navigation Link, or Embed block (or another block with a link URL)
3. Look in the right sidebar - "XFN Relationships" panel opens by default
4. Select relationships using radio buttons and checkboxes organized by category
5. Relationships save automatically as you select them
6. View active relationships in the summary section as labeled pills

## Understanding XFN Relationship Categories

### Friendship Relationships (Choose One)
These are mutually exclusive - you can only select one friendship level per person:

* **contact**: Someone you know how to get in touch with
* **acquaintance**: Someone you've met but don't know well
* **friend**: Someone you consider a friend

### Physical Meeting
* **met**: Check this if you've met this person face-to-face

### Professional Relationships (Multiple Allowed)
* **co-worker**: Someone you work with at the same company
* **colleague**: Someone in your professional field or industry

### Geographical Relationships (Choose One)
* **co-resident**: Someone who lives in the same residence
* **neighbor**: Someone who lives nearby

### Family Relationships (Choose One)
* **child**: Your child
* **parent**: Your parent
* **sibling**: Your brother or sister
* **spouse**: Your husband, wife, or domestic partner
* **kin**: Other family relation

### Romantic Relationships (Multiple Allowed)
* **muse**: Someone who inspires you
* **crush**: Someone you have romantic feelings for
* **date**: Someone you're dating
* **sweetheart**: Someone you have a romantic relationship with

### Identity
* **me**: A link to your own content or profiles

## Integration with Popular Blocks

### Button Block
Use the Inspector Controls for quick relationship assignment. The XFN Relationships panel opens by default, letting you select relationships that save automatically.

### Navigation Block
Enhance your site navigation with relationship context using the Inspector Controls. Mark links to your social profiles, partner sites, or affiliated organizations with the organized collapsible interface.

### Embed Block
Add semantic meaning to embedded content from YouTube, Twitter, and other platforms. Use the Inspector Controls to indicate relationships with embedded content creators, marking videos from colleagues, friends, or your own channels. Perfect for blogrolls, resource pages, and content aggregation.

### Paragraph Block (Inline Links)
For inline links within paragraph content, use the collapsible XFN section in the link popover's Advanced area to add relationship context without overwhelming the interface.

### List Block
Build relationship-rich link lists using the Link Advanced Panel for inline links or Inspector Controls for block-level links. The collapsible sections make it easy to manage multiple relationships across list items.

### Cover Block and Media & Text Block
Use the Link Advanced Panel to add relationship context to links inside their text.

## Technical Implementation

### Source Code & Build Tools

**This plugin uses build tools to compile and optimize code for production.**

All uncompiled, human-readable source code is publicly available in the `src/` directory of the GitHub repository (the distributed plugin ships only the compiled `build/` output).

**Source files (uncompiled):**
* JavaScript: `src/index.js` (main plugin logic)
* Styles: `src/editor.scss` (editor styles)
* Additional: `src/edit.js`, `src/save.js`

**Compiled files (production):**
* JavaScript: `build/index.js`
* Styles: `build/index.css`, `build/index-rtl.css`

**Build tools:**
* Build system: WordPress Scripts (webpack-based)
* Required: Node.js 18.12+ and npm
* Build command: `npm run build`
* Development mode: `npm start` (watches for file changes)

**How to rebuild from source:**
1. Clone or download from GitHub: https://github.com/courtneyr-dev/link-extension-for-xfn
2. Install dependencies: `npm install`
3. Build production files: `npm run build`
4. Output will be in the `build/` directory

**GitHub repository (complete source):** https://github.com/courtneyr-dev/link-extension-for-xfn

### Rel Attribute Management
The plugin intelligently manages the HTML rel attribute:

* Combines XFN relationships with existing rel values
* Preserves SEO-important attributes like nofollow
* Maintains security attributes like noopener and noreferrer
* Uses space-separated format per HTML specification
* Validates relationship combinations to prevent conflicts

### Data Persistence
* Relationships live in the standard HTML rel attribute of each link
* The plugin also keeps a `_xfn_relationships` post meta mirror, which its abilities and the Outpost integration use
* No custom database tables
* Compatible with all WordPress import/export tools
* Relationships survive theme changes and plugin deactivation

### Performance Optimized
* Editor script under 6KB gzipped
* On WordPress 7.0+, a small tooltip script module and stylesheet load only on pages that contain XFN links
* Uses WordPress core components for consistency
* Smooth animations without performance penalties

## Migration from Other XFN Plugins

If you're migrating from another XFN plugin:

1. **Classic Editor plugins**: Existing rel attributes in saved content are kept; this plugin does not import other plugins' post meta
2. **Custom rel attributes**: Any existing rel values are maintained
3. **Manual XFN**: Manually entered XFN relationships in rel attributes work immediately

## Frequently Asked Questions

### Where can I access XFN relationship options?

XFN controls are available in two locations, both featuring collapsible interfaces:
1. **Link Advanced Panel** (Always available): In the Advanced section of inline link popovers as a collapsible "XFN" section
2. **Inspector Controls** (Enable in Settings): In the block settings sidebar under "XFN Relationships" panel for Button, Image, Navigation Link, Site Logo, Post Title, Query Title, and Embed blocks, plus other blocks with a link URL attribute

### Why use a collapsible interface?

The collapsible design keeps the interface clean and uncluttered while providing full access to XFN features:
* **Count badges** show active relationships at a glance
* **Expand only when needed** to reduce visual noise
* **Consistent with WordPress design** patterns
* **Accessible** with proper ARIA states
* **Mobile friendly** with touch-optimized toggles

### What is XFN and why should I use it?

XFN (XHTML Friends Network) is a simple way to represent human relationships using hyperlinks. It adds semantic meaning to your links by describing how you're connected to the people and organizations you link to. This creates a richer, more meaningful web where relationships between people and content are explicit.

### Does the collapsible interface affect accessibility?

No, the collapsible interface enhances accessibility by:
* **Reducing cognitive load** by showing only relevant information
* **Providing proper ARIA states** for screen readers
* **Supporting full keyboard navigation** including expand/collapse
* **Maintaining focus management** when sections open and close
* **Offering visual and semantic cues** about content state

### Does this affect my SEO or page speed?

No negative impact on either. The plugin adds standard HTML rel attributes that search engines understand. The editing interface loads only in the block editor. On WordPress 7.0 and later, pages that contain XFN links also load a small tooltip script module and stylesheet. Turn tooltips off with `add_filter( 'xfn_feature_flag_interactivity', '__return_false' );`.

### Can I use this with Classic Editor?

This plugin is designed for the Gutenberg block editor (WordPress 6.9+). For Classic Editor, you would need a different XFN plugin or manually add rel attributes to your links.

### What happens if I deactivate the plugin?

Your XFN relationships remain in your content as standard rel attributes. They just won't be editable through the collapsible user interface anymore. Your content is never damaged or modified.

### Can I control which sections are expanded by default?

Currently, all collapsible sections start in the collapsed state to maintain a clean interface. We're considering user preferences for default states in future versions.

### Does this work with all themes?

Yes! XFN relationships are standard HTML attributes that work with any theme. The editing interface uses WordPress core components and follows WordPress design patterns for consistency across all admin themes.

### Can I customize the collapsible behavior?

The current version provides the standard collapsible behavior. We're considering customization options for animation speed and default states based on user feedback.

### Is this compatible with page builders?

This plugin works with the native WordPress block editor. Compatibility with third-party page builders depends on whether they use WordPress's standard link interface and support collapsible components.

### How do I see the XFN relationships on my published pages?

XFN relationships appear in the HTML rel attribute of links. You can view them by inspecting the page source or using browser developer tools. They're primarily for semantic markup rather than visual display.

### Can I use this for business relationships?

Absolutely! XFN includes professional relationships (co-worker, colleague) and can be used to indicate business partnerships, vendor relationships, and professional networks. The collapsible interface makes it easy to manage multiple professional relationships.

## Troubleshooting

### What happened to the "Floating Toolbar Button" setting?

Removed in 1.0.4: the checkbox existed in earlier versions but the toolbar button it described was never implemented, so it did nothing. The two working interfaces — the link popover's Advanced panel (always on) and the optional Inspector Controls panel — cover the same relationships.

### Tooltips don't appear on the frontend

Frontend relationship tooltips require WordPress 7.0 or later. On WordPress 6.9 and earlier they stay off by design; your rel attributes are still saved and published.

### XFN section won't expand in link popover

1. **Check Advanced section**: XFN options appear when you click "Advanced" in the link popover, then look for the "XFN" toggle
2. **Try clicking the toggle**: The XFN section requires an additional click to expand
3. **Verify in block editor**: Plugin only works with Gutenberg blocks, not Classic Editor
4. **Check browser console**: Look for JavaScript errors that might prevent interaction

### Collapsible sections not animating smoothly

1. **Check browser compatibility**: Ensure you're using a modern, supported browser
2. **Verify CSS loading**: Check that plugin stylesheets are loading properly
3. **Test in incognito mode**: Rule out browser extension interference
4. **Disable other plugins**: Test for plugin conflicts by temporarily disabling other plugins

### Count badges not updating

1. **Try refreshing**: Sometimes a page refresh resolves display issues
2. **Check JavaScript console**: Look for errors that might prevent updates
3. **Test relationship changes**: Make sure you're actually changing relationships
4. **Verify plugin activation**: Ensure the plugin is properly activated

### Relationships not saving properly

1. **Check browser console**: Look for JavaScript errors that might prevent saving
2. **Verify user permissions**: Ensure you have permission to edit the content
3. **Test with default theme**: Temporarily switch to a default WordPress theme
4. **Disable other plugins**: Test for plugin conflicts by temporarily disabling other plugins

### Keyboard navigation issues with collapsible sections

1. **Test tab order**: Use Tab key to navigate to toggle buttons
2. **Try space/enter**: Space or Enter should expand/collapse sections
3. **Use arrow keys**: Arrow keys work within expanded button groups
4. **Check browser settings**: Ensure keyboard navigation is enabled in browser settings

### Screen reader compatibility with collapsible interface

1. **Know what is built in**: Each section toggle is a button that tells screen readers whether its section is open
2. **Check expansion announcements**: Section state changes should be announced
3. **Verify ARIA states**: All collapsible elements should have proper ARIA attributes
4. **Update screen reader**: Ensure you're using a current version of your screen reader

## Changelog

= 1.3.0 =
* Added: the Relationship Directory shows a read-only preview in the block editor. Change its search, filter and link limit settings in the sidebar.
* Added: deleting the plugin removes its settings and caches, on every site of a network. Your relationships stay in your posts.
* Fixed: the Relationship Directory's search box keeps its border and hint text visible in dark sections, and All shows as selected before the page scripts load.
* Fixed: relationship tooltips keep their words on a heading or paragraph whose background is clipped to its text, a WordPress 7.2 option.
* Fixed: `xfn/suggest-relationship` can use the AI provider set up in WordPress 7.0+. It's off until you run `wp option update lexfn_enable_ai 1`, because it sends the URL and context to that provider and can cost money.
* Fixed: the five abilities that change a post answer 403 when the caller can't edit that post. They used to answer 200 with `success: false`.
* Changed: `xfn/get-relationships`, `xfn/get-meta-relationships` and `xfn/validate-relationships` take GET requests in the REST API. A POST to them now returns 405.

= 1.2.0 =
* Added: Optional Daymark sources in Settings > Link Extension for XFN to include selected Daymark subscriptions and rel=me profile links in the XFN Blogroll block (off by default).
* Added: Games Collector documentation on the Works together page.
* Tested with WordPress 7.2.

= 1.1.3 =
* New: the XFN Blogroll and Relationship Badge blocks have two block styles, Pills (default, the existing look) and Plain labels (relationships as plain text). A Blogroll grouped by relationship prints no pills, so it looks the same in both styles.
* New: pill colors are CSS custom properties (`--xfn-pill-bg`, `--xfn-pill-border`, `--xfn-pill-color`) with the same default values. Each relationship class sets them on the pill, so a theme overrides them from a selector such as `.wp-block-xfn-blogroll .xfn-pill`.
* Fixed: the Relationship Badge sits in the content column instead of at the page edge. Both blocks show a server-rendered preview in the editor.
* Privacy: the Blogroll, Relationship Badge, Relationship Directory and `xfn/get-relationships` list links only from published, password-free, publicly viewable posts, and stop listing a post as soon as it changes status. The REST API returns `_xfn_relationships` for a password-protected post only to users who can edit it. `xfn/get-meta-relationships` and `xfn/get-relationships` with a `post_id` refuse a non-public post for every caller.
* Removed: an unused front-end script (`build/view.js`). No page loaded it, because the block that declared it is never registered.

= 1.1.2 =
* Documentation: the readme now covers the three blocks, tooltips, the Outpost integration and the MCP abilities, and corrects two statements that were wrong: tooltip assets load on public pages (WordPress 7.0+), and the plugin keeps a `_xfn_relationships` post meta mirror.
* Documentation: the README, CONTRIBUTING and SUPPORT files now state WordPress 6.9+, PHP 8.2+ and Node.js 18.12+.
* Screenshots: new screenshots 1, 5, 6 and 7 show the current demo page, Blogroll, Relationship Badge and Relationship Directory.
* Versioning: this is the first WordPress.org release since 1.0.5, so it also delivers everything in 1.1.0 (GitHub only) through 1.1.1. No code changes.

= 1.1.1 =
* Changed: the three read abilities (`xfn/get-relationships`, `xfn/validate-relationships`, `xfn/get-meta-relationships`) are now available to MCP clients through the MCP Adapter's default server on every site. Writes and `xfn/suggest-relationship` (which can call an AI provider) are explicitly kept off MCP.
* Removed: the WP Pinch integration. Before, every XFN ability, writes included, became MCP-public when WP Pinch was active, and none was public otherwise.
* Versioning: 1.1.1 follows the GitHub-only v1.1.0 release of 2026-07-03; releases 1.0.6 to 1.0.8 came after it, so this release moves the version above every published one.

= 1.0.8 =
* Improved: the Relationship Directory's search field now has an associated `<label>` instead of relying on the placeholder alone.
* Improved: frontend tooltips are now linked to their anchor with `aria-describedby`, and stay hidden before hydration and with JavaScript disabled via a literal `hidden` attribute alongside the existing Interactivity binding.
* Improved: tooltips no longer disappear when the pointer moves from the link onto them — the hover handlers moved to the wrapping element and `pointer-events: none` was removed, and long tooltips now wrap instead of overflowing (WCAG 1.4.13 hoverable content).
* Improved: the family-relationship pills (child, parent, sibling, spouse, kin) now use a darker orange (#9a3f00) and a larger 0.75rem size, bringing their contrast up to WCAG AA for small text.
* Improved: the Relationship Directory's filter chips now report their pressed state via `aria-pressed`, meet the 24x24px minimum target size, and a screen-reader-only status region announces how many relationships are shown as filters change.
* Improved: links whose visible text was a bare URL (Blogroll, Relationship Directory, Relationship Badge) now show the host and path instead, while the underlying `href` is unchanged.

= 1.0.7 =
* Fixed: the 1.0.6 throttle on `xfn/suggest-relationship` incremented its counter before checking whether an AI client was available, so it also capped the free local heuristics. It now increments only inside the AI branch, immediately before the provider call — heuristic-only suggestions are never counted or limited. That branch only runs on a site that supplies a `wp_ai_client()` function; WordPress core does not ship one (core ships `wp_ai_client_prompt()`), so this throttle and the prompt quoting below are defense in depth for sites that add that integration themselves, not a fix for a live exposure.
* Fixed: the per-user cap used a sliding window that reset on every request, so a caller who kept requesting could never actually be capped for a full hour. It now uses an hour-bucket key, capping at 20 requests per clock hour.
* Fixed: the `context` input reaching the AI prompt was truncated with `substr()`, which counts bytes and could cut a multi-byte character in half. It now uses `mb_substr()`, truncating by character instead.

= 1.0.6 =
* Fixed: `xfn/suggest-relationship` required only `read`, so any authenticated user could trigger the AI provider call behind it. It now requires `edit_posts`, matching the plugin's other content abilities.
* Fixed: `xfn/suggest-relationship` now caps callers at 20 requests per hour per user, returning a 429 error once the limit is hit.
* Fixed: the `url` and `context` inputs reaching the AI prompt are now sanitized, and `context` is capped at 500 characters with quote marks and line breaks stripped, closing a prompt-injection path.

= 1.0.5 =
**Compatibility with WordPress 7.1, and the Abilities API integration actually registers.**

* Changed: tested up to WordPress 7.1. Verified on 7.1 with PHP 8.2 — the test suite, static analysis and coding standards all pass, every ability registers, the blocks and editor scripts load with their dependencies resolved, and no notices or deprecations are raised. The minimum is still WordPress 6.9.
* Fixed: the four meta-backed XFN abilities never registered. Their names used underscores, which WordPress core rejects, so each was silently refused unless you had WP_DEBUG on. They are now xfn/set-meta-relationships, xfn/get-meta-relationships, xfn/add-meta-relationship and xfn/remove-meta-relationship.
* Fixed: the five content abilities passed a property WordPress core does not recognise, which made core log a warning on every request that touched the abilities registry.
* Fixed: three abilities were exposed to MCP clients as resources without the address a resource needs, so every page load logged three errors. Two of them need input a resource read cannot carry and are now tools; the third resolves at xfn://relationships.
* Fixed: the MCP integration advertised abilities that had failed to register, producing one error per name in the adapter's logs. It now advertises only what is actually registered.
* Changed: the activation check now requires PHP 8.2, matching what the plugin has declared since 1.0.4. It previously checked for 7.4 and would show you the wrong version in its error message.
* Removed: a duplicate meta-backed validate_relationships ability. Use xfn/validate-relationships, which runs the same checks.

= 1.0.4 =

**Everything since 1.0.3, consolidated.** The 1.1.0 release was GitHub-only and never reached WordPress.org; the public numbering continues from 1.0.3. Full per-release history lives in CHANGELOG.md on GitHub.

* Added: Outpost integration — relationships written by Outpost's Micropub mp-xfn bridge are consumed automatically and mirrored into XFN metadata and rel attributes
* Fixed: tooltips work again — the Interactivity view module was missing from 1.0.3 builds, leaving tooltips inert on every install
* Fixed: links nested inside multiple block levels are no longer wrapped with duplicate tooltip markup
* Fixed: relationship metadata is no longer dropped when saving posts offline or with unresolvable link hosts
* Fixed: readme header uses the standard Contributors field, so the WordPress.org listing shows the plugin author again
* Fixed: the editor scripts declared by the Blogroll, Relationship Badge, and Relationship Directory blocks now actually ship — earlier builds never emitted them
* Fixed: build system rebuilt on the @wordpress/scripts native script-modules support; clean checkouts build again
* Removed: the "Floating Toolbar Button" setting — the button it promised was never implemented, so the checkbox did nothing; the Link Advanced panel and Inspector Controls cover the same relationships
* Removed: an unused editor nonce
* Changed: requires WordPress 6.9 or newer; tested up to 7.0
* Changed: the distributed plugin ships compiled build output only; uncompiled source lives in the GitHub repository

= 1.0.3 =
* Fixed: WordPress Playground blueprint now works correctly with proper JSON structure
* Fixed: Demo page now publishes (not draft) and lands at /xfn-demo/ for immediate access
* Fixed: Button blocks now correctly include rel attribute in rendered HTML
* Fixed: Content filters disabled to preserve XFN rel attributes in demo
* Improved: Enhanced demo content with visual indicators, testing instructions, and results table
* Improved: Better inline link examples showing multiple XFN attributes working together
* Technical: Blueprint uses runPHPWithOptions with environment variables (Playground best practice)
* Technical: Added login: true for automatic authentication in Playground demo
* Technical: CORS-enabled development server for local blueprint testing

= 1.0.2 =
* Added: Full embed block support (YouTube, Twitter, WordPress embeds, etc.)
* Added: Server-side filter to output XFN attributes on frontend for embed blocks
* Added: WordPress Playground blueprint for live preview on WordPress.org
* Added: Comprehensive demo post with inline links, buttons, and embeds showing multiple XFN attributes
* Fixed: Blueprint.json now in correct location for WordPress.org Playground integration
* Fixed: Embed blocks now properly output XFN relationships to frontend HTML (rel or data-xfn-rel)
* Updated: Documentation to include embed block support throughout
* Updated: Inspector Controls now support core/embed block type
* Technical: Added xfn_render_embed_block() filter hooking into render_block

= 1.0.1 =
* Fixed: Corrected plugin naming throughout - now consistently uses "Link Extension for XFN"
* Fixed: Installation directory path in readme (xfn-link-extension → link-extension-for-xfn)
* Fixed: Settings menu now displays as "Settings → Link Extension for XFN"
* Fixed: Changed Contributors to Developers in plugin header for proper WordPress.org display
* Updated: All documentation and user-facing strings to use correct plugin name
* Updated: Error messages and console logs to reference correct settings path

= 1.0.0 =
* Initial release with full XFN 1.1 specification support
* Dual interface integration: Inspector Controls and Link Advanced Panel
* Modern collapsible interface design with smooth animations
* Count badges for quick relationship status overview
* Seamless integration with WordPress native link interface
* Complete accessibility implementation with WCAG 2.2 AA compliance
* Support for all link-supporting blocks in Gutenberg editor
* Visual relationship pills with color-coded categories
* Intelligent mutual exclusivity and multi-selection handling
* Comprehensive keyboard navigation and screen reader support
* Collapsible sections with proper ARIA states and focus management
* Performance optimized with lazy loading and minimal bundle size
* Preservation of existing rel attributes (nofollow, noopener)
* Extensive internationalization with translation-ready strings
* Responsive design with mobile-friendly collapsible toggles
* High contrast mode support for enhanced accessibility

## Documentation

Full user documentation — installation, settings, common tasks, blocks, troubleshooting, privacy — lives at [courtneyr-dev.github.io/link-extension-for-xfn](https://courtneyr-dev.github.io/link-extension-for-xfn/).

*Testing on a disposable site:* Use the [XFN relationship test cases](https://github.com/courtneyr-dev/indieweb-test-data/tree/main/cases/xfn) to import synthetic examples.

== Upgrade Notice ==

= 1.3.0 =
Adds an editor preview for the Relationship Directory and fixes its search box in dark sections. If a script runs the three read-only XFN abilities over the REST API, switch it from POST to GET. Your saved relationships don't change.

= 1.2.0 =
Adds optional Daymark blogroll and rel=me sources (off by default), Games Collector compatibility documentation, and WordPress 7.2 support.

= 1.1.3 =
Links from password-protected, private, draft and scheduled posts no longer appear in the XFN blocks or abilities. Adds Pills and Plain labels block styles and fixes the Relationship Badge alignment.

= 1.1.2 =
Documentation and screenshots only. Sites coming from 1.0.x also get 1.1.1, which makes three read-only XFN abilities public on the MCP Adapter's default server and removes the WP Pinch integration.

== Installation ==

1. Upload the plugin files to the `/wp-content/plugins/link-extension-for-xfn` directory, or install the plugin through the WordPress plugins screen directly.
2. Activate the plugin through the 'Plugins' screen in WordPress
3. No configuration required - XFN options will immediately appear in:
   - **Link Advanced Panel** (Always available): Collapsible XFN section in the Advanced area of link popovers for inline links
   - **Inspector Controls** (Optional): Panel in the block sidebar for Button, Image, Navigation Link, Site Logo, Post Title, Query Title, and Embed blocks, plus other blocks with a link URL attribute - enable in Settings → Link Extension for XFN
4. Start adding relationship context to your links using the intuitive collapsible interface

== Screenshots ==

1. The demo page from the WordPress Playground blueprint, with a tooltip showing the relationships on an XFN link
2. The settings page (Settings → Link Extension for XFN) with the Inspector Controls option and the always-on Advanced panel note
3. Link popover Advanced section with the collapsible XFN area - tag an inline link without leaving the popover, with a count badge and relationship button groups
4. XFN Relationships sidebar panel for block-level links like Buttons, with radio and checkbox groups and selected relationship pills
5. XFN Blogroll block grouping every tagged link on the site under relationship headings with counts
6. Relationship Badge block showing one URL with its XFN relationship pills
7. The Relationship Directory with the friend filter selected. Only the links for Alex and Sam appear.
