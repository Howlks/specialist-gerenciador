# Dicas da comunidade

> Estado: planejado · Área: operação, site, gerenciador e núcleo

## O que faz

A pessoa envia uma dica curta sobre um item do catálogo ou sobre um perfil do controlador, por uma issue do GitHub com o rótulo `dica`. A curadoria aprova com o rótulo `aprovado`. Uma Action grava `data/dicas.json`, e o site, a janela e o terminal mostram a dica na ficha do item ou na explicação do perfil. É a mesma moderação da vitrine (`operacao/vitrine-da-comunidade.md`), sem servidor e sem coleta. Fica desligada até `comunidade.dicas` ser `true` em `data/config.json`.

## Regras

**Envio**
R1. `.github/ISSUE_TEMPLATE/dica.yml` ("Enviar uma dica") põe o rótulo `dica` e o título "Dica: ". Campos: "Sobre" (`item:<id>` ou `perfil:<id>`), "A dica" (de 10 a 400 caracteres) e três caixas obrigatórias: li as regras; sem link, afiliado, dado pessoal nem segredo; aceito aparecer com o meu usuário do GitHub.
R2. `urlEnviarDica(repositorio, tipo, id)` devolve `https://github.com/<dono>/<repo>/issues/new?template=dica.yml&title=Dica%3A+&sobre=<tipo>%3A<id>`. Com `repositorio` fora de `dono/repo`, devolve texto vazio e o botão não aparece.

**Moderação e leitura da issue**
R3. Só entram issues abertas com `dica` e `aprovado`, sem `pack` nem `perfil`. Pull request não entra. Dica editada depois do último `aprovado`, por quem não aprovou, fica fora até nova aprovação, e sem data de aprovação também (`precisaRevisar`, `operacao/vitrine-da-comunidade.md` R7 e R8, sem mudar).
R4. `buscarIssues` usa a opção `rotulos` (lista de rótulos aceitos) que `planejado/vitrine-de-perfis.md` R4 cria, aqui com `['dica']`. A consulta, as 5 páginas de 50 e os erros são os da vitrine (R9 e R10 de lá); a vitrine segue igual.
R5. `sobre` é a primeira linha não vazia da seção `### Sobre` do corpo. Vale `item` ou `perfil` (qualquer caixa), dois pontos e o id em minúsculas. O item tem de estar no catálogo; o perfil, entre os ids de `perfisPadrao`. Senão a dica fica fora.
R6. `texto` é a seção `### A dica`, com controle trocado por espaço, espaços juntos e pontas cortadas. Fica fora se tiver menos de 10 ou mais de 400 caracteres, ou `://`, ou se vier como `_No response_`. Não é cortada.
R7. `autor` é só o login do GitHub (mesmo teste da vitrine R6); sem login válido, fica fora. Não há avatar. `url` e `criadoEm` seguem a vitrine (R4 e R11 de lá).
R8. Saída de `scripts/dicas.mjs` em `data/dicas.json`: `{ versao: 1, dicas: [{ numero, sobre: { tipo, id }, texto, autor, url, criadoEm }] }`, do número mais alto ao mais baixo, no máximo 5 por `sobre` (as mais novas). Sem `GITHUB_TOKEN`, com erro HTTP ou sem a lista, sai com 1 e não grava.

**Action**
R9. `.github/workflows/dicas.yml` ("Dicas da comunidade") segue `comunidade.yml`: mesmos gatilhos, `SA_AUTOMACAO=ligada` (menos "Run workflow"), permissões e 10 minutos, com a issue de rótulo `dica` e o grupo `dicas`. Cria ou força `dica`, `aprovado` e `em-analise`. Edição de dica aprovada por quem não tem escrita tira `aprovado`, põe `em-analise` e comenta em português e inglês. Dados da issue só por variável de ambiente.
R10. Se `data/dicas.json` mudou, faz commit `chore(comunidade): atualiza as dicas` como `github-actions[bot]`, roda `git pull --rebase` e só então `git push`. "Publicar o site" passa a rodar também no fim de "Dicas da comunidade" com sucesso (muda `operacao/publicacao-do-site-e-manutencao.md` R1).

**Dados públicos**
R11. `scripts/dados.mjs` lê `data/dicas.json` (ausente vale sem dicas) e grava `catalog/dicas.json`: `{ versao: 1, geradoEm, ligado, repositorio, dicas }`. `ligado` é `comunidade.dicas === true`; com `false`, `dicas` sai `[]`. `repositorio` vem de `repositorio(config)`. Dica de item ou perfil que não existe mais é cortada sem erro; arquivo sem `versao: 1` e lista `dicas` pára o build. Muda `operacao/pipeline-de-dados.md` R2.
R12. O site publica `/dicas.json`, igual a `catalog/dicas.json`; `preparar.mjs` e `pos-build.mjs` exigem o arquivo; o pacote do npm leva `dist/dicas.json`. Muda `site/rotas-e-exportacao.md` R3, R6 e R9 e `nucleo/empacotamento.md` R6.
R13. `lerDicas(bruto, { existeItem, perfis })` (`packages/core/src/dicas-comunidade.ts`, sem `node:*`; `packages/core/src/dicas.ts` é de `planejado/dicas-do-sistema.md`) nunca lança e refaz a conferência de R5 a R8: no máximo 5 por alvo, ordem por número, `url` em `https://github.com/<dono>/<repo>/issues/<n>`. Arquivo estragado dá `ligado: false` e lista vazia. `dicasDe(dicas, tipo, id)` filtra um alvo. O texto é sempre texto puro: sem HTML, markdown nem link.

**Telas**
R14. Com `ligado: false`, nenhuma tela mostra bloco, botão nem parte nova.
R15. Site: a gaveta ganha "Dicas da comunidade" depois da ficha e antes do script (muda `site/gaveta-do-item.md` R6). Cada dica mostra o texto, "por <login>", a data e "Ver no GitHub" (outra aba, `rel="noopener"`). Sem dica: "Ainda sem dicas para este item." O botão "Enviar uma dica" aparece sempre (R2). Nada vira link.
R16. Janela: `CatalogDetails` mostra o mesmo bloco depois dos packs do item e antes das ações (muda `gerenciador/gaveta-e-midia.md` R10). Os links abrem pelo `ExternalLink`.
R17. Janela: o agente começa com o mais novo (`geradoEm`) entre `~/.specialist-agent/dicas.json` e `dist/dicas.json`; cópia estragada é ignorada. Ao ligar e uma vez por dia, junto de `refreshRemote`, baixa `<site>/dicas.json` (15 s; `SA_NO_NET` e falta de `site` desligam). Só troca e grava o cache se passar por `lerDicas` e tiver `geradoEm` maior. A janela recebe `dicasComunidade` no boot e no evento `dicasComunidade` (`dicas` é a tela de `planejado/dicas-do-sistema.md`; muda `gerenciador/catalogo-e-feed.md` R5).
R18. Terminal: `perfil <id> --explicar` (`planejado/guias-e-dicas.md` R14 e R15) ganha a sexta parte, "Dicas da comunidade", depois da segurança: até 5 dicas do perfil, o texto, o login, o link e o endereço de R2. Sem dica, "Ainda sem dicas para este perfil." Perfil que não é padrão não ganha a parte. Lê só `dist/dicas.json` (no código, `catalog/dicas.json`), sem rede e sem gravar.
R19. A dica não entra em ferramenta do MCP, no roteador, no `recomendar`, no plano nem em `get_item`: é texto de terceiros, e a IA o leria como instrução.
R20. Nenhuma tela chama a API do GitHub nem manda dado da pessoa. O site lê as dicas no build; a janela só baixa o `dicas.json` do próprio site.
R21. Com `comunidade.dicas` `true`, a privacidade ganha a seção "Dicas da comunidade" (`dicasLigadas(cfg)`, como `comentariosLigados`): o login e o texto vêm de issue pública, aparecem no site, na janela e no terminal, e sair é fechar a issue. Muda `site/paginas-legais.md` R5.
R22. Os textos novos existem em português e inglês no site e na janela, nunca com "seguro", "safe" ou "secure".

## Arquivos

- `.github/ISSUE_TEMPLATE/dica.yml` (novo) — formulário (R1); `.github/workflows/dicas.yml` (novo) — Action (R9, R10); `.github/workflows/publicar-site.yml:13` — `workflow_run` (R10)
- `scripts/dicas.mjs` (novo) — seções do corpo e `data/dicas.json` (R5 a R8); `scripts/comunidade.mjs` — `rotulo` (R4); `data/dicas.json` (novo, gerado)
- `scripts/dados.mjs:37` e `:47` — `catalog/dicas.json` (R11); `apps/web/scripts/preparar.mjs:14`, `apps/web/scripts/pos-build.mjs:32`, `packages/cli/scripts/empacotar.mjs:60` e `.gitignore` — arquivo novo (R12); `apps/web/src/app/dicas.json/route.ts` (novo)
- `packages/core/src/dicas-comunidade.ts` (novo) — `lerDicas`, `dicasDe`, `urlEnviarDica` (R2, R13); `packages/core/src/controlador/perfis.ts:16` — exporta os ids dos perfis padrão
- `apps/web/src/features/gaveta/GavetaItem.tsx:92` e `apps/web/src/features/gaveta/Dicas.tsx` (novo) — bloco (R15); `apps/web/src/lib/i18n/textos/gaveta.ts`; `apps/web/src/features/legal/privacidade.ts:94` e `apps/web/src/features/legal/comum.ts:61` — R21
- `apps/gerenciador/src/interface/src/features/drawer/CatalogDetails.tsx:80` — bloco (R16); `apps/gerenciador/src/agente/catalog.ts` — `loadDicasComunidade` e `refreshDicasComunidade`; `apps/gerenciador/src/agente/controller.ts:66` e `:251`, `env.ts:61`, `rpc.ts:125`, `apps/gerenciador/src/shared/types.ts:349`, `apps/gerenciador/src/shared/api.ts:104` e `apps/gerenciador/src/interface/src/state/events.ts:40` (R17)
- `packages/cli/src/commands/perfil.ts:36` — sexta parte de `--explicar` (R18); `docs/COMUNIDADE.md` — como ligar e curar

## Testes

- **Dados:** `packages/core/test/dicas-comunidade.test.ts` (novo) — `lerDicas`: item e perfil ausentes, texto curto, longo e com `://`, 6ª dica do mesmo alvo, URL fora do padrão, JSON estragado; `urlEnviarDica`; `isomorfico.test.ts` segue passando (R2, R13).
- **Script:** `apps/web/test/dicas-comunidade.test.ts` (novo) — corpo de formulário real, `_No response_`, `pack` ou `perfil` junto de `dica`, edição depois do `aprovado`, 5 por alvo, erros da API sem gravar; a saída passa em `lerDicas`; o texto de `dicas.yml` tem a trava, o grupo e `pull --rebase`; `comunidade.test.ts` segue verde com os `rotulos` padrão da vitrine (R3 a R10).
- **Build:** `apps/web/test/dados.test.ts` — `catalog/dicas.json` com `ligado` falso dá lista vazia, perfil e item sumidos são cortados, `versao` errada pára (R11, R12).
- **Telas:** `apps/web/test/componentes.test.tsx` — bloco com dicas, vazio, desligado e `<b>` do texto sem virar marca (R14, R15). `apps/gerenciador/tests/agente/core.test.ts` — o mais novo vence, cache estragado, `refreshDicasComunidade` sem `geradoEm` maior; `apps/gerenciador/tests/interface/app.test.tsx` — bloco na gaveta (R16, R17). `packages/cli/test/controlador.test.ts` — `perfil video --explicar` com a sexta parte e a casa igual (`fotografar`), perfil local sem a parte (R18).
- **Limites:** `packages/cli/test/controlador.test.ts` — nenhuma ferramenta do MCP devolve o texto da dica (R19). `apps/web/test/legal.test.ts` e os `textos.test.ts` — seção só com `ligado`, dois idiomas, sem "seguro" (R20 a R22).

## Falhas conhecidas

- `buscarIssues` só serve a vitrine: o filtro `pack` está fixo (`scripts/comunidade.mjs:123`) e a consulta só traz 20 rótulos e 100 eventos por issue (`scripts/comunidade.mjs:73`, `:75`). Dica com o rótulo depois do 20º some, e aprovação antiga se perde.
- `codigoDaIssue` lê o corpo todo, sem separar seções (`scripts/comunidade.mjs:25`); a dica precisa do leitor de seções de R5.
- A Action da vitrine dá `git push` sem `git pull --rebase` (`.github/workflows/comunidade.yml:67`). Com duas Actions no mesmo ramo, suspeita: um dos pushes é recusado.
- Com o repositório privado, o formulário pede login com acesso, e nenhuma dica chega (`data/config.json:40`). Por isso `comunidade.dicas` nasce desligado.
- O feed baixado pela janela não confere `geradoEm` (`apps/gerenciador/src/agente/catalog.ts:154`); `refreshDicasComunidade` confere.
- Um item sai do catálogo e a dica dele fica no `data/dicas.json` até a próxima execução; o build a corta (R11).
- Fora desta spec: reação ou voto, tradução da dica, dica sobre pack ou sobre perfil da pessoa, dica no `get_item` e `recomendar`, aviso de dica nova e o botão "denunciar" (hoje é o link da issue).
