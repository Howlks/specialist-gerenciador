# specialist-agent

Gerenciador de pacotes de IA para o Claude Code e para IA no seu computador: mods, skills, plugins, conectores MCP e programas como Ollama e ComfyUI, com os packs prontos do [Specialist Agent](https://specialistagent.com.br).

## Abrir o app gerenciador

```bash
npx specialist-agent app
```

Baixa o instalador certo para o seu sistema (Windows, Mac com chip Apple ou Intel, Linux) direto das Releases do GitHub, confere o arquivo pelo sha512 publicado e abre. Se o app já estiver instalado, só abre. No Windows, quando o app já está na Microsoft Store, abre a página dele na loja, que instala sem aviso. Com `--baixar`, só baixa o instalador.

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

O Claude passa a buscar no catálogo, ver os packs, conferir o seu PC e montar o plano. Instalar mesmo, só com a sua confirmação no app.

## Requisitos

Node.js 20 ou mais novo. Os programas ficam na pasta `SpecialistAgent`, dentro da sua pasta de usuário; skills vão para `~/.claude/skills`.

---

**English.** AI package manager for Claude Code and local AI. `npx specialist-agent app` downloads (with sha512 check) and opens the desktop manager; `npx specialist-agent ajuda` lists the terminal commands (English aliases work too: `catalog`, `install`, `doctor`, `help`).

Licença MIT. Cada projeto do catálogo tem a própria licença; confira no repositório original.
