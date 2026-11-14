# Travas, variáveis e segredos

> Estado: parcial · Área: operação

## O que faz

Reúne as chaves que ligam ou desligam a automação e os nomes dos segredos que os workflows usam. Nenhum valor de segredo aparece aqui nem no repositório.

## Regras

**Variáveis do repositório** (Settings > Secrets and variables > Actions > Variables)
R1. `SA_AUTOMACAO=ligada` libera a execução automática (push, agenda, eventos) de: "Lançar versão", "Publicar o site", "Atualizar catálogo", "Vitrine da comunidade" e "Descobrir projetos".
R2. Sem `SA_AUTOMACAO`, esses workflows só rodam por "Run workflow".
R3. `SA_NPM=ligado` libera o job `npm` de "Lançar versão". Sem ela, a versão sai na Release e no site, não no npm.
R4. "Validar" e "Testar a instalação" não têm trava: só testam.
R5. Ordem para ligar: trocar a publicação confiável no npm para `Howlks/specialist-agent` + `lancar-versao.yml`, criar `SA_NPM`; com o repositório público, o Pages ligado e o domínio verificado, criar `SA_AUTOMACAO`.

**Segredos**
R6. `GITHUB_TOKEN` (automático): usado por todos os workflows que gravam ou leem a API.
R7. `SA_GOOGLE_DESKTOP_SECRET` (opcional): segredo do app instalado do Google, lido só no build do pacote.
R8. O npm não usa segredo: a publicação é por OIDC.

**Variáveis de ambiente de execução**
R9. `SPECIALIST_CATALOG_URL`: endereço https de onde o terminal baixa o catálogo com `--atualizar`.
R10. `SPECIALIST_PRO_REPO`, `SPECIALIST_PRO_URL`: repositório e página do Pro.
R11. `SA_HOME`: troca a pasta do usuário do agente. `SA_SEM_INSTALAR`: roda o agente do pacote, sem copiar.
R12. `SA_NO_NET`: desliga a rede do agente. `MANUTENCAO=1`: aplica o modo manutenção num build local.
R13. Instaladores: `SA_SITE`, `SA_PACOTE`, `SA_NODE_PROPRIO`, `SA_SEM_INICIO`, `SA_SEM_ABRIR`.
R14. `CLAUDE_CONFIG_DIR`, `CODEX_HOME`, `ENABLE_TOOL_SEARCH`: lidas pelo controlador de contexto, como as próprias IAs leem.

**Configuração que esconde recurso** (`data/config.json`)
R15. Campo vazio esconde o recurso: `apoio.githubSponsors`, `apoio.pix`, `afiliados`, `comunidade.giscus`, `analytics`, `conta.googleClientId*`, `cursos`.
R16. `pro.ligado: false` mantém o Pro fechado mesmo com o Sponsors preenchido.

## Arquivos

- `.github/workflows/*.yml` — condição `vars.SA_AUTOMACAO == 'ligada'` em cada job que publica
- `.github/workflows/lancar-versao.yml:143` — condição `vars.SA_NPM == 'ligado'`
- `data/config.json` — configuração pública
- `docs/PUBLICAR.md` — como ligar

## Testes

- Sem teste.

## Falhas conhecidas

- Nenhuma variável existe no repositório hoje: nada publica sozinho e o job `npm` nunca roda.
- A trava só existe nas branches novas. A `v3` não tem `SA_AUTOMACAO` nos workflows: lá a automação roda sempre.
- Sobras da v2 que nenhum workflow da v3 usa: `APP_ID`, `APP_PRIVATE_KEY`, `NPM_TOKEN`, `VITEPRESS_GA_ID`. Convém apagar.
- As travas são variáveis, não ambientes protegidos: quem tem escrita no repositório muda o workflow e passa por cima.
