---
title: Works together
description: "How Link Extension for XFN behaves alongside Post Kinds for IndieWeb, Post Formats for Block Themes, the Outpost composer and Games Collector on one site."
---

Link Extension for XFN is part of a small suite of IndieWeb plugins that coexist cleanly on one site: [Post Kinds for IndieWeb in Block Themes](https://courtneyr-dev.github.io/post-kinds-for-indieweb/), [Post Formats for Block Themes](https://courtneyr-dev.github.io/post-formats-for-block-themes/), and the [Outpost composer](https://courtneyr-dev.github.io/outpost/). Each plugin works alone; none of them requires the others.

The screenshots on this page come from a demo site running the whole suite with a styled block theme, so they show what readers see on a real site rather than a default install.

## Relationships render on any styled theme

![XFN tooltip showing colleague and met relationship pills while hovering a link in a post on a zine-styled block theme](../../assets/screenshots/suite-frontend-xfn-tooltip.png)

The frontend tooltip works the same on a styled theme as on a default one: hovering or focusing a tagged link shows its relationships as pills. Because the data lives in the standard `rel` attribute, the theme's typography and colors apply to the surrounding post while the tooltip stays legible — and posts of any format or kind (notes, quotes, listens) can carry tagged links.

## One suite, one plugins screen

![WordPress plugins list showing IndieAuth, Link Extension for XFN, Micropub, Outpost, Post Formats for Block Themes, Post Kinds for IndieWeb, and Webmention all active](../../assets/screenshots/suite-plugins-active.png)

The full IndieWeb stack active on one site: the suite plus the IndieAuth, Micropub, and Webmention building blocks. XFN tagging keeps working in every context the other plugins create — replies composed in Outpost, card posts from Post Kinds, or format-patterned posts from Post Formats.

## What each plugin adds

- **Link Extension for XFN** — this plugin: relationship attributes on links, tooltips, blogroll and directory blocks.
- **Post Kinds for IndieWeb** — card blocks and microformats for listens, watches, reads, check-ins, and more.
- **Post Formats for Block Themes** — format patterns, detection, badges, and templates.
- **Outpost** — a phone-friendly composer that publishes via Micropub; links in its posts can be tagged with XFN once the post is on your site.

## Games Collector and gaming posts

[Games Collector](https://github.com/jazzsequence/games-collector) keeps a catalog of the games you own. Post Kinds for IndieWeb records plays, wishes, acquisitions and reviews as ordinary posts. Link Extension for XFN contains no Games Collector code and needs no change for either: it describes your relationship to a person, on any link you choose, in any post.

### What XFN covers in a gaming post

| You want to say | Use |
|---|---|
| You played with a friend | **Friend** (or **Acquaintance**, **Contact**) plus **Met** |
| Another blogger keeps a play log | **Contact**, **Acquaintance** or **Friend** |
| A link goes to your own play log on another site | **Me**, on its own |
| You know a game designer or RPG creator | **Contact**, **Acquaintance**, **Met** or **Colleague**; **Muse** fits a designer who inspires you, and the picker files it under **Romantic** |
| Someone is in your local game group | **Acquaintance** or **Contact** plus **Met**, or **Neighbor** |

XFN has no designer, creator, player or owner value. Who played, who owns a copy and who made a game live in Post Kinds' game fields, which this plugin never reads or writes.

### Nothing is tagged for you

A link gets XFN values only when you pick them. A game's page, a publisher's site or a catalog record isn't tagged because it appears in a gaming post. The `xfn/add-relationship` ability needs a post, a URL and the values, plus permission to edit that post. Outpost sends a relationship only when you pick one under **More options**, and the play composer's review step lists it under what goes public, as "Your relationship to" the link.

### With Games Collector installed, absent or removed

Nothing in this plugin changes. Your relationships stay in each link's `rel` attribute and in the post's `_xfn_relationships` meta, so deactivating or deleting Games Collector leaves them as they are and leaves nothing to clean up.

When the Blogroll, Relationship Badge and Relationship Directory blocks collect tagged links from your content, they read only published, unprotected, publicly viewable posts and pages. The scanner's query selects only the `post` and `page` types (`includes/class-xfn-content-scanner.php`, lines 191–198), so a `gc_game` record can't appear there. That's a fact of the query; no test uses a `gc_game` record.
