# Downloads that ask again

> Status: ready · Area: core

## What it does

A server that answers 503 to one request, or a connection that drops, does not stop an install or an update: the app asks for the file again, at most twice, in a few seconds. One helper (`packages/core/src/ask-again.ts`) decides this for everything the window and the terminal download themselves.

## Rules

R1. A download is asked again only after the answers 429, 502, 503 and 504, a time out, or a connection that drops before the answer or in the middle of the body.
R2. Everything else is final on the first try: any other answer (403 and 404 included), a wrong hash, a wrong signature, a file over its size limit, a redirect that is refused, a file in the wrong format. So are a name that does not exist, a refused connection and a bad certificate, which say that there is no way to that server and not that it had a hiccup.
R3. At most 2 more tries, after 0.5 s and 2 s. A `Retry-After` (seconds or a date) longer than that wait is respected up to 10 s. A server that asks for more than 10 s is not asked again now.
R4. Each try has a time limit, body included, and all of them, with the waits, have a total. A wait that would go past the total does not start. Whoever called may give up at any time, in a wait too, and gets its own reason.
R5. A try is the whole download from the first address: every check (https only, redirects, status, size) runs in each one, the hash and the signature are checked on what the last one brought, and nothing of a failed try is kept, in memory or on disk.
R6. What asks again, and its limits:

| Download | One try | Total |
|---|---|---|
| Rule file, window and terminal ([rules-in-catalog.md](rules-in-catalog.md) R4) | 20 s | 40 s |
| `catalog.json` and the `app.json` that checks it ([catalog-validate-download.md](catalog-validate-download.md) R12, R23) | 15 s | 30 s each |
| `app.json`, `community.json`, `tips.json` in the window's round ([../manager/catalog-and-feed.md](../manager/catalog-and-feed.md) R4, R5) | 15 s | 30 s each |
| The feed of the update ([../manager/agent-self-update.md](../manager/agent-self-update.md) R1) | 15 s | 30 s |
| The update package (R7 there) | 10 min | 10 min |
| The signature of the package (R18 there) | 15 s | 30 s |

R7. The queries of an analysis ([analyze-outside-item.md](analyze-outside-item.md) R8, R9) and the notes of a version ([../manager/rollback-skip-whats-new.md](../manager/rollback-skip-whats-new.md) R14) ask again through `fetchAgain`, inside the time limit each one already had. It covers the answer, not a body cut in the middle.
R8. What another program downloads (`git`, `npm`, `npx`, `claude`) follows that program and is never repeated by this helper: skills by commit, agent files, the clone of an analysis, the private catalog. A test or a journey gets the new tries only by using the app.
R9. After the last try, the text says, in Portuguese or English, that the server did not answer and that trying again later is enough: the rule in the window and in the terminal, `--update` in the terminal, the check and the download of an update. A download of an update that got no answer also shows in the banner. The files of the window's round stay silent, with what was there (`../manager/catalog-and-feed.md` R14); a signature that could not be downloaded stays `signature-unchecked`.

## Files

- `packages/core/src/ask-again.ts` — `askAgain`, `fetchAgain`, `retryAfterMs`, `NoAnswerError` (R1 to R5, R7)
- `packages/core/src/node/rule-source.ts` — `downloadRule`; `packages/core/src/catalog.ts` — `getHttps`, `getOnce`; `packages/core/src/node/analyze-outside.ts` — `finishAnalysis`
- `apps/manager/src/agent/catalog.ts` — `siteText`, for the three files of the round; `apps/manager/src/agent/update.ts` — `downloadPackage`; `apps/manager/src/agent/signing.ts` — `downloadSignature`; `apps/manager/src/agent/versions.ts` — `whatsNew`
- `packages/cli/src/commands/rules-install.ts` — `sourceErrorText`; `apps/manager/src/interface/src/features/updates/UpdateBanner.tsx` — `useUpdateLine` (R9)

## Tests

- `packages/core/test/ask-again.test.ts` — the helper against a server on this machine (`packages/core/test/hiccup-server.ts`) (R1 to R5, R7)
- `packages/core/test/download-retry.test.ts` — rule file, catalog, feed and analysis (R2, R5 to R7, R9)
- `apps/manager/tests/agent/download-retry.test.ts` — the files of the site, the update feed and package; `apps/manager/tests/agent/signing.test.ts` — the signature (R2, R5, R6, R9)
- `packages/cli/test/rules.test.ts`, `apps/manager/tests/interface/app.test.tsx` — the texts (R9)

## Known failures

- The install scripts of the site (`apps/web/public/install.sh`, `install.ps1`) download with curl, wget or PowerShell and ask once.
