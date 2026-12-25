<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="packages/brand/logos/logo-full-dark-animated.svg"><img src="packages/brand/logos/logo-full-animated.svg" alt="Specialist Agent" width="360"></picture></p>

<p align="center"><b>O gerenciador de pacotes para agentes de IA que programam.</b><br>
Instale, atualize, ligue e desligue skills, plugins, servidores MCP, mods e apps de IA para Claude Code, Cursor, Codex e mais 5 agentes de IA num lugar só.</p>

<p align="center">
<a href="https://www.npmjs.com/package/specialist-agent"><img src="https://img.shields.io/npm/v/specialist-agent?label=npm" alt="versão no npm"></a>
<a href="https://github.com/Howlks/specialist-gerenciador/actions/workflows/validar.yml"><img src="https://github.com/Howlks/specialist-gerenciador/actions/workflows/validar.yml/badge.svg?branch=v3" alt="Validar"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/code-MIT-blue" alt="Código: MIT"></a>
<a href="LICENSE-CONTENT.md"><img src="https://img.shields.io/badge/catalog-CC%20BY%204.0-lightgrey" alt="Catálogo: CC BY 4.0"></a>
</p>

---

**O problema:** skills, plugins e servidores MCP para agentes de IA que programam estão espalhados por centenas de repositórios do GitHub, cada um com os seus próprios passos de instalação, e nada diz o que você tem instalado, o que está desatualizado, o que é seguro ou o que o seu agente carrega em toda sessão.

O Specialist Agent é um gerenciador de pacotes grátis e de código aberto que resolve isso, no Windows, no Mac e no Linux:

- **Achar**: um catálogo com curadoria de projetos conhecidos do GitHub e packs prontos, cada um com as suas estrelas, licença, última atualização e uma verificação de segurança.
- **Instalar**: um clique no site ou um comando no terminal, para Claude Code, Cursor, Codex, Antigravity, VS Code, Gemini CLI, Windsurf e OpenCode ([o que funciona em cada um](#com-quais-ias-funciona)).
- **Gerenciar**: uma tela local mostra o que está instalado e o que tem atualização; ligue, desligue, atualize, volte a versão ou remova com um botão.
- **Conferir o seu PC**: o que roda bem, o que roda no limite e o que não roda, e um aviso de risco antes de ferramentas avançadas.
- **Manter o contexto enxuto**: `specialist-agent context` mostra o que cada agente carrega em toda sessão e o custo em tokens.

Site e gerenciador em português e inglês, com troca automática.

*In English: [README.md](README.md) (a versão de referência).*

## Instalar

Um comando, do mesmo jeito que se instala o Claude Code. Sem loja, sem administrador e sem aviso de segurança.

| Onde | Comando |
|---|---|
| Windows (PowerShell) | `irm https://specialistagent.com.br/install.ps1 \| iex` |
| Mac e Linux (Terminal) | `curl -fsSL https://specialistagent.com.br/install.sh \| sh` |
| Já tem o Node.js | `npx specialist-agent open` |

O instalador põe um agente pequeno na sua pasta do usuário, cria o atalho e abre o gerenciador no navegador, numa janela própria (no Chrome e no Edge dá para instalar como app). O código dos instaladores está em [apps/web/public](apps/web/public). Para desinstalar: `specialist-agent agent uninstall`.

**Conferir o download (opcional).** A partir da primeira versão assinada, cada pacote das [Releases](https://github.com/Howlks/specialist-gerenciador/releases) traz um atestado de origem: um registro público de que o arquivo saiu do fluxo de lançamento deste repositório. Com a [GitHub CLI](https://cli.github.com):

```
gh attestation verify specialist-agent-<versão>.tgz --repo Howlks/specialist-gerenciador
```

Uma Release sem o arquivo `.tgz.sigstore.json` é de antes das assinaturas: compare o sha256 com o `SHA256SUMS.txt` dela. Quando se atualiza, o agente faz as duas conferências sozinho e recusa uma versão sem assinatura. Os instaladores conferem só o sha256.

<p align="center"><img src="docs/screenshots/pt-1-installed.png" alt="A tela Instalados do gerenciador: plugins, mods, skills, conectores e programas com versão, estado e usos" width="760"></p>

## Com quais IAs funciona

| IA | Skills | Conectores MCP | Plugins, mods e agentes |
|---|---|---|---|
| Claude Code | Sim | Sim | Sim |
| Cursor | Sim | Sim | Não |
| Codex | Sim | Sim, menos os SSE | Não |
| Antigravity | Sim | Sim, menos os SSE | Não |
| VS Code (Copilot) | Sim | Sim | Não |
| Gemini CLI | Sim | Sim | Não |
| Windsurf (Devin Desktop) | Sim | Sim | Não |
| OpenCode | Sim | Sim, menos os SSE | Não |

"Sim" quer dizer instalar, ligar, desligar e remover, pelo gerenciador ou com `--ai` no terminal. Alguns itens do catálogo não têm passos de instalação fora do Claude Code, e o plano avisa antes de rodar qualquer coisa. Menos no Antigravity, uma skill do catálogo instalada para uma IA que não é o Claude Code vai para `~/.agents/skills`, uma pasta que várias IAs leem: ela aparece em cada uma delas que estiver no computador. Plugins, mods e agentes instalam só no Claude Code. No Antigravity, as skills vão para a pasta que a documentação dele indica, mas o próprio programa ainda não confirmou que as lê.

## O que ele tem

- **Gerenciador**: mostra o que está instalado, o que tem atualização e o que está parado, liga e desliga skills, plugins, mods e conectores com um botão, mostra o que você mais usa e se atualiza sozinho. Veja [docs/APP.pt-BR.md](docs/APP.pt-BR.md).
- **Seguro por padrão**: o agente só escuta no próprio computador (`127.0.0.1`), exige um código secreto criado na instalação, recusa pedidos de outros sites e só instala o que está no catálogo, depois da sua confirmação. Cada versão é instalada de verdade no Windows, no Mac e no Linux antes de sair.
- **Conta Google**: o que você escolhe no site aparece no gerenciador, e o que o gerenciador instalou aparece no site. Os dados ficam no Google Drive da própria pessoa, sem servidor nosso. Veja [docs/ACCOUNT.pt-BR.md](docs/ACCOUNT.pt-BR.md).
- **196 projetos** com estrelas, colaboradores, licença e data de atualização do GitHub, e **43 packs prontos** por tema: Terminal e mods, Jogos, Design, Vídeo e voz, Programação, IA no PC e Engenharia reversa (marcado como uso avançado, com aviso de risco antes de instalar).
- **Conferência do PC**: diz o que roda bem, o que roda no limite e o que não roda.
- **Filtros**: tipo, com qual IA funciona (as oito acima, Claude no navegador, ChatGPT), para que serve, sistema, se roda no seu PC (memória, placa de vídeo e disco), placa de vídeo, licença, estrelas, atualização, segurança, vídeo ou prévia, idioma, tamanho, internet, conta ou chave, e o que já está instalado. Cada valor mostra quantos sobram, a busca tolera erros de digitação e o filtro fica no link, igual no site e no gerenciador. O que o catálogo não informa aparece como "não informado".
- **Terminal e conector MCP**: `npx specialist-agent` também instala pelo terminal e liga o catálogo à sua IA.
- **Equipes**: um catálogo privado de vocês ao lado do público e uma política de itens permitidos, proibidos e obrigatórios, conferida no CI. Veja [docs/TEAMS.pt-BR.md](docs/TEAMS.pt-BR.md).
- **Vitrine da comunidade**: packs enviados como issue e aprovados pela curadoria aparecem no site.
- **Dicas da comunidade**: uma dica curta sobre um item, enviada como issue e aprovada pela curadoria, aparece no item, no site e no gerenciador.
- **Análise de segurança**: 8 verificações automáticas por projeto, mostradas no site e no gerenciador.
- **Custo zero**: site no GitHub Pages, robôs, testes de instalação e pacotes no GitHub Actions, dados de login no Drive de cada pessoa.

## Contexto: só o que a tarefa usa

Cada skill, agente, comando, plugin e conector MCP instalado põe a sua descrição (e os esquemas das ferramentas) em toda conversa, mesmo quando a tarefa não usa. O Specialist Agent mostra esse custo e guarda o que não é preciso, nas oito IAs acima:

| Comando | O que faz |
|---|---|
| `specialist-agent context` | uma tabela por IA com o custo em tokens de cada item e o total sempre carregado, e onde economizar; `--measure` liga os conectores MCP e mede as ferramentas reais; `--tools <conector>` mostra cada ferramenta de um deles |
| `specialist-agent list`, `update`, `remove` | o que cada IA tem instalado e o que tem versão nova; a atualização mostra antes o que muda, e o `rollback` volta; a remoção guarda uma cópia, e o `remove --undo` traz de volta |
| `specialist-agent library store <item>` | move o item para `~/.specialist-agent/library` com um manifesto (nada é apagado); `library return` devolve o item como estava |
| `specialist-agent profile video` | liga só o que é de vídeo e guarda o resto (`video`, `web`, `data`, `games`, `dev`... vêm dos temas do catálogo); `profile --restore` volta como estava |
| `specialist-agent project` | compara o `specialist.json` do projeto (as skills, plugins, mods e conectores do catálogo que ele usa, com o commit do que vem de um repositório) com o Claude Code: o que falta, o que sobra ou o que está em outro commit; instala o que falta depois de um sim; `--check` só confere o arquivo, para CI; `--write` monta o arquivo a partir do que o Claude Code tem |
| `specialist-agent report` | o relatório de segurança do que as IAs têm instalado: o selo de cada item do catálogo, o que está em risco, o que está fora do catálogo (não lido), segredos em texto puro, conectores por `http:` ou sem versão fixa, e os hooks e as regras de permissão do Claude Code (`bypassPermissions` e regras amplas ficam marcados); só lê, não mostra nenhum valor de segredo nem a pasta do usuário, e sai com 2 se houver risco; `--file` grava em Markdown, `--json` mostra em JSON. O gerenciador tem o mesmo relatório na tela Instalados |

Com algo guardado, entram um roteador de uma linha (uma skill) e o conector MCP com `--compact`. A IA chama `find_skills` com a tarefa (ranking local, sem rede e sem modelo), `load_skill` para ler só as instruções que vai usar e `activate_profile` ou `restore_profile` para ver o que um perfil, ou voltar atrás, mudaria: você roda o comando e confirma. Só os itens da pessoa mudam: Claude Code (`~/.claude/skills`, `agents`, `commands`, `enabledPlugins` e os conectores em `~/.claude.json`), Cursor (`~/.cursor/skills` e `~/.cursor/mcp.json`) e Codex (`~/.agents/skills` e `enabled = false` em `~/.codex/config.toml`) e, nas outras cinco, a pasta de skills e o arquivo de conectores de cada uma. O que é do projeto só aparece na contagem.

## Como está organizado

Monorepo com npm workspaces, TypeScript em tudo e as regras de negócio num único pacote. Detalhes em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```
apps/web/          o site (Next.js, exportação estática para o GitHub Pages) e os instaladores
apps/manager/      o agente local (Node, em 127.0.0.1) e a janela do gerenciador (React, PWA)
packages/core/     regras comuns: catálogo, códigos SA-, dependências, plano de instalação, PC
packages/sync/     login com Google e o perfil no Drive da própria pessoa
packages/cli/      o pacote npm specialist-agent (terminal, agente, janela e conector MCP)
packages/brand/    cores, fontes e logos
data/              catálogo, curadoria e configuração (editados à mão)
catalog/           o catálogo público gerado
scripts/           dados, segurança, curadoria, versões e publicação
docs/              arquitetura, gerenciador, conta, publicação e curadoria
```

## Rodar no seu computador

Precisa do [Node.js](https://nodejs.org) 24 (ou 22.22 ou mais novo).

```bash
npm install
npm run dev
```

Abra http://localhost:4321. Para parar, aperte Ctrl+C.

| Comando | O que faz |
|---|---|
| `npm run dev` | site em modo de desenvolvimento |
| `npm run build` | monta os dados e o site exportado em `apps/web/out` |
| `npm run serve` | serve `apps/web/out` como no GitHub Pages |
| `npm run app` | abre o gerenciador direto do código, sem instalar |
| `npm run cli -- catalog voz` | usa o terminal direto do código |
| `npm test` | valida o catálogo e roda todos os testes |
| `npm run typecheck` | confere os tipos de todos os pacotes |
| `npm run update-stats` | busca estrelas e datas no GitHub (precisa de `GITHUB_TOKEN`) |
| `npm run discover` | lista projetos populares que ainda não estão no catálogo |

## Automação de custo zero

As Actions que publicam, lançam versão ou gravam no repositório ficam desligadas até existir a variável `SA_AUTOMACAO=ligada` no repositório; o npm também precisa de `SA_NPM=ligado`. Detalhes em [docs/PUBLISHING.md](docs/PUBLISHING.md#automation-stays-off-until-you-turn-it-on).

| Quando (com a automação ligada) | O que acontece |
|---|---|
| A cada recurso novo | A Action **Lançar versão** escolhe o próximo número pelos commits, roda os testes, instala de verdade no Windows, no Mac e no Linux, cria a Release com o pacote do agente, publica o mesmo pacote no npm e atualiza o site. Os gerenciadores instalados se atualizam sozinhos. |
| A cada push | **Validar** roda os testes, confere os tipos e testa a instalação nos três sistemas. **Publicar o site** publica o site quando ele ou os dados mudam. |
| Toda segunda-feira | **Atualizar catálogo** busca estrelas, colaboradores, licença e datas. |
| Todo dia | **Verificação de segurança** procura mudanças em cada projeto e confere de novo os que mudaram. |
| Toda segunda-feira | **Painel de números** acrescenta os números públicos da semana (downloads, estrelas, issues, packs) em `data/numbers.json`. |
| Toda quinta-feira | **Descobrir projetos** abre uma issue com projetos populares para a curadoria revisar. Nada entra sozinho. |
| Toda sexta-feira | **Newsletter semanal** escreve o rascunho do boletim da semana em `data/newsletter/`. Uma pessoa revisa e publica. |
| Primeiro dia de cada trimestre | **Relatório do ecossistema** conta o trimestre que terminou em `data/ecosystem-reports.json`. Uma pessoa revisa e publica. |
| Quando uma issue de pack muda | **Vitrine da comunidade** monta a lista com os packs aprovados. |
| Quando uma issue de dica muda | **Dicas da comunidade** monta a lista com as dicas aprovadas. |
| Quando um autor reivindica um item | **Author claim · Pedido de autoria** confere a prova e comenta; a curadoria aprova. |

Como publicar e o que configurar uma vez só: [docs/PUBLISHING.md](docs/PUBLISHING.md).

## Como o projeto se mantém

O Specialist Agent é grátis e não tem anúncios. Ele se mantém com doações (Pix e GitHub Sponsors, na página [Apoie](https://specialistagent.com.br/pt/support)) e, quando houver, com links de afiliado identificados, que nunca mudam a ordem, as estrelas nem os filtros do catálogo. Está tudo na página de [transparência](https://specialistagent.com.br/transparency).

O Specialist Agent é um projeto pessoal mantido por Herbert Vicente Cotta Julio, pessoa física. Howlks é o nome da organização dele no GitHub, não uma empresa: as doações são presentes para essa pessoa e não compram nada em troca. O código é fornecido como está, sob a [licença MIT](LICENSE), e os projetos do catálogo pertencem aos seus autores (veja os [termos](https://specialistagent.com.br/terms)).

## Selo para o seu projeto

Um projeto do catálogo pode pôr o selo no README dele. O selo leva à página do projeto no site, onde um clique abre o gerenciador com o plano (nada é instalado sem confirmação). Gere o trecho para o seu projeto em [specialistagent.com.br/badge](https://specialistagent.com.br/pt/badge):

[![Instalar com Specialist Agent](https://specialistagent.com.br/badge/install-pt.svg)](https://specialistagent.com.br/explore?item=superpowers)

```markdown
[![Instalar com Specialist Agent](https://specialistagent.com.br/badge/install-pt.svg)](https://specialistagent.com.br/explore?item=<id do projeto>)
```

O selo em inglês é `https://specialistagent.com.br/badge/install.svg` ("Install with Specialist Agent").

## Comunidade

- Dúvidas, ideias e setups: [Discussions](https://github.com/Howlks/specialist-gerenciador/discussions).
- Sugerir um projeto, enviar um pack ou relatar um bug: [issues](https://github.com/Howlks/specialist-gerenciador/issues/new/choose).
- Como contribuir e as regras da curadoria: [CONTRIBUTING.pt-BR.md](CONTRIBUTING.pt-BR.md) e [docs/CURATION.md](docs/CURATION.md). Código de conduta: [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- Falha de segurança: nunca numa issue pública. Veja [SECURITY.pt-BR.md](SECURITY.pt-BR.md).
- Contato: hello@howlks.com.

## Apoio

Pix e GitHub Sponsors na página [Apoie](https://specialistagent.com.br/pt/support). Dar uma estrela no repositório e mandar o seu setup para a vitrine também ajudam.

## Aviso

O Specialist Agent não é dono, autor nem mantenedor dos projetos listados. Cada projeto pertence aos seus autores e segue a sua própria licença. O Specialist Agent não tem vínculo com a Anthropic. Claude e Claude Code são marcas da Anthropic.

## Licença

O código usa a licença [MIT](LICENSE). O catálogo e a documentação usam [CC BY 4.0](LICENSE-CONTENT.md). O nome e os logos do Specialist Agent não são licenciados ([BRAND.md](BRAND.md)). As fontes em `packages/brand/fonts` usam a SIL Open Font License 1.1.
