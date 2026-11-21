# Controlador: biblioteca

> Estado: parcial · Área: núcleo

## O que faz

Tira um item do contexto da IA sem apagar: o item vai para `~/.specialist-agent/biblioteca`, com o caminho de volta anotado. `specialist-agent biblioteca guardar|devolver|roteador|listar` é a interface.

## Regras

R1. Só é gerenciável o que é do usuário. Nunca: item de projeto, arquivo de instruções, o roteador, o conector do Specialist Agent e pasta de outra IA.
R2. Quatro alavancas, conforme o item:

- `arquivo`: move a pasta ou o arquivo para `biblioteca/<ia>/<tipo>/<nome>`.
- `json`: tira `mcpServers.<nome>` do arquivo e grava o valor em `biblioteca/<ia>/mcp/<nome>.json`.
- `toml` (Codex): põe `enabled = false` na tabela e guarda o valor anterior.
- `flag` (plugin do Claude Code): põe `enabledPlugins[id] = false` em `settings.json` e guarda o valor anterior.

R3. Manifesto `biblioteca/manifesto.json`: `versao: 1`, `guardados[]`, `criados[]`, `perfis{ia: {ativo, antes[], em}}`, `ordens`. Manifesto ilegível ou com outra versão é lido como vazio.
R4. `guardar` anota no manifesto antes de mexer. Se a mudança falha, a anotação sai.
R5. `devolver` não sobrescreve: se o lugar foi ocupado, falha com aviso e o item continua na biblioteca. No `toml`, se o arquivo ou a tabela sumiu, o registro sai do manifesto sem aviso.
R6. Na volta de um conector JSON, as chaves do objeto voltam à ordem anotada na primeira saída; as que a pessoa criou depois vão para o fim. A ordem anotada sai quando nada daquele objeto continua guardado. O arquivo é regravado com o recuo da primeira linha recuada (sem ela, 2 espaços), com CRLF se já tinha e com a quebra final se já tinha. A cópia da biblioteca é apagada.
R7. Toda gravação usa o temporário `<arquivo>.<pid>.sa-tmp` e troca de nome. `mover` usa troca de nome; em outro disco, copia e só depois apaga a origem.
R8. Nome repetido na biblioteca ganha sufixo `-2`, `-3`.
R9. `biblioteca guardar|devolver <alvos>` aceita id, nome ou o fim do id (`:nome`). Com `--ia` de uma IA só, alvo ambíguo ou inexistente é erro. Sem `--ia` ou com `--ia todas` (ou `all`), cada alvo vale na IA onde existe (prefixo `<ia>:` escolhe a IA) e o que não acha é ignorado.
R10. `--todos` em `guardar` leva tudo o que é gerenciável, ligado e com custo, menos os fixos. Plugin com hooks conta como fixo. Em `devolver`, devolve tudo.
R11. `--simular` mostra o que mudaria, sem mexer.
R12. Sobrando algo guardado, o roteador e o registro do conector são criados sozinhos. Biblioteca vazia e sem perfil ativo: o que foi criado sai, se a pessoa não mudou. Arquivo e JSON precisam estar iguais ao criado; no Codex, só o `command` da tabela é conferido.
R13. `biblioteca roteador` cria o roteador à mão e o anota em `criados`; ele sai sozinho como em R12. `--projeto` só vale no Cursor (vira regra do projeto).
R14. Saída 1 quando algum item deu erro.
R15. Sem ação, o comando lista. Apelidos: `adicionar`, `add` e `store` (guardar), `return` (devolver), `router` (roteador), `list` (listar). Ação desconhecida é erro de uso.

## Arquivos

- `packages/core/src/node/controlador/biblioteca.ts:91` — `guardar`; `:179` — `devolver`
- `packages/core/src/node/controlador/biblioteca.ts:228` — `criar`; `:259` — `removerCriados`
- `packages/core/src/node/controlador/arquivos.ts:24` — escrita com temporário; `:89` — `mover`
- `packages/core/src/node/controlador/controlador.ts:312` — `guardar`; `:325` — `resolverEm`; `:337` — `devolver`
- `packages/cli/src/commands/biblioteca.ts:57` — comando

## Testes

- `packages/core/test/controlador-biblioteca.test.ts` — guardar e devolver nas quatro alavancas, `--simular` em `guardar`, alvo inexistente com `--ia`
- `packages/cli/test/controlador.test.ts` — terminal

## Falhas conhecidas

- `lerJson(arquivo, {})` devolve `{}` quando o JSON não pode ser lido (comentário, vírgula sobrando, arquivo em escrita). Em seguida o arquivo inteiro é regravado só com a chave nova. Pode apagar `settings.json`, `~/.claude.json` ou `mcp.json` (`packages/core/src/node/controlador/biblioteca.ts:132`, `:188`, `:209`, `:237`). Só o caso `json` de `guardar` aborta (`:108`).
- R11 não vale em `biblioteca roteador --simular`: o comando cria o roteador assim mesmo (`packages/cli/src/commands/biblioteca.ts:64-70` não olha `flags.simular`; `packages/cli/src/args.ts:81` aceita a opção).
- Manifesto corrompido vira vazio (`packages/core/src/node/controlador/biblioteca.ts:68-69`) e o próximo `mudar` (`:81-85`) grava por cima: perde o caminho de volta de tudo o que estava guardado.
- R6 reformata o arquivo: JSON numa linha só volta com várias linhas e recuo de 2 espaços (`packages/core/src/node/controlador/biblioteca.ts:48`, `:50`); outra formatação fora do padrão de `JSON.stringify` se perde. O teste só cobre 2 espaços com LF.
- `mover` em outro disco não é atômico (`packages/core/src/node/controlador/arquivos.ts:95-97`; acontece com `CLAUDE_CONFIG_DIR` ou `CODEX_HOME` em outro disco). Se o `rmSync` da origem falha no meio, a anotação sai (`packages/core/src/node/controlador/biblioteca.ts:165-173`): a cópia inteira fica na biblioteca sem registro e a origem fica pela metade.
- O temporário `<arquivo>.<pid>.sa-tmp` fica no disco se `writeFileSync` ou `renameSync` falha (`packages/core/src/node/controlador/arquivos.ts:26-28`).
- Sem `--ia` ou com `--ia todas`, alvo inexistente ou ambíguo é engolido: sai "Nada para guardar" com saída 0 (`packages/core/src/node/controlador/controlador.ts:326-333`, `packages/cli/src/commands/biblioteca.ts:74`).
- No Codex, a tabela do conector criada sai mesmo se a pessoa mudou os `args`: só o `command` é comparado (`packages/core/src/node/controlador/biblioteca.ts:291`).
- A configuração do conector guardado (env, headers, tokens) fica em texto claro em `biblioteca/<ia>/mcp/*.json`. A linha de comando ou o endereço vai para o manifesto e para o resumo de `achar_skills` (`packages/core/src/node/controlador/adaptador.ts:211`).
- `agente remover --tudo` apaga a biblioteca (veja `cli-abrir-e-agente.md`).
- Suspeita: `~/.claude.json` é regravado inteiro sem trava; uma sessão aberta do Claude Code pode sobrescrever a mudança.
