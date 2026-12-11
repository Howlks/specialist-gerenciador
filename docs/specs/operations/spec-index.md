# Spec index

> Status: ready · Area: operations

## What it does

A script writes the index at the end of `docs/specs/README.md` from the specs themselves: one line per spec, by area, with its title, its status when it is not the usual one, and, for a planned spec, the first sentence of what it does. `npm test` and `npm run check` fail while the index is not what the script writes, so nobody edits the list by hand and an agent finds any spec from one file.

## Rules

R1. A spec is a `.md` file directly in `docs/specs/site`, `manager`, `core`, `operations` or `planned`, named with lowercase letters, digits and dashes. Any other file under `docs/specs` that ends in `.md`, in any case, is a problem; `docs/specs/README.md` is the index.
R2. The index is between a line that starts with `<!-- index:start` and one that starts with `<!-- index:end`, one of each, in that order. Only the lines between them change, and they end as the start marker's line ends; a marker missing, written twice or out of order is a problem.
R3. The areas come in the order of R1, each as `### <area> (<number of specs>)` and a blank line, then, when it has specs, one line per spec and a blank line. A blank line follows the start marker.
R4. A spec's line is `- [<title>](<area>/<file>)`. The title is its first line after `# `, without the white space around it or a byte order mark before it, with `\`, `[` and `]` escaped. The lines follow the titles as English sorts them, then the file names.
R5. The status is the word after `> Status: `, on the first line that starts so: `ready`, `partial` or `planned`. It follows the link as ` — <status>` when it is not the usual one for the folder: `ready` outside `planned/`, `planned` in it.
R6. A line of `planned/` ends with `: ` and the first sentence of the first paragraph under `## What it does`, its runs of white space read as one space. The paragraph ends at a blank line or a heading (`#` to `######`, then a space or the end of the line). The sentence ends at the first `.`, `!` or `?` followed by a space or by the end of the paragraph; with none, it is the whole paragraph. Neither R5 nor R6 reads a line inside a fenced code block.
R7. A spec without the title on its first line, without the status line, with another status, or, in `planned/`, without a paragraph under `## What it does`, is a problem.
R8. Each problem is one line that names the file and says what to do. `node scripts/spec-index.mjs` lists the problems, or says from which line the index is out of date, and exits with 1; with a current index it exits with 0. `--fix` writes the index, unless there is a problem. Another argument exits with 2.
R9. `npm test` and `npm run check` run the check of R8 (`operations/delivery-commands.md` R2). The size of the file has its limit in `operations/method-gates.md` R10.

## Files

- `scripts/spec-index.mjs:59` — `specFiles` (R1); `:70` — `readSpecs`, the problems of each spec (R1, R4, R5, R7); `:29` — `firstSentence` (R6); `:35` — `outsideCode`, the fenced blocks left out (R5, R6); `:100` — `render` (R3 to R6); `:117` — `withIndex`, the markers (R2); `:135` — `main` and the exit code (R8)
- `scripts/check.mjs:65` — the step in `npm run check` (R9)
- `tests/test-context-budget.mjs:92` — the limit of the file (`operations/method-gates.md` R10)
- `docs/specs/README.md` — the index, between the markers

## Tests

- `tests/test-spec-index.mjs` — this repository: the index is current (R9). A made-up one: each area and its count, the order of the titles, the status shown and not shown, the first sentence of a planned spec, every problem, the markers, the line ends kept; the exit codes, also of the script started for real (R1 to R8)
- `tests/test-check.mjs` — the step in `npm run check` (R9)
- `tests/test-context-budget.mjs` — the limit of the file (`operations/method-gates.md` R10)

## Known failures

- The sentence of R6 also ends at an abbreviation followed by a space, such as "e.g.": the first sentence of a planned spec is written without one.
- A spec that is a link to another file is not read, and nothing says so: the folder is read for files only (R1).
