# One click (`specialist-agent://` links)

> Status: partial · Area: site

## What it does

The site's "Instalar" ("Install") and "Remover" ("Remove") buttons open the manager on the user's computer.
The site does not talk to the computer: it only opens a link. The install plan and the confirmation stay in the manager window.

## Rules

R1. The buttons only appear with the agent published. The config only accepts an `app.agente.url` from a Release of `Howlks/specialist-gerenciador` or of `HerbertJulio/specialist-agent` (the old name, owner transition) ending in `.tgz`, with a 64-hex `sha256` (the rule of `operations/supply-chain.md` R4). `Howlks/specialist-agent` is another repository and is refused. Otherwise the url is empty and there is no agent.
R2. Format: `specialist-agent://<instalar|remover>?ids=<alvo>,<alvo>`. The site does not generate `desligar`.
R3. A target is an item id, `combo:<id do pack>` or an `SA-` code.
R4. A whole pack goes as `combo:<id>`. A list with more than 30 ids goes as an `SA-` code, in Install and in Remove.
R5. Remove never uses `combo`: it carries the ids, or the `SA-` code above 30 ids (R4).
R6. The site waits 1500 ms. If the page loses focus or becomes hidden, it counts as opened.
R7. If nothing happens, "Não abriu?" shows with the local address: `http://127.0.0.1:<porta>/?instalar=<ids>` with the whole list, even above 30 ids, or `?remover=<ids>`.
R8. The port comes from `app.porta` in the config. Empty, zero or not a number becomes 47821. There is no range check.
R9. The manager card also offers the direct local address: `?instalar=` up to 30 ids, `?codigo=<prefixo>-...` above that, and only the manager address with no items.
R10. While a link is opening, the buttons are disabled.
R11. On a phone there is no Install or Remove button: only the notice to open the site on the computer. Today this only holds on the manager card (see "Known failures").
R12. Item drawer: "Instalar com um clique" ("Install in one click") and "Remover" ("Remove") for the item, always both, whether the item is installed or not.
R13. With no agent published, the home page shows the scripts path and, with version 3 on npm, `npx specialist-agent`.
R14. The agent refuses the whole link if any part is outside the format. Limits and accepted format: `docs/specs/core/specialist-agent-links.md`.
R15. Pack card: nothing installed, Install carries `combo:<id do pack>`. Partly installed, Install carries the missing ones and Remove carries the installed ones. All installed, only Remove.
R16. My setup panel: the manager card with the items to install. It has Install and the "Abrir com o gerenciador" link, with no Remove.
R17. "Como instalar" ("How to install") window and empty My setup: the manager card with no items. There is no Install or Remove, only the link to the manager address.
R18. Drawer and pack card always show the "Como instalar" ("How to install") button, which opens that window.
R19. The link code always uses the core's `SA-` prefix. The card's `?codigo=` (R9) uses the `marca.prefixoCodigo` prefix from the config, default `SA`.
R20. With the agent published, the home page shows the install command and the "Abrir o gerenciador" ("Open the manager") button. On a phone, that button disappears.

## Files

- `apps/web/src/features/app/protocolo.ts:10` — link targets; `:18` open and detect by focus
- `apps/web/src/features/app/LinksApp.tsx:26` — attempt and fallback path; `:55` drawer and pack buttons
- `apps/web/src/features/app/links.ts:7` — local addresses; `:21` agent published
- `apps/web/src/lib/config.ts:37` — accepted agent url; `:61` port
- `apps/web/src/features/app/CartaoApp.tsx:16` — manager card and phone notice (`:46`)
- `apps/web/src/features/packs/CartaoPack.tsx:127` — pack buttons
- `apps/web/src/features/gaveta/GavetaItem.tsx:88` — item buttons
- `apps/web/src/features/inicio/CartaoInstalar.tsx:13` — home page card
- `packages/core/src/link.ts:38` — link reading in the agent

## Tests

- `apps/web/test/umclique.test.tsx` — combo, `SA-` code in Install, detection by focus, "Não abriu?" for Remove
- `apps/web/test/logica.test.ts` — local addresses and agent published
- `apps/web/test/dados.test.ts:61` — Release URLs of `Howlks/specialist-gerenciador` and `HerbertJulio/specialist-agent` accepted by the config
- `apps/web/test/package-url-allowlist.test.ts` — R1: accepted and refused URLs, the same cases as the other copies of the rule
- `apps/web/test/componentes.test.tsx:136` — home page with and without the agent (only `CartaoInstalar`, `FaixaApp` and `Terminal`)
- No test: `LinksApp` and `CartaoApp` buttons with and without the agent, phone, where they show (R11, R12, R15 to R18), Remove without `combo` (R5).

## Known failures

- R11 does not hold in the drawer or on the pack card: `LinksApp` does not check the phone. `apps/web/src/features/gaveta/GavetaItem.tsx:88` and `apps/web/src/features/packs/CartaoPack.tsx:127` only look at `useTemApp`; `useNoCelular` (`apps/web/src/features/app/useTemApp.ts:20`) is not used there. On a phone, Install and Remove show, and "Não abriu?" points to the phone's 127.0.0.1.
- The port is not checked: `-1` or `70000` pass and generate an invalid local address (`apps/web/src/lib/config.ts:61`).
- suspected: with `marca.prefixoCodigo` other than `SA`, the card's `?codigo=` comes out with another prefix (`apps/web/src/features/app/CartaoApp.tsx:20`), and the core only reads `SA-` (`packages/core/src/link.ts:31`). I did not check what the manager accepts in `?codigo=`.
- Detection by focus is an approximation: a browser prompt that does not take focus counts as "não abriu" (`apps/web/src/features/app/protocolo.ts:25`).
- suspected: the fallback path uses `http://127.0.0.1`. A browser that blocks an https page from opening a local address does not show the manager. Not tested.
