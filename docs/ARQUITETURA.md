# Arquitetura

O Specialist Agent é um monorepo com npm workspaces. Cada parte do produto é um pacote com responsabilidade única, TypeScript estrito e testes próprios. A regra de negócio (catálogo, dependências, plano de instalação, se roda no PC) existe uma vez só, em `packages/core`, e é a mesma no site, no app e no terminal.

```
specialist-agent/
├── apps/
│   ├── web/          o site specialistagent.com.br (Next.js, exportado estático para o GitHub Pages)
│   └── desktop/      o app gerenciador para Windows, Mac e Linux (Electron + React)
├── packages/
│   ├── core/         regras compartilhadas, sem interface (roda no navegador e no Node)
│   ├── sync/         login com Google e o perfil no Drive do próprio usuário
│   ├── cli/          o pacote do npm "specialist-agent" (terminal, comando app e conector MCP)
│   └── brand/        cores, fontes e logos
├── data/             a fonte do catálogo, curadoria e configuração (editada à mão)
├── catalog/          o catálogo público gerado (o terminal e o app leem daqui)
├── scripts/          build dos dados, segurança, curadoria e publicação
└── docs/
```

## Como as partes se ligam

```
                 data/  ──scripts──▶  catalog/catalog.json
                                          │
        ┌─────────────────┬───────────────┼──────────────────┐
        ▼                 ▼               ▼                  ▼
   apps/web          apps/desktop    packages/cli       (feed app.json)
   (site)            (app)           (npm)
        │                 │               │
        └──── packages/core (catálogo, códigos SA-, dependências, plano, PC) ────┘
        │                 │
        └── packages/sync (Google + Drive appDataFolder) ──┘
```

- O **site** e o **app** usam `packages/sync` para entrar com Google e guardar o perfil no Drive da pessoa. O que ela escolhe no site aparece no app; o que o app instalou aparece no site. Detalhes em [CONTA.md](CONTA.md).
- O site também conversa com o app aberto no computador por uma ponte local (`http://127.0.0.1:47821`), para mandar um plano direto para a fila de instalação.
- O **terminal** (`npx specialist-agent`) é um arquivo só, gerado com esbuild, com o núcleo dentro. O comando `app` baixa o instalador do app pelas Releases do GitHub, confere o sha512 publicado e abre.

## Pacotes

| Pacote | O que tem | Onde roda |
|---|---|---|
| `@specialist-agent/core` | `catalog` (validação, índice, busca), `codes` (códigos SA-), `resolve` (alvos e dependências), `hardware` (placa de vídeo e veredito "roda no seu PC"), `prereqs`, `plan` (passos de instalação por sistema), `types`. Em `node/`: detecção de hardware, checagem de programas e leitura do catálogo no disco. | navegador e Node; `node/*` só Node |
| `@specialist-agent/sync` | `perfil` (formato, validação e junção), `drive` (ler, gravar, sincronizar), `web` (login no navegador), `node` (login no app com PKCE), `google` (escopos e erros) | navegador e Node |
| `specialist-agent` (cli) | comandos `app`, `catalogo`, `combos`, `instalar`, `pc`, `pro`, `mcp`; impressão e execução do plano | Node 20+ |
| `@specialist-agent/brand` | `tokens.css`, `fonts/`, `logos/` | site e app |

## Convenções

- TypeScript estrito em todo lugar (`tsconfig.base.json`), imports com extensão `.ts` e só sintaxe que o Node consegue rodar direto (sem `enum`, sem `namespace`).
- Componentes React pequenos, organizados por funcionalidade, com CSS Modules e os tokens da marca.
- Tudo em português e inglês. Funcionalidade sem configuração fica escondida; nada de "em breve".
- Testes com Vitest (`npm test` na raiz roda tudo). `npm run typecheck` confere os tipos de todos os pacotes.
- Commits no padrão `tipo(escopo): mensagem`, em português.

## Comandos

| Comando | O que faz |
|---|---|
| `npm install` | instala tudo (uma vez) |
| `npm test` | valida o catálogo e roda todos os testes |
| `npm run typecheck` | confere os tipos |
| `npm run cli -- catalogo voz` | roda o terminal direto do código |
| `npm run build -w specialist-agent` | gera o pacote do npm em `packages/cli/dist` |

Os comandos do site e do app estão em [PUBLICAR.md](PUBLICAR.md) e [APP.md](APP.md).

## Publicação (tudo grátis)

| O quê | Como | Action |
|---|---|---|
| Site | GitHub Pages (branch `gh-pages`) no domínio | Publicar o site |
| App | Releases do GitHub; o app se atualiza sozinho pelo `latest.yml` da Release | App (instaladores) |
| Terminal | npm, com publicação confiável (sem token guardado) | Publicar no npm |
| Catálogo e segurança | toda segunda | Atualizar catálogo |
