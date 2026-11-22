# Arquitetura

O Specialist Agent é um monorepo com npm workspaces. Cada parte do produto é um pacote com responsabilidade única, TypeScript estrito e testes próprios. A regra de negócio (catálogo, dependências, plano de instalação, se roda no PC) existe uma vez só, em `packages/core`, e é a mesma no site, no gerenciador e no terminal.

```
specialist-agent/
├── apps/
│   ├── web/          o site specialistagent.com.br (Next.js, exportado estático para o GitHub Pages)
│   └── gerenciador/  o agente local (Node, em 127.0.0.1) e a janela do gerenciador (React, PWA)
├── packages/
│   ├── core/         regras compartilhadas, sem interface (roda no navegador e no Node)
│   ├── sync/         login com Google e o perfil no Drive do próprio usuário
│   ├── cli/          o pacote privado "specialist-gerenciador" (terminal, agente, janela e conector MCP)
│   └── brand/        cores, fontes e logos
├── data/             a fonte do catálogo, curadoria e configuração (editada à mão)
├── catalog/          o catálogo público gerado (o terminal e o gerenciador leem daqui)
├── scripts/          build dos dados, segurança, curadoria e publicação
└── docs/
```

## Como as partes se ligam

```
                 data/  ──scripts──▶  catalog/catalog.json
                                          │
        ┌─────────────────┬───────────────┼──────────────────┐
        ▼                 ▼               ▼                  ▼
   apps/web       apps/gerenciador   packages/cli       (feed app.json)
   (site)         (agente + janela)  (junta tudo)
        │                 │               │
        └──── packages/core (catálogo, códigos SA-, dependências, plano, PC) ────┘
        │                 │
        └── packages/sync (Google + Drive appDataFolder) ──┘
```

- O **gerenciador** tem duas partes. O agente (`apps/gerenciador/src/agente`) roda em Node na pasta do usuário, escuta só em `127.0.0.1:47821` e faz o trabalho: escanear, instalar, atualizar, remover, conta e a própria atualização. A janela (`src/interface`) é React e conversa com o agente por HTTP (`/api/chamar/<método>`, com os tipos em `src/shared/api.ts`) e por eventos (`/api/eventos`, Server-Sent Events). As regras de segurança estão em [APP.md](APP.md#segurança).
- O **pacote** `specialist-gerenciador` (`packages/cli`, privado, fora do npm) junta o terminal, o conector MCP, o agente e a janela já gerada num arquivo só, com esbuild. É o mesmo `.tgz` que vai para a Release e que os instaladores do site (`apps/web/public/instalar.ps1` e `instalar.sh`) baixam e conferem pelo sha256.
- O **site** e o **gerenciador** usam `packages/sync` para entrar com Google e guardar o perfil no Drive da pessoa. O que ela escolhe no site aparece no gerenciador; o que o gerenciador instalou aparece no site. Detalhes em [CONTA.md](CONTA.md).
- O site nunca conversa com o agente: os botões dele abrem um link `specialist-agent://` (registrado só para o usuário) ou, sem ele, o gerenciador numa aba (`http://127.0.0.1:47821/?instalar=...`). O gerenciador mostra o plano e pede confirmação. A leitura do link fica em `packages/core/src/link.ts`.

## Pacotes

| Pacote | O que tem | Onde roda |
|---|---|---|
| `@specialist-agent/core` | `catalog` (validação, índice, busca), `codes` (códigos SA-), `resolve` (alvos e dependências), `hardware` (placa de vídeo e veredito "roda no seu PC"), `prereqs`, `plan` (passos de instalação por sistema), `types`. Em `node/`: detecção de hardware, checagem de programas e leitura do catálogo no disco. | navegador e Node; `node/*` só Node |
| `@specialist-agent/sync` | `perfil` (formato, validação e junção), `drive` (ler, gravar, sincronizar), `web` (login no navegador), `node` (login no agente com PKCE), `google` (escopos e erros) | navegador e Node |
| `@specialist-agent/gerenciador` (privado) | `src/agente` (servidor local, segurança, escaneamento, fila, atualização, conta), `src/interface` (telas e PWA), `src/shared` (contrato da API) | agente: Node 20+; janela: navegador |
| `specialist-agent` (cli) | comandos `abrir`, `agente`, `catalogo`, `combos`, `instalar`, `link`, `voltar`, `pc`, `mcp`; instalação do agente com atalhos e início automático em cada sistema | Node 20+ |
| `@specialist-agent/brand` | `tokens.css`, `fonts/`, `logos/` | site e gerenciador |

## Convenções

- TypeScript estrito em todo lugar (`tsconfig.base.json`), imports com extensão `.ts` e só sintaxe que o Node consegue rodar direto (sem `enum`, sem `namespace`).
- Componentes React pequenos, organizados por funcionalidade, com CSS Modules e os tokens da marca.
- Tudo em português e inglês. Funcionalidade sem configuração fica escondida; nada de "em breve". A exceção é a página Apoie (`/apoie`): o que ainda não foi ligado (Pix e GitHub Sponsors) aparece como "em breve", sem link.
- Testes com Vitest (`npm test` na raiz roda tudo). `npm run typecheck` confere os tipos de todos os pacotes.
- Commits no padrão `tipo(escopo): mensagem`, em inglês.
- O comportamento de cada feature está numa spec em [specs/](specs/README.md). Mudou o comportamento, muda a spec.

## Comandos

| Comando | O que faz |
|---|---|
| `npm install` | instala tudo (uma vez) |
| `npm test` | valida o catálogo e roda todos os testes |
| `npm run typecheck` | confere os tipos |
| `npm run cli -- catalogo voz` | roda o terminal direto do código |
| `npm run build -w specialist-gerenciador` | gera o pacote em `packages/cli/dist` (terminal, agente e janela) |
| `npm run app` | abre o gerenciador do código, sem instalar |

Os comandos do site e do gerenciador estão em [PUBLICAR.md](PUBLICAR.md) e [APP.md](APP.md).

## Publicação (tudo grátis)

| O quê | Como | Action |
|---|---|---|
| Site | GitHub Pages (branch `gh-pages`) no domínio | Publicar o site |
| Gerenciador e terminal | o mesmo `.tgz` na Release do GitHub (não vai para o npm), depois de instalar de verdade no Windows, no Mac e no Linux; o agente se atualiza sozinho pelo `/app.json` do site | Lançar versão (e Testar a instalação) |
| Catálogo | toda segunda | Atualizar catálogo |
| Segurança do catálogo | todo dia, e em cada pull request que mexe no catálogo | Segurança do catálogo |

## Diagramas

Os diagramas são Mermaid e o GitHub os desenha direto. O comportamento de cada peça está nas specs em [specs/](specs/README.md); aqui só aparece como as peças se ligam. Os nomes de arquivo, rota e variável foram conferidos no código.

### Contexto

Quem fala com quem. O site só abre um link; quem mexe no computador é o agente local, e só depois da confirmação na janela.

```mermaid
flowchart LR
    pessoa(["Pessoa"])

    subgraph pc["Computador da pessoa"]
        ger["Gerenciador local<br/>agente em 127.0.0.1:47821<br/>e janela React (PWA)"]
        cli["CLI specialist-agent<br/>terminal, comando link<br/>e conector MCP"]
        ias["IA gerenciada<br/>Claude Code (arquivos de configuração no disco);<br/>qualquer IA com MCP usa o conector"]
    end

    site["Site specialistagent.com.br<br/>Next exportado estático<br/>no GitHub Pages"]
    gh["GitHub<br/>Releases, repositórios do catálogo,<br/>API, Actions e Pages"]
    npm["npm<br/>programas do catálogo"]
    goog["Google<br/>login OAuth e Drive<br/>(pasta appDataFolder)"]

    pessoa -->|"navega e escolhe"| site
    pessoa -->|"usa a janela"| ger
    pessoa -->|"comandos no terminal"| cli
    pessoa -->|"conversa com a IA"| ias

    site -->|"link specialist-agent://<br/>aberto pelo sistema"| cli
    site -->|"login no navegador<br/>e perfil no Drive"| goog
    site -.->|"instalar.ps1 e instalar.sh"| gh

    cli -->|"liga o agente, pede a janela<br/>e entrega pedidos"| ger
    ias -->|"inicia specialist-gerenciador mcp<br/>por stdio"| cli
    cli -->|"catalogo --atualizar<br/>baixa /catalog.json"| site

    ger -->|"lê /app.json e /catalog.json"| site
    ger -->|"baixa o .tgz da Release<br/>git clone e pull dos itens<br/>API de releases (novidades)"| gh
    ger -->|"npm install -g<br/>de programas do catálogo"| npm
    ger -->|"login com PKCE<br/>e perfil no Drive"| goog
    ger -->|"escaneia, instala, liga, desliga<br/>e remove (arquivos e comando claude)"| ias

    gh -->|"Actions publicam o site<br/>na branch gh-pages"| site
```

- Não existe servidor do projeto: o site é estático, o agente roda no computador da pessoa e o perfil sincronizado fica no Drive dela ([CONTA.md](CONTA.md)).
- O agente só escuta em `127.0.0.1`. O site nunca o chama: o link `specialist-agent://` passa pelo sistema operacional até o comando `specialist-gerenciador link`.
- O terminal e o conector MCP também não instalam nada: pedem ao agente (`POST /api/pedido`), e a janela mostra o plano.

### Blocos

O que existe no repositório e quem depende de quem. As setas cheias são importação ou geração; as tracejadas são conversa em tempo de execução.

```mermaid
flowchart TB
    subgraph fontes["Fontes e saídas de dados"]
        data["data/<br/>catalogo, estatisticas, seguranca,<br/>config, comunidade, cursos, manutencao"]
        catalog["catalog/ (gerado)<br/>catalog.json, app.json,<br/>cursos.json, npm.json"]
    end

    subgraph scripts["scripts/"]
        dados["dados.mjs<br/>(validar, catalogo-publico,<br/>feed-app, cursos)"]
        robos["atualizar, seguranca,<br/>descobrir, comunidade"]
        lancar["versao, ligar-agente,<br/>publicar-site, manutencao,<br/>conferir-agente"]
    end

    subgraph packages["packages/"]
        core["core<br/>catálogo, códigos SA-, link,<br/>dependências, plano, PC"]
        sync["sync<br/>login Google e perfil no Drive"]
        brand["brand<br/>tokens, fontes, logos"]
        cli["cli (specialist-gerenciador, privado)<br/>comandos, conector MCP,<br/>instalação do agente"]
    end

    subgraph apps["apps/"]
        web["web<br/>site Next estático<br/>+ instalar.ps1 e instalar.sh"]
        subgraph gerenciador["gerenciador"]
            agente["agente (Node)<br/>servidor local, fila, escaneamento,<br/>atualização, conta"]
            janela["janela (React, PWA)"]
            shared["shared/api.ts<br/>contrato da API"]
            workers["workers<br/>hw-worker, usage-worker"]
        end
    end

    subgraph acoes[".github/workflows"]
        validar["Validar<br/>Testar a instalação"]
        lancarv["Lançar versão"]
        publicar["Publicar o site"]
        rotinas["Atualizar catálogo<br/>Segurança do catálogo<br/>Vitrine da comunidade<br/>Descobrir projetos"]
    end

    data --> dados --> catalog
    robos -->|"gravam estatisticas, seguranca,<br/>comunidade"| data
    catalog --> web
    catalog -->|"dist/catalog.json"| cli

    web --> core
    web --> sync
    web --> brand
    janela --> core
    janela --> brand
    agente --> core
    agente --> sync
    cli --> core
    cli -->|"esbuild: agente e workers"| agente
    cli -->|"Vite: dist/interface"| janela

    janela -.->|"HTTP /api/chamar e SSE /api/eventos<br/>em 127.0.0.1:47821"| agente
    agente --> workers
    shared --- janela
    shared --- agente

    validar --> dados
    lancarv --> lancar
    lancarv -->|"npm pack"| cli
    publicar --> dados
    publicar --> web
    rotinas --> robos
    rotinas --> dados
```

- `apps/gerenciador` é privado: não vai ao npm sozinho. O `packages/cli` o empacota (`packages/cli/scripts/empacotar.mjs`) junto com o terminal, o conector MCP e a janela já gerada num `.tgz` só.
- `packages/core` não tem interface. A parte `node/` (hardware, programas instalados, leitura de arquivos) só roda em Node; o resto roda também no navegador.

### Instalar um item pelo site com um clique

Do botão do site até o plano confirmado na janela e a tarefa terminada. Nada roda antes do clique de confirmar.

```mermaid
sequenceDiagram
    autonumber
    actor P as Pessoa
    participant S as Site (navegador)
    participant SO as Sistema operacional
    participant C as CLI (comando link)
    participant A as Agente (127.0.0.1:47821)
    participant J as Janela (navegador)
    participant F as Fila de tarefas

    P->>S: clica em Instalar com um clique
    S->>S: monta specialist-agent://instalar?ids=...<br/>(pack vira combo:id, acima de 30 ids vira código SA-)
    S->>SO: abre o link e espera 1500 ms pela perda de foco
    Note over S: sem perda de foco aparece "Não abriu?"<br/>com o endereço local do gerenciador
    SO->>C: specialist-gerenciador link "specialist-agent://..."
    C->>C: lerLink confere ação, ids, combo e código SA-<br/>contra o catálogo
    alt link fora da lista permitida
        C-->>P: "Link inválido" e saída 1
    end
    C->>A: GET /saude
    alt agente parado
        C->>A: liga o agente em segundo plano e espera o /saude por até 15 s
    end
    C->>A: POST /api/entrada (Bearer com o código secreto de agente.json)
    A-->>C: código de entrada de uso único (vale 2 min)
    C->>SO: abre o navegador em /entrar?c=código&ir=/?instalar=ids
    SO->>J: abre a janela
    J->>A: GET /entrar?c=código
    A-->>J: cookie sa_sessao_<porta> e redireciona para /?instalar=ids com a reivindicação no fragmento da URL (sa-janela)
    J->>A: POST /api/janela com a reivindicação
    A-->>J: chave da janela (guardada no localStorage)
    J->>A: POST /api/chamar/boot
    A-->>J: catálogo, estado, pedido pendente
    J->>A: POST /api/chamar/plan com os ids
    A-->>J: plano de instalação (itens, pré-requisitos, passos), vindo de core/plan
    J-->>P: mostra o plano e pede a confirmação
    alt a pessoa cancela
        J->>A: dismissRequest e nada é instalado
    else a pessoa confirma
        J->>A: POST /api/chamar/install com X-SA-Janela
        A->>A: confere a chave da janela
        A->>F: cria a tarefa install com os passos do plano
        loop cada passo (git, claude plugin, npm, cópia)
            F-->>J: eventos SSE job e progress
        end
        F->>A: fim da tarefa
        A->>A: marca no registry.json, reescaneia, sincroniza a conta, reconfere atualizações
        A-->>J: eventos state e job (feito, manual ou erro)
        J-->>P: resultado e log da tarefa
    end
```

- Chamada de mudança sem a chave da janela (por exemplo, `install` feito pelo terminal com o código secreto) responde 403 `confirmar` e vira só um pedido pendente: a janela de verdade o mostra ([confirmação na janela](specs/gerenciador/confirmacao-na-janela.md)).
- Remover e desligar seguem o mesmo caminho (`?remover=` e `?desligar=`), mas abrem a confirmação em lote em vez do plano ([pedidos externos](specs/gerenciador/pedidos-externos.md)).
- Sem o protocolo registrado, a pessoa usa o endereço local mostrado pelo site; sem cookie, a janela cai na tela "Entre pelo atalho".

### Publicar uma versão

Do push até o agente instalado trocar de versão. A trava `SA_AUTOMACAO` é variável do repositório; "Run workflow" a ignora.

```mermaid
sequenceDiagram
    autonumber
    actor D as Dono
    participant AV as Action Lançar versão
    participant TI as Testar a instalação (3 sistemas)
    participant RE as Release do GitHub
    participant PS as Action Publicar o site
    participant GP as GitHub Pages (gh-pages)
    participant AG as Agente instalado

    D->>AV: push em main ou v3 que muda apps, packages ou package-lock<br/>(ou Run workflow)
    AV->>AV: job versao: scripts/versao.mjs lê os commits desde a última tag
    alt só docs, ci, chore, test, style ou build
        AV-->>D: não lança nada
    end
    par job testar
        AV->>AV: npm ci, typecheck e npm test
    and job instalacao
        AV->>TI: pacote do npm pack instalado por instalar.sh e instalar.ps1<br/>(Ubuntu, Mac, Windows, Node próprio e do sistema)
        TI-->>AV: agente instalado, no ar e removido com sucesso
    end
    AV->>AV: job lancar: versao --aplicar grava a versão em 3 package.json
    AV->>AV: npm pack -w specialist-gerenciador (prepack roda empacotar.mjs)<br/>e gera SHA256SUMS.txt
    AV->>AV: ligar-agente.mjs grava app.versao e app.agente (url e sha256) em data/config.json
    AV->>AV: commit chore(release), tag vX.Y.Z e push na branch
    AV->>RE: cria a Release com o .tgz e o SHA256SUMS.txt
    AV->>PS: job site chama publicar-site.yml na tag nova
    PS->>PS: npm ci e npm run build<br/>(dados.mjs gera catalog/app.json do config, Next exporta, manutencao.mjs)
    PS->>GP: deploy de apps/web/out com clean
    GP-->>PS: /app.json já traz a versão nova, o sha256 e a URL da Release

    loop 30 s depois de ligar e a cada 6 horas
        AG->>GP: GET /app.json
    end
    AG->>AG: versão do feed maior que a atual e URL de Release permitida
    AG->>RE: baixa o .tgz (limite de 10 min)
    AG->>AG: confere o sha256 do feed, extrai em versoes/v.baixando<br/>e exige package/dist/specialist-agent.mjs
    AG->>AG: renomeia para versoes/v e estado ready
    alt Atualizar sozinho ligado, nenhuma janela aberta e fila vazia
        AG->>AG: grava atual.json (versao e anterior) e reinicia pelo iniciar.mjs
    else janela aberta
        AG-->>D: faixa "Reiniciar e atualizar" (updateInstall pede a chave da janela)
    end
    AG->>AG: se o import da versão nova falha, o carregador volta para a anterior<br/>ao ligar mantém só a versão em uso e a anterior
```

- O agente rodando de fora de `~/.specialist-agent/agente` (por `npx` ou pelo código) fica em modo manual: procura versão, mas não baixa nem instala.
- "Atualizar catálogo" (segunda-feira) e "Vitrine da comunidade" gravam em `data/` e `catalog/`, e a "Publicar o site" roda depois delas (evento `workflow_run`, também sob `SA_AUTOMACAO`); o `/app.json` e o `/catalog.json` saem do mesmo build.
- O instalador do site (`instalar.sh` e `instalar.ps1`) lê o mesmo `/app.json` e confere o mesmo sha256.
- Na transição de dono do repositório, o feed aceita Releases de `Howlks` e de `HerbertJulio` ([PUBLICAR.md](PUBLICAR.md#mudança-de-dono-transição)).
