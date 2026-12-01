# Specs

Uma spec por feature. Ela diz o que a feature faz, as regras que valem, onde está o código, que teste cobre e o que está quebrado. É a fonte da verdade do comportamento: os outros arquivos de `docs/` são guias de como fazer (publicar, curar, configurar a conta).

## Como usar

- **Antes de mexer numa feature:** leia só a spec dela. Não leia a pasta inteira.
- **Mudou o comportamento:** mude a spec no mesmo commit. Regra nova ganha número novo; regra que saiu é apagada.
- **Feature nova:** escreva a spec em `planejado/` antes do código. Quando o código entrar, mova para a pasta da área e troque o estado.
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
- `gerenciador/`: o agente local e a janela (`apps/gerenciador`).
- `nucleo/`: as regras comuns, o terminal, a sincronização e o plugin (`packages/core`, `packages/cli`, `packages/sync`, `plugins/`).
- `operacao/`: o catálogo, a segurança e a publicação (`scripts/`, `.github/`, `data/`).
- `planejado/`: o que ainda não tem código.

## Ordem de construção

As specs de `planejado/`, por etapa. Cada etapa entrega um pouco de cada frente (programa, segurança, aprender e comunidade), e a seguinte só começa com a anterior no ar. Dentro da etapa, vale a ordem da lista. Várias specs repetem a mesma decisão em aberto: responda uma vez e acerte todas antes de construir.

0. **Abrir sem perigo:** sem spec planejada. As correções de perda de dados e de confirmação já estão no código e nas specs de cada feature; os defeitos que restam estão nas issues com a etiqueta `bug`, e cada correção muda a spec da feature. O roteiro de publicação está em [PUBLICAR.md](../PUBLICAR.md) e [COMUNIDADE.md](../COMUNIDADE.md).
1. **Criar e compartilhar:** [página do pack](planejado/pagina-do-pack.md), [pack compartilhado](planejado/pack-compartilhado.md), [capa do pack](planejado/capa-do-pack.md), [painel de números](planejado/painel-de-numeros.md), [boletim semanal](planejado/boletim-semanal.md) e [avisos no Discord](planejado/avisos-no-discord.md).
2. **Confiança:** [segurança, fase 2](planejado/seguranca-fase-2.md), [varredura de todo item](planejado/varredura-de-todo-item.md), [relatório de segurança](planejado/relatorio-de-seguranca.md), [relatório do ecossistema](planejado/relatorio-do-ecossistema.md), [agentes no catálogo](planejado/agentes-no-catalogo.md), [conector hospedado](planejado/conector-hospedado.md), [ranking por instalação](planejado/ranking-por-instalacao.md) e [setups de referência](planejado/setups-de-referencia.md).
3. **Perfis e comunidade:** [conselheiro](planejado/conselheiro.md), [perfil por ferramenta](planejado/perfil-por-ferramenta.md), [guias e dicas](planejado/guias-e-dicas.md), [a IA explica o item](planejado/ia-explica-o-item.md), [perfis compartilhados](planejado/perfis-compartilhados.md), [tela de perfis](planejado/tela-de-perfis.md), [vitrine de perfis](planejado/vitrine-de-perfis.md), [dicas da comunidade](planejado/dicas-da-comunidade.md), [dicas do sistema](planejado/dicas-do-sistema.md), [criar skill](planejado/criar-skill.md), [analisar item de fora](planejado/analisar-item-de-fora.md), [cópia em Git](planejado/backup-em-git.md) e [aviso de cache](planejado/aviso-de-cache.md).
4. **Cada IA e equipes:** [gerenciador em todas as IAs](planejado/gerenciador-em-todas-as-ias.md), [gerenciar Cursor e Codex](planejado/gerenciar-cursor-e-codex.md), [mais IAs e manifesto](planejado/mais-ias-e-manifesto.md), [instalar pela web](planejado/instalar-pela-web.md), [catálogo privado](planejado/catalogo-privado.md), [política de equipe](planejado/politica-de-equipe.md), [regras e instruções](planejado/regras-e-instrucoes.md), [sobreposição entre projetos](planejado/sobreposicao-entre-projetos.md) e [nota por avaliação](planejado/nota-por-avaliacao.md).
5. **Depois:** [assinatura e lista de componentes](planejado/assinatura-e-sbom.md), [conector isolado](planejado/conector-isolado.md) e [envio pela URL](planejado/envio-pela-url.md).

## Índice

<!-- indice:inicio (gerado por .claude/skills/spec-check/indice.mjs; não edite à mão) -->

### site (21)

- [Ache o seu pack](site/ache-o-seu-pack.md)
- [Apoio (Pix e GitHub Sponsors)](site/apoio.md) — parcial
- [Código de setup e compartilhar](site/codigo-de-setup.md)
- [Comunidade](site/comunidade.md) — parcial
- [Conta Google no site](site/conta-google.md) — parcial
- [Estado local do navegador](site/estado-local.md)
- [Explorar e filtros](site/explorar-e-filtros.md)
- [Gaveta do item](site/gaveta-do-item.md)
- [Idioma](site/idioma.md)
- [Instaladores (`instalar.ps1` e `instalar.sh`)](site/instaladores.md)
- [Meu PC e veredito](site/meu-pc.md)
- [Meu setup](site/meu-setup.md)
- [Modo manutenção](site/manutencao.md)
- [Packs](site/packs.md)
- [Páginas legais e termo](site/paginas-legais.md) — parcial
- [Prévia e vídeos de criadores](site/previa-e-videos.md) — parcial
- [Rotas e exportação estática](site/rotas-e-exportacao.md)
- [Scripts e .zip no navegador](site/scripts-e-zip.md) — parcial
- [Selo de segurança e selo de README](site/seguranca-e-selos.md) — parcial
- [SEO (título, canonical, sitemap)](site/seo.md) — parcial
- [Um clique (links `specialist-agent://`)](site/um-clique.md) — parcial

### gerenciador (25)

- [Ajustes](gerenciador/ajustes.md)
- [Arquivos no disco](gerenciador/arquivos-no-disco.md)
- [Atualização do próprio agente](gerenciador/atualizacao-do-agente.md)
- [Catálogo e feed dentro do agente](gerenciador/catalogo-e-feed.md)
- [Confirmação na janela](gerenciador/confirmacao-na-janela.md)
- [Conta Google](gerenciador/conta-google.md) — parcial
- [Demonstração e prévia da janela](gerenciador/demo-e-previa.md)
- [Escanear o que está instalado](gerenciador/escanear-instalados.md)
- [Fila de tarefas](gerenciador/fila-de-tarefas.md)
- [Gaveta de detalhes, segurança e mídia](gerenciador/gaveta-e-midia.md) — parcial
- [Instalar, atualizar, ligar, desligar e remover](gerenciador/instalar-atualizar-ligar-remover.md)
- [Janela de app, PWA e tela sem agente](gerenciador/janela-pwa-sem-agente.md)
- [Meu PC](gerenciador/meu-pc.md)
- [Na web (skills para o Claude.ai)](gerenciador/na-web.md)
- [Pedidos externos](gerenciador/pedidos-externos.md)
- [Plano de instalação e uso avançado](gerenciador/plano-e-uso-avancado.md)
- [Registro (log)](gerenciador/registro.md) — parcial
- [Servidor local e defesas de rede](gerenciador/servidor-local.md) — parcial
- [Sessão, código secreto e chave da janela](gerenciador/sessao-e-chave-da-janela.md)
- [Tela Descobrir](gerenciador/tela-descobrir.md)
- [Tela Instalados](gerenciador/tela-instalados.md)
- [Tela Packs](gerenciador/tela-packs.md)
- [Uso](gerenciador/uso.md) — parcial
- [Verificar atualizações e situação](gerenciador/verificar-atualizacoes.md)
- [Voltar versão, ignorar versão e novidades](gerenciador/voltar-ignorar-novidades.md)

### nucleo (25)

- [Alvos e dependências](nucleo/alvos-e-dependencias.md)
- [Catálogo: validar, normalizar, carregar e baixar](nucleo/catalogo-validar-baixar.md)
- [CLI: abrir e agente](nucleo/cli-abrir-e-agente.md)
- [CLI: comandos e opções](nucleo/cli-comandos.md)
- [CLI: instalar](nucleo/cli-instalar.md) — parcial
- [CLI: pro](nucleo/cli-pro.md) — parcial
- [CLI: voltar](nucleo/cli-voltar.md)
- [Códigos de setup](nucleo/codigos-de-setup.md)
- [Conector MCP](nucleo/conector-mcp.md)
- [Controlador: adaptadores (Claude Code, Cursor, Codex)](nucleo/controlador-adaptadores.md) — parcial
- [Controlador: biblioteca](nucleo/controlador-biblioteca.md) — parcial
- [Controlador: medição de custo](nucleo/controlador-medicao-de-custo.md) — parcial
- [Controlador: perfis](nucleo/controlador-perfis.md)
- [Controlador: roteador e sugestão por tarefa](nucleo/controlador-roteador-e-sugestao.md) — parcial
- [Empacotamento do pacote npm](nucleo/empacotamento.md)
- [Filtros e busca do catálogo](nucleo/filtros-e-busca.md)
- [Formato do catálogo](nucleo/catalogo-formato.md)
- [Hardware e veredito](nucleo/hardware-e-veredito.md) — parcial
- [Links specialist-agent://](nucleo/links-specialist-agent.md)
- [Login com Google](nucleo/login-google.md) — parcial
- [Mídia: prévia e vídeos de criadores](nucleo/midia.md) — parcial
- [Perfil sincronizado e Drive](nucleo/perfil-sincronizado-e-drive.md)
- [Plano de instalação](nucleo/plano-de-instalacao.md)
- [Plugin e marketplace do Claude Code](nucleo/plugin-e-marketplace.md) — parcial
- [Pré-requisitos](nucleo/pre-requisitos.md)

### operacao (11)

- [Atualização de estatísticas](operacao/atualizacao-de-estatisticas.md)
- [Cadeia de suprimentos do próprio projeto](operacao/cadeia-de-suprimentos.md) — parcial
- [Curadoria e descoberta](operacao/curadoria-e-descoberta.md)
- [Pipeline de dados](operacao/pipeline-de-dados.md)
- [Publicação do site e modo manutenção](operacao/publicacao-do-site-e-manutencao.md) — parcial
- [Segurança do catálogo](operacao/seguranca-do-catalogo.md) — parcial
- [Teste de instalação](operacao/teste-de-instalacao.md)
- [Travas, variáveis e segredos](operacao/travas-e-segredos.md) — parcial
- [Validação do catálogo](operacao/validacao-do-catalogo.md)
- [Versão e lançamento](operacao/versao-e-lancamento.md)
- [Vitrine da comunidade](operacao/vitrine-da-comunidade.md) — parcial

### planejado (39)

- [A IA explica o item na conversa](planejado/ia-explica-o-item.md): O conector MCP devolve, em `get_item` e `install_plan`, o guia do item: como funciona, o que muda no computador e o que a verificação leu e não leu.
- [Agentes no catálogo](planejado/agentes-no-catalogo.md): O catálogo passa a ter agentes como tipo de item: um arquivo de agente que a IA chama para uma tarefa, como revisar, testar ou desenhar.
- [Analisar um item de fora do catálogo](planejado/analisar-item-de-fora.md): A pessoa aponta uma pasta, cola o endereço de um repositório do GitHub ou escolhe uma skill, plugin ou conector que já tem instalado e que não está no catálogo.
- [Assinatura, lista de componentes e proveniência](planejado/assinatura-e-sbom.md): O pacote do projeto sai da Release assinado pelo próprio lançamento e com a lista de componentes (SBOM) dentro dele.
- [Aviso de custo de cache](planejado/aviso-de-cache.md): Trocar de perfil ou ligar e desligar um item muda o começo do prompt de uma sessão do Claude Code que está aberta.
- [Avisos no Discord](planejado/avisos-no-discord.md): Quando um pack da comunidade é aprovado, uma versão sai ou um boletim é publicado, uma mensagem vai para um canal do Discord por webhook.
- [Boletim semanal](planejado/boletim-semanal.md): Toda sexta uma Action monta o rascunho do boletim com o que mudou nos dados da semana e abre um pull request.
- [Capa do pack](planejado/capa-do-pack.md): Cada pack oficial pode ter uma capa, como a caixa de uma expansão de jogo.
- [Catálogo privado ao lado do público](planejado/catalogo-privado.md): A pessoa ou a equipe aponta o Specialist Agent para um repositório Git próprio, com itens e packs no mesmo formato do catálogo.
- [Conector hospedado](planejado/conector-hospedado.md): Um conector MCP por HTTP deixa a IA buscar no catálogo e ler skills sem instalar nada.
- [Conector MCP isolado](planejado/conector-isolado.md): A pessoa instala um conector MCP do catálogo com limites que ela escolhe: sem rede ou só com os endereços da lista, só com as pastas que indicar e sem as variáveis de ambiente da sessão.
- [Conselheiro](planejado/conselheiro.md): É o Specialist dentro da IA da pessoa.
- [Cópia da configuração num repositório Git](planejado/backup-em-git.md): A biblioteca e os perfis do controlador de contexto hoje existem só neste computador.
- [Criar uma skill](planejado/criar-skill.md): A pessoa responde a poucas perguntas, no terminal ou numa tela da janela, e o Specialist Agent monta o `SKILL.md`.
- [Dicas da comunidade](planejado/dicas-da-comunidade.md): A pessoa envia uma dica curta sobre um item do catálogo ou sobre um perfil do controlador, por uma issue do GitHub com o rótulo `dica`.
- [Dicas do sistema](planejado/dicas-do-sistema.md): A janela olha o que está instalado e diz, com o porquê, onde dá para deixar a IA mais leve ou menos confusa: item ligado sem uso, dois itens que fazem a mesma coisa, plugin global que só um projeto usa, item de custo alto e item que não roda neste PC.
- [Envio da comunidade pela URL do repositório](planejado/envio-pela-url.md): A pessoa cola o endereço de um repositório do GitHub no formulário "Sugerir um projeto".
- [Gerenciador em todas as IAs](planejado/gerenciador-em-todas-as-ias.md): O gerenciador passa a enxergar o Cursor e o Codex, além do Claude Code.
- [Gerenciar Cursor e Codex](planejado/gerenciar-cursor-e-codex.md): Completa o que `gerenciador-em-todas-as-ias.md` deixou: depois de ler as skills e os conectores do Cursor e do Codex, a pessoa liga, desliga, remove e instala neles, pela janela e pelo terminal, e vê o peso de cada um em tokens.
- [Guias e dicas: como funciona, é seguro, como os grandes fazem](planejado/guias-e-dicas.md): Antes de instalar ou ligar, a pessoa lê em palavras simples o que o item é, como funciona, o que muda no computador dela e o que a verificação de segurança leu e não leu.
- [Instalar pela web](planejado/instalar-pela-web.md): Deixa a pessoa pôr skills, plugins e conectores na IA dela pelo site, sem o gerenciador.
- [Mais IAs e manifesto do projeto](planejado/mais-ias-e-manifesto.md): Prepara o controlador de contexto para mais IAs e deixa o setup de um projeto reproduzível.
- [Nota de qualidade por avaliação](planejado/nota-por-avaliacao.md): Cada skill do catálogo ganha uma nota medida: a mesma tarefa roda sem e com a skill, e a nota mostra o acerto e os tokens gastos nas duas.
- [Pack compartilhado](planejado/pack-compartilhado.md): Hoje o link `?setup=<código>` soma os itens ao setup de quem abre, sem mostrar o que veio e sem perguntar.
- [Página do pack](planejado/pagina-do-pack.md): Cada pack oficial ganha uma página própria, `/packs/<id>`.
- [Painel de números](planejado/painel-de-numeros.md): Toda semana uma Action junta os números públicos do projeto num arquivo versionado, `data/numeros.json`: downloads, estrelas, issues e packs enviados.
- [Perfil que liga só parte das ferramentas de um conector](planejado/perfil-por-ferramenta.md): Hoje um perfil liga o conector MCP inteiro ou o guarda inteiro.
- [Perfis compartilhados](planejado/perfis-compartilhados.md): A pessoa exporta um perfil do controlador de contexto num código: os itens que ficam ligados, os que ficam guardados e uma nota de para que serve.
- [Política de equipe: lista permitida, item obrigatório e auditoria](planejado/politica-de-equipe.md): Um arquivo de política, no repositório do projeto ou na máquina, diz quais itens do catálogo e quais donos são permitidos, proibidos ou obrigatórios.
- [Ranking por instalação real](planejado/ranking-por-instalacao.md): Quem quiser liga, no gerenciador, uma contagem anônima: a cada item do catálogo instalado, o agente manda o id do item e nada mais.
- [Regras e arquivos de instruções](planejado/regras-e-instrucoes.md): A pessoa vê, mede e controla o que as IAs leem como instrução: `CLAUDE.md`, `AGENTS.md`, `.cursorrules`, as regras `.claude/rules` e `.cursor/rules`.
- [Relatório de segurança](planejado/relatorio-de-seguranca.md): Um comando e um botão geram o relatório do que está instalado nas IAs deste computador: o selo de cada item, o que ficou fora do catálogo e os sinais de risco na configuração.
- [Relatório do ecossistema](planejado/relatorio-do-ecossistema.md): A cada trimestre, um relatório público resume o que a leitura de segurança do catálogo achou: quantos itens foram lidos, quantos têm achado e de que tipo.
- [Segurança, fase 2](planejado/seguranca-fase-2.md): Fecha a distância entre o que foi analisado e o que é instalado: o plano e a atualização usam o commit liberado e versões exatas.
- [Setups de referência](planejado/setups-de-referencia.md): Mostra como pessoas e equipes conhecidas configuram a IA para web, vídeo, dados e outros usos.
- [Sobreposição entre projetos](planejado/sobreposicao-entre-projetos.md): `specialist-agent sobreposicao` lê a pasta global de cada IA e os projetos do computador e mostra três coisas: a mesma skill, agente, comando ou conector copiada em vários lugares, versões diferentes do mesmo item e itens com nomes diferentes que fazem a mesma coisa.
- [Tela de perfis e de contexto](planejado/tela-de-perfis.md): Uma tela nova na janela, "Perfis", mostra quanto cada IA (Claude Code, Cursor e Codex) carrega em toda conversa, deixa montar e editar perfis (que itens ficam ligados, quais ficam guardados) e aplicar um perfil ou voltar ao estado de antes, sempre depois de a pessoa confirmar na janela.
- [Varredura de segurança de todo item](planejado/varredura-de-todo-item.md): A leitura diária do código passa a cobrir todo item do catálogo, e não só `plugin`, `mod`, `skill` e `mcp`.
- [Vitrine de perfis](planejado/vitrine-de-perfis.md): Para quem não sabe o que instalar: uma página `/perfis` com perfis por tarefa (web, vídeo, jogos, dados e escrita), uns curados no repositório e outros enviados pela comunidade.

<!-- indice:fim -->
