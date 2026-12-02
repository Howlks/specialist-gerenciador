# specialist-agent

AI package manager for Claude Code and for AI on your computer: mods, skills, plugins, MCP connectors and programs such as Ollama and ComfyUI, with the ready-made packs from [Specialist Agent](https://specialistagent.com.br).

## Open the manager

```bash
npx specialist-agent abrir
```

The first time, it installs the local agent in your home folder (no administrator), creates the shortcut and the autostart and opens the manager in the browser, in its own window. After that, open it from the **Specialist Agent** shortcut or with `specialist-agent abrir`.

Without Node.js, use the command from the site, which brings the official Node.js along:

```bash
irm https://specialistagent.com.br/instalar.ps1 | iex          # Windows (PowerShell)
curl -fsSL https://specialistagent.com.br/instalar.sh | sh     # Mac and Linux
```

The agent only listens on `127.0.0.1`, requires a secret code created at install time, refuses requests from other sites and only installs what is in the catalog, after your confirmation in the window. It updates itself through the GitHub Releases, checking the sha256 published on the site.

```bash
specialist-agent agente status            # is it running? which version?
specialist-agent agente parar             # stops it
specialist-agent agente remover           # uninstalls (--tudo also deletes the settings)
```

## Use from the terminal

```bash
npx specialist-agent catalogo voz              # searches the catalog
npx specialist-agent catalogo ollama           # everything about a project
npx specialist-agent combos canal              # a ready-made pack
npx specialist-agent instalar combo:canal --simular   # shows the plan, without installing
npx specialist-agent instalar SA-b2xsYW1h      # installs a setup built on the site
npx specialist-agent pc                        # what runs well on your PC
```

Before installing, the terminal shows the plan with all the commands and asks. Nothing opens by itself in the browser: download pages show as links.

## MCP connector

```bash
claude mcp add --scope user specialist-agent -- npx -y specialist-agent mcp
```

Versions after 3.2.0 also take `--compacto` (short tool descriptions and responses, fewer tokens); 3.2.0, the current npm release, refuses it.

Claude can then search the catalog, see the packs, check your PC and build the plan. Actually installing only happens with your confirmation in the manager.

## Requirements

Node.js 20 or newer (the site command installs one, if missing). Programs go in the `SpecialistAgent` folder, inside your home folder; skills go to `~/.claude/skills`.

---

**Em português.** Gerenciador de pacotes de IA para o Claude Code e para IA no seu computador. `npx specialist-agent abrir` (ou `open`) instala um agente local pequeno na sua pasta de usuário, sem administrador, e abre o gerenciador no navegador. O agente só escuta em `127.0.0.1`, exige um código secreto criado na instalação e só instala itens do catálogo depois da sua confirmação. `npx specialist-agent ajuda` lista os comandos do terminal (os nomes em inglês também funcionam: `catalog`, `install`, `doctor`, `agent`, `help`).

Code under the MIT license. The bundled catalog (`dist/catalog.json`) uses CC BY 4.0, and the window's fonts use the SIL Open Font License 1.1: the texts are in `dist/licencas/`. The Specialist Agent name and logos are not licensed. Each catalog project has its own license; check it in the original repository.

Código: MIT. Catálogo que vem junto: CC BY 4.0. Fontes: SIL OFL 1.1 (veja `dist/licencas/`). O nome e os logos não são licenciados.
