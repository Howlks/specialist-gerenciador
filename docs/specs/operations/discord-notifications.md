# Discord notifications

> Status: ready · Area: operations

## What it does

When a community pack or profile is approved, a version is released or a newsletter is published, a message goes to a Discord channel through a webhook. It is only a notification: nothing is read from Discord. It is off until the owner creates the secret `SA_DISCORD_WEBHOOK`; the invite that shows the server on the site is a separate field, `community.discord` in `data/config.json` ([../site/community-hub.md](../site/community-hub.md) R7).

## Rules

R1. The webhook address lives in the secret `SA_DISCORD_WEBHOOK`. Without the secret, the script says Discord is off and ends with 0, with no network call. An address that is not `https://discord.com/api/webhooks/<id>/<token>` (or its `discordapp.com`, `canary` and `ptb` forms) is not called. The address never shows in the log or in an error message.
R2. Approved pack or profile: after "Community showcase" saves `data/community.json`, the message has one line per entry whose issue number was not in the file before, with the kind, the author's login and the issue link, then the link of `/community`. An entry without a GitHub login or issue link is not told.
R3. New version: at the end of the `lancar` job of "Release", the message carries the number and the Release link.
R4. Newsletter published: "Publish site" keeps the `newsletter.xml` that the branch `gh-pages` had, and after publishing tells each issue of the new file that was not in it, with the title curation wrote and the page link. Without the file before (a site never published), nothing is told.
R5. The message is built only from the project's fixed text ("English · Português"), numbers, logins, the newsletter title and https links to the site or GitHub. The title, the text and the names inside a submitted issue do not go in. One message lists up to 8 entries, then "+N", so it stays under Discord's 2,000 characters.
R6. `allowed_mentions` goes empty: the message mentions no person or role.
R7. Each notification goes out once: the showcase compares with the branch as it was before the run's own push (`FETCH_HEAD`), the newsletter with the site published before. Running again with no new data sends nothing.
R8. A Discord failure (network, 4xx or 5xx, 10 seconds without an answer) does not fail the workflow: it becomes a warning in the log, without the address and without the error's own text.
R9. The three steps are in workflows gated by `SA_AUTOMACAO=ligada` (`gates-and-secrets.md` R1); a manual "Run workflow" also sends.
R10. The secret reaches only the step that runs the script, through `env`. "Release" passes it by name to "Publish site", which declares it as optional.

## Files

- `scripts/discord.mjs` — `showcaseMessage`, `releaseMessage`, `newsletterMessage` and `send` (R1 to R8)
- `.github/workflows/comunidade.yml` — last step (R2); `.github/workflows/lancar-versao.yml` — last step of `lancar` (R3); `.github/workflows/publicar-site.yml` — the feed kept before publishing and the last step (R4, R10)

## Tests

- `tests/test-discord.mjs`, with a fake `fetch` — no call without the secret, with nothing new or with another address; the three messages; the issue title kept out; an odd login or tag refused; 30 packs in one message; `allowed_mentions` empty; a 404 and a network error become a warning without the address; the command ends with 0 with a reference that does not exist (R1 to R8).
- `tests/test-workflows.mjs` — the secret is only in the three steps that run the script, and never in a `run` line (R10).
- No test sends to a real Discord or runs the workflows.

## Known failures

- A pack that leaves the showcase and is approved again later is told again: the file does not remember what left (R7).
- When the notice fails (R8), it is not sent later.
- Anyone with write access to the repository can read the secret by changing a workflow (`gates-and-secrets.md`, "Known failures").
- Outside this spec: bot commands; a weekly summary; email.
