<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="packages/brand/logos/logo-completo-escuro-animado.svg"><img src="packages/brand/logos/logo-completo-animado.svg" alt="Specialist Agent" width="360"></picture></p>

<p align="center"><b>Transforme o seu Claude Code num especialista.</b><br>
O gerenciador de pacotes da sua IA: instale, atualize, ligue e desligue mods, skills, plugins e programas num lugar só.</p>

<p align="center">
<a href="https://www.npmjs.com/package/specialist-agent"><img src="https://img.shields.io/npm/v/specialist-agent?label=npm" alt="Versão no npm"></a>
<a href="https://github.com/Howlks/specialist-gerenciador/actions/workflows/validar.yml"><img src="https://github.com/Howlks/specialist-gerenciador/actions/workflows/validar.yml/badge.svg?branch=v3" alt="Validar"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/c%C3%B3digo-MIT-blue" alt="Código: MIT"></a>
<a href="LICENSE-CONTENT.md"><img src="https://img.shields.io/badge/cat%C3%A1logo-CC%20BY%204.0-lightgrey" alt="Catálogo: CC BY 4.0"></a>
</p>

---

O Specialist Agent é um gerenciador de pacotes de IA para Windows, Mac e Linux. Ele instala e gerencia projetos famosos do GitHub para o Claude Code e para IA no seu computador: você escolhe um pack pronto (ou monta o seu no site), vê o que roda na sua máquina e o gerenciador instala, atualiza, liga, desliga e remove. Site e gerenciador em português e inglês, com troca automática.

## Instalar

Um comando, do mesmo jeito que se instala o Claude Code. Sem loja, sem administrador e sem aviso de segurança.

| Onde | Comando |
|---|---|
| Windows (PowerShell) | `irm https://specialistagent.com.br/instalar.ps1 \| iex` |
| Mac e Linux (Terminal) | `curl -fsSL https://specialistagent.com.br/instalar.sh \| sh` |
| Já tem Node.js | `npx specialist-agent abrir` |

O instalador põe um agente pequeno na sua pasta de usuário, cria o atalho e abre o gerenciador no navegador, numa janela própria (no Chrome e no Edge dá para instalar como app). O código dos instaladores está em [apps/web/public](apps/web/public). Para desinstalar: `specialist-agent agente remover`.

<p align="center"><img src="docs/capturas/pt-1-instalados.png" alt="A tela Instalados do gerenciador: plugins, mods, skills, conectores e programas com versão, situação e usos" width="760"></p>

## O que tem

- **Gerenciador**: mostra o que está instalado, o que tem atualização e o que está parado, liga e desliga skills, plugins, mods e conectores com uma chave, mostra o que você mais usa e se atualiza sozinho. Veja [docs/APP.md](docs/APP.md).
- **Seguro por padrão**: o agente só escuta no próprio computador (`127.0.0.1`), exige um código secreto criado na instalação, recusa pedidos de outros sites e só instala o que está no catálogo, depois da sua confirmação. Cada versão é instalada de verdade no Windows, no Mac e no Linux antes de sair.
- **Conta com Google**: o que você escolhe no site aparece no gerenciador, e o que o gerenciador instalou aparece no site. Os dados ficam no Google Drive da própria pessoa, sem servidor nosso. Veja [docs/ACCOUNT.md](docs/ACCOUNT.md).
- **144 projetos** com estrelas, contribuidores, licença e data de atualização vindos do GitHub, e **30 packs prontos** por tema: Terminal e mods, Jogos, Design, Vídeo e voz, Programação, IA no PC e Engenharia reversa (marcada como uso avançado, com aviso de risco antes de instalar).
- **Checagem do PC**: diz o que roda bem, o que roda no limite e o que não roda.
- **Filtros**: tipo, com qual IA funciona (Claude Code, Cursor, Codex, ChatGPT), para que serve, sistema, se roda no seu PC (memória, placa e disco), placa de vídeo, licença, estrelas, atualização, segurança, vídeo ou prévia, linguagem, tamanho, internet, conta ou chave e o que já está instalado. Cada valor mostra quantos sobram, a busca aceita erro de digitação e o filtro fica no link, igual no site e no gerenciador. O que o catálogo não informa aparece como "não informado".
- **Terminal e conector MCP**: `npx specialist-agent` também instala pelo terminal e liga o catálogo ao Claude Code.
- **Vitrine da comunidade**: packs enviados como issue e aprovados pela curadoria aparecem no site.
- **Análise de segurança**: 8 checagens automáticas por projeto, mostradas no site e no gerenciador.
- **Custo zero**: site no GitHub Pages, robôs, testes de instalação e pacotes no GitHub Actions, login no Drive de cada pessoa.

## Contexto: só o que a tarefa usa

Cada skill, agente, comando, plugin e conector MCP instalado põe a descrição (e os esquemas das ferramentas) em toda conversa, mesmo quando a tarefa não usa. O Specialist Agent mostra esse custo e guarda o que sobra, no Claude Code, no Cursor e no Codex:

| Comando | O que faz |
|---|---|
| `specialist-agent contexto` | uma tabela por IA com o custo em tokens de cada item e o total sempre carregado, e onde economizar; `--medir` liga os conectores MCP e mede as ferramentas de verdade |
| `specialist-agent biblioteca guardar <item>` | move o item para `~/.specialist-agent/biblioteca` com um manifesto (nada é apagado); `devolver` põe de volta igual |
| `specialist-agent perfil video` | liga só o que é de vídeo e guarda o resto (`video`, `web`, `dados`, `jogos`, `dev`... vêm dos temas do catálogo); `perfil --restaurar` volta ao que era |

Com algo guardado, entra um roteador de uma linha (uma skill) e o conector MCP com `--compacto`. A IA chama `achar_skills` com a tarefa (ranking local, sem rede e sem modelo), `carregar_skill` para ler só as instruções que vai usar e `ativar_perfil` para trocar de perfil. Só os itens do usuário mudam: Claude Code (`~/.claude/skills`, `agents`, `commands`, `enabledPlugins` e os conectores do `~/.claude.json`), Cursor (`~/.cursor/skills` e `~/.cursor/mcp.json`) e Codex (`~/.agents/skills` e `enabled = false` no `~/.codex/config.toml`). O que é do projeto aparece só na conta.

## Como está organizado

Monorepo com npm workspaces, TypeScript em tudo e as regras de negócio num pacote só. Detalhes em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```
apps/web/          o site (Next.js, exportado estático para o GitHub Pages) e os instaladores
apps/gerenciador/  o agente local (Node, em 127.0.0.1) e a janela do gerenciador (React, PWA)
packages/core/     regras compartilhadas: catálogo, códigos SA-, dependências, plano de instalação, PC
packages/sync/     login com Google e o perfil no Drive do próprio usuário
packages/cli/      o pacote do npm specialist-agent (terminal, agente, janela e conector MCP)
packages/brand/    cores, fontes e logos
data/              catálogo, curadoria e configuração (editados à mão)
catalog/           o catálogo público gerado
scripts/           dados, segurança, curadoria, versão e publicação
docs/              arquitetura, gerenciador, conta, publicação e curadoria
```

## Rodar no seu computador

Precisa do [Node.js](https://nodejs.org) 24 (ou 22.22 em diante).

```bash
npm install
npm run dev
```

Abra http://localhost:4321. Para parar, aperte Ctrl+C.

| Comando | O que faz |
|---|---|
| `npm run dev` | site em modo de desenvolvimento |
| `npm run build` | gera os dados e o site exportado em `apps/web/out` |
| `npm run servir` | serve `apps/web/out` como no GitHub Pages |
| `npm run app` | abre o gerenciador direto do código, sem instalar |
| `npm run cli -- catalogo voz` | usa o terminal direto do código |
| `npm test` | valida o catálogo e roda todos os testes |
| `npm run typecheck` | confere os tipos de todos os pacotes |
| `npm run atualizar` | busca estrelas e datas no GitHub (precisa de `GITHUB_TOKEN`) |
| `npm run descobrir` | lista projetos populares que ainda não estão no catálogo |

## Automação sem custo

As Actions que publicam, lançam versão ou gravam no repositório ficam desligadas até a variável `SA_AUTOMACAO=ligada` existir no repositório; o npm pede também `SA_NPM=ligado`. Detalhes em [docs/PUBLISHING.md](docs/PUBLISHING.md#automation-stays-off-until-you-turn-it-on).

| Quando (com a automação ligada) | O que acontece |
|---|---|
| A cada funcionalidade nova | A Action **Lançar versão** dá o próximo número pelos commits, roda os testes, instala de verdade no Windows, no Mac e no Linux, cria a Release com o pacote do agente, publica o mesmo pacote no npm e atualiza o site. Os gerenciadores instalados se atualizam sozinhos. |
| A cada envio | **Validar** roda os testes, confere os tipos e testa a instalação nos três sistemas. **Publicar o site** publica o site quando ele ou os dados mudam. |
| Toda segunda | **Atualizar catálogo** busca estrelas, contribuidores, licença e datas e roda a verificação de segurança. |
| Toda quinta | **Descobrir projetos** abre uma issue com projetos populares para a curadoria avaliar. Nada entra sozinho. |
| Quando uma issue de pack muda | **Vitrine da comunidade** monta a lista com os packs aprovados. |

Como publicar e o que configurar uma vez: [docs/PUBLISHING.md](docs/PUBLISHING.md).

## Como o projeto se mantém

O Specialist Agent é grátis e não tem anúncios. Ele se mantém com doações (Pix e GitHub Sponsors, na página [Apoie](https://specialistagent.com.br/apoie)) e com links de afiliado sinalizados, que nunca mudam a ordem, as estrelas ou os filtros do catálogo. Tudo está na página de [transparência](https://specialistagent.com.br/transparencia).

## Selo para o seu projeto

Projeto no catálogo pode pôr o selo no README. Ele leva para a página do projeto no site, onde um clique abre o gerenciador com o plano (nada é instalado sem confirmação). Gere o trecho para o seu projeto em [specialistagent.com.br/selo](https://specialistagent.com.br/selo):

[![Instalar com Specialist Agent](https://specialistagent.com.br/selo/instalar.svg)](https://specialistagent.com.br/explorar?item=superpowers)

```markdown
[![Instalar com Specialist Agent](https://specialistagent.com.br/selo/instalar.svg)](https://specialistagent.com.br/explorar?item=<id do projeto>)
```

## Comunidade

- Dúvidas, ideias e setups: [Discussions](https://github.com/Howlks/specialist-gerenciador/discussions).
- Sugerir um projeto, mandar um pack ou relatar um erro: [issues](https://github.com/Howlks/specialist-gerenciador/issues/new/choose).
- Como contribuir e as regras da curadoria: [CONTRIBUTING.md](CONTRIBUTING.md) e [docs/CURATION.md](docs/CURATION.md). Código de conduta: [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- Falha de segurança: nunca em issue pública. Veja [SECURITY.md](SECURITY.md).
- Contato: hello@howlks.com.

## Apoie

Pix e GitHub Sponsors na página [Apoie](https://specialistagent.com.br/apoie). Dar uma estrela no repositório e mandar o seu setup para a vitrine também ajudam.

## Aviso

O Specialist Agent não é dono, autor nem mantenedor dos projetos listados. Cada projeto pertence aos seus autores e segue a própria licença. O Specialist Agent não é afiliado à Anthropic. Claude e Claude Code são marcas da Anthropic.

## Licença

O código usa a licença [MIT](LICENSE). O catálogo e a documentação usam a [CC BY 4.0](LICENSE-CONTENT.md). O nome e os logos do Specialist Agent não são licenciados ([BRAND.md](BRAND.md)). As fontes em `packages/brand/fonts` usam a SIL Open Font License 1.1.

---

## In English

Specialist Agent is a free, open source, ad-free package manager for Claude Code and local AI on Windows, Mac and Linux. It installs well-known GitHub projects (mods, skills, plugins, MCP connectors and desktop apps) from a curated catalog of ready-made packs, checks what runs on your PC, and lets you update, enable, disable and remove them from a local manager that opens in your browser. The website and the manager are available in Portuguese and English.

- Projects in the catalog can add an "Install with Specialist Agent" badge to their README (`https://specialistagent.com.br/selo/install.svg`); get the snippet at [specialistagent.com.br/selo](https://specialistagent.com.br/selo?lang=en).
- Install: `irm https://specialistagent.com.br/instalar.ps1 | iex` (Windows) or `curl -fsSL https://specialistagent.com.br/instalar.sh | sh` (Mac and Linux), or `npx specialist-agent abrir` with Node.js.
- Context control: `specialist-agent contexto` shows what Claude Code, Cursor and Codex load in every session and its token cost; `biblioteca` moves items out of the context (with a manifest, never deleted) and `perfil video|web|dados|jogos` keeps on only what a task needs (`perfil --restaurar` undoes it). The MCP connector adds `achar_skills`, `carregar_skill` and `ativar_perfil`, and `mcp --compacto` gives short answers.
- Reverse engineering, malware analysis and similar dual-use tools are marked as **advanced use** and show a risk warning on the site, in the manager and in the CLI before anything is installed.
- Questions and ideas: [Discussions](https://github.com/Howlks/specialist-gerenciador/discussions). Contributing: [CONTRIBUTING.md](CONTRIBUTING.md). Security: [SECURITY.md](SECURITY.md). Contact: hello@howlks.com.
- Support: Pix and GitHub Sponsors on the [support page](https://specialistagent.com.br/apoie?lang=en). Affiliate links are always labeled and never change the catalog order.
- License: code under [MIT](LICENSE), catalog and docs under [CC BY 4.0](LICENSE-CONTENT.md); the name and logos are not licensed ([BRAND.md](BRAND.md)). Not affiliated with Anthropic.
