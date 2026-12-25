# specialist-agent

Gerenciador de pacotes para agentes de IA (Claude Code, Cursor, Codex, Antigravity, VS Code, Gemini CLI, Windsurf e OpenCode) e para IA no seu computador: mods, skills, plugins, conectores MCP e programas como Ollama e ComfyUI, com os packs prontos do [Specialist Agent](https://specialistagent.com.br).

Plugins, mods e agentes instalam só no Claude Code. No Antigravity, as skills vão para a pasta que a documentação dele indica, mas o próprio programa ainda não confirmou que as lê.

## Abrir o gerenciador

```bash
npx specialist-agent open
```

Na primeira vez, ele instala o agente local na sua pasta do usuário (sem administrador), cria o atalho e o início automático e abre o gerenciador no navegador, numa janela própria. Depois disso, abra pelo atalho **Specialist Agent** ou com `specialist-agent open`.

Sem Node.js, use o comando do site, que já traz o Node.js oficial junto:

```bash
irm https://specialistagent.com.br/install.ps1 | iex          # Windows (PowerShell)
curl -fsSL https://specialistagent.com.br/install.sh | sh     # Mac e Linux
```

O agente só escuta em `127.0.0.1`, exige um código secreto criado na instalação, recusa pedidos de outros sites e só instala o que está no catálogo, depois da sua confirmação na janela. Ele se atualiza sozinho pelas Releases do GitHub, conferindo o sha256 publicado no site.

```bash
specialist-agent agent status            # está rodando? qual versão?
specialist-agent agent stop             # para o agente
specialist-agent agent uninstall           # desinstala (--all-data também apaga os ajustes)
```

## Usar pelo terminal

```bash
npx specialist-agent catalog voz              # busca no catálogo
npx specialist-agent catalog ollama           # tudo sobre um projeto
npx specialist-agent combos canal              # um pack pronto
npx specialist-agent install combo:canal --dry-run   # mostra o plano, sem instalar
npx specialist-agent install SA-b2xsYW1h      # instala um setup montado no site
npx specialist-agent pc                        # o que roda bem no seu PC
npx specialist-agent report --file security-report.md   # relatório de segurança do que as IAs têm instalado
```

### O que está instalado

```bash
npx specialist-agent list                      # o que cada IA tem, a versão e o que tem atualização (--json para scripts)
npx specialist-agent update                    # o que tem versão nova
npx specialist-agent update superpowers        # mostra o que muda e a segurança, pergunta e atualiza
npx specialist-agent rollback superpowers      # volta para a versão de antes da atualização
npx specialist-agent remove figma --ai cursor  # tira da IA e guarda uma cópia
npx specialist-agent remove --undo             # traz de volta a última remoção
```

`update`, `rollback` e `remove` fazem o que a janela do gerenciador faz. Cada um mostra o plano e pergunta antes; `--dry-run` só mostra. A remoção mexe só nos itens que você disser.

Antes de instalar, o terminal mostra o plano com todos os comandos e pergunta. Nada abre sozinho no navegador: as páginas de download aparecem como links.

O terminal usa o idioma do computador, português ou inglês. Use `--lang pt` ou `--lang en` em qualquer comando para trocar, ou defina a variável `SA_LANG`.

### Conectores com limites (só no Linux)

```bash
npx specialist-agent install godot-mcp --sandbox --folder ~/jogos/meu-jogo   # registra o conector com limites
```

Com `--sandbox`, um conector MCP só recebe os endereços da internet (`--network`), as pastas (`--folder`) e as variáveis de ambiente (`--env`) que você listar. O plano mostra esses limites antes de você confirmar.

**Isso só funciona no Linux**, no Claude Code, com o [bubblewrap](https://github.com/containers/bubblewrap) instalado. No Windows e no Mac, o `--sandbox` não instala o conector, e o terminal diz por quê. Se um limite não puder ser aplicado, o conector não abre. Veja `specialist-agent help sandbox`.

### Suas regras em todas as IAs

```bash
npx specialist-agent rules                                  # mostra os arquivos de instruções que cada IA lê
npx specialist-agent rules install minha-regra.md --dry-run # mostra para onde a regra vai, sem gravar
npx specialist-agent rules remove minha-regra               # tira só essa regra
```

## Conector MCP

```bash
claude mcp add --scope user specialist-agent -- npx -y specialist-agent mcp
```

No Windows, sem WSL, o Claude Code inicia o `npx` pelo `cmd /c`:

```bash
claude mcp add --scope user specialist-agent -- cmd /c npx -y specialist-agent mcp
```

Ponha `--compact` no fim para descrições e respostas curtas das ferramentas (menos tokens).

Depois disso, o Claude pode buscar no catálogo, ver os packs, conferir o seu PC e montar o plano. Instalar de verdade só acontece com a sua confirmação no gerenciador.

## Requisitos

Node.js 20 ou mais novo (o comando do site instala um, se faltar). Os programas vão para a pasta `SpecialistAgent`, dentro da sua pasta do usuário; as skills vão para `~/.claude/skills`.

---

*In English: [README.md](README.md) (a versão de referência).*

Código sob a licença MIT. O catálogo que vem junto (`dist/catalog.json`) usa CC BY 4.0, e as fontes da janela usam a SIL Open Font License 1.1: os textos estão em `dist/licencas/`. O nome e os logos do Specialist Agent não são licenciados. Cada projeto do catálogo tem a sua própria licença; confira no repositório original.
