# Discord notifications

> Status: planned · Area: operations

## What it does

When a community pack is approved, a version is released or a newsletter is published, a message goes to a Discord channel through a webhook. It is only a notification: nothing is read from Discord.

## Rules

R1. The webhook address lives in the secret `SA_DISCORD_WEBHOOK`. Without the secret, the step is skipped with no error. The address never shows in the log or in an error message.
R2. Pack approved: after "Vitrine da comunidade" writes a new pack to `data/comunidade.json`, the message carries the author's login and the issue link.
R3. New version: at the end of "Lançar versão", the message carries the number and the Release link.
R4. Newsletter published: on the push that changes `publicado` to `true` in a file of `data/boletim/`, the message carries the title and the page link (`planned/weekly-newsletter.md` R9).
R5. The message is built only from the project's fixed text, numbers, logins and https links to the site or GitHub. Issue title, issue body and a name given by the submitter do not go in.
R6. `allowed_mentions` goes empty: the message does not mention a person or role, even if the login carries `@`.
R7. Each notification goes out once: running the Action again with no new data does not send another message.
R8. A Discord failure (network, 4xx or 5xx) does not fail the Action: it becomes a warning in the log, without the address.
R9. It only sends with `SA_AUTOMACAO=ligada`. A manual "Run workflow" also sends.

## Files

- `scripts/avisar.mjs` (new) — builds and sends the message; `f` swappable for the test (R1, R5 to R8)
- `.github/workflows/comunidade.yml` — step after writing (R2)
- `.github/workflows/lancar-versao.yml` — step at the end of the `lancar` job (R3)
- `.github/workflows/boletim.yml` (from `planned/weekly-newsletter.md`) or `publicar-site.yml` — newsletter step (R4)
- `scripts/comunidade.mjs:49` — `montarComunidade`, where the new pack comes from (R2, R7)
- `docs/specs/operations/gates-and-secrets.md` — the new secret goes into the list of R6 to R8

## Tests

- `tests/test-avisar.mjs` (new), with a fake `fetch` — without the secret it does not call the network; the three messages; issue text kept out of the message; `allowed_mentions` empty; a Discord failure with no error and without the address in the log; with no new data, no call (R1 to R8).
- The steps in the Actions (R2 to R4, R9) have no test.

## Known failures

- Today nothing notifies the community: an approved pack and a new version only show on the site and on GitHub.
- "Vitrine da comunidade" runs every day and on every issue (`.github/workflows/comunidade.yml:10`): without the R7 tracking, an approved pack would be announced on every run.
- Anyone with write access to the repository can read the secret by changing the workflow (`operations/gates-and-secrets.md`, "Known failures").
- Outside this spec: bot commands; weekly summary; email notification.
