# Specs

Uma spec por feature. Ela diz o que a feature faz, as regras que valem, onde está o código, que teste cobre e o que está quebrado. É a fonte da verdade do comportamento: os outros arquivos de `docs/` são guias de como fazer (publicar, curar, configurar a conta).

## Como usar

- **Antes de mexer numa feature:** leia só a spec dela. Não leia a pasta inteira.
- **Mudou o comportamento:** mude a spec no mesmo commit. Regra nova ganha número novo; regra que saiu é apagada.
- **Feature nova:** escreva a spec em `planned/` antes do código. Quando o código entrar, mova para a pasta da área e troque o estado.
- **Achou um bug e não vai corrigir agora:** anote em "Falhas conhecidas", com `caminho:linha`.
- **Corrigiu:** tire da lista e cite o teste.

## Modelo

```
# <Nome da feature>

> Estado: pronto | parcial | planejado · Área: site | gerenciador | núcleo | operação

## O que faz          (2 a 4 linhas)
## Regras             (R1, R2…; cada uma dá para conferir num teste)
## Arquivos           (caminho:linha — papel)
## Testes             (caminho — o que cobre, ou "Sem teste.")
## Falhas conhecidas  (bug certo com caminho:linha; "suspeita" quando for)
```

Até umas 60 linhas. Passou disso, a feature é duas.

`npm test` checks every `path:line` reference in `docs/` (the file exists, the lines are in it, and every name after ` — `, or its container, is on those lines); `node scripts/check-spec-refs.mjs --fix` moves the numbers whose symbol has a single declaration (except a name written as a call, `x()`, that the file also calls elsewhere, since the reference may cite the call), and the rest it lists are fixed by hand.

## Áreas

- `site/`: o site estático (`apps/web`).
- `manager/`: o agente local e a janela (`apps/gerenciador`).
- `core/`: as regras comuns, o terminal, a sincronização e o plugin (`packages/core`, `packages/cli`, `packages/sync`, `plugins/`).
- `operations/`: o catálogo, a segurança e a publicação (`scripts/`, `.github/`, `data/`).
- `planned/`: o que ainda não tem código.

## Ordem de construção

As specs de `planned/`, por etapa. Cada etapa entrega um pouco de cada frente (programa, segurança, aprender e comunidade), e a seguinte só começa com a anterior no ar. Dentro da etapa, vale a ordem da lista. Várias specs repetem a mesma decisão em aberto: responda uma vez e acerte todas antes de construir.

0. **Abrir sem perigo:** sem spec planejada. As correções de perda de dados e de confirmação já estão no código e nas specs de cada feature; os defeitos que restam estão nas issues com a etiqueta `bug`, e cada correção muda a spec da feature. O roteiro de publicação está em [PUBLISHING.md](../PUBLISHING.md) e [COMMUNITY.md](../COMMUNITY.md).
1. **Criar e compartilhar:** [página do pack](planned/pack-page.md), [pack compartilhado](planned/shared-pack.md), [capa do pack](planned/pack-cover.md), [painel de números](planned/numbers-dashboard.md), [boletim semanal](planned/weekly-newsletter.md) e [avisos no Discord](planned/discord-notifications.md).
2. **Confiança:** [segurança, fase 2](planned/security-phase-2.md), [varredura de todo item](planned/full-catalog-scan.md), [relatório de segurança](planned/security-report.md), [relatório do ecossistema](planned/ecosystem-report.md), [agentes no catálogo](planned/agents-in-catalog.md), [conector hospedado](planned/hosted-connector.md), [ranking por instalação](planned/install-ranking.md) e [setups de referência](planned/reference-setups.md).
3. **Perfis e comunidade:** [conselheiro](planned/advisor.md), [perfil por ferramenta](planned/per-tool-profile.md), [guias e dicas](planned/guides-and-tips.md), [a IA explica o item](planned/ai-explains-item.md), [perfis compartilhados](planned/shared-profiles.md), [tela de perfis](planned/profiles-screen.md), [vitrine de perfis](planned/profile-showcase.md), [dicas da comunidade](planned/community-tips.md), [dicas do sistema](planned/system-tips.md), [criar skill](planned/create-skill.md), [analisar item de fora](planned/analyze-outside-item.md), [cópia em Git](planned/git-backup.md) e [aviso de cache](planned/cache-cost-warning.md).
4. **Cada IA e equipes:** [gerenciador em todas as IAs](planned/manager-across-ais.md), [gerenciar Cursor e Codex](planned/manage-cursor-and-codex.md), [mais IAs e manifesto](planned/more-ais-and-manifest.md), [instalar pela web](planned/install-from-web.md), [catálogo privado](planned/private-catalog.md), [política de equipe](planned/team-policy.md), [regras e instruções](planned/rules-and-instructions.md), [sobreposição entre projetos](planned/cross-project-overlap.md) e [nota por avaliação](planned/eval-score.md).
5. **Depois:** [assinatura e lista de componentes](planned/signing-and-sbom.md), [conector isolado](planned/sandboxed-connector.md) e [envio pela URL](planned/submit-by-url.md).

## Índice

<!-- indice:inicio (gerado por .claude/skills/spec-check/indice.mjs; não edite à mão) -->

### site (21)

- [Ache o seu pack](site/find-your-pack.md)
- [Apoio (Pix e GitHub Sponsors)](site/support.md) — parcial
- [Código de setup e compartilhar](site/setup-code-and-sharing.md)
- [Comunidade](site/community.md) — parcial
- [Conta Google no site](site/site-google-account.md) — parcial
- [Estado local do navegador](site/local-state.md)
- [Explorar e filtros](site/explore-and-filters.md)
- [Gaveta do item](site/item-drawer.md)
- [Idioma](site/language.md)
- [Instaladores (`instalar.ps1` e `instalar.sh`)](site/installers.md)
- [Meu PC e veredito](site/my-pc-and-verdict.md)
- [Meu setup](site/my-setup.md)
- [Modo manutenção](site/maintenance-mode.md)
- [Packs](site/packs.md)
- [Páginas legais e termo](site/legal-pages.md) — parcial
- [Prévia e vídeos de criadores](site/preview-and-videos.md) — parcial
- [Rotas e exportação estática](site/routes-and-static-export.md)
- [Scripts e .zip no navegador](site/scripts-and-zip.md) — parcial
- [Selo de segurança e selo de README](site/security-and-seals.md) — parcial
- [SEO (título, canonical, sitemap)](site/seo.md) — parcial
- [Um clique (links `specialist-agent://`)](site/one-click.md) — parcial

### gerenciador (25)

- [Ajustes](manager/settings.md)
- [Arquivos no disco](manager/files-on-disk.md)
- [Atualização do próprio agente](manager/agent-self-update.md)
- [Catálogo e feed dentro do agente](manager/catalog-and-feed.md)
- [Confirmação na janela](manager/window-confirmation.md)
- [Conta Google](manager/google-account.md) — parcial
- [Demonstração e prévia da janela](manager/demo-and-preview.md)
- [Escanear o que está instalado](manager/scan-installed.md)
- [Fila de tarefas](manager/job-queue.md)
- [Gaveta de detalhes, segurança e mídia](manager/drawer-and-media.md) — parcial
- [Instalar, atualizar, ligar, desligar e remover](manager/install-update-toggle-remove.md)
- [Janela de app, PWA e tela sem agente](manager/app-window-pwa-no-agent.md)
- [Meu PC](manager/my-pc.md)
- [Na web (skills para o Claude.ai)](manager/on-the-web.md)
- [Pedidos externos](manager/external-requests.md)
- [Plano de instalação e uso avançado](manager/install-plan-and-advanced-use.md)
- [Registro (log)](manager/log.md) — parcial
- [Servidor local e defesas de rede](manager/local-server.md) — parcial
- [Sessão, código secreto e chave da janela](manager/session-and-window-key.md)
- [Tela Descobrir](manager/discover-screen.md)
- [Tela Instalados](manager/installed-screen.md)
- [Tela Packs](manager/packs-screen.md)
- [Uso](manager/usage.md) — parcial
- [Verificar atualizações e situação](manager/update-check.md)
- [Voltar versão, ignorar versão e novidades](manager/rollback-skip-whats-new.md)

### nucleo (25)

- [Alvos e dependências](core/targets-and-dependencies.md)
- [Catálogo: validar, normalizar, carregar e baixar](core/catalog-validate-download.md)
- [CLI: abrir e agente](core/cli-open-and-agent.md)
- [CLI: comandos e opções](core/cli-commands.md)
- [CLI: instalar](core/cli-install.md) — parcial
- [CLI: pro](core/cli-pro.md) — parcial
- [CLI: voltar](core/cli-rollback.md)
- [Códigos de setup](core/setup-codes.md)
- [Conector MCP](core/mcp-connector.md)
- [Controlador: adaptadores (Claude Code, Cursor, Codex)](core/controller-adapters.md) — parcial
- [Controlador: biblioteca](core/controller-library.md) — parcial
- [Controlador: medição de custo](core/controller-cost-measurement.md) — parcial
- [Controlador: perfis](core/controller-profiles.md)
- [Controlador: roteador e sugestão por tarefa](core/controller-router-and-suggestion.md) — parcial
- [Empacotamento do pacote npm](core/packaging.md)
- [Filtros e busca do catálogo](core/filters-and-search.md)
- [Formato do catálogo](core/catalog-format.md)
- [Hardware e veredito](core/hardware-and-verdict.md) — parcial
- [Links specialist-agent://](core/specialist-agent-links.md)
- [Login com Google](core/google-login.md) — parcial
- [Mídia: prévia e vídeos de criadores](core/media.md) — parcial
- [Perfil sincronizado e Drive](core/synced-profile-and-drive.md)
- [Plano de instalação](core/install-plan.md)
- [Plugin e marketplace do Claude Code](core/plugin-and-marketplace.md) — parcial
- [Pré-requisitos](core/prerequisites.md)

### operacao (11)

- [Atualização de estatísticas](operations/stats-update.md)
- [Cadeia de suprimentos do próprio projeto](operations/supply-chain.md) — parcial
- [Curadoria e descoberta](operations/curation-and-discovery.md)
- [Pipeline de dados](operations/data-pipeline.md)
- [Publicação do site e modo manutenção](operations/site-publishing-and-maintenance.md) — parcial
- [Segurança do catálogo](operations/catalog-security.md) — parcial
- [Teste de instalação](operations/install-test.md)
- [Travas, variáveis e segredos](operations/gates-and-secrets.md) — parcial
- [Validação do catálogo](operations/catalog-validation.md)
- [Versão e lançamento](operations/versioning-and-release.md)
- [Vitrine da comunidade](operations/community-showcase.md) — parcial

### planejado (39)

- [A IA explica o item na conversa](planned/ai-explains-item.md): O conector MCP devolve, em `get_item` e `install_plan`, o guia do item: como funciona, o que muda no computador e o que a verificação leu e não leu.
- [Agentes no catálogo](planned/agents-in-catalog.md): O catálogo passa a ter agentes como tipo de item: um arquivo de agente que a IA chama para uma tarefa, como revisar, testar ou desenhar.
- [Analisar um item de fora do catálogo](planned/analyze-outside-item.md): A pessoa aponta uma pasta, cola o endereço de um repositório do GitHub ou escolhe uma skill, plugin ou conector que já tem instalado e que não está no catálogo.
- [Assinatura, lista de componentes e proveniência](planned/signing-and-sbom.md): O pacote do projeto sai da Release assinado pelo próprio lançamento e com a lista de componentes (SBOM) dentro dele.
- [Aviso de custo de cache](planned/cache-cost-warning.md): Trocar de perfil ou ligar e desligar um item muda o começo do prompt de uma sessão do Claude Code que está aberta.
- [Avisos no Discord](planned/discord-notifications.md): Quando um pack da comunidade é aprovado, uma versão sai ou um boletim é publicado, uma mensagem vai para um canal do Discord por webhook.
- [Boletim semanal](planned/weekly-newsletter.md): Toda sexta uma Action monta o rascunho do boletim com o que mudou nos dados da semana e abre um pull request.
- [Capa do pack](planned/pack-cover.md): Cada pack oficial pode ter uma capa, como a caixa de uma expansão de jogo.
- [Catálogo privado ao lado do público](planned/private-catalog.md): A pessoa ou a equipe aponta o Specialist Agent para um repositório Git próprio, com itens e packs no mesmo formato do catálogo.
- [Conector hospedado](planned/hosted-connector.md): Um conector MCP por HTTP deixa a IA buscar no catálogo e ler skills sem instalar nada.
- [Conector MCP isolado](planned/sandboxed-connector.md): A pessoa instala um conector MCP do catálogo com limites que ela escolhe: sem rede ou só com os endereços da lista, só com as pastas que indicar e sem as variáveis de ambiente da sessão.
- [Conselheiro](planned/advisor.md): É o Specialist dentro da IA da pessoa.
- [Cópia da configuração num repositório Git](planned/git-backup.md): A biblioteca e os perfis do controlador de contexto hoje existem só neste computador.
- [Criar uma skill](planned/create-skill.md): A pessoa responde a poucas perguntas, no terminal ou numa tela da janela, e o Specialist Agent monta o `SKILL.md`.
- [Dicas da comunidade](planned/community-tips.md): A pessoa envia uma dica curta sobre um item do catálogo ou sobre um perfil do controlador, por uma issue do GitHub com o rótulo `dica`.
- [Dicas do sistema](planned/system-tips.md): A janela olha o que está instalado e diz, com o porquê, onde dá para deixar a IA mais leve ou menos confusa: item ligado sem uso, dois itens que fazem a mesma coisa, plugin global que só um projeto usa, item de custo alto e item que não roda neste PC.
- [Envio da comunidade pela URL do repositório](planned/submit-by-url.md): A pessoa cola o endereço de um repositório do GitHub no formulário "Sugerir um projeto".
- [Gerenciador em todas as IAs](planned/manager-across-ais.md): O gerenciador passa a enxergar o Cursor e o Codex, além do Claude Code.
- [Gerenciar Cursor e Codex](planned/manage-cursor-and-codex.md): Completa o que `manager-across-ais.md` deixou: depois de ler as skills e os conectores do Cursor e do Codex, a pessoa liga, desliga, remove e instala neles, pela janela e pelo terminal, e vê o peso de cada um em tokens.
- [Guias e dicas: como funciona, é seguro, como os grandes fazem](planned/guides-and-tips.md): Antes de instalar ou ligar, a pessoa lê em palavras simples o que o item é, como funciona, o que muda no computador dela e o que a verificação de segurança leu e não leu.
- [Instalar pela web](planned/install-from-web.md): Deixa a pessoa pôr skills, plugins e conectores na IA dela pelo site, sem o gerenciador.
- [Mais IAs e manifesto do projeto](planned/more-ais-and-manifest.md): Prepara o controlador de contexto para mais IAs e deixa o setup de um projeto reproduzível.
- [Nota de qualidade por avaliação](planned/eval-score.md): Cada skill do catálogo ganha uma nota medida: a mesma tarefa roda sem e com a skill, e a nota mostra o acerto e os tokens gastos nas duas.
- [Pack compartilhado](planned/shared-pack.md): Hoje o link `?setup=<código>` soma os itens ao setup de quem abre, sem mostrar o que veio e sem perguntar.
- [Página do pack](planned/pack-page.md): Cada pack oficial ganha uma página própria, `/packs/<id>`.
- [Painel de números](planned/numbers-dashboard.md): Toda semana uma Action junta os números públicos do projeto num arquivo versionado, `data/numeros.json`: downloads, estrelas, issues e packs enviados.
- [Perfil que liga só parte das ferramentas de um conector](planned/per-tool-profile.md): Hoje um perfil liga o conector MCP inteiro ou o guarda inteiro.
- [Perfis compartilhados](planned/shared-profiles.md): A pessoa exporta um perfil do controlador de contexto num código: os itens que ficam ligados, os que ficam guardados e uma nota de para que serve.
- [Política de equipe: lista permitida, item obrigatório e auditoria](planned/team-policy.md): Um arquivo de política, no repositório do projeto ou na máquina, diz quais itens do catálogo e quais donos são permitidos, proibidos ou obrigatórios.
- [Ranking por instalação real](planned/install-ranking.md): Quem quiser liga, no gerenciador, uma contagem anônima: a cada item do catálogo instalado, o agente manda o id do item e nada mais.
- [Regras e arquivos de instruções](planned/rules-and-instructions.md): A pessoa vê, mede e controla o que as IAs leem como instrução: `CLAUDE.md`, `AGENTS.md`, `.cursorrules`, as regras `.claude/rules` e `.cursor/rules`.
- [Relatório de segurança](planned/security-report.md): Um comando e um botão geram o relatório do que está instalado nas IAs deste computador: o selo de cada item, o que ficou fora do catálogo e os sinais de risco na configuração.
- [Relatório do ecossistema](planned/ecosystem-report.md): A cada trimestre, um relatório público resume o que a leitura de segurança do catálogo achou: quantos itens foram lidos, quantos têm achado e de que tipo.
- [Segurança, fase 2](planned/security-phase-2.md): Fecha a distância entre o que foi analisado e o que é instalado: o plano e a atualização usam o commit liberado e versões exatas.
- [Setups de referência](planned/reference-setups.md): Mostra como pessoas e equipes conhecidas configuram a IA para web, vídeo, dados e outros usos.
- [Sobreposição entre projetos](planned/cross-project-overlap.md): `specialist-agent sobreposicao` lê a pasta global de cada IA e os projetos do computador e mostra três coisas: a mesma skill, agente, comando ou conector copiada em vários lugares, versões diferentes do mesmo item e itens com nomes diferentes que fazem a mesma coisa.
- [Tela de perfis e de contexto](planned/profiles-screen.md): Uma tela nova na janela, "Perfis", mostra quanto cada IA (Claude Code, Cursor e Codex) carrega em toda conversa, deixa montar e editar perfis (que itens ficam ligados, quais ficam guardados) e aplicar um perfil ou voltar ao estado de antes, sempre depois de a pessoa confirmar na janela.
- [Varredura de segurança de todo item](planned/full-catalog-scan.md): A leitura diária do código passa a cobrir todo item do catálogo, e não só `plugin`, `mod`, `skill` e `mcp`.
- [Vitrine de perfis](planned/profile-showcase.md): Para quem não sabe o que instalar: uma página `/perfis` com perfis por tarefa (web, vídeo, jogos, dados e escrita), uns curados no repositório e outros enviados pela comunidade.

<!-- indice:fim -->
