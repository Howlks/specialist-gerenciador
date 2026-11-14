# Controlador: biblioteca

> Estado: pronto · Área: núcleo

## O que faz

Tira um item do contexto da IA sem apagar: o item vai para `~/.specialist-agent/biblioteca`, com o caminho de volta anotado. `specialist-agent biblioteca guardar|devolver|roteador|listar` é a interface.

## Regras

R1. Só é gerenciável o que é do usuário. Nunca: item de projeto, arquivo de instruções, o roteador, o conector do Specialist Agent e pasta de outra IA.
R2. Quatro alavancas, conforme o item:

- `arquivo`: move a pasta ou o arquivo para `biblioteca/<ia>/<tipo>/<nome>`.
- `json`: tira `mcpServers.<nome>` do arquivo e grava o valor em `biblioteca/<ia>/mcp/<nome>.json`.
- `toml` (Codex): põe `enabled = false` na tabela e guarda o valor anterior.
- `flag` (plugin do Claude Code): põe `enabledPlugins[id] = false` em `settings.json` e guarda o valor anterior.

R3. Manifesto `biblioteca/manifesto.json`: `versao: 1`, `guardados[]`, `criados[]`, `perfis{ia: {ativo, antes[], em}}`, `ordens`.
R4. `guardar` anota no manifesto antes de mexer. Se a mudança falha, a anotação sai.
R5. `devolver` não sobrescreve: se o lugar foi ocupado, falha com aviso e o item continua na biblioteca.
R6. Na volta de um conector JSON, a ordem das chaves, o recuo e a quebra de linha do arquivo são preservados. A cópia da biblioteca é apagada.
R7. Toda escrita usa arquivo temporário e troca de nome.
R8. Nome repetido na biblioteca ganha sufixo `-2`, `-3`.
R9. `biblioteca guardar <alvos>` aceita id, nome ou o fim do id (`:nome`). Alvo ambíguo ou inexistente com `--ia` é erro.
R10. `--todos` em `guardar` leva tudo o que é gerenciável, ligado e com custo, menos os fixos. Em `devolver`, devolve tudo.
R11. `--simular` mostra o que mudaria, sem mexer.
R12. Sobrando algo guardado, o roteador e o registro do conector são criados sozinhos. Biblioteca vazia e sem perfil ativo: o que foi criado sai, se a pessoa não mudou.
R13. `biblioteca roteador` cria o roteador à mão. `--projeto` só vale no Cursor (vira regra do projeto).
R14. Saída 1 quando algum item deu erro.

## Arquivos

- `packages/core/src/node/controlador/biblioteca.ts:91` — `guardar`; `:179` — `devolver`
- `packages/core/src/node/controlador/biblioteca.ts:228` — `criar`; `:259` — `removerCriados`
- `packages/core/src/node/controlador/arquivos.ts:24` — escrita atômica; `:89` — `mover`
- `packages/core/src/node/controlador/controlador.ts:312` — `guardar`; `:337` — `devolver`
- `packages/cli/src/commands/biblioteca.ts:57` — comando

## Testes

- `packages/core/test/controlador-biblioteca.test.ts` — guardar e devolver nas quatro alavancas
- `packages/cli/test/controlador.test.ts` — terminal

## Falhas conhecidas

- `lerJson(arquivo, {})` devolve `{}` quando o JSON não pode ser lido (comentário, vírgula sobrando, arquivo em escrita). Em seguida o arquivo inteiro é regravado só com a chave nova. Pode apagar `settings.json`, `~/.claude.json` ou `mcp.json` (`biblioteca.ts:132`, `:188`, `:209`, `:238`). Só o caso `json` de `guardar` aborta (`:108`).
- A configuração do conector guardado (env, headers, tokens) fica em texto claro em `biblioteca/<ia>/mcp/*.json`. A linha de comando ou o endereço vai para o manifesto e para o resumo de `achar_skills` (`adaptador.ts:211`).
- Sem `--ia`, alvo inexistente ou ambíguo é engolido: sai "Nada para guardar" com saída 0 (`controlador.ts:328`, `commands/biblioteca.ts:74`).
- `agente remover --tudo` apaga a biblioteca (veja `cli-abrir-e-agente.md`).
- Suspeita: `~/.claude.json` é regravado inteiro sem trava; uma sessão aberta do Claude Code pode sobrescrever a mudança.
