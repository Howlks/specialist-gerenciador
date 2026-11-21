# Perfil que liga só parte das ferramentas de um conector

> Estado: planejado · Área: núcleo

## O que faz

Hoje um perfil liga o conector MCP inteiro ou o guarda inteiro. Com esta spec, o perfil diz quais ferramentas de um conector ficam ligadas (`playwright`: só `browser_navigate` e `browser_click`), e o resto do conector sai do contexto da IA. Vale no Claude Code e no Codex; no Cursor o conector segue inteiro e o resultado avisa. `contexto` mostra o custo de cada ferramenta e o ganho do filtro. No Claude Code com a busca de ferramentas ligada, cada ferramenta pesa só o nome (`packages/core/src/controlador/tokens.ts:31`): o ganho em tokens é pequeno lá e grande no Codex e com a busca desligada.

## Regras

**Perfil**
R1. `perfis.json` e `Perfil` ganham `ferramentas`: nome do conector para a lista de ferramentas que ficam ligadas, com o nome que o conector anuncia, sem `mcp__`. A pessoa escreve a lista à mão, vendo os nomes em `contexto --ferramentas` (R15). Valor que não é lista de textos, ou lista vazia, é ignorado, como se faltasse. Os perfis padrão não trazem `ferramentas`; `perfil fixar` e `soltar` mantêm a chave (`nucleo/controlador-perfis.md` R19). Muda `nucleo/controlador-perfis.md` R2 e R4.
R2. Conector com chave em `ferramentas` conta como `incluir` do perfil: o id ou o nome, sem diferença de maiúsculas, e depois de `excluir`, que vence. Conector fora de `ferramentas` segue `nucleo/controlador-perfis.md` R5: inteiro ou guardado. Muda R5 de lá.

**Aplicar**
R3. Só se filtra conector gerenciável (`nucleo/controlador-biblioteca.md` R1), que não é fixo (`nucleo/controlador-perfis.md` R9) e foi medido (`nucleo/controlador-medicao-de-custo.md` R12). Os outros ficam inteiros e entram em `semFiltro` com o motivo: `fixo`, `não gerenciável` ou `não medido` (com `contexto --medir`).
R4. Com filtro, o perfil liga as ferramentas da lista que a medida tem e desliga as outras. Nome da lista que a medida não tem vai para `desconhecidas` e é ignorado. Se nenhum nome da lista está na medida, não filtra e o conector entra em `semFiltro` (`nenhuma ferramenta da lista existe`).
R5. Claude Code: cada ferramenta desligada vira a entrada `mcp__<conector>__<ferramenta>` em `permissions.deny` do `settings.json` da pasta da IA, a do usuário (vale em todo projeto, como o perfil; nunca o `settings.local.json` do projeto), sem repetir entrada que já existe. Na restauração saem só as entradas que o Specialist acrescentou; as da pessoa ficam.
R6. Codex: a tabela `[mcp_servers.<conector>]` ganha `enabled_tools = [...]` com as ferramentas ligadas, na ordem da medida; só a linha da chave muda. Se a chave já existe, a do perfil a substitui e a restauração volta o valor de antes (sem valor antes, tira a linha). Valor da chave em várias linhas não é mexido: o conector entra em `semFiltro` (`valor em várias linhas`).
R7. Cursor não tem filtro: o conector que o perfil quer fica inteiro (ligado ou devolvido) e entra em `semFiltro` (`esta IA não filtra ferramenta`). O resultado traz os tokens do conector inteiro (`tokensCheio`, com `~` se estimado), para a pessoa ver quanto sobra; o conector nunca é guardado por causa do filtro.
R8. Conector que o perfil quer filtrado e está na biblioteca é devolvido (`nucleo/controlador-perfis.md` R10) e filtrado em seguida.
R9. `perfis.<ia>` do manifesto ganha `filtros[]`: conector, arquivo e o que foi acrescentado (Claude Code: as entradas; Codex: o valor de antes ou `null`). A anotação entra antes de mexer no arquivo e sai se a mudança falha (`nucleo/controlador-biblioteca.md` R4). A gravação segue `planejado/correcoes-antes-de-abrir.md` R1 e R2. Muda `nucleo/controlador-biblioteca.md` R3.
R10. Perfil sobre perfil ativo tira os filtros que o novo não repete e grava os dele. `perfil --restaurar` tira todos os filtros da IA e deixa os arquivos de configuração como estavam antes do primeiro perfil. `biblioteca guardar` e `devolver` à mão não mexem nos filtros.
R11. `--simular` calcula o filtro e não grava arquivo nem `filtros`. `ativar_perfil` nunca grava (`planejado/correcoes-antes-de-abrir.md` R4): o resultado traz o filtro como simulação.
R12. `perfil` não mede nem roda conector. A lista de bloqueio do Claude Code vem da última medida: ferramenta que o conector ganhar depois entra até nova medida e novo `perfil`. No Codex a lista é de permitidas: ferramenta nova fica desligada. `perfil` nunca liga o conector para medir.

**Custo**
R13. O inventário lê os filtros, também os escritos à mão. Claude Code: `permissions.deny` do `settings.json` da IA, de `.claude/settings.json` e de `.claude/settings.local.json` do projeto, só com `mcp__<conector>__<ferramenta>` exato. Codex: `enabled_tools` (só as listadas) e `disabled_tools` (menos as listadas). Conector medido: `tokens` e `custo` somam só as ferramentas ligadas, pela conta de `nucleo/controlador-medicao-de-custo.md` R9 (cheio) ou R11 (só nomes); `tokensCheio` fica o do conector inteiro. Conector não medido não muda (R10 de lá). Muda R9 e R11 de lá e `nucleo/controlador-adaptadores.md` R3 e R13.
R14. O item MCP ganha `ferramentasLigadas` (nomes) e `custoPorFerramenta` (nome para tokens), uma entrada por ferramenta medida, pela mesma conta.
R15. `contexto --ferramentas <conector>` mostra, em cada IA presente onde ele existe, uma linha por ferramenta com tokens e `ligada` ou `desligada`, e `ligadas n de m`, o total ligado e o que o filtro poupa. Não medido: avisa com `contexto --medir`, sem tabela. Nome que não acha, ou ambíguo: erro `Não achei "<nome>"` e saída 1. A tabela geral mostra `n/m` ao lado do conector filtrado. A opção exige valor.
R16. O resultado do perfil (`perfil`, `--simular`, `ativar_perfil`) lista por conector cada ferramenta desligada com seus tokens, mais `desconhecidas` e `semFiltro`, e marca `reiniciar` (o filtro vale numa sessão nova). `economia` é os tokens dos guardados, mais os das ferramentas desligadas de conector já ligado, menos o custo já filtrado dos devolvidos. Muda `nucleo/controlador-perfis.md` R16.
R17. `ativar_perfil` devolve também `filtradas` (`conector`, `ligadas`, `total`) e `semFiltro` (`conector`, `motivo`, e `tokens` quando o conector foi medido); o modo compacto os tira quando vazios. Muda a tabela de `nucleo/conector-mcp.md` e R14 de `nucleo/controlador-roteador-e-sugestao.md`.

## Arquivos

- `packages/core/src/controlador/tipos.ts:122` — `Perfil.ferramentas`; `:106` — `EstadoPerfil.filtros`; `:34` — `ferramentasLigadas` e `custoPorFerramenta` (R1, R9, R14)
- `packages/core/src/controlador/perfis.ts:100` — `mesclarPerfis`; `:137` — `combina` (R1, R2)
- `packages/core/src/node/controlador/controlador.ts:202` — `planoPerfil` calcula o filtro (R3, R4, R7); `:227` — `executar` e `:267` — `economia` (R8, R16); `:273` — `aplicarPerfil` e `:284` — `restaurar` (R10)
- `packages/core/src/node/controlador/biblioteca.ts:304` — `filtrar` e `desfiltrar` novos, ao lado de `definirPerfil` (R5, R6, R9)
- `packages/core/src/node/controlador/adaptador.ts:199` — `itemMcp` soma só as ligadas (R13, R14); `packages/core/src/node/controlador/claude.ts:100` e `:128` — lê `permissions.deny`; `packages/core/src/node/controlador/codex.ts:44` — lê `enabled_tools` e `disabled_tools`
- `packages/core/src/controlador/toml.ts:161` — `definirChave` com lista (R6); `packages/core/src/controlador/tokens.ts:26` — `custoFerramenta`, que a conta por ferramenta reaproveita (R13)
- `packages/cli/src/commands/contexto.ts:30` e `packages/cli/src/args.ts:62` — `--ferramentas` (R15); `packages/cli/src/commands/biblioteca.ts:16` — `mostrarMudanca` (R16); `packages/cli/src/mcp/controlador.ts:48` — `ativar_perfil` (R17)

## Testes

- **Perfil:** `packages/core/test/controlador-puro.test.ts` — `mesclarPerfis` e `combina` com `ferramentas` válido, inválido e vazio; `excluir` vence (R1, R2).
- **Aplicar:** `packages/core/test/controlador-biblioteca.test.ts` — casa falsa com `playwright` medido (3 ferramentas) e `blender` no Codex: Claude Code ganha o `deny`, Codex ganha o `enabled_tools`, Cursor, fixo e não medido dão `semFiltro`; nome desconhecido; conector que vem da biblioteca; perfil sobre perfil; `--restaurar` e `--simular` deixam a casa igual (`fotografar`); `deny` da pessoa fica; `enabled_tools` em várias linhas não é mexido (R3 a R12).
- **Custo:** `packages/core/test/controlador-adaptadores.test.ts` — `deny` e `enabled_tools` escritos à mão mudam `tokens`, `custo` e `custoPorFerramenta` e deixam `tokensCheio`; com `ENABLE_TOOL_SEARCH=false` a conta é cheia; conector não medido não muda (R13, R14).
- **Terminal e MCP:** `packages/cli/test/controlador.test.ts` — `contexto --ferramentas playwright` (tabela, não medido, nome ambíguo sai com 1); `perfil --simular` com tokens por ferramenta; `ativar_perfil` devolve `filtradas` e `semFiltro` (R15 a R17).

## Falhas conhecidas

- Suspeita: ainda não está conferido na documentação das IAs que `permissions.deny` do Claude Code e `enabled_tools` do Codex tiram o esquema da ferramenta do contexto (e não só bloqueiam a chamada), nem que o Cursor não tem arquivo que filtre. Quem construir confere cada um, na documentação e à mão, e põe o resultado no PR. A IA em que o mecanismo não tirar do contexto sai de R5 ou R6 e passa a R7.
- Nada filtra ferramenta hoje: `Alavanca` só tem quatro modos (`packages/core/src/controlador/tipos.ts:19-23`) e o perfil liga ou guarda o conector inteiro (`packages/core/src/node/controlador/controlador.ts:210-213`).
- `definirChave` troca só a linha da chave (`packages/core/src/controlador/toml.ts:168-170`): um `enabled_tools` em várias linhas ficaria com linhas soltas e o `config.toml` inválido.
- `executar` conta o custo cheio de quem volta (`packages/core/src/node/controlador/controlador.ts:267`), sem filtro.
- `--medir` só mede conector do usuário (`packages/core/src/node/controlador/controlador.ts:426`): plugin e projeto ficam fora (R3).
- Suspeita: o Claude Code troca por `_` os caracteres do nome do conector que não são letra, número ou `-`; a conta e o `deny` usariam o nome cru (`packages/core/src/node/controlador/adaptador.ts:203`, `packages/core/src/controlador/tokens.ts:32`).
- `ativar_perfil` grava sem confirmação (`packages/cli/src/mcp/controlador.ts:48-51`); `planejado/correcoes-antes-de-abrir.md` R4, que entra antes, corrige (R11).
- Fora desta spec: conector de plugin e de projeto não são filtrados, porque a medida só pega conector do usuário (R3; `nucleo/controlador-medicao-de-custo.md`).
- Fora desta spec: comando `perfil ferramentas`, que monta a lista por comando, no PR seguinte desta mesma área; a janela que edita a lista fica em `planejado/tela-de-perfis.md`; a IA que sugere a lista pela tarefa fica em `planejado/conselheiro.md`.
- Fora desta spec: gravar o filtro por projeto em vez do `settings.json` do usuário fica em `planejado/mais-ias-e-manifesto.md` ("Perfil no manifesto").
- Fora desta spec: `perfil exportar` levar `ferramentas`: o código `SA-` leva só ids do catálogo (`nucleo/codigos-de-setup.md` R1 e R5) e o `SAP-` de `planejado/perfis-compartilhados.md` R1 não tem o campo. Sem spec dona ainda; entrar pede `versao` 2 do `SAP-`.
