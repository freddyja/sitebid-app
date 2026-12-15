# Changelog — v005

Color pass. No feature or math changes. Tokens live in `src/theme.css` (`:root` and `html[data-contrast="high"]`). Print colors are injected from `src/chrome.js`.

## Standard

| Token | Value |
| --- | --- |
| Primary | Deep Navy `#1F2F4A` |
| Accent | Teal `#0F766E` |
| Background | `#F4F6F8` |
| Surface | `#FFFFFF` |
| Text | `#111827` |
| Secondary text | `#4B5563` |
| Borders | `#D1D5DB` |
| CTA (Save job, Generate PDF, New job, Pick rooms) | Teal, white text |
| Secondary button | White, 2px Deep Navy border |
| Success / warning / danger | `#15803D` / `#B45309` / `#B91C1C` |
| Focus | `#2563EB`, 3px |

## Sunlight

White background, black text, Midnight Navy `#0B1A30` buttons with white text and a 2px black border, Dark Teal `#00534D` for the Bid wordmark, links (underlined), and selected states, danger `#8B0000`, 2px black borders, focus `#0050FF` at 4px. No gray text.

Wordmark: **Site** in Deep Navy, **Bid** in Teal (black and Dark Teal in sunlight).

PDFs: white page, black body, Deep Navy section labels, teal rule under the header, `#F4F6F8` zebra rows on scope lines, totals block in Deep Navy with white text.

Status chips use solid fills (draft, quoted, sold, in production, warranty, closed, not sold), each at least 4.5:1. Schedule bars use the same navy, teal, and status hues so white labels stay readable.

PWA `theme_color` is `#1F2F4A`. The icon is Deep Navy with a teal B.

This pass replaces the earlier burnt-orange / safety-yellow palette. Those colors are not in the product.
