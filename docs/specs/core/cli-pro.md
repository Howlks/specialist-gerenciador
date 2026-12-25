# CLI: pro

> Status: ready · Area: core

## What it does

`specialist-agent pro install` downloads packs from a private repository and copies agents and skills into the open project. The code exists and is turned off: the command without an argument says that Pro has not opened yet. Pro is off in the published package (`pro.enabled: false` and an empty `githubSponsors` in `data/config.json`, so `pro install` stops with "ainda não abriu"); only `SPECIALIST_PRO_REPO` turns it on. It stays off until the private repository has at least one pack and the Sponsors account is approved.

## Rules

R1. The repository owner is decided at build time: it only exists when `pro.enabled` is `true` and `funding.githubSponsors` is a valid account in `data/config.json`.
R2. The repository is `<dono>/specialist-agent-pro`. The variable `SPECIALIST_PRO_REPO` (`dono/repositorio`) overrides it.
R3. `pro` without an argument: shows "ainda não disponível", the support link and exits with 0.
R4. `pro <anything else>`: usage message and exit 1.
R5. `pro install` checks the repository first and Git second. Without a repository (published package and no `SPECIALIST_PRO_REPO`): says that Pro has not opened yet and exits with 1, without looking for Git. Without Git: exit 1.
R6. Clones with `git clone --depth 1 https://github.com/<repo>.git` into `~/.specialist-agent/pro`. If it already exists, `git pull --ff-only`.
R7. No access or no internet, with a local copy: uses the copy and warns. Without a copy: explains how to get access and exits with 1.
R8. A pack is each folder of `packs/` with `agents/` or `skills/`. Folders that start with `.` are left out.
R9. No name and an interactive terminal: lists the packs and asks which ones. No terminal: lists, asks for the name and exits with 1.
R10. Copies into `<current folder>/.claude/`. Warns when the current folder is the home folder.
R11. An identical file is skipped. A different file: asks (yes, no, all, skip all). Without a terminal, it never replaces.
R12. `--yes` skips the "Continuar?" question, not the replace question.
R13. A `SPECIALIST_PRO_REPO` outside the `dono/repositorio` format (letters, digits, `_`, `.` and `-`) is rejected: `pro install` shows the error and exits with 1.
R14. `SPECIALIST_PRO_URL` is an optional purchase link. It only applies with `http` or `https`; it shows in `pro` and in the access explanation (R7).
R15. The subcommand is `install`, case-insensitive.
R16. Git runs with `GIT_TERMINAL_PROMPT=0`: it never asks for a password in the terminal.
R17. If `~/.specialist-agent/pro` exists without `.git`, the command says to delete the folder and exits with 1.
R18. The pack description comes from `pack.json` (`descricao` or `description`) or, without it, from the first non-empty line of `README.md`, without the `#`.
R19. No pack in the repository: exit 1.
R20. A pack name is compared ignoring case and accents. An unknown name lists the available ones and exits with 1.
R21. The answer accepts numbers separated by comma, space or `;`, or `todos`, `all` or `t`. The question about a file that already exists takes `s`, `n`, `t` or `p` in Portuguese and `y`, `n`, `a` or `s` (skip all) in English: in English `s` never replaces. An empty answer says "Nada foi instalado" and exits with 0. An invalid number exits with 1.
R22. Only regular files are copied: shortcuts (symlinks) inside the pack are left out.
R23. Two packs with the same file: the plan marks the second one as a conflict, and the copy treats what the first one wrote as a different file (R11).
R24. "Continuar?" defaults to no. Cancelling says "Nada foi copiado" and exits with 0.
R25. A failure copying a file: shows the error, goes on with the others and exits with 1.

## Files

- `packages/cli/src/commands/pro.ts:148` — `runPro`; `:100` — `proInstall`; `:45` — `choosePacks`
- `packages/cli/src/pro/repo.ts:26` — `proRepo`; `:33` — `buyUrl`; `:48` — `syncProRepo`
- `packages/cli/src/pro/repo.ts:90` — `listPacks`; `:130` — `planPackCopy`; `:163` — `copyPackFiles`
- `packages/cli/src/pro/owner.ts:10` — `proOwner`
- `packages/cli/scripts/package.mjs:56` — `__SA_SPONSORS__` at build time

## Tests

- `packages/cli/test/cli.test.ts` — "pro (offline)": R1, R2, R13, R14, R8, R22, R11, R23 and "todos"
- `packages/cli/test/cli.test.ts:240-241` — `pro` and `pro xpto` (R3, R4)

## Known failures

None.
