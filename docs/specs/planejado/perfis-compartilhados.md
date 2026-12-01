# Perfis compartilhados

> Estado: planejado · Área: núcleo

## O que faz

A pessoa exporta um perfil do controlador de contexto num código: os itens que ficam ligados, os que ficam guardados e uma nota de para que serve. Quem recebe vê a prévia (o que instala, o que liga e guarda, o custo de contexto e os selos de segurança) e só então confirma. É a primeira fatia: formato, exportar e importar no terminal, só no Claude Code. A sugestão por tarefa é de `planejado/conselheiro.md`. O que fica para outras specs está em "Falhas conhecidas", como "Fora desta spec". Constrói-se em quatro PRs, nesta ordem: (1) R1 a R7; (2) R24, R25, R8 a R11; (3) R12 a R19; (4) R20 a R23 e R26.

## Regras

**Código `SAP-` (o `SA-` não muda)**
R1. O perfil compartilhado é `{ versao: 1, id, nome, nota, palavras[], categorias[], ligados[], guardados[] }`. `ligados` e `guardados` são ids do catálogo: os que o perfil mantém ligados e os que ele instala e deixa na biblioteca. `nota` é a `descricao` do perfil (`nucleo/controlador-perfis.md` R2).
R2. `encodePerfil` gera `SAP-` mais o base64url (sem `=`) do JSON, com as chaves nessa ordem e sem espaço: o mesmo perfil dá o mesmo código. `decodePerfil` devolve o perfil ou `{ erro: 'forma' | 'versao' }`. As duas rodam no navegador e no Node, sem `Buffer`.
R3. `decodePerfil` dá `forma` quando: o texto passa de 12000 caracteres; o prefixo não é `SAP-` (em qualquer caixa); o base64 ou o JSON não lê; `id` foge de `^[a-z0-9][a-z0-9-]{0,31}$`; `nome` não tem de 1 a 40 letras ou `nota` de 1 a 280; passa de 60 `palavras` ou 20 `categorias`, ou uma delas não tem de 1 a 24 caracteres sem espaço; `ligados` e `guardados` somam menos de 1 ou mais de 100 ids, repetem id (dentro de uma lista ou entre as duas) ou têm id fora de `^[a-z0-9][a-z0-9._-]{0,63}$`. Caractere de controle em `nome` e `nota` vira espaço. Um campo ruim invalida o código inteiro.
R4. Os códigos `SA-`, `PLUG-` e `PAC-` seguem como estão (`nucleo/codigos-de-setup.md` R1 a R9). Um `SAP-` dá `isSetupCode` falso e `decodeCode` `[]`, e `lerLink` o recusa (`packages/core/src/link.ts:31`): nenhum leitor de hoje o lê como lista de itens. `decodePerfil` de `SA-`, `PLUG-`, `PAC-` ou de texto sem prefixo dá `forma`.
R5. `versao` tem de ser inteiro. Maior que 1 dá `versao`, sem ler o resto. Com `versao` 1, campo que o leitor não conhece é ignorado e não volta ao exportar. Mudança que quebra o formato sobe a `versao`; o prefixo não muda.
R6. O build recusa id de item ou de pack que comece com `sap-`, em qualquer caixa, como já faz com `sa-`, `pac-` e `plug-` (`nucleo/codigos-de-setup.md` R7).
R7. `codigoDaIssue` só tira um código `SA-`, `PLUG-` ou `PAC-` que não vem colado a letra, número, `_` ou `-`: de `SAP-abc-SA-defg` não sai `SA-defg` (`operacao/vitrine-da-comunidade.md` R3).

**Exportar**
R8. `specialist-agent perfil exportar <id>` imprime o código do perfil (padrão ou da pessoa) no formato de `--formato` (R10). Não grava nada e não faz pedido de rede. Sem id é erro de uso; id desconhecido dá o erro de `nucleo/controlador-perfis.md` R17.
R9. `ligados` são os ids de `itensCatalogo` e de `incluir` que existem no catálogo carregado; `guardados`, os de `excluir` que existem nele; sem diferenciar maiúsculas, na ordem do perfil, sem repetir. Id nas duas listas fica só em `guardados`. O que não é id do catálogo (item local, nome solto) não vai, e o comando diz quantos ficaram de fora.
R10. `--formato` vale `sap` (o padrão, o código de R2) ou `sa`; outro valor é erro de uso. Com `sa`, imprime só o código `SA-` com os mesmos ids (`ligados`, depois `guardados`), para o site e a vitrine de hoje, e diz que esse não leva a nota nem o que fica ligado.
R11. Sai com 1, sem imprimir código, quando: não há catálogo carregado; o perfil não tem `descricao`; `ligados` e `guardados` somam 0 ou mais de 100.

**Receber e prévia**
R12. `specialist-agent perfil importar <código>` sai com 1 e não muda nada quando: `decodePerfil` dá `forma` (se o texto é um `SA-`, a mensagem manda usar `instalar`); dá `versao` (a mensagem pede para atualizar o Specialist Agent); algum id não está no catálogo carregado (lista os ids e sugere `--atualizar`, como `nucleo/cli-instalar.md` R25).
R13. O id do perfil recebido nunca cobre um que existe: se já é um perfil padrão, da pessoa ou palavra reservada (R25), ganha `-2`, `-3`... até ficar livre, cortado para caber em 32 caracteres.
R14. Só vale para o Claude Code. Sem `--ia`, é `claude` (o id do Claude Code no controlador, `nucleo/controlador-adaptadores.md`); outro valor é erro de uso.
R15. A prévia sai antes de qualquer pergunta. **Instala**: o plano de `instalar` (`printPlan`, com dependências) para os ids dos dois lados que nenhum item de `universo('claude')` tem em `catalogo`. Sem nenhum, diz que tudo já está instalado.
R16. **Liga e guarda**: lista os itens que ficam ligados e os que ficam guardados com o perfil gravado. Os já instalados vêm da simulação de `planoPerfil` com o perfil do código; os a instalar entram pela lista do código. A dependência de um item ligado também liga; a que só serve a item guardado também fica guardada.
R17. **Contexto**: mostra a `economia` em tokens da simulação (só o que a pessoa já tem) e o peso dos itens novos que ficam ligados: a soma dos tokens estimados que o build grava no item (`tok`, `planejado/conselheiro.md` R18), com `~` no número. Item sem estimativa conta 0 e a prévia diz quantos são.
R18. **Segurança**: cada item a instalar sai com o selo (`seg.revisado.nivel`, senão `seg.nivel`: `ok`, `atencao` ou `risco`; sem nenhum, `sem selo`) e a marca de uso avançado. Os avisos de uso avançado saem antes da pergunta, como em `instalar` (R8 de lá). Se algum item a instalar tem selo `risco`, o `importar` imprime a prévia, lista os ids em `risco`, diz que código de outra pessoa não instala item em `risco` e sai com 1, sem perguntar, também com `--simular`; nada é gravado nem instalado e nenhuma opção libera. Item `risco` que já está instalado não conta.
R19. A prévia só lê: catálogo, inventário e `perfis.json`. Não grava nem faz pedido de rede (só `--atualizar` baixa o catálogo). `--simular` imprime a prévia e sai com 0, sem perguntar, salvo o caso de `risco` (R18).

**Confirmar e aplicar**
R20. Depois da prévia, pergunta `[s/N]` (com o texto de uso avançado quando há). Não existe `--sim` em `perfil`: a pergunta sempre sai. Resposta diferente de sim sai com 0 e deixa o disco igual, `perfis.json` inclusive (`fotografar`).
R21. Com sim, nesta ordem: (1) grava o perfil em `perfis.json` (`itensCatalogo` com `ligados` e as dependências deles, `excluir` com `guardados` e as dependências só deles, `incluir` vazio, `nota` em `descricao`), mantendo as outras chaves e `versao: 1`; (2) roda o plano, se houver; (3) só com nenhum item `failed` ou `manual` e todos os ids no inventário relido, aplica o perfil (`aplicarPerfil`) e mostra o resultado como `perfil <id>`. Senão não aplica, diz o que falta e que `perfil <id>` aplica depois, e sai com 1.
R22. Nada do código vira comando ou caminho: o plano vem só dos itens do catálogo, por id. `nome`, `nota`, `palavras` e `categorias` são texto impresso e regra de `combina`.
R23. O perfil gravado vale como qualquer outro: `perfil <id>`, `perfil --restaurar` (`nucleo/controlador-perfis.md` R11) e `exportar`. Os itens instalados ficam depois do `--restaurar`.

**Perfil local**
R24. `incluir` e `excluir` casam também o id do catálogo do item (`item.catalogo`), sem diferenciar maiúsculas; `excluir` segue vencendo. Muda `nucleo/controlador-perfis.md` R5.
R25. `exportar` e `importar` são palavras reservadas, como `fixar` e `soltar` (`nucleo/controlador-perfis.md` R18). `perfil` passa a aceitar `--atualizar` (só `importar` usa) e `--formato` (só `exportar` usa); a opção fora da ação dela é erro de uso. Muda `nucleo/cli-comandos.md` R1.
R26. `perfil importar` e `perfil exportar` não falam com o agente local nem com a janela: a confirmação é a pergunta do terminal (R20).

## Arquivos

- `packages/core/src/codes.ts` — `encodePerfil`, `decodePerfil`, `PREFIXO_PERFIL` (novos), com os auxiliares base64 de `:9-19` (R1 a R5)
- `packages/core/src/controlador/compartilhar.ts` (novo) — perfil para envelope e volta, id livre, dependências, selo e peso; puro, roda no navegador (R9, R13, R16 a R18, R21)
- `packages/core/src/controlador/perfis.ts:128` e `:137` — `iguais` e `combina` com `item.catalogo` (R24)
- `packages/core/src/node/controlador/controlador.ts:205` — `planoPerfil` aceita um `Perfil` além do nome; `:284` — `aplicarPerfil` igual; `:468` — `gravarPerfil` (novo), ao lado de `mudarFixos` (R16, R21)
- `packages/cli/src/commands/perfil.ts:54` — ações `exportar` e `importar`; `packages/cli/src/args.ts:82` — `atualizar` e `formato` em `perfil` (R8, R10, R12, R25)
- `packages/cli/src/commands/perfil-compartilhar.ts` (novo) — prévia, pergunta e a ordem de R21; reaproveita `printPlan` e `printAdvanced` (`packages/cli/src/install/print.ts:36`, `:81`) e `executePlan`
- `packages/cli/src/controlador.ts:9` — `abrirControlador` recebe o catálogo de `--atualizar` (R12)
- `scripts/validar.mjs:23` — `sap` no prefixo reservado (R6); `scripts/comunidade.mjs:25` — `codigoDaIssue` (R7)

## Testes

- **Código:** `packages/core/test/core.test.ts` — ida e volta de `SAP-`; mesmo perfil, mesmo código; um caso por motivo de `forma` de R3; `versao` 2; campo novo ignorado; controle vira espaço; `isSetupCode`, `decodeCode` e `lerLink` (`packages/core/test/link.test.ts`) não leem `SAP-` (R1 a R5). `apps/web/test/dados.test.ts` — `sap-x` recusado, `sapo` aceito (R6). `apps/web/test/comunidade.test.ts` — `SAP-abc-SA-defg` não dá código (R7).
- **Exportar:** `packages/cli/test/perfil-compartilhado.test.ts` (novo) — casa falsa e catálogo falso: `ligados`, `guardados` e a contagem do que ficou de fora; `--formato sa` com os mesmos ids; `--formato` inválido é erro de uso; as três saídas 1 de R11; nada gravado e `fetch` trocado por um que falha (R8 a R11).
- **Prévia:** o mesmo arquivo — cada saída 1 e a mensagem de R12; id `video` vira `video-2`; `--ia cursor` é erro de uso; a prévia traz o plano, o liga e guarda, `economia`, o peso com `~` (e a contagem de itens sem estimativa) e o selo de cada item (com um `sem selo`); item a instalar em `risco` imprime a prévia, sai com 1 sem perguntar, com e sem `--simular`, e deixa a casa igual; `--simular` sem `risco` não pergunta, não chama `executePlan` e sai com 0 (`fotografar`) (R13 a R19).
- **Aplicar:** o mesmo arquivo, com `executePlan` falso como em `packages/cli/test/avancado.test.ts` — "não" deixa tudo igual; "sim" grava, roda só os ids do catálogo (nota com `; rm -rf` só é impressa) e aplica; item `failed` ou `manual` grava e não aplica, sai com 1; `--sim` dá "não serve para o comando perfil" (`packages/cli/src/args.ts:127`); `--restaurar` depois volta ao `antes`; nenhum pedido de rede nem ao agente local (`fetch` falso que falha) (R20 a R23, R26).
- **Perfil local:** `packages/core/test/controlador-puro.test.ts` — `excluir` e `incluir` pelo id do catálogo, `excluir` vence (R24); `perfil exportar` e `importar` como ação, não como id de perfil; `--formato` com `importar` e `--atualizar` com `exportar` são erro de uso (R25).

## Falhas conhecidas

- `iguais` só compara o id do controlador (`ia:tipo:nome`) e o nome (`packages/core/src/controlador/perfis.ts:128-131`): `excluir: ["<id do catálogo>"]` não casa, e `guardados` não funcionaria sem R24.
- `codigoDaIssue` usa `\b` (`scripts/comunidade.mjs:25`): `SAP-abc-SA-defg` dá `SA-defg`, porque `-` não é letra. Conferido com a expressão; um `SAP-` em base64url pode trazer `-SA-` no meio.
- `abrirControlador` só carrega o catálogo do programa ou do cache (`packages/cli/src/controlador.ts:11-19`); `--atualizar` não chega ao controlador.
- O catálogo não tem custo em tokens: só `ctx`, em 81 dos 144 itens (`data/catalogo.json`), que o site soma em `apps/web/src/features/setup/resolver.ts:30-39`. Fora desta spec: a estimativa de tokens no build é de `planejado/conselheiro.md` R18; sem ela, R17 soma 0 e diz quantos itens ficaram sem número.
- Os comandos de instalação do catálogo põem tudo no Claude Code (`packages/core/src/plan.ts:128`): por isso R14. Fora desta spec: aplicar e instalar o perfil no Cursor e no Codex (dona: `gerenciar-cursor-e-codex`).
- O site não lê `SAP-`: `idsDoCodigo` usa `decodeCode` (`apps/web/src/lib/codigos.ts:9`) e o campo de colar mostra `import.bad` (`apps/web/src/features/packs/ImportarCodigo.tsx:16-19`). Fora desta spec: ler `SAP-` no site, a vitrine por tarefa (formulário, `perfis` em `data/comunidade.json`, curadoria, tela) e o "funcionou?" por reações do GitHub na issue, lidas pela Action que já existe (dona: `vitrine-de-perfis`).
- Fora desta spec: receber o perfil e confirmar na janela, e a prévia pelo MCP; hoje só o terminal pergunta (R26). Sem spec dona ainda: `tela-de-perfis` a deixa de fora; quando existir, segue a confirmação de `planejado/tela-de-perfis.md` R19 a R22.
- Fora desta spec: `ferramentas` do perfil (`planejado/perfil-por-ferramenta.md` R1) não vai no `SAP-`: o formato de R1 não tem o campo, e `perfil importar` só grava ids. Sem spec dona ainda; entrar pede `versao` 2.
- Fora desta spec: item que não é do catálogo (`repo@commit`) no perfil; hoje R9 o deixa de fora. Dona: `analisar-item-de-fora`, depois de `planejado/seguranca-fase-2.md` R1 a R3.
- `perfis.json` não sincroniza entre computadores (`packages/sync/src/perfil.ts:57-67`). Os textos novos chamam o que o Drive guarda de "conta sincronizada"; "perfil" é só o do controlador.
