# Configuration backup in a Git repository

> Status: planned · Area: core

## What it does

The context controller's library and profiles exist today only on this computer. With the backup, the user sends what can be kept to a Git repository of their own, restores it on another machine with one command and sees the history of changes. Keys, tokens, `.env` and paths with personal data never go. The account synced through Drive (`core/synced-profile-and-drive.md`) does not change.

## Rules

**Shape**
R1. New command: `specialist-agent copia <enviar|trazer|historico> [url]` (alias `backup`), with the flags `--simular`, `--sim` and `--todos`. With no action, or with an unknown action: usage error and exit 1. Changes `core/cli-commands.md` R1, R14 and R16.
R2. The Specialist calls the installed `git` (no shell, `GIT_TERMINAL_PROMPT=0`, `core.autocrlf=false`). It does not keep a user, password or token, and the only network request is `git`'s own to the remote. Without `git` on the PATH, or without `user.name` and `user.email` in `git config` (only `enviar` needs them), the command exits with 1 before any change, saying what is missing. It does not create a name or email.
R3. The URL comes from the argument the first time and becomes `remoto` in `~/.specialist-agent/copia.json` (`{ versao: 1, remoto, ramo }`). Accepted formats: `https://host/caminho`, `ssh://[usuario@]host/caminho`, `git@host:caminho` and an absolute folder path. Refused, without writing anything: `http://`, `https://` with a user, password or token in the address, and `ssh://` with a password. No URL and no `copia.json`: usage error. A URL different from the stored one: error and nothing changes. The `ramo` is the one the clone brings; an empty remote uses `main`. The public repository check (R24) comes before writing `copia.json`.
R4. The working clone lives in `~/.specialist-agent/copia/`. Only the clone and `copia.json` change before the confirmation: the rest of the disk stays the same until the user confirms (R13, R21). `agente remover --tudo` deletes both along with the rest; the remote is not touched. Changes `manager/files-on-disk.md` R2 and R8.

**What goes into the backup**
R5. The backup holds `perfis.json` (the file as it is, if it exists), `manifesto.json` (`versao: 1`, `guardados` and `ordens`) and `biblioteca/<ia>/<tipo>/<nome>` with the content of each item, and a `.gitattributes` with `* -text`. Not included: `criados`, the manifest's `perfis` (active profile and `antes`), `conta/`, `registry.json`, `mcp-medidas.json` and `catalog.json`.
R6. Only stashed items with lever `arquivo` or `json` go in (`core/controller-library.md` R2). The `toml` and `flag` ones are left out and listed: their content is in the AI's file, not in the library.
R7. Paths in the record: what is under the home folder becomes `~/...`, with `/`; `para` and the `ordens` keys stay relative to the library. An item with `alavanca` or `instrucoes` outside the home folder is left out.
R8. The item is left out, whole and with the reason listed, if: some file is named `.env`, `.env.*` (except `.env.example`, `.env.sample` and `.env.template`), `*.pem`, `*.key`, `*.p12`, `*.pfx`, `id_rsa*` or `id_ed25519*`; some text file or record field has a secret of a known format (private key `-----BEGIN ... PRIVATE KEY-----`, `ghp_`, `gho_`, `ghs_`, `ghu_` or `github_pat_` with 20 characters or more, `sk-` with 20 or more, `AKIA` with 16 uppercase letters or digits, `xox[abprs]-`, `AIza` with 35, `Bearer ` with 20 or more); some text has the home folder path, with `/` or `\`, case-insensitive; there is a symbolic link; or there is a file above 1 MiB (R10). `.git` and `node_modules` inside the item do not go and do not take it out. A `perfis.json` with the same problem stays out of the backup and is listed.
R9. Connector (`json`): the backup keeps `command`, `args`, `url` and `type`; from `env` and `headers` it keeps only the keys, with `""` as the value. `args` and `url` go through the R8 detector.
R10. Size limits: 1 MiB (1048576 bytes) per file, which is the R8 one, and 50 MiB (52428800 bytes) for the total of the items that go in. Past the total, `enviar` exits with 1 and does not commit.
R11. `enviar` refuses, with exit 1 and nothing changed: a library `manifesto.json` that exists and does not read as `versao: 1` (today `ler` treats it as empty, and the backup would carry an empty library); a remote with commits and without a `manifesto.json` with `versao: 1` at the root (the repository is for something else).

**Send**
R12. `enviar` prints the plan before anything: what **goes in**, **goes out** (it is in the last commit and not in the send) and **changes** (same id, different content or record, not counting `em`), what **was left out** with the reason, and each file that goes, with path and size. Ordered by id.
R13. Without confirmation (`--simular` or an answer other than yes), `enviar` exits with 0, with no commit and no push; without an interactive terminal and without `--sim`, it exits with 1, also with no commit and no push. The confirmation is in the terminal: after the plan, it asks `[s/N]` as in `core/cli-install.md` R10; `--sim` answers yes without asking; `--simular` only prints the plan, without asking. Sending only reads the library and the AIs' folders.
R14. Confirmed: (1) `fetch`; if the remote has a commit the clone does not have, it exits with 1 telling the user to run `trazer`, and never uses a forced push; (2) replaces the clone's content with the send, except `.git`: the repository becomes equal to the last send, what left it leaves the repository and the history keeps what was there; (3) with no difference against the last commit, it says "nada mudou" and exits with 0; (4) commit with the `git config` identity; (5) `push`.
R15. The commit subject is `cópia: <n> itens, <m> perfis` (`m`: ids in `perfis.json`). The body has one line per item, `+ <id>`, `- <id>` or `~ <id>`, in id order.
R16. A `push` failure (no credential, no network, refused): exits with 1, shows the `git` output and leaves the commit in the clone; the next `enviar` tries again.

**Bring**
R17. `trazer` clones (first time) or runs `fetch` and moves the clone forward only with `--ff-only`. A remote with no commit: error "nada para trazer". An unreadable `manifesto.json` or one with `versao` other than 1: error and nothing changes.
R18. The backup is untrusted input. An item with an absolute `para`, with `..` or with a drive letter, or with `alavanca` or `instrucoes` that do not start with `~/` or contain `..`, is refused with an error and nothing of it is written; the others go on.
R19. The `trazer` plan lists, per item: **entra** (goes in); **já tem** (already there: same `ia` and same `id` in the local manifest, or the restore destination already exists: file or connector key); **IA ausente** (the AI is not present on this machine). The last two are skipped. For the ones that go in, it shows the full `command` and `args` of each connector and warns, for those with empty `env` or `headers`, "preencha antes de devolver". It also lists the router that will be created and the `perfis.json`: it goes in if it does not exist here; if it exists, the local one stays and the backup's is not applied.
R20. `trazer` never deletes or replaces anything local: a stashed item, a file at the restore destination, `perfis.json` and what is not in the backup stay as they are.
R21. Confirmed (as in R13), it writes each incoming item to `~/.specialist-agent/biblioteca/<ia>/<tipo>/<nome>` (a taken name becomes `-2`, `-3`, as in `core/controller-library.md` R8), replaces `~/` with this machine's home folder in `alavanca` and `instrucoes`, and records it in the manifest before writing the content (as in R4 there). The item that fails leaves the manifest, the others go on and the exit is 1. Without a local `perfis.json`, it writes the backup's. With something new in the library, it creates the router and the connector record, as in `core/controller-library.md` R12. The item goes back into context through the usual `biblioteca devolver`. Changes `core/controller-library.md` R3.

**History**
R22. `historico` makes no network request: it lists, from newest to oldest, up to 20 commits of the clone (date, short hash, subject and the body lines); `--todos` lists all. Without `copia.json`, it warns that there is no backup and exits with 0.
R23. Nothing from `conta/` or from the synced account goes into the repository, and the backup does not read or write Drive.
R24. `enviar` checks whether the repository is public before writing `copia.json` and before changing the clone: it runs `git -c credential.helper= ls-remote <url>` with `GIT_TERMINAL_PROMPT=0`, without credentials. Exit 0 means anyone can read it: `enviar` exits with 1, says the repository is public and changes nothing. An exit other than 0 goes on. `ssh://`, `git@host:` and folders are not checked, and the plan warns "não deu para conferir se o repositório é privado". `trazer` and `historico` do not check.
R25. Only `copia enviar` runs `push`. `biblioteca guardar`, `biblioteca devolver` and `perfil` never call `git`.

## Files

- `packages/cli/src/commands/copia.ts` — new: `enviar`, `trazer` and `historico`, plan, `[s/N]` question and exits
- `packages/cli/src/args.ts:11` — `copia` command and alias; `:68` — accepted flags; `packages/cli/src/run.ts:54` — dispatch; `packages/cli/src/help.ts:32` and `:179` — general and per-command help
- `packages/core/src/node/copia/instantaneo.ts` — new: builds the send from the manifest, `perfis.json` and the library (R5 to R11)
- `packages/core/src/node/copia/git.ts` — new: calls `git`, validates the URL, checks for a public repository and keeps `copia.json` (R2 to R4, R14, R16, R17, R22, R24); the call model is `packages/cli/src/pro/repo.ts:56-72`
- `packages/core/src/copia/segredos.ts` — new, no `node:`: the R8 detector and the R7 path replacement
- `packages/core/src/node/controlador/biblioteca.ts:332` — new `importar(guardado)`, which records and writes like `guardar` (R21); `:68` — a read that tells an unreadable manifest from an empty one (R11)
- `packages/core/src/node/controlador/controlador.ts:482` — the returned object: the controller exposes the send and `importar`; `:222` — `garantirRoteador` (R21)

## Tests

- **Command and remote (R1 to R4):** `packages/cli/test/copia.test.ts` (new) — unknown action; URL with password, `http://` and a different folder refused; fake `git` `ls-remote` with exit 0 on `https://`: `enviar` exits with 1 and does not create `copia.json`; with exit 128 it goes on; `ssh://` and folder go on with the warning (R24); `biblioteca guardar`, `devolver` and `perfil` do not call the fake `git` (R25); fake `git` missing and no `user.name`: exit 1 and the home unchanged (`fotografar`, outside `copia/` and `copia.json`). `packages/cli/test/cli.test.ts` — `parseArgs` of `copia` and `backup`.
- **What goes in (R5 to R11):** `packages/core/test/copia.test.ts` (new) — fake home with a skill, an agent, a connector with `env` and a `toml`/`flag` item: the `toml` and the `flag` stay out; a path becomes `~/`; a `.env`, a `ghp_...` key, the home folder in a text and a symbolic link take the item out and go into the "left out" list; `env` comes out with `""`; a corrupted manifest makes `enviar` fail with no commit; a remote of another project is refused.
- **Send (R12 to R16):** `packages/cli/test/copia.test.ts` — a `--bare` remote in a temporary folder: without confirmation nothing is committed; confirmed, the commit has the R15 subject and body; a 2nd send with no change says "nada mudou"; a remote with a new commit refuses without forcing; a refused `push` leaves the commit and the 2nd send pushes it; a file with CRLF comes back identical byte for byte.
- **Bring (R17 to R21):** `packages/cli/test/copia.test.ts` — another fake home receives the items, with the home folder replaced; `já tem` and `IA ausente` change nothing; the local `perfis.json` stays; a backup with `para` `../x` and `alavanca` outside `~/` is refused without writing; router created; `biblioteca devolver` of a brought item puts the file back.
- **History (R22, R23):** `packages/cli/test/copia.test.ts` — two sends, the list in order and `--todos`; without `copia.json`, exit 0; nothing from `conta/` in the backup.

## Known failures

- An unreadable manifest counts as empty (`packages/core/src/node/controlador/biblioteca.ts:69-70`): without the R11 check, a send would delete from the repository everything the backup already had.
- The record keeps absolute paths, with the user's name: `para` and `alavanca.caminho` (`packages/core/src/node/controlador/biblioteca.ts:102-105`).
- The connector's `descricao` is the command with its arguments, or the whole URL (`packages/core/src/node/controlador/adaptador.ts:211`), and goes to the manifest. The stashed connector's configuration stays in plain text (`packages/core/src/node/controlador/biblioteca.ts:118`).
- The library has no way to receive an item from outside: only `guardar` records in the manifest, and `mudar` does not leave `criarBiblioteca` (`packages/core/src/node/controlador/biblioteca.ts:82`, `:332`).
- There is no reusable `git` module: the only call is in the `pro` command, inside `packages/cli` (`packages/cli/src/pro/repo.ts:56-72`).
- `agente remover --tudo` deletes the whole `~/.specialist-agent`, the library and the backup clone with it (`packages/cli/src/agente/instalacao.ts:568-584`). The items are only safe on the remote.
- Library and profiles do not sync between computers (`core/controller-profiles.md`, "Known failures"; `core/synced-profile-and-drive.md`, last failure): it leaves both lists when this spec comes in.
- The R8 detector only finds known formats: a secret in another format, or in a `chave = valor` line, gets through. The R12 plan shows each file before confirming, and it is the only defense in that case (`packages/core/src/copia/segredos.ts`, new).
- Outside this spec: confirming `enviar` and `trazer` in the window when it is open (today only the terminal asks) and the backup screen. No owner spec yet (`planned/profiles-screen.md` leaves it out).
- Outside this spec: active profile and `antes` in the backup. No owner spec yet (`planned/profiles-screen.md` leaves it out).
- Outside this spec: `toml` and `flag` items (Codex connector and options). No owner spec yet.
- Outside this spec: merging the backup's `perfis.json` with the local one, bringing an old commit, switching remotes and the executable bit. No planned spec owns it; a profile received from outside already gets a new id in `planned/shared-profiles.md` R13.
