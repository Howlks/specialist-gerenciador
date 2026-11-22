# specialist-gerenciador

Gerenciador de pacotes de IA para o Claude Code e para IA no seu computador: mods, skills, plugins, conectores MCP e programas como Ollama e ComfyUI, com os packs prontos do [Specialist Agent](https://specialistagent.com.br).

Este pacote é privado: não vai para o npm e, por ora, é só para uso da Howlks. O nome `specialist-agent` no npm é do controlador de contexto aberto, que é outro projeto.

## Abrir o gerenciador

Use o comando do site, que traz o Node.js oficial junto:

```bash
irm https://specialistagent.com.br/instalar.ps1 | iex          # Windows (PowerShell)
curl -fsSL https://specialistagent.com.br/instalar.sh | sh     # Mac e Linux
```

Na primeira vez, instala o agente local na sua pasta de usuário (sem administrador), cria o atalho, o início automático e o comando `specialist-gerenciador` e abre o gerenciador no navegador, numa janela própria. Depois, abra pelo atalho **Specialist Agent** ou com `specialist-gerenciador abrir`. O instalador nunca mexe num comando `specialist-agent` que já exista no seu PATH.

O agente só escuta em `127.0.0.1`, exige um código secreto criado na instalação, recusa pedidos de outros sites e só instala o que está no catálogo, depois da sua confirmação na janela. Ele se atualiza sozinho pelas Releases do GitHub, conferindo o sha256 publicado no site.

```bash
specialist-gerenciador agente status            # está no ar? qual versão?
specialist-gerenciador agente parar             # desliga
specialist-gerenciador agente remover           # desinstala (--tudo apaga também os ajustes)
```

## Usar pelo terminal

```bash
specialist-gerenciador catalogo voz              # busca no catálogo
specialist-gerenciador catalogo ollama           # tudo sobre um projeto
specialist-gerenciador combos canal              # um pack pronto
specialist-gerenciador instalar combo:canal --simular   # mostra o plano, sem instalar
specialist-gerenciador instalar SA-b2xsYW1h      # instala um setup montado no site
specialist-gerenciador pc                        # o que roda bem no seu PC
```

Antes de instalar, o terminal mostra o plano com todos os comandos e pergunta. Nada abre sozinho no navegador: páginas de download aparecem como link.

## Conector MCP

```bash
claude mcp add --scope user specialist-gerenciador -- specialist-gerenciador mcp
```

O Claude passa a buscar no catálogo, ver os packs, conferir o seu PC e montar o plano. Instalar mesmo, só com a sua confirmação no gerenciador.

## Requisitos

Node.js 20 ou mais novo (o comando do site instala um, se faltar). Os programas ficam na pasta `SpecialistAgent`, dentro da sua pasta de usuário; skills vão para `~/.claude/skills`.

---

**English.** AI package manager for Claude Code and local AI. Private package, not published to npm. The site's install command sets up a small local agent in your user folder, with no admin rights, and `specialist-gerenciador abrir` (or `open`) opens the manager in your browser. The agent only listens on `127.0.0.1`, requires a secret created at install time and only installs catalog items after you confirm. `specialist-gerenciador ajuda` lists the terminal commands (English aliases work too: `catalog`, `install`, `doctor`, `agent`, `help`). It never touches an existing `specialist-agent` command on your PATH.

Código fechado (todos os direitos reservados à Howlks). O catálogo que vem junto (`dist/catalog.json`) usa a CC BY 4.0, e as fontes da janela usam a SIL Open Font License 1.1: os textos estão em `dist/licencas/`. O nome e os logos do Specialist Agent não são licenciados. Cada projeto do catálogo tem a própria licença; confira no repositório original.

Code: closed, all rights reserved by Howlks. Bundled catalog: CC BY 4.0. Fonts: SIL OFL 1.1 (see `dist/licencas/`). The name and logos are not licensed.
