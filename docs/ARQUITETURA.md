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
│   ├── cli/          o pacote do npm "specialist-agent" (terminal, agente, janela e conector MCP)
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
   (site)         (agente + janela)  (npm: junta tudo)
        │                 │               │
        └──── packages/core (catálogo, códigos SA-, dependências, plano, PC) ────┘
        │                 │
        └── packages/sync (Google + Drive appDataFolder) ──┘
```

- O **gerenciador** tem duas partes. O agente (`apps/gerenciador/src/agente`) roda em Node na pasta do usuário, escuta só em `127.0.0.1:47821` e faz o trabalho: escanear, instalar, atualizar, remover, conta e a própria atualização. A janela (`src/interface`) é React e conversa com o agente por HTTP (`/api/chamar/<método>`, com os tipos em `src/shared/api.ts`) e por eventos (`/api/eventos`, Server-Sent Events). As regras de segurança estão em [APP.md](APP.md#segurança).
- O **pacote do npm** (`packages/cli`) junta o terminal, o conector MCP, o agente e a janela já gerada num arquivo só, com esbuild. É o mesmo `.tgz` que vai para a Release e que os instaladores do site (`apps/web/public/instalar.ps1` e `instalar.sh`) baixam e conferem pelo sha256.
- O **site** e o **gerenciador** usam `packages/sync` para entrar com Google e guardar o perfil no Drive da pessoa. O que ela escolhe no site aparece no gerenciador; o que o gerenciador instalou aparece no site. Detalhes em [CONTA.md](CONTA.md).
- O site nunca conversa com o agente: os botões dele abrem um link `specialist-agent://` (registrado só para o usuário) ou, sem ele, o gerenciador numa aba (`http://127.0.0.1:47821/?instalar=...`). O gerenciador mostra o plano e pede confirmação. A leitura do link fica em `packages/core/src/link.ts`.

## Pacotes

| Pacote | O que tem | Onde roda |
|---|---|---|
| `@specialist-agent/core` | `catalog` (validação, índice, busca), `codes` (códigos SA-), `resolve` (alvos e dependências), `hardware` (placa de vídeo e veredito "roda no seu PC"), `prereqs`, `plan` (passos de instalação por sistema), `types`. Em `node/`: detecção de hardware, checagem de programas e leitura do catálogo no disco. | navegador e Node; `node/*` só Node |
| `@specialist-agent/sync` | `perfil` (formato, validação e junção), `drive` (ler, gravar, sincronizar), `web` (login no navegador), `node` (login no agente com PKCE), `google` (escopos e erros) | navegador e Node |
| `@specialist-agent/gerenciador` (privado) | `src/agente` (servidor local, segurança, escaneamento, fila, atualização, conta), `src/interface` (telas e PWA), `src/shared` (contrato da API) | agente: Node 20+; janela: navegador |
| `specialist-agent` (cli) | comandos `abrir`, `agente`, `catalogo`, `combos`, `instalar`, `link`, `voltar`, `pc`, `pro`, `mcp`, `contexto`, `biblioteca`, `perfil`; instalação do agente com atalhos e início automático em cada sistema | Node 20+ |
| `@specialist-agent/brand` | `tokens.css`, `fonts/`, `logos/` | site e gerenciador |

## Convenções

- TypeScript estrito em todo lugar (`tsconfig.base.json`), imports com extensão `.ts` e só sintaxe que o Node consegue rodar direto (sem `enum`, sem `namespace`).
- Componentes React pequenos, organizados por funcionalidade, com CSS Modules e os tokens da marca.
- Tudo em português e inglês. Funcionalidade sem configuração fica escondida; nada de "em breve". A exceção é a página Apoie (`/apoie`): Pix e GitHub Sponsors ainda não ligados aparecem como "em breve", sem link, e o Pro e os cursos só aparecem ali, como "em breve".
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
| `npm run build -w specialist-agent` | gera o pacote do npm em `packages/cli/dist` (terminal, agente e janela) |
| `npm run app` | abre o gerenciador do código, sem instalar |

Os comandos do site e do gerenciador estão em [PUBLICAR.md](PUBLICAR.md) e [APP.md](APP.md).

## Publicação (tudo grátis)

| O quê | Como | Action |
|---|---|---|
| Site | GitHub Pages (branch `gh-pages`) no domínio | Publicar o site |
| Gerenciador e terminal | o mesmo `.tgz` na Release do GitHub e no npm, depois de instalar de verdade no Windows, no Mac e no Linux; o agente se atualiza sozinho pelo `/app.json` do site | Lançar versão (e Testar a instalação) |
| Catálogo | toda segunda | Atualizar catálogo |
| Segurança do catálogo | todo dia, e em cada pull request que mexe no catálogo | Segurança do catálogo |
