# Setups de referência

> Estado: planejado · Área: núcleo, gerenciador e site

## O que faz

Mostra como pessoas e equipes conhecidas configuram a IA para web, vídeo, dados e outros usos. Cada setup é um pack do catálogo, montado pela curadoria a partir de uma fonte pública: traz o autor, o link, a data em que a fonte foi conferida e um resumo escrito pela curadoria. Instala como qualquer pack, com o plano e a confirmação de sempre. Nada é copiado da fonte, e nada é coletado de quem lê. É a spec dona do que `planejado/guias-e-dicas.md` deixou de fora.

## Regras

**Formato**
R1. Pack ganha três campos opcionais: `fonte` (`autor`, `url`, `titulo` opcional, `verificado`; outra chave é erro), `resumo` (com `en.resumo`) e `fora` (lista de nomes). Pack com `fonte` é um "setup de referência". Muda `nucleo/catalogo-formato.md` R9.
R2. O build confere `fonte`: `autor` de 1 a 120 letras e `titulo` de até 200, sem caractere de controle; `url` com `https://`, até 300 caracteres, sem espaço, sem usuário nem senha e com host que tem ponto e não é número de IP nem `localhost`; `verificado` é uma data real `AAAA-MM-DD`, que não vem depois do dia do build. Muda `operacao/validacao-do-catalogo.md` R13.
R3. Pack com `fonte` tem `resumo` de 40 a 600 letras, `en.resumo` igual, de 2 a 15 `mods` e `tema: "referencia"`; sem `fonte`, `resumo`, `fora` e o tema `referencia` são erro. `fonte` junto de `house` é erro. `fora` tem de 1 a 8 nomes de 2 a 60 letras, sem controle: o que a fonte usa e o catálogo não tem. O tema `referencia` existe em `temas` e em `en.temas`, no fim da lista.
R4. O build usa o relógio do `gerarDados` (`agora`); `validarCatalogo` aceita `hoje` e, sem ele, usa a data de hoje. Fonte conferida há mais de 180 dias é "velha": o build não falha e `node scripts/validar.mjs` lista os ids e as datas depois de "Catálogo ok", saindo com 0.
R5. O núcleo recusa o catálogo cujo pack tem `fonte` que não é objeto ou com `fonte.url` fora de `https:` (`nucleo/catalogo-formato.md` R14 e R15). Um catálogo baixado ou privado não leva link de outro esquema à tela.

**Ler no núcleo**
R6. `referenciaDoPack(pack, lang, hoje)` (`packages/core/src/referencia.ts`, novo, sem `node:*`) devolve `{ autor, url, titulo, verificado, resumo, fora, velha }` ou `null` quando o pack não tem `fonte` com `autor`, `url` `https:` e `verificado` no formato. `resumo` vem de `en.resumo` com `lang` `en` e cai no português se faltar. Todo texto sai com caractere de controle trocado por espaço. `velha` é verdadeiro depois de 180 dias. Não usa rede.
R7. A busca de packs ganha o `autor` com peso de nome (3) e `resumo` e `en.resumo` com peso de texto (1) (`nucleo/filtros-e-busca.md`; `site/packs.md` R17). Pack sem `fonte` busca como hoje.

**Mostrar**
R8. Sem nenhum pack com `fonte`, nada novo aparece: sem chip, sem grupo e sem texto (o tema só tem chip quando tem pack, `apps/web/src/lib/catalogo/index.ts:41`). Com eles, o tema `referencia` é um tema comum de `site/packs.md` R1 e R7 e de `gerenciador/tela-packs.md` R2. Não há filtro novo.
R9. O cartão do pack, no site e no gerenciador, mostra para setup de referência: a tag "Setup de referência" (pt e en); o `resumo`; "Fonte: <autor>, <titulo ou host>" como link; "Conferido em <data>"; "Fora do catálogo: <fora>" quando há; e o texto fixo "Montado pela curadoria a partir de uma fonte pública. Não é um pack do autor nem foi aprovado por ele." Com `velha`, soma "Conferido há mais de 6 meses: o setup pode ter mudado." Muda `site/packs.md` R8 e R21 e `gerenciador/tela-packs.md` R3.
R10. O link da fonte abre em outra aba com `rel="noopener noreferrer"`, só depois do clique. Nada da fonte é buscado ou pré-carregado: sem imagem, favicon, iframe nem pedido de rede, e nenhum pedido ao agente local. Vídeo do próprio autor entra em `videos` (só YouTube ou Instagram, `nucleo/midia.md` R1, R7 e R13); a `fonte` nunca vira player.
R11. Os textos novos existem em português e inglês no site e no gerenciador. Não trazem "seguro", "safe", "secure", "oficial", "official" nem "aprovado pelo autor" (`AGENTS.md`).

**Instalar**
R12. Instalar um setup de referência é instalar o pack: `combo:<id>`, `pack:<id>`, o plano, o selo de cada item, o aviso de uso avançado e a confirmação são os de sempre (`nucleo/plano-de-instalacao.md`, `gerenciador/plano-e-uso-avancado.md`). `fonte`, `resumo` e `fora` nunca entram em comando, plano ou código de setup: o código `SA-` leva só ids. Item em `risco` sai do pack como em `nucleo/catalogo-formato.md` R19.

**Terminal e conector**
R13. `combos` marca o setup de referência com "referência" e o autor na lista. `combos --referencia` lista só eles; a opção só vale em `combos` (`packages/cli/src/args.ts:70`). `combos <id>` imprime depois do objetivo: resumo, fonte (autor, título, link), "Conferido em", "Fora do catálogo" e o texto fixo de R9, com o aviso de fonte velha em amarelo. Sem catálogo com setup, `--referencia` diz "Nenhum setup de referência." e sai com 0. Muda `nucleo/cli-comandos.md`.
R14. `list_packs` (MCP) devolve `reference` em cada pack: `null` ou `{ author, url, title, checkedAt, summary, outsideCatalog, stale }` no idioma do cliente, vindo de `referenciaDoPack`, e aceita `theme: "referencia"`. A descrição da ferramenta cita o tema. `install_plan` e `open_in_app` não mudam. Muda a tabela de `nucleo/conector-mcp.md`.

## Arquivos

- `packages/core/src/referencia.ts` (novo) — `TEMA_REFERENCIA`, `DIAS_FONTE_VELHA`, `referenciaDoPack` (R6)
- `packages/core/src/catalog.ts:89-97` — `fonte` no `validateCatalog` (R5); `packages/core/src/filtros.ts:365-387` — busca do pack (R7)
- `packages/core/src/types.ts:95`, `apps/web/src/lib/catalogo/tipos.ts:135`, `apps/gerenciador/src/shared/catalog.ts:64` — campos novos do `Pack`
- `scripts/validar.mjs:185-195` — pack com `fonte` (R1 a R3), `hoje` e a lista de fontes velhas (R4); `scripts/dados.mjs:38` — passa `agora`
- `data/catalogo.json:72` e `:142` — `temas.referencia` e `en.temas.referencia` (R3)
- `apps/web/src/features/packs/CartaoPack.tsx:61-69` — tag e bloco de fonte (R9, R10); `apps/web/src/lib/i18n/textos/packs.ts` — textos
- `apps/gerenciador/src/interface/src/features/packs/PacksScreen.tsx:24-64` — o mesmo no cartão; `apps/gerenciador/src/interface/src/i18n/pt/base.ts` e `en/base.ts` — textos
- `packages/cli/src/commands/combos.ts:11`, `:27` e `packages/cli/src/args.ts:70` — lista, detalhe e `--referencia` (R13)
- `packages/cli/src/mcp/tools.ts:86-90`, `:228` — `reference` e a descrição (R14)
- `docs/CURADORIA.md:71` — seção "Setup de referência": fonte pública sem login, resumo com palavras da curadoria, sem copiar texto nem arquivo, conferir de novo a cada 180 dias, pedido de retirada atendido no mesmo dia, sem nome de pessoa que não tenha fonte pública

## Testes

- **Formato:** `apps/web/test/dados.test.ts` — `fonte` com `url` `http://`, com usuário, com IP, sem ponto, com chave a mais, data falsa, data futura (com `hoje` fixo), `resumo` curto, sem `en.resumo`, pack com `house`, `fora` com 9 nomes, `resumo` sem `fonte`, tema `referencia` sem `fonte`: cada um dá erro; um pack certo passa; fonte de 181 dias entra na lista de velhas e não derruba o build (R1 a R4). `packages/core/test/core.test.ts` — `fonte.url` `javascript:` ou `http:` recusa o catálogo (R5).
- **Núcleo:** `packages/core/test/referencia.test.ts` (novo) — pack sem `fonte` dá `null`; idioma e queda para o português; controle (`\u001b[31m`) vira espaço; `velha` no dia 180 e no 181; `isomorfico.test.ts` segue passando (R6). `packages/core/test/filtros.test.ts` — achar o pack pelo autor e pelo resumo; pack comum igual (R7).
- **Telas:** `apps/web/test/componentes.test.tsx` — cartão com todos os blocos, `target` e `rel` do link, sem `<img>`, `<iframe>` nem `fetch`, aviso de fonte velha, pack comum sem nada novo; sem setup no catálogo não há chip nem grupo (R8 a R10). `apps/gerenciador/tests/interface/referencia.test.tsx` (novo) — o mesmo no cartão, e nenhum clique chama o agente (R8 a R10). `apps/web/test/textos.test.ts` e `apps/gerenciador/tests/agente/textos.test.ts` — chaves nos dois idiomas e sem as palavras de R11.
- **Instalar:** `packages/cli/test/cli.test.ts` — o plano de `combo:<id>` do setup é o dos `mods`; `resumo` com `; rm -rf` só é impresso; o `SA-` não traz `fonte` (R12).
- **Terminal e conector:** `packages/cli/test/cli.test.ts` — `combos`, `combos --referencia`, `combos <id>` com catálogo falso, `--referencia` em outro comando é erro de uso, texto sem controle. Teste do `list_packs` com `reference` e `theme: "referencia"` (R13, R14).

## Falhas conhecidas

- Nenhum pack tem `fonte`, `resumo` ou `fora` hoje (`data/catalogo.json:7558`): a feature nasce invisível (R8). A primeira leva é trabalho de curadoria, com cada fonte conferida e datada; esta spec não lista pessoas.
- `validarCatalogo` não recebe a data (`scripts/validar.mjs:149`) e `gerarDados` não passa `agora` a ela (`scripts/dados.mjs:38`): sem R4, a conferência de data dependeria do relógio da máquina.
- O tema escolhido não vai para a URL (`site/packs.md`, "Falhas conhecidas"): o link para a lista de setups não abre o tema. `?pack=<id>` abre um setup (`site/packs.md` R15).
- A descrição de `list_packs` fixa os 7 temas atuais (`packages/cli/src/mcp/tools.ts:88`).
- Sem cor própria para `referencia` em `COR_TEMA` (`apps/web/src/lib/catalogo/index.ts:28-36`): usa o cinza padrão de `corTema`.
- O catálogo não pode provar que o `resumo` não copia a fonte: só a curadoria confere, pelo guia de `docs/CURADORIA.md`.
- Fora desta spec: checar se o link da fonte ainda responde (pede rede no build ou na Action de estatísticas); sem spec dona ainda.
- Fora desta spec: aplicar um setup de referência como perfil do controlador (ligar o que combina e guardar o resto, `nucleo/controlador-perfis.md`); sem spec dona ainda.
- Fora desta spec: setup de referência enviado pela comunidade. A vitrine só recebe ids do catálogo (`operacao/vitrine-da-comunidade.md` R3) e o pack dela não tem `fonte`.
- Fora desta spec: a IA citar o setup na conversa pelo `recomendar` (`planejado/conselheiro.md`).
