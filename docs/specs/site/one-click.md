# One click (`specialist-agent://` links)

> Status: ready · Area: site

## What it does

The site's "Instalar" ("Install") and "Remover" ("Remove") buttons open the manager on the user's computer.
The site does not talk to the computer: it only opens a link. The install plan and the confirmation stay in the manager window.

## Rules

R1. The buttons only appear with the agent published and, in the drawer, on the pack page and in My setup, with `gerenciador` chosen in "Instalar na sua IA" ([install-with-ai.md](install-with-ai.md) R3); with another AI there is no `specialist-agent://` button. The config only accepts an `app.agente.url` from a Release of `Howlks/specialist-gerenciador` or of `HerbertJulio/specialist-agent` (the old name, owner transition) ending in `.tgz`, with a 64-hex `sha256` (the rule of `operations/supply-chain.md` R4). `Howlks/specialist-agent` is another repository and is refused. Otherwise the url is empty and there is no agent.
R2. Format: `specialist-agent://<action>?ids=<target>,<target>`, with the install and remove actions; the site does not generate disable. The buttons write the 3.2.0 names of the actions (`buildLink` with `legacy`, `core/specialist-agent-links.md` R2): an installed 3.2.0 agent knows only those, refuses an English link without showing anything, and the page would count the click as opened (R6), so "Não abriu?" would never show. Every newer agent reads both. Switching the site to the English names is an owner step of `docs/specs/planned/english-names.md` (P2), once the 3.2.0 installs have updated.
R3. A target is an item id, `combo:<pack id>` or an `SA-` code.
R4. A whole pack goes as `combo:<id>`. A list with more than 30 ids goes as an `SA-` code, in Install and in Remove.
R5. Remove never uses `combo`: it carries the ids, or the `SA-` code above 30 ids (R4).
R6. The site waits 1500 ms. If the page loses focus or becomes hidden, it counts as opened. Detection is an approximation (browsers do not tell whether a `specialist-agent://` handler exists): a browser prompt that does not take focus counts as not opened, so "Não abriu?" may show while the manager still opens after the prompt.
R7. If nothing happens, "Não abriu?" shows with the local address: `http://127.0.0.1:<porta>/?install=<ids>` with the whole list, even above 30 ids, or `?remove=<ids>`. Until the cutover of `planned/english-names.md` R11 these addresses carry the 3.2.0 parameter names (`instalar`, `remover`, `codigo`), which every window reads. It is a link the user clicks, opened in a new tab (a top-level navigation, never a fetch from the page), so mixed-content blocking does not apply to it.
R8. The port comes from `app.porta` in the config. Outside an integer from 1 to 65535 (empty, zero, negative, a fraction or not a number) it becomes 47821. An agent on another port of its range is reached only through the `specialist-agent://` link, which reads the port from `agente.json` (`manager/local-server.md` R21).
R9. The manager card also offers the direct local address: `?install=` up to 30 ids, `?code=SA-...` above that, and only the manager address with no items.
R10. While a link is opening, the buttons are disabled.
R11. On a phone there is no Install or Remove button: only the notice to open the site on the computer. This holds on the manager card, in the drawer and on the pack page, which keep the "Como instalar" button (R18). The phone is `pc.os = mobile` or, after the page mounts, a phone browser.
R12. Item drawer: "Instalar com um clique" ("Install in one click") and "Remover" ("Remove") for the item, always both, whether the item is installed or not, as the manager row of "Instalar na sua IA".
R13. With no agent published, the first of the home page's three steps shows the scripts path and, with version 3 on npm, `npx specialist-agent` ([home-page.md](home-page.md) R16).
R14. The agent refuses the whole link if any part is outside the format. Limits and accepted format: `docs/specs/core/specialist-agent-links.md`.
R15. Pack page, "Instalar" tab: nothing installed, Install carries `combo:<pack id>`. Partly installed, Install carries the missing ones and Remove carries the installed ones. All installed, only Remove. The pack card has no one-click link: its "Instalar" goes to the pack page (`site/packs.md` R8).
R16. My setup panel: the manager card with the items to install, as the manager row of "Instalar na sua IA"; with nothing to install, the card with no items and no box. It has Install and the "Abrir com o gerenciador" link, with no Remove.
R17. "Como instalar" ("How to install") window and empty My setup: the manager card with no items. There is no Install or Remove, only the link to the manager address.
R18. With `gerenciador` chosen, the drawer and the pack page always show the "Como instalar" ("How to install") button, which opens that window.
R19. The link code and the card's `?code=` (R9) always use the core's `SA-` prefix. The config has no prefix setting (`site/setup-code-and-sharing.md` R1).
R20. With the agent published, the first of the home page's three steps shows the install command and the "Abrir o gerenciador" ("Open the manager") button, and the hero and the closing band show "Instalar o Specialist Agent" ("Install Specialist Agent"). On a phone, those two buttons disappear.

## Files

- `apps/web/src/features/app/protocol.ts:8` — link targets; `:18` the button link, with the 3.2.0 action names (R2); `:21` open and detect by focus
- `apps/web/src/features/app/AppLinks.tsx:27` — attempt and fallback path; `:56` drawer and pack buttons, with the phone notice
- `apps/web/src/features/app/links.ts:10` — local addresses; `:24` agent published
- `apps/web/src/lib/config.ts:37` — accepted agent url; `:45` port
- `apps/web/src/features/app/AppCard.tsx:16` — manager card and phone notice (`:43`)
- `apps/web/src/features/app/useHasApp.ts:20` — `useOnPhone`, the one phone rule of R11
- `apps/web/src/features/packs/PackCard.tsx:62` — `PackOneClick`: the pack buttons, on the pack page only
- `apps/web/src/features/drawer/ItemDrawer.tsx:257` — item buttons, the manager row of `InstallWithAI`
- `apps/web/src/features/home/Steps.tsx:45` — `Install`, the first home page step; `apps/web/src/features/home/Hero.tsx:15` — `StartButtons`, the install button of the hero and the closing band
- `packages/core/src/link.ts:47` — link reading in the agent

## Tests

- `apps/web/test/one-click.test.tsx` — the 3.2.0 action names on the buttons (R2), combo, `SA-` code in Install, detection by focus, "Não abriu?" for Remove, no Install or Remove on a phone in the drawer links and on the pack page (R11); no one-click link on the pack card, even with the agent (R15, R18)
- `apps/web/test/logic.test.ts` — local addresses, the card's `?code=` with `SA-` (R19) and agent published
- `apps/web/test/data.test.ts:72` — Release URLs of `Howlks/specialist-gerenciador` and `HerbertJulio/specialist-agent` accepted by the config; the port outside 1 to 65535 becomes 47821 (R8)
- `apps/web/test/package-url-allowlist.test.ts` — R1: accepted and refused URLs, the same cases as the other copies of the rule
- `apps/web/test/components.test.tsx:232` — home page without the agent; `:238` — with the agent (only `Hero` and `Steps`)
- No test: `AppLinks` and `AppCard` buttons with and without the agent, the manager card on a phone, where they show (R12, R15 to R18), Remove without `combo` (R5).

## Known failures

None.
