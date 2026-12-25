# Check for updates and status

> Status: ready · Area: manager

## What it does

Checks whether each installed thing is up to date, has an update, was discontinued or is stale. The result shows as the status of each row in Installed.

## Rules

R1. Statuses: `current`, `update`, `discontinued`, `stale`, `unknown`.
R2. Plugins, except those from the `builtin` and `skills-dir` marketplaces: updates each marketplace of those plugins, one at a time (`claude plugin marketplace update <marketplace>`, 3 min each), and compares the installed version with the one in the local `marketplace.json`. With no version on either side, it compares the commit (`source.sha`). If the plugin's source in the marketplace is a path and carries no version, the version in that folder's `plugin.json` counts. An `update` carries the `mark` of what the marketplace offers (`install-update-toggle-remove.md` R20) and `runs`, the catalog items its connectors are (`../core/team-policy.md` R23); with a reason against it, `noUpdate` of the state has it and there is no button. If updating the plugin's marketplace fails, the plugin only comes out `update` (the local copy already carries a new version); otherwise it stays `unknown` with reason `marketplace-failed`. Plugins from the other marketplaces keep being checked. Without `claude`, all of them stay like that, with reason `no-claude`.
R3. Versions are compared number by number ("1.10.2" is greater than "1.9.9"). What comes before the first number and the `+build` do not count ("v2.0" ties with "2.0.0") and a missing part counts as 0. What comes after the numbers is a pre-release when it starts with "-" or with a pre-release marker (`a`, `alpha`, `b`, `beta`, `c`, `rc`, `pre`, `preview`, `dev`, `canary`, `nightly`, `snapshot`) and sorts before the final ("1.0.0-beta", "1.0.0-rc.1" and "1.0.0rc1" are lower than "1.0.0"). Starting with `post`, `p`, `r` or `rev` (even after "-"), or with anything else without "-", it is a post-release and sorts after the final ("1.0.0.post1", "1.0.0_1" and "9.6p1" are greater than "1.0.0" and "9.6"). Between suffixes of the same kind, part by part: number by value, word alphabetically, number before word ("beta" < "rc.1" < "rc.2" < "rc.10").
R4. Skills and folders with a commit and a remote, except those of R23: a GitHub remote (https or SSH) becomes `https://github.com/<dono>/<repo>`; another remote only goes in if it is https. Runs `git ls-remote <url> HEAD`, 4 in parallel, 25 s each. A different commit becomes `update`, with the whole commit in `commit`, and the update goes to that commit, also from a detached one and also when a newer one was pushed since (`install-update-toggle-remove.md` R6). Without `git` it stays `unknown` with reason `no-git`; with no answer (network, timeout, error), with `git-failed`.
R5. npm apps without a version of their own (R24): `npm outdated -g --json` (60 s). With `latest` different from `current` it becomes `update`; the rest becomes `current`. The output only counts with exit code 0 or 1 and a JSON object without `error` (empty, only with code 0). Otherwise, every npm app stays `unknown` with reason `no-npm` (without `npm`) or `npm-failed` (killed, timeout, no JSON).
R6. An "always current" connector (`@latest` or URL) becomes `current`.
R7. From the catalog: an archived project becomes `discontinued`; with no push for more than 365 days it becomes `stale`.
R8. The worst notice wins: discontinued, then update, stale, up to date, unknown.
R9. With no signal at all, the status is `unknown`.
R10. Only one check at a time. A request during another one returns the current statuses, without checking.
R11. Every check writes `~/.specialist-agent/status.json`; if the write fails, it goes on without a warning. The full one replaces all statuses (items that vanished leave) and writes `lastCheck` in `app-settings.json`. The partial one (by targets) merges the results and does not change `lastCheck`.
R12. Automatic on start, if the last one was more than 6 hours ago, and every 6 hours. Only with the "verificação automática" (automatic check) setting on.
R13. After install, update or roll back, it rechecks only the targets, without updating the marketplaces.
R14. On start and then once a day, the agent downloads the catalog and the feed from the website again.
R15. `SA_NO_NET` turns off the automatic check and the reading of the catalog and the feed.
R16. During the check, the button is disabled and shows "Verificando d de n" (Checking d of n). The total counts all entries, but only plugins, git and npm move it forward; at the end it jumps to the total. Outside a check, the button says "Verificar atualizações" (Check for updates) and its tooltip shows "verificado há X" (checked X ago) (relative time).
R17. A skipped version shows as `current` as long as the latest one is the skipped one (see `rollback-skip-whats-new.md`).
R18. The button (`check` request) runs the full check always with the marketplaces updated, even with `SA_NO_NET` or the automatic check off, and returns the window's whole state.
R19. Each status keeps `checkedAt`, shown in the item drawer. `lastCheck` also shows in Settings, under "verificação automática" (automatic check).
R20. A status with a check reason (`no-git`, `git-failed`, `no-npm`, `npm-failed`, `no-claude`, `marketplace-failed`) shows, in the status tooltip and in the drawer, the reason text (`sd.why.<motivo>`, in Portuguese and English) in place of the general text.
R21. A renamed or transferred GitHub repository is still checked through GitHub's redirect (R4); the stats update (`scripts/update.mjs:153`) reports the new name under "Renomeados" (Renamed), so the catalog's `repo` is fixed there.
R22. Cancelling a job kills only the processes that job's steps opened (`job-queue.md` R13): the `git ls-remote` and the `npm outdated` of a check in progress, opened outside the queue, go on.
R23. Released commit (`planned/security-phase-2.md` R3): a skill or folder with a commit, linked to a `repo` or `skilldir` catalog item that installs its released commit (`pinnedCommit`, `core/install-plan.md` R25) and whose remote is that item's repository (`https://github.com/<repo>`, https or SSH, any case, with or without `.git`), is compared with `security.commit`, without `git ls-remote` and without the network: the same commit becomes `current`; another one becomes `update` with `latest` the first 7 hex of `security.commit`, even when the folder is at a newer commit nobody analyzed (someone who installed from HEAD). A commit that is not the released one never becomes `latest`. A folder linked to the item with another remote, and an item without `security.commit`, keep R4.
R24. An npm app whose catalog item installs an exact version (`npm install -g <pacote>@<n.n.n>`, `pinnedNpm`) is compared with that version, without asking npm: a lower one becomes `update` with the catalog's version as `latest`; the same or a higher one, `current`. The update never goes past the version we checked, and never takes a newer one back.

R25. When another catalog arrives, or arrives during a check, the things already checked that follow it (R23, R24) are compared again at once, without the network, so the version on the screen is the one that goes in.

## Files

- `apps/manager/src/agent/status.ts:41` — version comparison (pre- and post-release in `:19`)
- `apps/manager/src/agent/status.ts:59` — plugin status and from the catalog (`:68`); `:106` — output of `npm outdated`
- `apps/manager/src/agent/status.ts:132` — full check; marketplaces one at a time in `:147`
- `apps/manager/src/agent/status.ts:106` — `releasedCommit`, the released commit of a folder (R23); `packages/core/src/pinning.ts:191` — `pinnedCommit`; `:166` — `pinnedNpm` (R24)
- `apps/manager/src/agent/claude.ts:158` — newest version in the local marketplace; `:234` — `marketplaceEntry`; `:289` — updating a marketplace
- `apps/manager/src/agent/controller.ts:244` — `checkUpdates`; timers in `:271`
- `apps/manager/src/agent/rpc.ts:113` — the `check` request from the button
- `apps/manager/src/interface/src/features/installed/InstalledScreen.tsx:26` — button and progress
- `apps/manager/src/interface/src/features/drawer/EntryDetails.tsx:41` — `checkedAt` and the reason in the drawer; `apps/manager/src/interface/src/components/StatusPill.tsx:10` — reason text (R20)

## Tests

- `apps/manager/tests/agent/core.test.ts:224` — versions without a suffix, commit, archived, stale, worst notice and SSH remote. No test for `checkUpdates`, the write and the screen.
- `apps/manager/tests/agent/update-at-its-turn.test.ts` — a new catalog before and during a check (R25).
- `apps/manager/tests/agent/status-and-versions.test.ts` — pre- and post-release (R3), a marketplace that did not update, including only one out of two (R2), `git` missing or not answering (R4), `npm` missing or killed (R5), the exact version of the catalog (R24).
- `apps/manager/tests/interface/status-reason.test.ts` — text of each reason in both languages (R20).
- `apps/manager/tests/agent/core.test.ts:570` — "cancel kills only the processes the job's steps opened": a process opened outside the queue goes on (R22).
- `apps/manager/tests/agent/core.test.ts:266` — R23: the same commit is `current` and another one, older or newer, `update` with the 7 hex of `security.commit`, with no `git ls-remote`; an SSH remote counts; another remote or an item without `security.commit` goes back to R4.

## Known failures

- A skill or folder of an item without `security.commit` (most items until their released commit appears, `operations/catalog-security.md` R20) still follows the remote HEAD (R4).
