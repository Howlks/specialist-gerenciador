# 0001. Module boundaries are checked by our own test, not by dependency-cruiser

- Status: accepted
- Date: 2026-12-09, measured again on 2026-12-10 when the test was written

## Context

The modules mostly respect their limits: `core`, `sync` and `brand` import no other module, the site and the manager do not import each other in `src`, and inside the manager `interface` and `agent` do not import each other. Measured on 2026-12-10, 24 imports break the rules (20 paths into the folder of another module, all in tests, and 4 against the layers of the site) and nothing stops a 25th. dependency-cruiser supports TypeScript below 7.0 and from 7.1 on; the repository pins 7.0.2, where it would read the files as if there were no TypeScript.

## Decision

`scripts/boundaries.mjs` reads the import specifiers of every code file of the six modules and applies rules R1 to R9 of `docs/specs/operations/method-gates.md`. `tests/test-boundaries.mjs`, a `node:test` file like the others in `tests/`, runs it on the repository. The 24 exceptions are a list in the test that can only shrink. Each failure names the rule and the fix, because an agent reads it.

Between the features of the site there is no rule. The first draft asked for an `index.ts` in each feature and counted 3 imports around it. The count was wrong: no feature has an `index.ts`, and 181 imports cross between 95 pairs of the 31 features. R5 checks the layers instead (`app`, `features`, `components` and `lib`), which the code follows but for 4 imports.

## Rejected

- dependency-cruiser now: it does not read TypeScript 7.0.
- eslint-plugin-boundaries: it brings ESLint into a repository that has no linter.
- Nx or Turborepo module tags: a build system for one rule.
- An `index.ts` in each feature, with the 181 imports listed as exceptions: nobody reads a list that long, and moving them rewrites the site for no change a user would see.

## Revisit when

The repository is on TypeScript 7.1 or newer and the rules need more than import specifiers, such as cycles.
