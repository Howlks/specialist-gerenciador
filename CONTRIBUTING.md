# How to contribute

Thank you for wanting to help Specialist Agent. You can contribute without coding: suggesting a project for the catalog, sending a pack, reporting a bug or helping in [Discussions](https://github.com/Howlks/specialist-gerenciador/discussions). By taking part, you agree to the [code of conduct](CODE_OF_CONDUCT.md).

*Resumo em português no fim.*

## Ways to help

| I want to... | Where |
|---|---|
| Ask a question | Discussions > Q&A (Dúvidas until the owner renames the category, see [docs/COMMUNITY.md](docs/COMMUNITY.md)) |
| Request a feature or a pack that does not exist yet | Discussions > Ideas (Ideias until the rename) |
| Suggest a GitHub project for the catalog | [Issue "Suggest a project · Sugerir um projeto"](https://github.com/Howlks/specialist-gerenciador/issues/new?template=suggest-project.yml) |
| Claim a catalog item I maintain | [Issue "Claim an item · Reivindicar um item"](https://github.com/Howlks/specialist-gerenciador/issues/new?template=claim.yml) (see below) |
| Send my setup to the community showcase | On the site, in **Meu setup (My setup) > Enviar para a vitrine** (opens the [issue "Send a pack · Enviar um pack"](https://github.com/Howlks/specialist-gerenciador/issues/new?template=pack.yml) already filled in) |
| Report a bug | [Issue "Report a bug · Relatar um erro"](https://github.com/Howlks/specialist-gerenciador/issues/new?template=bug.yml) |
| Report a security flaw | **Never in a public issue.** See [SECURITY.md](SECURITY.md) |
| Change code or documentation | Pull request (see below) |

## Curation rules

The catalog only points to public GitHub projects; it does not store third-party code. A project gets in when:

- it has **500 stars or more** (Claude Code mods can get in earlier, with the new-project seal);
- the README explains how to install on **Windows or Mac**;
- the license is clear in the repository (a project without a license or with a non-commercial license only gets in with the warning in the `note` field);
- it is active (a project stale for more than a year gets the "sem atualização" (stale) seal; an archived one leaves the packs).

What does not get in:

- anything for piracy, bypassing licenses or payment, cheating in online games, breaking into other people's systems, spreading malware or collecting personal data without consent;
- voice or face cloning without a clear consent warning.

**Dual-use** projects (reverse engineering, malware analysis, security testing, mods that change installed games) can get in marked as **advanced use**, with the risk warning in Portuguese and in English. The format is in [docs/CURATION.md](docs/CURATION.md#advanced-use).

Support and affiliate links **never** change the order, the stars, the filters or the entry of a project. Curation reviews the suggestions once a week. A robot reads the repository you suggest, without running anything, and comments a draft card on the issue with what it found and a security scan; curation decides.

### Community packs

1. Build the setup on the site and click **Enviar para a vitrine**.
2. GitHub opens the form already with the `SA-` code and the items. Say what the pack is for and check the rule boxes.
3. The issue is created with the `pack` label. When curation approves it, it gets the `approved` label (`aprovado` before the rename, which still counts) and the pack shows in the site's showcase with your GitHub user.
4. If the text or the title changes after the approval, by someone other than the approver, the pack leaves the showcase until curation approves it again.

### Author claims

If you maintain a project that is in the catalog, you can claim its item and then propose its description, links and videos.

1. Open the [issue "Claim an item · Reivindicar um item"](https://github.com/Howlks/specialist-gerenciador/issues/new?template=claim.yml) with the item page address (`/items/<id>`).
2. Proof, one of the two: you open the issue with the GitHub account that owns the repository (a personal repository only), or the default branch of the repository has the file `.github/specialist-agent-claim` with the address of the issue. A repository owned by an organization only accepts the file. A robot checks the proof and comments; after you add the file, edit the issue to check again.
3. Curation reviews the claim and approves it with the `approved` label (`aprovado` before the rename, which still counts). The item then records your login (`claim`).
4. Propose changes by pull request, only in the item's description (`sub`, `what`, `poderes`, `run`, `note` and the same fields in `en`), links and videos (`videos`, `previa`). The order of items and packs, the stars, the seal, the install and the advanced use stay with curation and the automatic analysis.
5. When curation merges your change, the item gets `claim.reviewedAt` and the site shows "O autor revisou" (Reviewed by the author) with your login.

## Run on your computer

It needs [Node.js](https://nodejs.org) 24 (or 22.22 and later). Details in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```bash
npm install
npm run dev        # site at http://localhost:4321
npm run app        # manager straight from the code
npm test           # validates the catalog, builds the site and runs all the tests
npm run typecheck  # checks the types
```

## Pull requests

- One change per pull request, with tests when it touches code. A pull request whose title has the type `fix` (`fix:`, `fix(scope):`) and that changes code under a `src` folder or `scripts/` must add or change a test file.
- `npm test` and `npm run typecheck` must pass. GitHub runs the same tests and really installs the agent on Windows, Mac and Linux.
- Commits in the [Conventional Commits](https://www.conventionalcommits.org) pattern, in English: `feat(catalog): ...`, `fix(agent): ...`, `docs: ...`. The type decides the next version (`feat` and `fix` release a version; `docs`, `chore`, `ci`, `test` do not).
- Sign the commits with `git commit -s` ([Developer Certificate of Origin](https://developercertificate.org)): the `Signed-off-by` line says you have the right to send that code.
- Only people sign commits: no AI tool or bot as author, committer or `Co-authored-by`, and no "Generated with" line of a tool. The "Pull request policy" check reads every commit of the pull request.
- Never send a key, password, token or `.env` file.
- Text for users always in Portuguese and in English. Code and documentation in English; public contracts (catalog keys, `SA_*` variables, URL parameters, file names in the home folder, i18n keys, issue form field ids) keep their names. Labels have English names; the earlier Portuguese ones (`aprovado`, `curadoria`, `em-analise`) were renamed in place and are still read ([docs/specs/operations/github-surfaces.md](docs/specs/operations/github-surfaces.md)).
- Everything people see on GitHub (labels, forms, discussion categories, workflow and step names, robot issues and comments) is English first, with the Portuguese translation after it: "Video suggestions · Sugestões de vídeos". CLI commands, subcommands and flags are in English; the Portuguese names of earlier versions are hidden aliases only (`docs/specs/core/cli-commands.md` R21).
- No `next/*` outside `apps/web`, and no hard-coded color outside the brand tokens.

## License of contributions

By contributing, you agree that your code enters under the [MIT](LICENSE) license and your text or catalog data under [CC BY 4.0](LICENSE-CONTENT.md), the same as the project. The Specialist Agent name and logos are not licensed ([BRAND.md](BRAND.md)).

---

## Resumo em português

Dúvidas e ideias vão para as [Discussions](https://github.com/Howlks/specialist-gerenciador/discussions). Sugira um projeto para o catálogo, mande um pack da comunidade, reivindique um item que você mantém ou relate um erro pelos formulários de issue (um robô lê o projeto sugerido, sem rodar nada, e comenta um rascunho de ficha; quem decide é a curadoria); falhas de segurança, só em particular (veja [SECURITY.md](SECURITY.md)). Projetos precisam de 500 estrelas ou mais, instruções de instalação para Windows ou Mac e licença clara; nada de pirataria, trapaça em jogo online, ataque a sistemas de outras pessoas ou malware. Ferramentas de uso duplo podem entrar como **uso avançado**, com aviso de risco em português e em inglês. Pull requests precisam passar no `npm test` e no `npm run typecheck`, seguir os Conventional Commits e ter a assinatura DCO (`git commit -s`). Só pessoas assinam commits: nada de ferramenta de IA como autora ou coautora. Um `fix` que muda código vem com um teste. Código entra como MIT; dados do catálogo e documentação, como CC BY 4.0.
