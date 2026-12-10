# 0002. `v3` is guarded by a local hook and the `ship` command, not by required checks

- Status: accepted
- Date: 2026-12-09

## Context

The "Protect v3" ruleset only blocks deleting the branch and force pushes. Nothing requires a pull request or a green check, so a red pull request can be merged and a local push reaches `v3`. Five workflows push to `v3` with `GITHUB_TOKEN`: "Update catalog", "Community showcase", "Author claim", "Catalog security" and "Release". A rule that requires checks would refuse those pushes. The bypass list of a ruleset takes roles, teams, deploy keys and GitHub Apps, and the API refused GitHub Actions as a bypass actor (error 422, on 2026-12-03).

## Decision

- `.githooks/pre-push` refuses a local push to `v3` or `main`. `npm install` points `core.hooksPath` at the folder. Inside GitHub Actions the hook does nothing.
- `npm run ship -- <PR>` is the only way to merge. It refuses a pull request with a failing, pending or missing check.
- Both are rules of `docs/specs/operations/delivery-commands.md` (R1 and R3). The guard is local: `git push --no-verify` and the merge button on GitHub pass by it, and `AGENTS.md` forbids both.

## Rejected

- Required checks, with a deploy key so the robots can bypass them: it adds a write secret, and no secret pushes to this repository today.
- Robots open pull requests instead of pushing: workflows do not start on a pull request opened with the workflow token, so its checks would never run.

## Revisit when

A second person gets write access, or a merge reaches `v3` with a red check.
