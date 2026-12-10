---
description: Start the next slice or continue the one in progress
argument-hint: "[a new request, if there is one]"
---

Read `docs/STATUS.md` and run `gh pr list`.

- An open pull request that is not Dependabot's is the slice in progress. Check out its branch and continue from the handoff in its description. If `$ARGUMENTS` is a new request, add it as a line to "Queue" and say so. Do not switch.
- None open: take the top of "Queue", or `$ARGUMENTS` when the owner says it goes first. Say the type and the track in one line.

Then follow that type's flow in `docs/FLOWS.md`. Read only the one spec the slice names. Open the draft pull request, with the slice brief from `docs/FLOWS.md`, at the first commit.
