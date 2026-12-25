# My setup

> Status: ready · Area: site

## What it does
Shows what the user plugged in, with the dependencies, grouped by where it works.
The side panel leads to installation: the manager, the warnings and the scripts.

## Rules
R1. Plugging an item in and out (`toggle`) writes to `setup` and shows a toast. When plugging in, the toast names the direct dependencies (`deps`) not yet in the setup.
R2. Dependencies are resolved by the core package: each one comes before whatever needs it.
R3. Groups: Claude Code on the PC (item without `app`), programs (`app`), Claude in the browser (`chat`) and Claude Code on the web (`ccweb`). An item can show in more than one. A dot next to the title has the color of that place, the same as on the item cards. In Claude in the browser, a skill the site has a `.zip` of ([install-with-ai.md](install-with-ai.md) R8, R15, R16) shows the download with its seal; without one, it says how to make the `.zip` from the repository.
R4. The header shows the total with dependencies and how many are already installed.
R5. "Limpar" ("Clear") empties the setup without confirmation and closes the share box. "Desfazer" ("Undo") appears on the empty screen and only works until the user leaves the page.
R6. Context weight: sums the hand-written `ctx` field (0 to 4, an estimate, not tokens) of the items with `ccpc` and without `app`; a measured meter belongs to `core/catalog-format.md` R21. Up to 4 is light, up to 8 is medium, above that is heavy. The meter goes from 4 to 100%, on a scale of 12.
R7. The weight meter only shows with some item that is not a program.
R8. What goes to the installer: everything except what is installed. The "incluir instalados" box (`incl`) puts them back.
R9. Panel warnings: advanced use, `risk` seal, does not run on the PC, runs slowly, no version for the system, downloads large models.
R10. Manager card: with no agent published (`app.agent.url` empty), it does not show. On a phone (`pc.os` or browser `mobile`), it only shows the `app.mobile` note. On a computer, it shows the install command, "Abrir o gerenciador" ("Open the manager") and, with items to install, the one-click "instalar" ("Install") button.
R11. The scripts are collapsed when the manager card shows (agent published, on a computer) and expanded otherwise, including on a phone.
R12. The ruler in the footer shows on the pages of the `(site)` group with a non-empty setup, except on `/setup`. It shows up to 12 sockets, "+N" for the rest and the total with dependencies. The legal pages and the not-found page have no ruler. While it shows, it writes its real height to `--ruler-h` on the page root, so what floats above it (the back-to-top button, the filter column) stays clear of it.
R13. The header shows, next to the link, how many items were chosen (without dependencies), when there are any.
R14. With the account connected, the setup syncs 2 s after each change, including "Limpar"; "Desfazer" writes again (see [site-google-account.md](site-google-account.md)).
R15. Package, code, link and "Ache o seu pack" ("Find your pack") come in through `add`: an unknown or repeated id stays out. The toast counts the new ones or says `toast.already`, without naming dependencies.
R16. In the row, the unplug X only shows on the chosen item. A dependency pulled by another item does not leave on its own and shows whose it is.
R17. "Compartilhar" ("Share") shows the setup code (`setupCode`, with the brand prefix).
R18. The "Abrir o gerenciador" ("Open the manager") link goes to the manager address with no items, to `installLink` with up to 30 items and to `setupLink` (code) above 30.
R19. With an empty setup, the panel only shows the manager card, without items. When the Google account is on and its computers have catalog items installed, the empty screen also says "N itens já instalados nos seus computadores" ("N items already installed on your computers"), a link to `/account`, where each computer has "Pôr no Meu setup" ([account-page.md](account-page.md) R8).
R20. Scripts: "Baixar" ("Download") and "Copiar" ("Copy") only work with the disclaimer accepted. The box shows the system selector, the system prerequisites and the script preview. With nothing to install, it shows `set.allInst` in place of the buttons.

## Files
- `apps/web/src/features/setup/useSetup.ts:13` — plug in, add and replace all
- `apps/web/src/features/setup/resolve.ts:30` — context weight
- `apps/web/src/features/setup/resolve.ts:41` — what goes to the installer
- `apps/web/src/features/setup/MySetup.tsx:60` — clear, undo and share
- `apps/web/src/features/setup/SetupGroups.tsx:23` — groups
- `apps/web/src/features/setup/SetupRow.tsx:89` — unplug from the row
- `apps/web/src/features/setup/InstallPanel.tsx:18` — warnings and panel
- `apps/web/src/features/setup/Scripts.tsx:38` — scripts and disclaimer
- `apps/web/src/features/app/AppCard.tsx:39` — manager card
- `apps/web/src/features/layout/Ruler.tsx:32` — ruler, mounted only in `apps/web/src/features/layout/Frame.tsx:46`; `apps/web/src/features/layout/Ruler.tsx:23` — `--ruler-h`
- `apps/web/src/features/layout/Header.tsx:68` — count in the header; `:109` — on the menu button

## Tests
- `apps/web/test/components.test.tsx` — empty title, groups, disclaimer before download, plug in from the card
- `apps/web/test/components.test.tsx:150` — with the agent published, the scripts come collapsed on a computer and expanded on a phone (R11)
- `apps/web/test/logic.test.ts` — dependencies first, installed left out, app links
- `apps/web/test/account-page.test.tsx:266` — the empty setup links to `/account` with the count of catalog items on the account's computers, and has no such line without them (R19)
- No test: the manager card in the setup (R10), the ruler (R12), Clear and Undo (R5).

## Known failures
None.
