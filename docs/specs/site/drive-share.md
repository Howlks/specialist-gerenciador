# Send and open a pack through Google Drive

> Status: ready · Area: site

## What it does

With the Google account connected, "Compartilhar" ("Share") in My setup can also save the pack link as a small file in the user's own Google Drive and open it there, so the user shares it with Drive's own sharing. Whoever receives it uses "Abrir um pack do Drive" ("Open a pack from Drive") on `/packs` or `/pack`, picks the file in the Google Picker, and the site opens the shared pack preview of the code inside it (`site/shared-pack.md`). Nothing goes into the setup without the preview's accept.

The feature stays hidden until the owner turns it on: it needs the Picker app id in `data/config.json` and the browser key in the build variable `SA_GOOGLE_PICKER_KEY` (`docs/ACCOUNT.md`, "Send and open a pack through Drive").

## Rules

R1. The two buttons only show with all of: the site's account on (`account.googleClientIdWeb`, `site/site-google-account.md` R1), the Picker app id `account.googlePickerAppId` (the Google Cloud project number, digits only) and the browser key from the build variable `SA_GOOGLE_PICKER_KEY`, and the account connected in this browser (a signed-in user, even with the one-hour sync access expired). With any of them missing, nothing of this feature shows, and the generated HTML never has the buttons. The key never goes into the repository: the "Publish site" build reads it from the repository variable of the same name.
R2. The Drive access is asked for apart from the sign-in, only when the user clicks one of the two buttons (incremental consent): a second Google Identity Services token client with only the `drive.file` scope and `include_granted_scopes: false`, so that token covers only `drive.file`. The sign-in scopes do not change (`core/google-login.md` R1), and opening a page or signing in never asks for `drive.file`. The request carries the account's e-mail as `login_hint`.
R3. The `drive.file` token stays only in the page's memory, for its `expires_in` (default 3600 s) minus 60 s: it is never written to `localStorage`, `sessionStorage` or the sign-in session (`sa-account`), and it never passes through the sign-in's token handling. A token response without the `drive.file` scope is dropped and becomes the `denied` error. Reloading the page forgets it, and so do signing out ("Sair" or "Apagar meus dados do Drive"), signing out in another tab (`site/site-google-account.md` R18) and changing account: the token is dropped, a request still waiting ends, a token that arrives after that is dropped, and the next account gets its own access, asked again with its own e-mail. Nothing here revokes a token with Google: the revocation removes every scope the project was granted, for all its clients, so it would also end the sign-in and the manager's session on every computer (`core/google-login.md` R2). Only "Apagar meus dados do Drive" revokes (`site/site-google-account.md` R14). The "Abrir no Google Drive" link of the last saved file goes away with it.
R4. "Salvar no Google Drive" ("Save to Google Drive") sits in the Share box, under the link. The click creates one text file (`text/plain`) in the user's Drive, named "Pack do Specialist Agent.txt" ("Specialist Agent pack.txt" in English), with the `/pack?c=<code>` link (`site/shared-pack.md` R7), a line on how to open it and the code. It then opens the file in Drive in a new tab, and the box keeps the "Abrir no Google Drive" ("Open in Google Drive") link, in case the browser blocked the tab. Drive's own sharing does the rest: the site never changes who can see the file.
R5. "Abrir um pack do Drive" opens the Google Picker (Drive files, `text/plain`), with the same token, the browser key and the app id; with `drive.file`, the picked file is the only one the site can read. The site reads at most the first 64 KB of the file and takes the first code in it that has an id of this catalog: in a `/pack?c=` link (encoded or not) or written alone (`SA-`, `PLUG-` or `PAC-`; `SAP-` is not a list of items). Closing the Picker does nothing.
R6. With a code, the site opens its preview: on `/packs` it goes to `/pack?c=<code>`; on `/pack` it opens the preview in place, as a pasted code does (`site/shared-pack.md` R2). Accepting or declining follows `site/shared-pack.md` R4 and R5. A file with no valid code shows the `drive.noCode` toast and changes nothing.
R7. Errors become a 6 s toast: the Google window closed (`drive.error.canceled`), the browser blocked the Google window (GIS `popup_failed_to_open`, `drive.error.blocked`, which asks to allow pop-ups and click again; the user refused nothing), the permission refused (`drive.error.denied`), no connection (`drive.error.network`), Drive refused the token (`drive.error.signed-out`, which forgets the memory token so the next click asks again) or any other answer (`drive.error.google`).
R7a. While the Google window, the Picker or the file read run, the clicked button is disabled with `aria-busy="true"` and a status next to it (`role="status"`) says "Abrindo o Google Drive…" ("Opening Google Drive…").
R8. The content policy allows the Picker frame, `https://docs.google.com`, in `frame-src` (`site/routes-and-static-export.md` R12). The frames the Picker opens inside itself follow Google's own policy, not the site's.
R9. With the feature on, the privacy policy's Google account section names the `drive.file` permission: it is asked only on the click, reaches only the files the site created or the user picked, and is not stored (`site/legal-pages.md` R8).
R10. Every new text exists in Portuguese and English and does not use "seguro", "segura", "safe" or "secure".

## Files

- `apps/web/src/features/drive/drive-file.ts:148` — `createDriveFile`: the `drive.file` token client in memory, the Picker, creating and reading the file (R2 to R5)
- `apps/web/src/features/drive/DriveButtons.tsx:47` — `SaveToDrive`, the Share box button and link (R4)
- `apps/web/src/features/drive/DriveButtons.tsx:98` — `OpenFromDrive`, the Picker button and the code it finds (R5, R6)
- `apps/web/src/features/drive/DriveButtons.tsx:18` — `packFileText`, the file text (R4)
- `apps/web/src/lib/codes.ts:24` — `findCode`, the first code with a catalog id in a text (R5)
- `apps/web/src/lib/config.ts:140` — `driveShareOn` and the `conta` fields from the config and the build variable (R1)
- `apps/web/src/lib/data.server.ts:10` — the key read from the build environment (R1)
- `apps/web/src/features/account/AccountProvider.tsx:94` — the access created only with the feature on, one per account, forgotten on sign-out, on a sign-out in another tab and on an account change (R1, R3)
- `apps/web/src/lib/csp.ts:8` — `ALLOWED_FRAMES` (R8)
- `apps/web/src/features/legal/privacy.ts:39` — `driveShareText`, the privacy lines (R9)
- `.github/workflows/publicar-site.yml:109` — `SA_GOOGLE_PICKER_KEY` in the build (R1)

## Tests

- `apps/web/test/drive-share.test.tsx` — `driveShareOn` and the `conta` fields: app id digits only, key only from the build variable, none in `data/config.json` (R1); hidden with no app id, no key, no client ID or no connected account, and on `/packs` without the feature (R1); the `drive.file` client with `include_granted_scopes: false` asks nothing before the click, with the e-mail as `login_hint`, and the sign-in scopes do not change (R2); the token kept out of the storage and reused while valid, a token without `drive.file` dropped with no `/revoke`, signing out forgets it with no `/revoke` and the next account asks again with its own `login_hint` and never uses the old token or sees the old link, signing out in another tab forgets it with no `/revoke` and hides the buttons (R3); saving creates the file with the link and the code, opens it and shows the Drive link (R4); opening from `/packs` goes to `/pack?c=`, on `/pack` the preview opens in place and nothing goes into the setup before the accept, a closed Picker does nothing, a file with no code shows the toast (R5, R6); `findCode`: a code alone, a link encoded or not, the first valid one, `SAP-` and a code inside a word ignored (R5); the canceled, blocked (not denied), network, signed-out and google errors (R7); the busy button and its status while the Picker is open (R7a); every text in Portuguese and English with no "seguro", "safe" or "secure" (R10)
- `apps/web/test/media.test.tsx` — the site's `frame-src` (R8)
- `apps/web/test/legal.test.ts` — the `drive.file` lines in the privacy policy only with the feature on (R9)
- No test: the real Google Picker and Drive (the tests use fakes), the new tab opening (R4).

## Known failures

- Only `text/plain` files show in the Picker: a code pasted into a Google Docs document is not read.
- The Drive sharing itself (who can open the file) happens in Drive; the site cannot tell whether the file was shared.
- Profiles are outside this spec (`site-drive-share-profiles`).
