---
title: Common tasks
description: "How-to recipes for XFN work: inline links, block-level links, blogrolls, relationship pills, directories, and frontend verification."
---

Step-by-step instructions for the things you'll do most often with Link Extension for XFN.

## Add relationships to an inline text link

1. In the block editor, select linked text (or select text and press Cmd/Ctrl+K to create a link).
2. Click the link to open the popover and expand **Advanced**.
3. Expand the **XFN** section.
4. Pick relationships — one value each from Friendship, Geographical, and Family (they're choose-one groups), plus any of met, co-worker, colleague, muse, crush, date, sweetheart, or me.
5. Click Apply, then save the post.

![Link popover Advanced section showing the collapsible XFN area with a count badge and relationship button groups](../../assets/screenshots/editor-link-advanced-xfn.png)

The values are written to the link's `rel` attribute. Details: [Paragraph links](https://github.com/courtneyr-dev/link-extension-for-xfn/blob/main/docs/paragraph-links.md).

## Add relationships to a Button, Image, or other block-level link

1. Enable the Inspector Controls panel first (next task) if you haven't.
2. Select the block — Button, Image, Navigation Link, Site Logo, Post Title, Query Title, or Embed — and make sure it has a URL set.
3. In the right-hand sidebar, find the **XFN Relationships** panel (it opens by default for these blocks).
4. Choose relationships using the radio and checkbox groups; the selected values show as pills.
5. Save the post.

![XFN Relationships sidebar panel showing radio and checkbox groups with selected relationship pills](../../assets/screenshots/editor-inspector-controls-button.png)

![Editor pill summary listing the active XFN relationships for a link](../../assets/screenshots/editor-active-pills.png)

Blocks with a native `rel` attribute (like Button) store the values there; blocks without one store them under the block's `metadata.rel`. Details: [Button links](https://github.com/courtneyr-dev/link-extension-for-xfn/blob/main/docs/button-links.md), [Image links](https://github.com/courtneyr-dev/link-extension-for-xfn/blob/main/docs/image-links.md), [Other block links](https://github.com/courtneyr-dev/link-extension-for-xfn/blob/main/docs/other-block-links.md).

## Enable the Inspector Controls panel

1. Go to Settings → Link Extension for XFN.
2. Check **Inspector Controls** and click Save Changes.
3. Refresh any open editor windows.

See [Settings](/link-extension-for-xfn/settings/).

## Remove relationships from a link

1. Open the same interface you used to add them (link popover Advanced → XFN, or the Inspector panel).
2. For choose-one groups, select **None**; for checkboxes, uncheck the values.
3. Apply and save the post.

## Display a blogroll of XFN-linked sites

The **XFN Blogroll** block lists every XFN-tagged link found in your published posts and pages, grouped by relationship type or by domain.

1. Add the **XFN Blogroll** block to a post, page, or template part.
2. In the block sidebar, set:
   - **Group by** — `relationship` (default) groups links under headings like "friend" or "colleague"; `domain` groups them by site and shows each link's relationship pills.
   - **Limit** — maximum number of links to include (default 50).
   - **Show relationships** — when grouping by domain, show or hide the relationship pills (default on).
3. Publish.

![XFN Blogroll block grouping linked sites under relationship headings with counts](../../assets/screenshots/frontend-blogroll-block.png)

The block scans your published posts and pages for links with XFN `rel` values and caches the result for about 5 minutes. If you haven't tagged any links yet (or the tagged posts aren't published), it shows "No XFN relationships found."

## Show relationship pills for a specific URL

The **Relationship Badge** block displays the XFN relationships your site has assigned to one URL.

1. Add the **Relationship Badge** block.
2. Enter the exact URL you've tagged elsewhere on the site (it must match the link's `href` exactly).
3. Optionally toggle **Show URL** (default on) to show or hide the linked URL next to the pills.
4. Publish.

![Relationship Badge block showing a URL with its XFN relationship pills](../../assets/screenshots/frontend-relationship-badge.png)

The badge combines every relationship assigned to that URL across your published posts and pages. If the URL hasn't been tagged anywhere, it shows "No XFN relationships found for [URL]."

## Add a site-wide relationship directory

The **Relationship Directory** block lists XFN links from published, publicly viewable posts and pages without passwords. The editor shows a read-only preview.

1. Add the **Relationship Directory** block (it supports wide and full alignment).
2. In the block sidebar, set:
   - **Show search** — a search box for filtering the list (default on).
   - **Show filters** — one filter button per relationship type in use, plus "All" (default on).
   - **Maximum links** — choose 5 to 200 links. The default is 50. Search and filters apply only to those links.
3. Open the page preview in a new tab to try the controls before publishing.

![Relationship Directory block with a search box, relationship filter buttons, and a filtered list of links](../../assets/screenshots/frontend-relationship-directory.png)

Search for a URL, a source post title, or a relationship. Choose a relationship such as **friend** to narrow the results. **All** clears the relationship filter and keeps your search text. Clear the search box too to see the full list.

The plugin caches its scan for up to five minutes. If the directory is empty, check that at least one public post or page contains an XFN link.

## Confirm relationships on the frontend

1. View the published post.
2. Right-click the tagged link and choose Inspect.
3. Check the anchor's `rel` attribute — for example `rel="friend met"`. Embed blocks without an internal anchor carry the values as `data-xfn-rel` on the figure element instead.

![Browser developer tools showing an anchor element with XFN values in its rel attribute](../../assets/screenshots/frontend-rel-devtools.png)

The repo also ships `xfn-checker.js`, a snippet you can paste into the browser console to list every XFN link on the page, and `xfn-test-page-content.html`, ready-made test content. Full instructions: [XFN testing guide](https://github.com/courtneyr-dev/link-extension-for-xfn/blob/main/docs/XFN-TESTING-GUIDE.md).

## Apply relationships posted through Outpost (Micropub)

If you run the separate Outpost plugin, its Micropub bridge can set XFN relationships for you. When a Micropub client posts relationship data (stored as `_outpost_xfn` post meta with a target URL and relationship list), this plugin picks it up automatically and applies the relationships to the matching link in the post content. No configuration is needed on this plugin's side — it's on by default.

## Troubleshoot an empty Blogroll or Directory block

1. Confirm at least one **published** post or page contains a link with XFN values (drafts aren't scanned).
2. Wait up to 5 minutes — results are cached and refresh automatically when the cache expires.
3. Check the frontend `rel` attribute directly (task above) to confirm the tags saved.

More in [Troubleshooting](/link-extension-for-xfn/troubleshooting/).
