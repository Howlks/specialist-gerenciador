# Synced profile and Drive

> Status: ready · Area: core

## What it does

Keeps the account's setup (choices from the site, computers and what each one has installed, skills sent to Claude.ai) in a file in the app's hidden folder in the user's own Google Drive. The site and the manager use the same package. When each app syncs, and what "Apagar" ("Delete") and "Dispensar" ("Dismiss") do there, is in `site/site-google-account.md` and `manager/google-account.md`. This "profile" has nothing to do with the profiles of the context controller: the library and the controller profiles are not part of it; the manager backs them up in separate files of the same folder (`manager/drive-backup-and-export.md`), and sharing them is `core/shared-profiles.md`. A computer cannot be removed from the profile: that would need a removal mark for devices (`removidoEm`) that the site and the manager both understand first.

## Rules

R1. The profile has `version: 1`, `updatedAt`, `choices`, `devices` and `web`. It keeps no language: the site takes it from the address and the manager has its own setting. A file an older version saved (Portuguese keys such as `escolhas`) reads as an empty profile, with no migration (`planned/english-names.md` R25).
R2. Count limits: 3,000 choices, 24 devices, 3,000 installed items per device, 600 web uploads. They also hold on `merge` and on every local change (`capProfile`), so a write never goes past them: the cut keeps the enabled entries first, then the newest (`at`, `seenAt`), with the key as the tie-break, so the merge stays commutative.
R3. `normalizeProfile` takes only the first N entries of each map (N from R2) and only then validates: an invalid entry takes a slot and the valid ones past the limit disappear.
R4. `merge(a, b)` is commutative and idempotent: the result does not depend on the order.
R5. Choice and web upload: the newest `at` wins; on a tie, on wins over off.
R6. Device: the newest `seenAt` wins, with the whole snapshot.
R7. A removal mark (a choice or web upload turned off) disappears after 120 days (`REMOVAL_MARK_DAYS`).
R8. `withSetup(ids)` turns on what is in the list and turns off the rest of what was on. A caller that only knows part of the catalog passes the chosen ids it does not know along with its list, so they stay on (the site does this, `site/site-google-account.md` R7).
R9. `chosenIds` returns the ids that are on, from oldest to newest.
R10. The profile file in Drive is called `specialist-agent.json`, in `appDataFolder`. The library backups are `specialist-agent-backup.json` files in the same folder (`createBackupStore`, `manager/drive-backup-and-export.md` R2); `read`, `write` and `syncProfile` never touch them. The app sees no other Drive file.
R11. `read` lists up to 10 copies with that name, from newest to oldest, and downloads all of them. It merges the ones it could read; when there is more than one copy, it writes the merge to the newest copy in Drive and deletes the other ones, corrupted copies (invalid JSON) included. Every copy corrupted: it deletes all but the newest and returns that one marked `corrupted`, with an empty profile. No copy: returns `null`. A copy past the first 10 goes on a later read.
R12. `write` with an id does a `PATCH`; if the file disappeared (404), it creates another.
R13. `syncProfile`: reads Drive, merges with the local one and only writes when the merge differs from what is in Drive. With no file, it creates one with the local profile; with every copy corrupted, it writes the local profile over the newest one instead of creating another file. Returns `sent`, `received` and `stamp`, the file's id and `modifiedTime` after the sync (`write` returns both). It lists the copies first and `read` reuses that listing. With `last` (the stamp of the caller's previous sync, passed only when nothing changed locally since then) and a listing of that same single file with the same `modifiedTime`, it stops after that one request and returns `unchanged: true` with the local profile (`site/site-google-account.md` R5a).
R14. A 401 response: `createDrive` calls `token(true)` and tries once more. Another 401: error `signed-out`. On the site, `token(true)` marks the stored session as expired (the user stays for the next sign-in) and fails with `signed-out`, because the token model cannot renew without a click; the manager passes the parameter on to its own sign-in.
R15. A 403 response for missing permission: error `denied`. Any other 403: error `google` (rate limit, try again).
R16. `erase` removes every file of the app's folder, one at a time: the profile copies and the library backups. It lists again (pages of 10, any name) until nothing is left, at most 20 rounds. An error in the middle stops it and leaves the rest.
R17. Text above the ceiling is cut, not dropped. General ceiling of 200 characters; `kind` and `brand` 24, `version` and `app` 40, PC name 60, `gpu` 80. An empty PC name becomes `Computador`.
R18. Choice id and `itemId` follow `^[a-z0-9][a-z0-9._-]{0,63}$`. Device id follows `^[A-Za-z0-9_-]{6,64}$`; `newDeviceId` generates 24 hex characters. The web upload key is `<item key>/<skill name>`: a key without `/` (the old format, keyed only by the skill name) is dropped on read and `saveWebUpload` does not write it. A choice or device with an id outside the format is dropped; an `itemId` outside the format only disappears from the item.
R19. A device with `os` outside `win`, `mac`, `linux` or an invalid `seenAt` is dropped. A choice or web upload without a valid date in `at` is dropped. An invalid `updatedAt` becomes `1970-01-01T00:00:00.000Z`.
R20. Defaults: a choice without `on: true` counts as off; a web upload without `on: false` counts as on; an installed item without `enabled: false` counts as active.
R21. Besides 401 and 403: a 404 response passes without an error, any other non-ok status becomes `google` and a network failure becomes `network`.
R22. `saveWebUpload` returns the same profile when `on` and `itemId` did not change. `saveDevice` normalizes the computer and replaces the whole snapshot; an invalid computer is ignored.
R23. `installedByItem` returns, for each `itemId`, the computers that have the item installed.
R24. Two devices that write at the same time: the last write replaces the file (Drive has no precondition on the update); the other device's change goes back to Drive on its next sync, because `syncProfile` merges its local profile again.

## Files

- `packages/sync/src/profile.ts:70` — limits; `:74` — id format; `:147` — `normalizeProfile`; `:234` — `merge`
- `packages/sync/src/profile.ts:261` — `withSetup`; `:276` — `saveDevice`; `:283` — `saveWebUpload`
- `packages/sync/src/drive.ts:72` — `createDrive`; `:128` — `read`; `:185` — `syncProfile`; `:239` — `createBackupStore`
- `packages/sync/src/web.ts:221` — `token` on the site, `forceNew` expires the session
- `packages/sync/src/google.ts:60` — `request` (network failure)

## Tests

- `packages/sync/test/profile.test.ts` — format, invalid id, old mark, commutative merge, `withSetup`, newest snapshot, web upload without rewriting, old web keys dropped, a file with the Portuguese keys read as empty, count limits on the merge (24 newest devices, every enabled choice kept) and on a local change. The cut on read and the text cut have no test.
- `packages/sync/test/drive.test.ts` — read, two valid copies merged, 6 copies collapsed into the newest one, a corrupted copy next to a valid one deleted, every copy corrupted written over instead of a new file, first 401 with a retry, only writes if it changed, delete with 1 file and with 12, delete also removes the library backups. The second 401 becoming `signed-out` has no test.
- `packages/sync/test/login.test.ts:178` — on the site, `token(true)` expires the session in every tab, notifies and keeps the last user; a vault with the old `usuario` key counts as signed out
- `apps/web/test/account.test.tsx:108` — the site keeps on, across syncs, a choice whose id its catalog does not know

## Known failures

None.
