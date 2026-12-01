# My setup

> Status: ready · Area: site

## What it does
Shows what the user plugged in, with the dependencies, grouped by where it works.
The side panel leads to installation: the manager, the warnings and the scripts.

## Rules
R1. Plugging an item in and out (`alternar`) writes to `setup` and shows a toast. When plugging in, the toast names the direct dependencies (`deps`) not yet in the setup.
R2. Dependencies are resolved by the core package: each one comes before whatever needs it.
R3. Groups: Claude Code on the PC (item without `app`), programs (`app`), Claude in the browser (`chat`) and Claude Code on the web (`ccweb`). An item can show in more than one.
R4. The header shows the total with dependencies and how many are already installed.
R5. "Limpar" ("Clear") empties the setup without confirmation and closes the share box. "Desfazer" ("Undo") appears on the empty screen and only works until the user leaves the page.
R6. Context weight: sums the `ctx` field of the items with `ccpc` and without `app`. Up to 4 is light, up to 8 is medium, above that is heavy. The meter goes from 4 to 100%, on a scale of 12.
R7. The weight meter only shows with some item that is not a program.
R8. What goes to the installer: everything except what is installed. The "incluir instalados" box (`incl`) puts them back.
R9. Panel warnings: advanced use, `risco` seal, does not run on the PC, runs slowly, no version for the system, downloads large models.
R10. Manager card: with no agent published (`app.agente.url` empty), it does not show. On a phone (`pc.os` or browser `mobile`), it only shows the `app.mobile` note. On a computer, it shows the install command, "Abrir o gerenciador" ("Open the manager") and, with items to install, the one-click "instalar" ("Install") button.
R11. The scripts are collapsed when the agent is published and expanded when it is not.
R12. The ruler in the footer shows on the pages of the `(site)` group with a non-empty setup, except on `/setup`. It shows up to 12 sockets, "+N" for the rest and the total with dependencies. The legal pages and the not-found page have no ruler.
R13. The header shows, next to the link, how many items were chosen (without dependencies), when there are any.
R14. With the account connected, the setup syncs 2 s after each change, including "Limpar"; "Desfazer" writes again (see [site-google-account.md](site-google-account.md)).
R15. Package, code, link and "Ache o seu pack" ("Find your pack") come in through `adicionar`: an unknown or repeated id stays out. The toast counts the new ones or says `toast.already`, without naming dependencies.
R16. In the row, the unplug X only shows on the chosen item. A dependency pulled by another item does not leave on its own and shows whose it is.
R17. "Compartilhar" ("Share") shows the setup code (`codigoDoSetup`, with the brand prefix).
R18. The "Abrir o gerenciador" ("Open the manager") link goes to the manager address with no items, to `linkInstalar` with up to 30 items and to `linkSetup` (code) above 30.
R19. With an empty setup, the panel only shows the manager card, without items.
R20. Scripts: "Baixar" ("Download") and "Copiar" ("Copy") only work with the disclaimer accepted. The box shows the system selector, the system prerequisites and the script preview. With nothing to install, it shows `set.allInst` in place of the buttons.

## Files
- `apps/web/src/features/setup/useSetup.ts:13` — plug in, add and replace all
- `apps/web/src/features/setup/resolver.ts:30` — context weight
- `apps/web/src/features/setup/resolver.ts:41` — what goes to the installer
- `apps/web/src/features/setup/MeuSetup.tsx:62` — clear, undo and share
- `apps/web/src/features/setup/GruposSetup.tsx:23` — groups
- `apps/web/src/features/setup/LinhaSetup.tsx:89` — unplug from the row
- `apps/web/src/features/setup/PainelInstalar.tsx:17` — warnings and panel
- `apps/web/src/features/setup/Scripts.tsx:37` — scripts and disclaimer
- `apps/web/src/features/app/CartaoApp.tsx:40` — manager card
- `apps/web/src/features/layout/Regua.tsx:16` — ruler, mounted only in `apps/web/src/features/layout/Moldura.tsx:45`
- `apps/web/src/features/layout/Cabecalho.tsx:40` — count in the header

## Tests
- `apps/web/test/componentes.test.tsx` — empty title, groups, disclaimer before download, plug in from the card
- `apps/web/test/logica.test.ts` — dependencies first, installed left out, app links
- No test: the manager card in the setup (R10), the ruler (R12), Clear and Undo (R5).

## Known failures
- The context weight is the sum of a manual catalog field, not a token measurement.
- suspected: on a phone with the agent published, the scripts come collapsed even without the manager card. `apps/web/src/features/setup/PainelInstalar.tsx:94` uses `useTemApp`, which does not check the phone; `useNoCelular` exists in `apps/web/src/features/app/useTemApp.ts:20`.
