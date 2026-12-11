# packages/core

The business rules, once, for the site, the manager and the terminal: the catalog (validation, index, search), the SA- codes, targets and dependencies, the install plan, whether an item runs on the PC, and the other shared rules. No interface.

## Work here

- `npm run check -- core` before a commit: the types, then the tests (`test/`, Vitest).
- The behavior is in `docs/specs/core/` and in the spec of each feature that uses a rule.
- The made-up home folder of the tests: `test/fake-home.ts` and `test/temp-folder.ts`.

## Boundaries

- It imports no other module (`docs/specs/operations/method-gates.md` R1). The others import it by its `exports`: `@specialist-agent/core/<file>` and `@specialist-agent/core/node/<file>` (R3).
- The files directly in `src` and in `src/backup` also run in the browser: no Node built-in, with or without `node:`, and no file of `src/node` (R6). Code for Node only goes in `src/node/`.
- An error that leaves the module is a class with a `code`; the count of bare `new Error(` only goes down (R9).

## Watch out

- A rule used in two places lives here once, never copied into the site or the manager.
- The rules of the context controller live in the library `specialist-context`; `src/node/context-controller.ts` only wires it to the manager.
- The scripts at the root read `src` by path: after a change of a signature, run `npm run check -- root` too.
- Only erasable TypeScript (`erasableSyntaxOnly`), imports with the `.ts` extension: Node runs these files as they are.
