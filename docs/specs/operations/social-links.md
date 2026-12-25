# Social links

> Status: ready · Area: operations, site and core

## What it does

Anyone suggests, through a GitHub issue, a public video or post about a catalog item. Curation approves it with a label, the "Social links" Action writes `data/social.json`, and the item page and drawer show it in the "Detalhes" (Details) tab as a plain link with the title, the author and the network. Nothing is embedded and no request goes to a network. The Action checks every day if the pages still exist. Whoever made the post can ask for its removal. It is the moderation of the tips (`community-tips.md`), with the same code.

## Rules

**Suggesting and approving**
R1. `.github/ISSUE_TEMPLATE/social-link.yml` sets the label `social` and has the fields `about` (`item:<id>`), `link`, `title` (5 to 120 characters), `author` (2 to 60) and three required boxes: the post is public and about the item; no affiliate link and no private person's data; who made it or was paid for it says so in the title.
R2. `suggestLinkUrl(repository, id)` opens the form with `about` filled in; `removeLinkUrl(repository, url)` opens the removal form with `link` filled in. Without a valid repository, id or address they return empty text and the button does not show.
R3. Only open issues with `social` and `approved` (or `aprovado`), not a pull request and not edited after the approval by someone else (`needsReview`, `community-showcase.md` R7 and R8), about an item of the catalog, get in. `buildSocial` reads the form's headings with `bodySection` and `parseAbout`.
R4. `.github/workflows/social-links.yml` ("Social links · Links das redes") follows `tips.yml`: issue triggers, cron `53 8 * * *`, "Run workflow", the `SA_AUTOMACAO=ligada` gate, the concurrency group `social-links`, `back-to-review <n> social`, the commit `chore(community): update the social links` with a rebase and one retry. "Publish site" runs after it (`site-publishing-and-maintenance.md` R4a) and the robot watch follows it.
R5. `socialUrl` accepts only the address of a post or video on YouTube, X, Instagram, TikTok, LinkedIn, Reddit, Threads, Bluesky, DEV and Medium, `https` only, and returns its short form: the query and the fragment are dropped, so no tracking or referral code is published. A profile, a search, a shortener or any other site stays out. `checkSocial` keeps the 8 newest links per item, each address once per item; title and author are plain text, never cut, never with `://`.

**Dead links**
R6. The daily run and "Run workflow" pass `--check-links`; an issue event does not. YouTube, X and TikTok are asked through their public oEmbed address, the others on the page itself, 15 s each. Only 404 and 410 (and 400 from an oEmbed address) count as missing. A refusal, a limit, an outage or a login page proves nothing and changes nothing.
R7. A link missing for the first time gets `failingSince`; still missing on a later day, it gets `dead: true` and leaves the site. When the page answers again, it comes back by itself. The Action's log lists the hidden ones.

**Data and removal**
R8. `data/social.json` is `{ version: 1, links: [{ number, item, url, title, author, failingSince, dead }] }`. It keeps no login of who suggested it. Without `GITHUB_TOKEN` or with an API error the script exits with 1 and does not write.
R9. `.github/ISSUE_TEMPLATE/link-removal.yml` (label `link-removal`; fields `link` and an optional `why`) asks for a link to go out. Approved, it removes the address from every item and blocks it for as long as the issue stays open, even if someone suggests it again. Who has no GitHub account or does not want a public issue writes to the contact of the privacy policy, and curation opens the request without naming the person.

**Site**
R10. With `community.social` `true` in `data/config.json`, the "Detalhes" tab of the drawer and of the item page shows "Vídeos e posts sobre este item" (Videos and posts about this item) before the tips: the title as a link (new tab, `rel="noopener noreferrer nofollow ugc"`), "<author>, no <network>" and "Pedir remoção" (Request removal). With no link, one sentence invites a suggestion. "Sugerir um link" (Suggest a link) opens the form. The file is read at build time; there is no embed, no thumbnail and no fetch.
R11. With the switch on, the privacy policy has the section "Links para vídeos e posts" (`socialOn`), a legal basis line and GitHub's list names the suggestions (`site/legal-pages.md` R5).

## Files

- `packages/core/src/social-links.ts` — `socialUrl`, `checkSocial`, `readSocial`, `suggestLinkUrl`, `removeLinkUrl` (R2, R5, R8)
- `scripts/social.mjs` — `buildSocial`, `removedUrls`, `linkState`, `checkLinks` (R3, R6 to R9); `scripts/github.mjs` — the labels and the back-to-review comment
- `.github/ISSUE_TEMPLATE/social-link.yml`, `.github/ISSUE_TEMPLATE/link-removal.yml`, `.github/workflows/social-links.yml`, `data/social.json`
- `apps/web/src/features/drawer/SocialLinks.tsx`, `apps/web/src/lib/i18n/texts/drawer.ts` (R10); `apps/web/src/features/legal/privacy.ts`, `apps/web/src/features/legal/common.ts` (R11)
- `docs/CURATION.md` — how to approve a link and a removal

## Tests

- `packages/core/test/social-links.test.ts` — every network, refused addresses, the text, the limits, dead links, the forms.
- `tests/test-social.mjs` — the issues, the removal, the page check, the two days, the forms and the data file; `tests/test-workflows.mjs` — the Action; `tests/test-github.mjs` — the forms' ids and labels.
- `apps/web/test/social-links.test.tsx` — the block, the empty state, off, both languages, nothing embedded; `apps/web/test/legal.test.ts` — the section.

## Known failures

- `SA_AUTOMACAO` is not set yet: until then the Action only runs through "Run workflow".
- Instagram, LinkedIn, Threads and Reddit often answer a robot with a login page or a refusal: a post removed there may stay until someone reports it (R6 fails open on purpose).
- The title is what the person typed: curation compares it with the post before approving.
- The manager window does not show the links.
