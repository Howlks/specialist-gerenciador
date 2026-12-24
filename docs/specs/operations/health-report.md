# Health report

> Status: ready · Area: operations

## What it does

Once a week the repository says what was left behind, in one issue, so nobody has to remember to look: the robots failing, the branches nobody works on, the pull requests that wait and the specs not finished. It reads GitHub and the checkout and writes only that issue and its label. It is R24 of `operations/method-gates.md`, which points here.

## Rules

**The report** (`scripts/health.mjs`)
R1. `npm run health` reads four lists and writes them in one body: a first line with the date of the run (`Run of YYYY-MM-DD · Execução de YYYY-MM-DD`), a paragraph in each language saying what the issue is, then one section per list, its heading English first with the Portuguese after and the count, then one line per item with its link, or `None · Nenhum.` (`operations/github-surfaces.md` R1, R10).
R2. Robots failing: the open issues with the `robot` label (`operations/method-gates.md` R23), oldest first, each as its number and title. The issue of this robot's own failure is left out: the run that reads it passes, and the watch closes it right after.
R3. Forgotten branches: every branch but the default one and `gh-pages` (the published site, which a robot writes) that is the head of no open pull request of this repository and whose last commit is more than 14 days old, by its committer date, read with `GET branches/<name>` (no diff, unlike `commits/<sha>`). Oldest first, with the days. A branch whose pull request was merged or closed is listed: it was left behind. A branch deleted while the run reads it (404) is left out.
R4. Waiting pull requests: the open ones created more than 7 days ago, oldest first, with the days, and drafts marked.
R5. Unfinished specs: the `.md` files in any folder under `docs/specs/` of the checkout whose first status line is `> Status: partial`, by path, each with its first `# ` heading (its path when it has none) and a link on the default branch. A checkout with no `docs/specs/` is an error.
R6. Every issue and pull request title and branch name is written on one line, cut at 200 characters (never inside one), inside a code span with its backticks turned into `'`, so a mention or a link in it does nothing; a spec's heading comes from the checkout and is written as it is. A link has each part of its path encoded, `(` and `)` too, so a branch name cannot end it. A section shows 50 items, and no item is added once the body reaches 60,000 characters; then the section says how many more there are, so the body always fits in an issue (65,536).
R7. Days are whole days, rounded down, counted from the start of the run.

**The issue**
R8. One open issue "Repository health · Saúde do repositório" with the `health` label holds the report. With an item in any list: missing, it is opened, and the label created first when missing ("Sync labels" keeps it up to date); open, its body is rewritten, and a comment with the four counts follows when the lists changed (the body without its first line differs), because an edit notifies nobody; with more than one open, the oldest is kept and each other one is closed with a comment that names it. With the four lists empty, every open one is closed with a comment, and with none open nothing is written. An issue with the label and another title, or with the title and no label, is never touched.
R9. `node scripts/health.mjs --print` prints the body and writes nothing. It exits with 0 when done and with 1 when GitHub refuses (the answer and what was read: the repository, `pulls`, `branches`...) or `docs/specs/` is missing, saying which.

**The robot** (`.github/workflows/health.yml`)
R10. "Repository health · Saúde do repositório" runs every Monday and with "Run workflow"; the schedule waits for `SA_AUTOMATION` (`operations/gates-and-secrets.md` R1). Its one job reads the code, the branches and the pull requests and writes issues (`contents: read`, `pull-requests: read`, `issues: write`), with `GITHUB_TOKEN` only, checks out without keeping the credentials, installs nothing (the script and what it imports use only Node), and runs one at a time. The robot watch lists it (`operations/method-gates.md` R23).

## Files

- `scripts/health.mjs:45` — `partialSpecs` (R5); `:67` — `gather`, with `gh-pages` left out at `:32` (R2 to R5, R7); `:100` — `SECTIONS` and `:117` — `reportBody` (R1, R6); `:173` — `keep` (R8); `:200` — `main` and the exit codes (R9)
- `scripts/github.mjs:38` — the `health` label; `:138` — `repository`, `:139` — `branches` and `:140` — `branch` in the client (R3, R8)
- `.github/workflows/health.yml:22` — the robot (R10); `.github/workflows/robot-watch.yml:21` — its place in the list of the watch
- `package.json:34` — the `health` script (R1)

## Tests

- `tests/test-health.mjs` — with a made-up repository and checkout: the label and the title; the partial specs in every folder, the template and a later status line left out, Windows line ends, no `docs/specs/`; each list with its limits (exactly 14 and 7 days left out), the default branch, the site, a branch with an open pull request of this repository and of a fork, a deleted fork, a commit not found; the issue of its own failure left out; a bracket in a branch name; the body with its headings, counts, code spans, the cut at 200 characters with an emoji at the edge, at 50 items and at 60,000 characters; the issue opened, rewritten with no label write, one kept, closed, the comment only when the lists changed, and the issues of other people left alone; `--print`, a run, GitHub refusing, no `docs/specs/`; the client reading the repository with no slash at the end, the branches page by page and a branch gone (R1 to R9)
- `tests/test-workflows.mjs` — the health robot: Monday, gated, its permissions, the token, no install, one at a time, in the list of the watch (R10)
- `tests/test-github.mjs` — the `health` label with the others (R8)

## Known failures

- The age of a branch is the committer date of its last commit: a rebase or an amend makes it young again, and a commit with a date in the future hides it.
- Every branch with no open pull request costs one request: a repository with hundreds of branches spends hundreds of the 1,000 an hour `GITHUB_TOKEN` has.
- A robot that fails without the watch seeing it (the watch itself failing, a workflow missing from its list) is not in the report; `tests/test-workflows.mjs` keeps the list complete.
- The specs are read from the commit the run checks out, the default branch on the schedule: a spec finished on another branch still counts.