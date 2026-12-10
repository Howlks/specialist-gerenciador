---
description: Close the session, delivered or with the handoff written
---

1. Run `git status` and `git log origin/v3..HEAD --oneline`. Commit and push everything that is done to the slice's branch. Nothing stays only on this machine.
2. Delivered (`npm run ship` exited 0): confirm that the pull request deleted the slice's line from "Queue" and added one under "Delivered" in `docs/STATUS.md`.
3. Not delivered: rewrite the three handoff lines in the pull request description (Did, Stopped at, Next command) with `gh pr edit`. The next session starts from them and from nothing else.
4. Each thing asked during the session and not done: one line in "Queue", in the slice's pull request.
5. End with three lines for the owner: delivered, pending, next step.
