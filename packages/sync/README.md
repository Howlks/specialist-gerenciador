# @specialist-agent/sync

Sign-in with Google and the user's profile kept in the app's hidden folder in the user's Google Drive (`appDataFolder`). There is no Specialist Agent server in between: the site and the manager talk directly to Google, and the file stays in the user's own account.

## What is saved

A single file, `specialist-agent.json`, with:

- `escolhas`: the items of My setup (enabled and the ones that left it, so the removal applies on the other devices);
- `dispositivos`: each computer with the manager, with what is installed and a summary of the PC;
- `web`: the skills prepared for Claude.ai on the manager's "Na web" (On the web) screen;
- `idioma`.

No password, conversation history or user file. The merge is item by item and the last change wins, so the site and the manager can save in any order.

## Modules

| Import | Where it runs | What it does |
|---|---|---|
| `@specialist-agent/sync/perfil` | anywhere | types, `perfilVazio`, `normalizarPerfil`, `mesclar`, `escolher`, `comSetup`, `escolhidos`, `salvarDispositivo`, `salvarEnvioWeb`, `instaladosPorItem` |
| `@specialist-agent/sync/drive` | anywhere (fetch) | `criarDrive({ token })` with `ler`, `gravar`, `apagar`; `sincronizar(drive, local)` |
| `@specialist-agent/sync/web` | browser | `criarLoginWeb({ clientId })`: Google Identity Services, 1-hour token |
| `@specialist-agent/sync/node` | the manager's local agent (Node) | `criarLoginDesktop({ clientId, clientSecret, abrirNavegador, cofre })`: system browser, returns to `http://127.0.0.1:<porta>` with PKCE, refresh token in the vault |
| `@specialist-agent/sync/google` | anywhere | scopes, addresses, `ErroConta` and its codes |

Requested scopes: `openid email profile https://www.googleapis.com/auth/drive.appdata`. `drive.appdata` only sees the app's own folder and does not require Google verification. To turn on sign-in, see `docs/ACCOUNT.md`.
