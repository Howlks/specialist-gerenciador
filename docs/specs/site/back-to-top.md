# Back to top

> Status: ready · Area: site

## What it does
A small round button at the bottom right of every page that takes the reader back to the top of a long page: the site's pages, the legal pages and the example pages (`/examples/<slug>/`).
It shows only when it helps, never covers what is being read and puts the keyboard focus at the top too.

## Rules
R1. Hidden until the page has scrolled more than one screen (`scrollY > innerHeight`). While hidden it is `aria-hidden` and out of the Tab order.
R2. Where the content leaves room for it beside the column (at least 1384 px wide), it stays once shown. On a narrower screen, where it would sit over the content, it shows only while scrolling up (more than 4 px) or at the end of the page.
R3. Name and tooltip: "Voltar ao topo" ("Back to top"), from the texts (`ui.backToTop`). The legal pages, with their own language per address, pass the text to `TopButton` ([site-speed.md](site-speed.md) R4).
R4. A click scrolls to the top: smooth, or instant with reduced motion. Then the focus goes to the page heading (`main h1`, or `main` without one), with `tabindex="-1"` and no ring around it.
R5. Position: fixed at the bottom right, beside the 1240 px column when there is room, at least 16 px from the edge and the right safe area. It sits 16 px above the setup ruler, whose real height the ruler writes to `--ruler-h`, and above the bottom safe area.
R6. Size: 40 px; 44 px with a coarse pointer or up to 760 px wide.
R7. It fades and rises in (`--dur-3`, `--ease-out`) and fades out; with reduced motion there is no movement. It hides while a window, the item drawer or the filter sheet is open.
R8. The example pages get it from their shared shell (`example.js`), with R1, R3, R4, R6 and R7 and these differences: the examples fill the width, so at every width it shows only while scrolling up or at the end of the page (R2 for a narrow screen); it is dark like the shell's top bar, 16 px from the right and bottom edges plus the safe areas (there is no ruler); its name follows the page language and changes with the PT/EN switch; the focus goes to `main h1`, or to `main` when the heading is hidden (the game's start screen); it hides while the "Como foi feito" panel or a dialog of the page is open; and it is not added in the `?autoplay=1` recording.

## Files
- `apps/web/src/features/layout/TopButton.tsx:25` — `TopButton`, when it shows and the click (R1 to R4); `:11` — `ROOM`; `apps/web/src/features/layout/BackToTop.tsx:6` — `BackToTop`, with the name in the page language (R3)
- `apps/web/src/features/layout/BackToTop.module.css:2` — position, size and motion (R5 to R7); `:13` — hidden under an open window
- `apps/web/src/features/layout/Ruler.tsx:23` — the ruler writes `--ruler-h`
- `apps/web/src/features/layout/Frame.tsx:47` — mounted on every site page; `apps/web/src/features/legal/LegalShell.tsx:41` — on the legal pages and the item reports
- `apps/web/src/lib/i18n/texts/common.ts:20` — `ui.backToTop`
- `apps/web/public/examples/shared/example.js:427` — `setupTop`, the button of the example pages (R8); `apps/web/public/examples/shared/example.css:35` — its look

## Tests
- `apps/web/test/back-to-top.test.tsx` — hidden at the top and while reading down, shown going up and at the end (R1, R2); names in pt and en (R3); smooth scroll and focus on the heading, instant scroll with reduced motion (R4); on an example page run by the shared shell: hidden while reading down and shown going up, the name in each language and after the PT/EN switch, smooth or instant scroll, the focus on the heading, and no button in `?autoplay=1` (R8)
- No test of the position, size and motion (R5 to R7), which were checked by hand in the browser.

## Known failures

None.
