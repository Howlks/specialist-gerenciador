# Travas, variáveis e segredos

> Estado: parcial · Área: operação

## O que faz

Reúne as chaves que ligam ou desligam a automação e os nomes dos segredos que os workflows usam. Nenhum valor de segredo aparece aqui nem no repositório.

## Regras

**Variáveis do repositório** (Settings > Secrets and variables > Actions > Variables)
R1. `SA_AUTOMACAO=ligada` libera a execução automática de: "Lançar versão" (push em `main` e `v3`), "Publicar o site" (push em `main` e `v3`, fim de outro workflow), "Atualizar catálogo" (agenda), "Vitrine da comunidade" (agenda e issues), "Descobrir projetos" (agenda) e o job `varrer` de "Segurança do catálogo" (só a agenda), que grava e dá `git push`.
R2. Sem `SA_AUTOMACAO`, esses workflows só rodam por "Run workflow".
R4. "Validar", "Testar a instalação" e o job `conferir` de "Segurança do catálogo" (em pull request) não têm trava e não gravam no repositório.
R5. Ordem para ligar: com o Pages ligado e o domínio verificado, criar `SA_AUTOMACAO`.

**Segredos**
R6. `GITHUB_TOKEN` (automático): usado por todos os workflows que gravam ou leem a API.
R7. `SA_GOOGLE_DESKTOP_SECRET` (opcional): segredo do app instalado do Google, lido só no build do pacote. Sem ele ou sem `conta.googleClientIdDesktop`, a conta do agente fica escondida.

**Variáveis de ambiente de execução**
R9. `SPECIALIST_CATALOG_URL`: endereço https de onde o terminal baixa o catálogo com `--atualizar`.
R11. `SA_HOME`: troca a pasta do usuário do agente. `SA_SEM_INSTALAR`: roda o agente do pacote, sem copiar.
R12. `SA_NO_NET`: desliga a rede do agente e pula a checagem de registro e OSV de `scripts/seguranca.mjs`; o CI de instalação roda com ela ligada. `MANUTENCAO=1`: aplica o modo manutenção num build local.
R13. Instaladores: `SA_SITE`, `SA_PACOTE`, `SA_NODE_PROPRIO`, `SA_SEM_INICIO`, `SA_SEM_ABRIR`.
R14. `CLAUDE_CONFIG_DIR`: lida pelo gerenciador (`apps/gerenciador/src/agente/env.ts:41`), como o Claude Code lê.

**Configuração que esconde recurso** (`data/config.json`)
R15. Campo vazio esconde o recurso: apoio (`apoio.githubSponsors`, `apoio.pix.chave` e `apoio.outros`, os três vazios), `afiliados`, `comunidade.giscus` (some se faltar um dos quatro campos) e a conta no site (`conta.googleClientIdWeb`).

**Mais travas, segredos e configuração**
R17. "Publicar o site" depois de "Atualizar catálogo" ou "Vitrine da comunidade" (evento `workflow_run`) só roda com `SA_AUTOMACAO` e com o outro workflow em `success`: rodar aqueles dois à mão não publica o site sem a trava. Chamado pela "Lançar versão", herda o evento de quem chamou.
R20. `cursos.supabaseUrl` e `cursos.supabaseAnonKey` ficam no `data/config.json`. O build para se a chave for a `service_role` (`sb_secret_...` ou papel `service_role`). O site não leva esses campos ao navegador.
R21. Analytics só liga com `analyticsToken` preenchido e `analytics` com um nome que contenha "cloudflare".
R22. Cursos: no agente, o link aparece só com `cursos.mostrar === true`; no site, a área do aluno só existe com `cursos.supabaseUrl` preenchido.
R23. `comunidade.repositorio` vazio ou inválido não esconde nada: cai em `Howlks/specialist-agent`.

## Arquivos

- `.github/workflows/*.yml` — condição `vars.SA_AUTOMACAO == 'ligada'` nos jobs de R1 (`seguranca.yml:43` só na agenda)
- `.github/workflows/lancar-versao.yml` — trava de `versao`
- `.github/workflows/publicar-site.yml:33` — trava e `workflow_run`
- `scripts/feed-app.mjs:20-36`, `scripts/cursos.mjs:99-109` — feed do agente e checagem dos cursos
- `data/config.json` — configuração pública; `docs/PUBLICAR.md` — como ligar

## Testes

- `packages/core/test/core.test.ts:296-305` — `SPECIALIST_CATALOG_URL` e recusa de http (R9)
- `apps/web/test/dados.test.ts:84-85,112-119`, `componentes.test.tsx:87-100` — `service_role` recusada, apoio e giscus (R15, R20)
- `apps/web/test/exportacao.test.ts:67` — o site gerado não leva `supabaseAnonKey` (R20)
- Os workflows (R1 a R5, R17 a R19) não têm teste.

## Falhas conhecidas

- Nenhuma variável existe no repositório hoje: nada publica sozinho.
- A trava só existe nas branches novas. A `v3` não tem `SA_AUTOMACAO` nos workflows: lá a automação roda sempre.
- Sobras da v2 que nenhum workflow da v3 usa: `APP_ID`, `APP_PRIVATE_KEY`, `NPM_TOKEN` (o pacote não vai mais para o npm), `VITEPRESS_GA_ID`. Convém apagar.
- As travas são variáveis, não ambientes protegidos: quem tem escrita no repositório muda o workflow e passa por cima.
