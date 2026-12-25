# Origin of the npm packages an item runs

> Status: ready · Area: operations, core, manager and site

## What it does

Many items install a package from npm, not the code of the repository the catalog read. npm can declare which repository a version was built from (its provenance). The daily check reads that declaration and the security section of the item says it, in the site and in the manager. It is information: it changes no seal, no check and no button.

## Rules

R1. For each npm package it queries (`catalog-security.md` R10 to R12), `queryPackage` reads `versions[<version>].dist.attestations`. With a `provenance.predicateType` that starts with `https://slsa.dev/provenance`, the package is `declared`, otherwise `absent`. When declared, it reads the statement at `attestations.url` (only under `https://registry.npmjs.org/-/npm/v1/attestations/`) and keeps `builtFrom`, the GitHub `owner/name` it names, only when its subject is this package and version. A statement that cannot be read leaves `declared` without `builtFrom`. The signature is not checked. PyPI is not asked.
R2. The record of the repository in `data/security.json` keeps `provenance: [{ package: "npm:<name>@<version>", provenance, builtFrom? }]`. A package with no answer keeps its previous entry, a new version replaces the old one, and a package no longer cited leaves.
R3. The public catalog carries it as `security.packages`, up to 20. When several items share a repository, each gets only the packages of its own install commands. It changes neither `security.level`, the 8 checks, the filter nor the risk gate. An item without an entry has no field.
R4. The security section of the drawer and of the item page, the item's report (layer `pacotes`) and the manager's drawer show "Origem dos pacotes" ("Where the packages come from"), one line per package: built from this project's repository, from a different repository (compared without case), an origin that could not be read, or none stated. A note says it is what npm declares and that the signature was not checked. Every value shows as text and is checked by format first. The words "seguro", "safe" and "secure" are not used.
R5. An item that installs agent files (`core/agents-in-catalog.md`) runs the packages of their front matter: the commands of `hooks` and of `mcpServers`, with their `args` (`agentPackages`). They are queried like the others, the record keeps them per file in `agentPackages`, and each item gets those of its own files. A command that is only in the text of the agent is not one it runs. The report shows the packages layer when `security.packages` has an entry.

## Files

- `scripts/security-read.mjs` — `queryPackage`, `builtFrom`, `checkPackages` (R1)
- `scripts/security-rules.mjs` — `withPackageFindings`, `itemProvenance`, `buildSecurity` (R2, R3), `frontMatterCommands`, `agentPackages` (R5); `packages/core/src/security-layers.ts` — the packages layer (R5); `scripts/public-catalog.mjs` — the items that share a repository (R3)
- `packages/core/src/package-provenance.ts` — `readPackages`, `packagesText` (R4)
- `apps/web/src/features/security/SecuritySection.tsx`, `apps/web/src/features/security/SecurityReport.tsx`, `apps/manager/src/interface/src/features/drawer/SecuritySection.tsx` — the block (R4)

## Tests

- `tests/test-security.mjs` — with a replaced `fetch`: declared, absent, no answer, another version, another host; the record; a shared repository; the seal unchanged (R1 to R3); the packages of each agent item's own files (R5).
- `packages/core/test/package-provenance.test.ts` — the lines in both languages, the note, entries in another form (R4).
- `apps/web/test/seal.test.tsx` and `apps/manager/tests/interface/security-label.test.tsx` — the block on each screen (R4).

## Known failures

- The block only shows after a daily check has run with this code: `data/security.json` has no `provenance` before it.
- An install without a pinned version gets the newest version of that day, which can be newer than the one checked.
- Outside this spec: checking the signature of the statement, and PyPI attestations (PEP 740).
