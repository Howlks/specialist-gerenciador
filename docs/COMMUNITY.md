# Community

Everything in the community happens for free, inside GitHub. The site only shows what happens there. Participants need a free GitHub account. Discord comes later, when GitHub can no longer handle the conversation.

## What is already in the repository

| Piece | Where | What for |
|---|---|---|
| Contribution rules | [CONTRIBUTING.md](../CONTRIBUTING.md) | How to run it, how to suggest a project, how to send a pack, commits and curation rules |
| Code of conduct | [CODE_OF_CONDUCT.md](../CODE_OF_CONDUCT.md) | Contributor Covenant 2.1, with the contact hello@howlks.com |
| Security | [SECURITY.md](../SECURITY.md) | How to report a flaw privately |
| Issue forms | `.github/ISSUE_TEMPLATE/` | Suggest a project (`suggest-project.yml`), send a pack (`pack.yml`), claim an item (`claim.yml`), report a bug (`bug.yml`), English first. Blank issues turned off; questions go to Discussions |
| Pull request template | `.github/pull_request_template.md` | Checkboxes for tests, secrets, license and advanced use |
| Discussion forms | `.github/DISCUSSION_TEMPLATE/` | Q&A, Ideas and Show and tell, English first, with ready-made fields (one file per slug, old and new, until the category rename is confirmed) |
| Comments on packages | `apps/web/src/features/drawer/Comments.tsx` | giscus; the config has the four fields since 2026-12-03 (hidden if one is empty) |
| Support page | `/support` on the site | Pix and GitHub Sponsors from the config; "em breve" (Coming soon) while they are empty |

## Security settings

**Private vulnerability reporting** is on (**Settings > Code security > Private vulnerability reporting**). `SECURITY.md` and the issue form point to `https://github.com/Howlks/specialist-gerenciador/security/advisories/new`, which returns 404 if it is turned off. Secret scanning with push protection is on, on the same screen.

## Turn on Discussions

Discussions is on, with the five categories below; GitHub's default categories were deleted. Steps 1 and 2 are done; step 3 is the owner's rename to the English names; step 4 waits for the owner to pin the conversation.

1. In **Settings > General > Features**, check **Discussions** (done).
2. Create the categories (done on 2026-12-03, with Portuguese names).
3. Rename them to English, Portuguese only in the description (owner, in **Discussions > Categories > Edit**; GitHub has no API to rename a category). Everything on GitHub is English first ([specs/operations/github-surfaces.md](specs/operations/github-surfaces.md)):

   | English name | Slug | Portuguese (translation) | Format | What for | Emoji | Description |
   |---|---|---|---|---|---|---|
   | Announcements | `announcements` | Novidades (was `novidades`) | Announcement | Versions, new packs, rule changes | 📣 | `Versions, new packs and rule changes · Versões, packs novos e mudanças de regra` |
   | Q&A | `q-a` | Dúvidas (was `duvidas`) | Question and answer (keep it) | Help to install and use | 🙏 | `Help to install and use Specialist Agent · Ajuda para instalar e usar o Specialist Agent` |
   | Ideas | `ideas` | Ideias (was `ideias`) | Open-ended | Feature requests and requests for packs that do not exist yet | 💡 | `Features and packs you would like to see · Recursos e packs que você gostaria de ver` |
   | Show and tell | `show-and-tell` | Mostre seu setup (was `mostre-seu-setup`) | Open-ended | What each user built, with the SA- code | 🙌 | `Show the setup you built, with its SA- code · Mostre o setup que você montou, com o código SA-` |
   | Packs | `packs` | Pacotes (was `pacotes`) | Announcement | One conversation per catalog project, opened by giscus | 📦 | `Comments on each catalog item, through giscus · Comentários de cada item do catálogo, pelo giscus` |

   The slug column is the slug GitHub gives a category created with the English name. **How the slug follows a rename:** GitHub's documentation only says that a discussion form's file name must match the category slug ("Creating discussion category forms") and that editing a category changes its emoji, title, description and format ("Managing categories for discussions"); it does not say whether the slug changes with the name. So nothing here depends on it:
   - the site reads the categories at build time through the GraphQL API (`discussionCategories { id name slug }`, with the publish workflow's token) and links each one by its name, English or Portuguese, with whatever slug GitHub reports (`site/community-hub.md` R6, R14); without a token it uses the English slugs above;
   - the discussion forms exist for both slugs: `.github/DISCUSSION_TEMPLATE/q-a.yml`, `ideas.yml`, `show-and-tell.yml` and the old `duvidas.yml`, `ideias.yml`, `mostre-seu-setup.yml` (copies);
   - the issue chooser links to `/discussions/new/choose`, not to a category.

   After the rename, open each category: the address (`/discussions/categories/<slug>`) shows its slug. **Follow-up:** once the owner confirms the slugs, remove the forms of the slugs no longer in use (the old ones if the slugs changed, or the new ones if they kept the old slugs) and write the confirmed slugs in this table.

4. Pin a "Comece aqui" (Start here) conversation in Announcements, with the rules and the link to the code of conduct. The conversation exists ("Comece aqui · Start here", <https://github.com/Howlks/specialist-gerenciador/discussions/189>) but is not pinned yet: GitHub has no API to pin, so the owner pins it on the conversation page.
## Turn on comments (giscus)

The comments of each package are stored as replies in Discussions. The site only loads giscus when the user clicks "Ver comentários" (Show comments). Steps 1 to 3 are done (2026-12-03); step 4 happens at the next site publication.

1. The repository is public and Discussions is on. Once the **Packs** category (created as **Pacotes**) exists, install the giscus app on this repository only: <https://github.com/apps/giscus> (done: installed on this repository only).
2. Open <https://giscus.app>, enter `Howlks/specialist-gerenciador`, choose the **Packs** category (then **Pacotes**) and the "specific term" mapping. The page shows the `data-repo-id` and the `data-category-id` (done).
3. Fill in `data/config.json` (done):
   ```json
   "comunidade": {
    "repositorio": "",
    "giscus": { "repo": "Howlks/specialist-gerenciador", "repoId": "R_kgDORV50oA", "categoria": "Pacotes", "categoriaId": "DIC_kwDORV50oM4DMnDF" }
   }
   ```
4. Run `npm test` and publish the site. With the four fields filled in, each package's page gets the comments area and the privacy policy gets the "Comentários" (Comments) section. With any field empty, nothing shows. While maintenance mode is on, the package pages go out as the notice, so only the privacy policy (a legal page, which stays live) gets the section; the comments area shows when the site leaves maintenance.

Each package uses the fixed term `pacote:<id>` (for example `pacote:ollama`). So changing the page address does not lose the comments.

giscus finds a package's conversation by the category **name** (`categoria`), and creates new ones in the category **id** (`categoriaId`). The id does not change with a rename; the name does. So the data build reads the current name of the category with that id (same GraphQL call as the community page) and the site uses it instead of `categoria`; without a token it uses `categoria` from the config. After the owner renames **Pacotes** to **Packs**, also change `categoria` to `"Packs"` in `data/config.json`, so a local build without a token matches too.

**Right after renaming the categories, republish the site.** The giscus name is read only at build time: until the next publication the live site still sends "Pacotes", so an item's existing comments do not load and a first comment can open a second conversation for the same item. Either run **Actions > Publish site > Run workflow** as soon as the categories are renamed, or change `categoria` to `"Packs"` in `data/config.json` in the same sitting and push it to `v3`, which publishes the site (`site/community-hub.md`, Known failures).

## Support: Pix and GitHub Sponsors

Both live in `apoio` in `data/config.json`. An empty channel shows as "em breve" (Coming soon) on the `/support` page, with no link. Both are on since 2026-12-04.

- **Pix:** the key is the maintainer's e-mail (an e-mail or a random key; never a CPF or a phone number, which would be public). The QR code and the copy-and-paste code are generated in the browser, with no outside service. Test with R$ 1 after each change of key.
- **GitHub Sponsors:** `apoio.githubSponsors` is the sponsored account: `HerbertJulio`, the maintainer's personal account, which already has a public Sponsors profile. It turns on the site's button. `.github/FUNDING.yml` carries the same account (`github:`) and the `/support` page (`custom:`), where Pix is.
- **Pro:** stays closed while `pro.ligado` is `false` (the default), even with Sponsors filled in for donations. With `true`, `specialist-agent pro install` starts downloading `<conta patrocinada>/specialist-agent-pro`, because GitHub Sponsors only gives access to repositories of the sponsored account. Access in exchange for a sponsorship is a sale, so the data build refuses `true` while `responsavel.cnpj` is empty (`site/legal-pages.md` R28).

## Curation of community packs

| Stage | Label | Who |
|---|---|---|
| Arrived | `pack` (automatic) | "Send a pack · Enviar um pack" form |
| Approved | `approved` (`aprovado` before the rename; both count) | Curation. The **Community showcase** Action builds `data/comunidade.json` and the site publishes |
| Back in review | `in-review` (was `em-analise`) | The Action, when someone without write access edits an approved pack |
| Rejected | close the issue, with a reply explaining why | Curation |

A pack edited (text or title) after the last approval (`approved`, or `aprovado` before the rename), by someone other than the approver, leaves the showcase on the next run of the Action, even if the label is still there: `scripts/community.mjs` reads the edit history through the GitHub GraphQL API (that is why it needs `GITHUB_TOKEN`). To approve again, remove and re-add the `approved` label.

The labels were renamed from Portuguese to English (`aprovado` to `approved`, `curadoria` to `curation`, `em-analise` to `in-review`) in place, by `scripts/github.mjs`, so they keep their issues; run **Actions > Sync labels > Run workflow** once to do it right away ([specs/operations/github-surfaces.md](specs/operations/github-surfaces.md) R2).

Advanced-use packages enter the showcase only with the risk warning of each item (see [CURATION.md](CURATION.md#advanced-use)).

## Moderation

- Written rules: the code of conduct and the "Comece aqui" (Start here) conversation.
- Free GitHub tools: hide a comment, lock a conversation, block the user in the organization and limit interaction for a while.
- Never ask for a key, password or `.env` in a comment. If someone pastes one, hide it right away and tell the user to rotate it.
- Affiliate links never go into an issue, discussion or comment.
