# Aviso de custo de cache

> Estado: planejado · Área: gerenciador

## O que faz

Trocar de perfil ou ligar e desligar um item muda o começo do prompt de uma sessão do Claude Code que está aberta. O cache de prompt dessa sessão deixa de valer e a conversa inteira é lida de novo, uma vez. Antes de a pessoa confirmar, a janela diz quantas sessões estão nessa situação e até quantos tokens serão reprocessados, ao lado da economia da troca. O terminal e o conector MCP dão o mesmo aviso. Só avisa: nunca bloqueia, nunca muda nada. Os modais vêm de `planejado/tela-de-perfis.md`.

## Regras

**Achar as sessões**
R1. `sessoesAbertas({ claudeDir, agora })` lê só `<claudeDir>/projects/<pasta>/*.jsonl`, um nível. Subpasta (subagentes) não entra. Arquivo sem alteração na última hora nem é aberto. Só a IA `claude`: Cursor e Codex devolvem lista vazia.
R2. De cada arquivo vale a última linha `type: "assistant"`, sem `isSidechain: true`, com `message.usage`, nos últimos 256 KiB (a primeira linha cortada é jogada fora). Sem essa linha, o arquivo é ignorado.
R3. A sessão está quente quando `agora` menos o `timestamp` da linha é de até 300 s, ou de até 3600 s se `usage.cache_creation.ephemeral_1h_input_tokens` for maior que 0. Fora disso o cache já expirou e a sessão não entra. A conta não separa sessão aberta de sessão fechada há pouco: o cache vale nas duas.
R4. `tokens` da sessão é `input_tokens` + `cache_creation_input_tokens` + `cache_read_input_tokens` da linha, com valor que não é número contando 0. É o tamanho do último prompt enviado, lido do histórico: não é estimativa e não leva `~`.
R5. Cada sessão sai como `{ projeto, tokens, expira }`: `projeto` é o último trecho de `cwd` (ou `null`), `expira` é um instante ISO. A lista vem do maior `tokens` para o menor, com até 5 sessões; `total` soma todas as quentes. Nenhum caminho completo, texto de mensagem ou id de sessão sai. Nada é gravado.

**Quando avisa**
R6. `avisoDeCache(itens, sessoes)` devolve `{ sessoes, tokens, maior }` (quantas, o `total` e o maior `tokens`) ou `null`. É `null` quando não há sessão quente, quando a mudança é em outra IA que não `claude`, ou quando todos os itens são `mcp`, `plugin` ou `agente`: esses só valem em sessão nova (`reiniciar`, `packages/core/src/node/controlador/controlador.ts:268`) e a sessão aberta segue como está. Com `--ia todas`, só os itens do `claude` contam.
R7. Na janela o `kind` `mcp` ou `plugin` do item vale como R6. Outro `kind` (`skill`) dá aviso.

**Onde aparece**
R8. A chamada `sessoes()` da janela não pede a chave: responde `{ sessoes, total }` de R5, só lê, e não cria pedido pendente. Muda `gerenciador/confirmacao-na-janela.md` R7.
R9. O modal de aplicar perfil e o de voltar ao estado de antes (`planejado/tela-de-perfis.md` R15 e R17) chamam `sessoes()` ao abrir e, com aviso (R6), mostram: "N sessão(ões) aberta(s): a troca reprocessa até X tokens uma vez, sem o cache". Com `economia` maior que 0, a linha seguinte diz "e poupa ~Y tokens em cada mensagem". "Confirmar" não espera a chamada, e a falha dela some sem erro.
R10. O modal de ligar ou desligar em lote (`gerenciador/confirmacao-na-janela.md` R12) mostra o mesmo texto, com os itens do lote em R6.
R11. Ligar ou desligar um item e "Desativar todos" (sem modal, R13 de lá) seguem direto para a fila. A janela chama `sessoes()` ao mesmo tempo e, com aviso, mostra o texto de R9 num aviso passageiro, além do "Na fila". Muda `confirmacao-na-janela.md` R13.
R12. Terminal: `perfil <nome>` e `perfil --restaurar`, com o plano impresso e antes do `[s/N]`, trazem a linha "Sessão aberta: N, até X tokens reprocessados" quando R6 dá aviso. `--simular` traz a linha também. Muda `nucleo/controlador-perfis.md` R16.
R13. MCP: `ativar_perfil` e `restaurar_contexto` trazem `cache` na resposta, o objeto de R6 ou `null`. A resposta não se bloqueia por ele. Muda `planejado/conselheiro.md` R13 e `planejado/tela-de-perfis.md` R23.
R14. Os textos saem em português e em inglês. O modo demonstração devolve uma sessão de exemplo em `sessoes()`, para os modais mostrarem o aviso.

## Arquivos

- `packages/core/src/node/controlador/sessoes.ts` (novo) — `sessoesAbertas` e `avisoDeCache` (R1 a R7)
- `apps/gerenciador/src/agente/rpc.ts:110` — chamada `sessoes` ao lado das que não pedem a chave, com `claudeDir` de `apps/gerenciador/src/agente/env.ts:53` (R8)
- `apps/gerenciador/src/shared/api.ts:25` — `SaCalls` com `sessoes` (R8)
- `apps/gerenciador/src/interface/src/state/actions.ts:131` — `toggle`; `:138` — `disableIdle` (R11)
- `apps/gerenciador/src/interface/src/features/perfis/` (novo, de `tela-de-perfis`) — o texto nos modais de perfil (R9); o modal de lote (R10)
- `apps/gerenciador/src/interface/src/api/demo/index.ts:129` — `sessoes` de exemplo; `i18n/pt/base.ts` e `i18n/en/base.ts` — textos (R14)
- `packages/cli/src/commands/perfil.ts:63` — a linha no plano (R12); `packages/cli/src/mcp/controlador.ts:48` — `cache` (R13)

## Testes

- **Sessões e aviso (R1 a R7):** `packages/core/test/sessoes.test.ts` (novo) — casa falsa (`packages/core/test/casa-falsa.ts`) com históricos: sessão com 4 minutos e com 6 minutos (a segunda fora); sessão de 1 hora com `ephemeral_1h_input_tokens` e sem; sidechain e subpasta ignoradas; arquivo de 1 MB com o `usage` no fim; sem `usage` ignorado; soma de `tokens`; 6 sessões dão 5 na lista e `total` das 6; `cwd` sai só como último trecho; `fotografar` igual antes e depois; `avisoDeCache` dá `null` com só `mcp`, `plugin` e `agente`, com IA `cursor` e sem sessão, e dá aviso com uma `skill`.
- **Janela (R8 a R11, R14):** `apps/gerenciador/tests/agente/confirmacao.test.ts` (muda) — `sessoes` sem a chave responde 200 e não cria pedido. `apps/gerenciador/tests/interface/perfis.test.tsx` (novo, de `tela-de-perfis`) e `apps/gerenciador/tests/interface/janela.test.tsx` (muda) — modal de perfil com o texto e a economia; `Confirmar` livre com `sessoes()` falhando; lote com o aviso; ligar um `mcp` sem aviso e uma `skill` com aviso, além do "Na fila".
- **Terminal e MCP (R12, R13):** `packages/cli/test/perfil-janela.test.ts` (novo, de `tela-de-perfis`) — a linha antes do `[s/N]` e em `--simular`. `packages/cli/test/controlador.test.ts` (muda) — `cache` em `ativar_perfil` e `restaurar_contexto`, e `null` sem sessão.

## Falhas conhecidas

- Hoje nada avisa: `apps/gerenciador/src/interface/src/state/actions.ts:131` liga e desliga sem texto, e `packages/cli/src/commands/perfil.ts:63` aplica sem mostrar o efeito na sessão.
- O aviso do ligar e desligar solto chega junto com a tarefa, não antes dela. Pedir confirmação ali muda a escolha de `gerenciador/confirmacao-na-janela.md` R13 e não está nesta spec; a pessoa ainda pode cancelar pela Fila.
- suspeita: o formato do histórico (`message.usage`, `cache_creation.ephemeral_1h_input_tokens`) é do Claude Code e pode mudar sem aviso. Linha que não bate com o esperado é ignorada (R2), e o aviso some em vez de errar.
- suspeita: `agora` menos o `timestamp` não vê um cache renovado por outra janela do mesmo computador depois da última linha gravada. O aviso fica no limite, nunca acima do tamanho do prompt.
- O uso lê o histórico inteiro em outra conta (`apps/gerenciador/src/agente/usage.ts:68` desce até 4 níveis). Esta spec lê só o primeiro nível e não reaproveita aquela função.
- Fora desta spec: Cursor e Codex (sem histórico com contagem de cache; `planejado/gerenciador-em-todas-as-ias.md`); avisar em instalar, atualizar e remover; ajuste para silenciar o aviso; mudança de `CLAUDE.md` e de `perfis.json` fora do controlador.
