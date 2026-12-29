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

Link to a friend’s site and record how you know each other. In a paragraph, link their name and open **Advanced → XFN** in the link editor (screenshot 3). Choose **Friend**. If you’ve met in person, also select **Met**. WordPress saves both relationships on that link, alongside values such as `nofollow`.

XFN stands for XHTML Friends Network. Each link carries its relationships in the HTML `rel` attribute. You can use those links to build a blogroll or let readers filter a directory by relationship (screenshot 7).

[Read the Link Extension for XFN guide](https://courtneyr-dev.github.io/link-extension-for-xfn/) or [follow the inline link example](https://courtneyr-dev.github.io/link-extension-for-xfn/getting-started/#first-task-tag-an-inline-link).

### Where to edit relationships

* **Text links.** Open Advanced → XFN in a paragraph, heading or list. This works as soon as you activate the plugin.
* **Block links.** Turn on **Inspector Controls** under **Settings → Link Extension for XFN** (screenshot 2). Select a linked Button, Image or Navigation Link to open the XFN Relationships panel (screenshot 4). The panel also supports Site Logo, Post Title, Query Title, Embed and other blocks with a link URL.

### Blocks and frontend display

* **XFN Blogroll.** List links from public posts and group them by relationship or domain (screenshot 5).
* **Relationship Badge.** Show the relationships you’ve assigned to one URL (screenshot 6).
* **Relationship Directory.** Give readers a search box and relationship filters (screenshot 7).
* **Tooltips.** On WordPress 7.0 or later, readers can focus an XFN link or hover over it to see its relationships (screenshot 1).

The Blogroll and Relationship Badge offer two block styles, Pills (default) and Plain labels; a Blogroll grouped by relationship prints no pills, so it looks the same in both styles.
Pills and the block text, borders, and filters take their colors and type from the active theme, and each block offers color, typography, spacing, and border controls. Themes can recolor pills with the custom properties `--xfn-pill-bg`, `--xfn-pill-border` and `--xfn-pill-color`, on `.xfn-pill` or per relationship (`.xfn-pill-friend`, `.xfn-pill-met`, and so on).

### For developers and AI clients

* Nine `xfn/*` abilities register with the Abilities API. Three read abilities (`xfn/get-relationships`, `xfn/validate-relationships`, `xfn/get-meta-relationships`) are public on the MCP Adapter's default server. The writes and `xfn/suggest-relationship` are not.
* `xfn/suggest-relationship` guesses from the URL and context on your own site. To use the AI provider set up in WordPress 7.0+ instead, turn it on with `wp option update lexfn_enable_ai 1`. It then sends the URL and up to 500 characters of context to that provider, at most 20 times per user per hour. WordPress adds your site's address and WordPress version to the request. Off by default.
* Outpost's Micropub `mp-xfn` property becomes XFN relationships on the matching link.

### Edit a relationship

1. Select an existing text link and open **Advanced → XFN**.
2. Change the relationship. Check the selected labels, then apply the change.
3. Save the draft. In the preview, check that the link still goes to the right site.

For a block link, [enable the sidebar controls](https://courtneyr-dev.github.io/link-extension-for-xfn/common-tasks/#enable-the-inspector-controls-panel) and select the block. The panel applies each change as you choose it. Save the draft to keep your changes.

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
* Standard WordPress exports include the relationships in the link markup.
* Relationships survive theme changes and plugin deactivation

### Performance Optimized
* Editor script under 6KB gzipped
* On WordPress 7.0+, a small tooltip script module and stylesheet load only on pages that contain XFN links
* Uses WordPress core components for consistency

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

### 1.3.0

* **Relationship Directory preview.** See your directory while you edit a post. Use the sidebar to change search, filters and the number of links. [Add a relationship directory](https://courtneyr-dev.github.io/link-extension-for-xfn/common-tasks/#add-a-site-wide-relationship-directory).
* **Dark backgrounds.** The directory search box keeps its border and hint text. The All filter shows its selected state before the scripts load.
* **Readable tooltips.** Relationship labels stay visible when you clip a background to the text of a heading or paragraph in WordPress 7.2.
* **Plugin removal.** Deleting the plugin clears its settings and caches on each site in the network. The relationships in your posts stay in place.
* **Optional AI suggestions.** `xfn/suggest-relationship` can use the AI provider you configure in WordPress 7.0 or later. Running `wp option update lexfn_enable_ai 1` turns it on. It sends the URL and context to your provider and may incur charges. The default is off.
* **Editing permissions.** The five abilities that change a post now return HTTP 403 if you can’t edit it. They previously returned HTTP 200 with `success: false`.
* **REST requests.** Use GET for `xfn/get-relationships`, `xfn/get-meta-relationships` and `xfn/validate-relationships`. POST returns HTTP 405.

### 1.2.0

* **Daymark links.** Under Settings → Link Extension for XFN, you can include selected Daymark subscriptions and `rel="me"` profiles in your [XFN Blogroll](https://courtneyr-dev.github.io/link-extension-for-xfn/common-tasks/#display-a-blogroll-of-xfn-linked-sites). Both sources start off.
* **Games Collector.** The Works together guide now covers the integration.
* **Compatibility.** Tested with WordPress 7.2.

### 1.1.3

* **Block styles.** The XFN Blogroll and Relationship Badge blocks have two block styles, Pills (default, the existing look) and Plain labels (relationships as plain text). A Blogroll grouped by relationship prints no pills, so it looks the same in both styles.
* **Theme colors.** Pill colors are CSS custom properties (`--xfn-pill-bg`, `--xfn-pill-border`, `--xfn-pill-color`) with the same default values. Each relationship class sets them on the pill, so a theme overrides them from a selector such as `.wp-block-xfn-blogroll .xfn-pill`.
* **Editor previews.** The Relationship Badge sits in the content column instead of at the page edge. Both blocks show a server-rendered preview in the editor.
* **Post privacy.** The Blogroll, Relationship Badge, Relationship Directory and `xfn/get-relationships` list links only from published, password-free, publicly viewable posts, and stop listing a post as soon as it changes status. The REST API returns `_xfn_relationships` for a password-protected post only to users who can edit it. `xfn/get-meta-relationships` and `xfn/get-relationships` with a `post_id` refuse a non-public post for every caller.
* **Front-end script.** The package drops `build/view.js`. No page used it because WordPress never registered the block that requested it.

### 1.1.2

* **Directory readme.** The readme covers the three blocks, tooltips, Outpost and MCP. It explains how WordPress 7.0 and later load tooltip assets on public pages and how `_xfn_relationships` stores a copy of relationships in post metadata.
* **Requirements.** The README, CONTRIBUTING and SUPPORT files list WordPress 6.9 or later. CONTRIBUTING lists PHP 8.2 and Node.js 18 as minimums. The directory readme specifies Node.js 18.12 or later for builds.
* **Screenshots.** New screenshots 1, 5, 6 and 7 show the current demo page, Blogroll, Relationship Badge and Relationship Directory.
* **Directory release.** This is the first WordPress.org release since 1.0.5, so it also delivers everything in 1.1.0 (GitHub only) through 1.1.1. No code changes.

### 1.1.1

* **Public read access.** The three read abilities (`xfn/get-relationships`, `xfn/validate-relationships`, `xfn/get-meta-relationships`) are now available to MCP clients through the MCP Adapter's default server on every site. Writes and `xfn/suggest-relationship` (which can call an AI provider) are explicitly kept off MCP.
* **WP Pinch.** Previously, activating WP Pinch made every XFN ability available through MCP, including the ones that edit posts. The plugin no longer uses that integration.
* **Version numbers.** 1.1.1 follows the GitHub-only v1.1.0 release of 2026-07-03. Releases 1.0.6 to 1.0.8 came after it, so this release moves the version above every published one.

### 1.0.8

* **Directory search.** The Relationship Directory's search field now has an associated `<label>` instead of relying on the placeholder alone.
* **Tooltip labels.** Frontend tooltips are now linked to their anchor with `aria-describedby`, and stay hidden before hydration and with JavaScript disabled via a literal `hidden` attribute alongside the existing Interactivity binding.
* **Pointer and keyboard use.** Tooltips no longer disappear when the pointer moves from the link onto them. The hover handlers moved to the wrapping element and `pointer-events: none` was removed, and long tooltips now wrap instead of overflowing (WCAG 1.4.13 hoverable content).
* **Family labels.** The family-relationship pills (child, parent, sibling, spouse, kin) now use a darker orange (#9a3f00) and a larger 0.75rem size, bringing their contrast up to WCAG AA for small text.
* **Directory filters.** The Relationship Directory's filter chips now report their pressed state via `aria-pressed`, meet the 24x24px minimum target size, and a screen-reader-only status region announces how many relationships are shown as filters change.
* **URL labels.** Links whose visible text was a bare URL (Blogroll, Relationship Directory, Relationship Badge) now show the host and path instead, while the underlying `href` is unchanged.

### 1.0.7

* **Suggestion limits.** Local suggestions no longer count toward the limit on `xfn/suggest-relationship`. Only a call to an AI provider uses the allowance. In this version, AI calls and prompt quoting require a site that supplies `wp_ai_client()`. WordPress supplies `wp_ai_client_prompt()` instead.
* **Rate limit window.** The per-user cap used a sliding window that reset on every request, so a caller who kept requesting could never actually be capped for a full hour. It now uses an hour-bucket key, capping at 20 requests per clock hour.
* **Suggestion context.** The `context` input reaching the AI prompt was truncated with `substr()`, which counts bytes and could cut a multi-byte character in half. It now uses `mb_substr()`, truncating by character instead.

### 1.0.6

* **Suggestion permissions.** `xfn/suggest-relationship` required only `read`, so any authenticated user could trigger the AI provider call behind it. It now requires `edit_posts`, matching the plugin's other content abilities.
* **Request limits.** `xfn/suggest-relationship` now caps callers at 20 requests per hour per user, returning a 429 error once the limit is hit.
* **URL and context.** The `url` and `context` inputs reaching the AI prompt are now sanitized, and `context` is capped at 500 characters with quote marks and line breaks stripped, closing a prompt-injection path.

### 1.0.5

* **WordPress 7.1.** Tested up to WordPress 7.1. Verified on 7.1 with PHP 8.2. The test suite, static analysis and coding standards all pass, every ability registers, the blocks and editor scripts load with their dependencies resolved, and no notices or deprecations are raised. The minimum is still WordPress 6.9.
* **Relationship metadata.** The four meta-backed XFN abilities never registered. Their names used underscores, which WordPress core rejects, so each was silently refused unless you had WP_DEBUG on. They are now xfn/set-meta-relationships, xfn/get-meta-relationships, xfn/add-meta-relationship and xfn/remove-meta-relationship.
* **Content abilities.** The five content abilities passed a property WordPress core does not recognise, which made core log a warning on every request that touched the abilities registry.
* **MCP access.** Three abilities were exposed to MCP clients as resources without the address a resource needs, so every page load logged three errors. Two of them need input a resource read cannot carry and are now tools. The third resolves at xfn://relationships.
* **MCP registration.** The MCP integration advertised abilities that had failed to register, producing one error per name in the adapter's logs. It now advertises only what is actually registered.
* **PHP requirement.** The activation check now requires PHP 8.2, matching what the plugin has declared since 1.0.4. It previously checked for 7.4 and would show you the wrong version in its error message.
* **Duplicate validation.** Use `xfn/validate-relationships` for the same checks as the retired `validate_relationships` ability.

### 1.0.4

* **Version numbers.** The directory continued from 1.0.3. Version 1.1.0 was a GitHub-only release. [Compare the GitHub releases](https://github.com/courtneyr-dev/link-extension-for-xfn/blob/main/CHANGELOG.md).
* **Outpost.** Relationships written by Outpost's Micropub mp-xfn bridge are consumed automatically and mirrored into XFN metadata and rel attributes.
* **Tooltip loading.** The download includes the Interactivity module that was missing from 1.0.3. Readers can see tooltips again.
* **Nested links.** Links nested inside multiple block levels are no longer wrapped with duplicate tooltip markup.
* **Saved relationships.** Relationship metadata is no longer dropped when saving posts offline or with unresolvable link hosts.
* **Contributor credits.** Readme header uses the standard Contributors field, so the WordPress.org listing shows the plugin author again.
* **Editor scripts.** The editor scripts declared by the Blogroll, Relationship Badge, and Relationship Directory blocks now actually ship. Earlier builds never emitted them.
* **Build tools.** Build system rebuilt on the @wordpress/scripts native script-modules support. Clean checkouts build again.
* **Floating Toolbar Button.** The checkbox had no effect and is gone. Open Advanced in the link popover or use Inspector Controls to set a relationship.
* **Editor requests.** The editor no longer generates an unused nonce.
* **WordPress requirement.** Requires WordPress 6.9 or newer. Tested up to 7.0.
* **Distribution files.** The distributed plugin ships compiled build output only. Uncompiled source lives in the GitHub repository.

### 1.0.3

* **Playground demo.** The corrected blueprint signs you in and opens the published example at `/xfn-demo/`. It preserves relationship tags while creating the examples.
* **Button links.** The rendered HTML now includes the `rel` attribute.
* **Examples.** The demo shows combinations of XFN values alongside instructions and a results table. The development setup supports cross-origin requests.

### 1.0.2

* **Embedded media.** You can edit relationships on Embed blocks in the sidebar. A server-side filter adds the XFN attributes to the published markup.
* **Playground.** This release adds a blueprint with examples of inline links and linked blocks. The guide adds Embed examples.

### 1.0.1

* **Plugin name.** The settings menu, help text and error messages now use Link Extension for XFN. The installation instructions use the plugin’s directory name.
* **Credits.** Updated the wording for the developer credits.

### 1.0.0

* **XFN 1.1 relationships.** Use the WordPress link editor for inline links or the Inspector for a block link. Tags keep existing `rel` values such as `nofollow` and `noopener`.
* **Relationship choices.** Collapsible sections group the choices and count your selections. The controls prevent incompatible combinations and show the relationships you chose.
* **Keyboard and display.** The controls support keyboard navigation, focus management and high-contrast displays. Labels are ready for translation, and the sections collapse on small screens.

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

1. In the WordPress dashboard, open **Plugins → Add Plugin**.
2. Search for **Link Extension for XFN**. Select **Install Now**, then **Activate**.
3. Open a draft with a text link. Select the link and open **Advanced → XFN** (screenshot 3).
4. To add relationships to links on whole blocks, check **Inspector Controls** under **Settings → Link Extension for XFN** (screenshot 2). Select **Save Changes** and refresh any open editor windows.

For a disposable test site, [import the XFN relationship examples](https://github.com/courtneyr-dev/indieweb-test-data/tree/main/cases/xfn).

== Screenshots ==

1. Focus on a link in the Playground example to see the relationships in a tooltip.
2. The Inspector Controls checkbox in Link Extension for XFN settings.
3. Advanced link settings with XFN choices and a count of the selected relationships.
4. A Button block with Friend, Met and Colleague selected in the sidebar.
5. XFN Blogroll groups links by relationship and shows the number in each group.
6. Relationship Badge lists the relationships for one URL.
7. The Friend filter narrows the Relationship Directory to Alex and Sam.
