---
description: Fix a bug on the fast track, test first
argument-hint: "<what is wrong and where it shows>"
---

Bug: $ARGUMENTS

Follow "Bug" in `docs/FLOWS.md`:

1. Run `gh pr list`. If another slice is open and this bug does not block it, add the bug as a line to "Queue" in `docs/STATUS.md` and stop. If it does block, fix it first, in its own pull request, and say so in the handoff of the other one.
2. Find the module and read the feature's spec.
3. Write the test that fails for this bug. Run it and show the failure.
4. Commit the test, open the draft pull request with the slice brief, then fix.
5. Run `npm run check -- <module>`, title the pull request `fix: ...`, then `npm run ship -- <PR>`.
6. If the fix needs a new rule or a second module, say so and switch to the robust track.
