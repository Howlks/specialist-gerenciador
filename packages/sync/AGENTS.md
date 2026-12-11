# packages/sync

Sign-in with Google and the user's profile in their own Drive (the hidden `appDataFolder`), for the site and the manager.

## Work here

- `npm run check -- sync` before a commit: the types, then the tests (`test/`, Vitest).
- The behavior is in `docs/specs/core/synced-profile-and-drive.md` and `docs/ACCOUNT.md`.

## Boundaries

- It imports no other module (`docs/specs/operations/method-gates.md` R1). The others import it only by its `exports`: `profile`, `drive`, `web`, `node` and `google` (R3).
- `web` runs in the browser and `node` in the agent; `profile`, `drive` and `google` run in both.

## Where things are

- `src/profile.ts`: the format of the profile, its check and the merge of two copies.
- `src/drive.ts`: read, write and sync in the Drive.
- `src/web.ts`: the sign-in in the browser; `src/node.ts`: the sign-in in the agent, with PKCE.
- `src/google.ts`: the scopes and Google's errors.

## Watch out

- The scopes are what the user agreed to: a new one changes Google's consent screen and needs a decision first.
- No token, code or profile of a real account in a log, a message or a test.
- Only erasable TypeScript (`erasableSyntaxOnly`), imports with the `.ts` extension: no `enum`, no `namespace`.
