# @specialist-agent/brand

Specialist Agent colors, fonts and logos, used by the site (`apps/web`) and by the manager (`apps/manager`).

- `tokens.css`: color and font variables, light and dark (`prefers-color-scheme` or `data-theme`).
- `fonts/fonts.css`: Unbounded, Figtree and JetBrains Mono served by the project itself (SIL OFL 1.1 license, `OFL-*.txt` files), and the "Unbounded Fallback" and "Figtree Fallback" families, system fonts (Arial, Liberation Sans, Roboto) sized like ours, used until ours arrive so nothing moves.
- `og-fonts/`: the same Unbounded 700, Figtree 500 and JetBrains Mono 500 in WOFF, for the share images the site draws at build time (`next/og` does not read WOFF2; same license, the `OFL-*.txt` files in `fonts/`).
- `logos/`: logo, full logo (light, dark and animated), favicon and Apple icon.

## Licenses

- `tokens.css`: MIT, like the rest of the code.
- `fonts/` and `og-fonts/`: third-party fonts, SIL Open Font License 1.1 (`OFL-*.txt` files in `fonts/`). The npm package carries these texts in `dist/licencas/`.
- `logos/`: the Specialist Agent name and logos **are not licensed**. See [BRAND.md](../../BRAND.md).
