# 0001. Module boundaries are checked by our own test, not by dependency-cruiser

- Status: accepted
- Date: 2026-12-09

## Context

The modules respect their limits today: `core`, `sync` and `brand` import no internal package, the site does not import the manager, and inside the manager `interface` and `agent` do not import each other. Nine imports break the rules (six relative paths that cross packages, three deep imports between site features) and nothing stops a tenth. dependency-cruiser supports TypeScript below 7.0 and from 7.1 on; the repository pins 7.0.2, where it would read the files as if there were no TypeScript.

## Decision

`tests/test-boundaries.mjs`, a `node:test` file like the others in `tests/`, reads the import specifiers of every source file and applies rules R1 to R9 of `docs/specs/operations/method-gates.md`. The nine exceptions are a list in the test that can only shrink. Each failure names the rule and the fix, because an agent reads it. The test is not written yet: it is a slice in the queue of `docs/STATUS.md`.

## Rejected

- dependency-cruiser now: it does not read TypeScript 7.0.
- eslint-plugin-boundaries: it brings ESLint into a repository that has no linter.
- Nx or Turborepo module tags: a build system for one rule.

## Revisit when

The repository is on TypeScript 7.1 or newer and the rules need more than import specifiers, such as cycles.
