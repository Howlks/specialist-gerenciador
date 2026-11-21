# specialist-agent

Gerenciador de pacotes de IA para o Claude Code e para IA no seu computador: mods, skills, plugins, conectores MCP e programas como Ollama e ComfyUI, com os packs prontos do [Specialist Agent](https://specialistagent.com.br).

## Abrir o gerenciador

```bash
npx specialist-agent abrir
```

Na primeira vez, instala o agente local na sua pasta de usuário (sem administrador), cria o atalho e o início automático e abre o gerenciador no navegador, numa janela própria. Depois, abra pelo atalho **Specialist Agent** ou com `specialist-agent abrir`.

Sem Node.js, use o comando do site, que traz o Node.js oficial junto:

```bash
irm https://specialistagent.com.br/instalar.ps1 | iex          # Windows (PowerShell)
curl -fsSL https://specialistagent.com.br/instalar.sh | sh     # Mac e Linux
```

O agente só escuta em `127.0.0.1`, exige um código secreto criado na instalação, recusa pedidos de outros sites e só instala o que está no catálogo, depois da sua confirmação na janela. Ele se atualiza sozinho pelas Releases do GitHub, conferindo o sha256 publicado no site.

```bash
specialist-agent agente status            # está no ar? qual versão?
specialist-agent agente parar             # desliga
specialist-agent agente remover           # desinstala (--tudo apaga também os ajustes)
```

## Usar pelo terminal

```bash
npx specialist-agent catalogo voz              # busca no catálogo
npx specialist-agent catalogo ollama           # tudo sobre um projeto
npx specialist-agent combos canal              # um pack pronto
npx specialist-agent instalar combo:canal --simular   # mostra o plano, sem instalar
npx specialist-agent instalar SA-b2xsYW1h      # instala um setup montado no site
npx specialist-agent pc                        # o que roda bem no seu PC
```

Antes de instalar, o terminal mostra o plano com todos os comandos e pergunta. Nada abre sozinho no navegador: páginas de download aparecem como link.

## Conector MCP

```bash
claude mcp add --scope user specialist-agent -- npx -y specialist-agent mcp
```

O Claude passa a buscar no catálogo, ver os packs, conferir o seu PC e montar o plano. Instalar mesmo, só com a sua confirmação no gerenciador.

## Requisitos

Node.js 20 ou mais novo (o comando do site instala um, se faltar). Os programas ficam na pasta `SpecialistAgent`, dentro da sua pasta de usuário; skills vão para `~/.claude/skills`.

---

**English.** AI package manager for Claude Code and local AI. `npx specialist-agent abrir` (or `open`) installs a small local agent in your user folder, with no admin rights, and opens the manager in your browser. The agent only listens on `127.0.0.1`, requires a secret created at install time and only installs catalog items after you confirm. `npx specialist-agent ajuda` lists the terminal commands (English aliases work too: `catalog`, `install`, `doctor`, `agent`, `help`).

Código com licença MIT. O catálogo que vem junto (`dist/catalog.json`) usa a CC BY 4.0, e as fontes da janela usam a SIL Open Font License 1.1: os textos estão em `dist/licencas/`. O nome e os logos do Specialist Agent não são licenciados. Cada projeto do catálogo tem a própria licença; confira no repositório original.

Code: MIT. Bundled catalog: CC BY 4.0. Fonts: SIL OFL 1.1 (see `dist/licencas/`). The name and logos are not licensed.
