# Perfil sincronizado e Drive

> Estado: pronto · Área: núcleo

## O que faz

Guarda o setup da conta (escolhas do site, computadores e o que cada um tem instalado, skills enviadas ao Claude.ai) num arquivo na pasta oculta do app no Google Drive da própria pessoa. O site e o gerenciador usam o mesmo pacote. Este "perfil" não tem relação com os perfis do controlador de contexto.

## Regras

R1. O perfil tem `versao: 1`, `atualizadoEm`, `escolhas`, `dispositivos`, `web` e `idioma` opcional.
R2. Limites: 3.000 escolhas, 24 dispositivos, 3.000 instalados por dispositivo, 600 envios web, 200 caracteres por texto.
R3. `normalizarPerfil` descarta o que foge do formato ou do limite. Id fora de `^[a-z0-9][a-z0-9._-]{0,63}$` é descartado.
R4. `mesclar(a, b)` é comutativa e idempotente: o resultado não depende da ordem.
R5. Escolha e envio web: vence o `em` mais novo; no empate, ligado vence desligado.
R6. Dispositivo: vence o `vistoEm` mais novo.
R7. Marca de remoção (escolha desligada) some depois de 120 dias (`DIAS_MARCA`).
R8. `comSetup(ids)` liga o que está na lista e desliga o resto do que estava ligado.
R9. `escolhidos` devolve os ids ligados, do mais antigo para o mais novo.
R10. O arquivo no Drive se chama `specialist-agent.json`, em `appDataFolder`. O app não enxerga nenhum outro arquivo do Drive.
R11. `ler` baixa até 5 cópias com esse nome, junta todas, grava a junção na mais recente e apaga as outras.
R12. `gravar` com id faz `PATCH`; se o arquivo sumiu (404), cria outro.
R13. `sincronizar`: lê o Drive, junta com o local e só grava quando a junção difere do que está no Drive. Devolve `enviado` e `recebido`.
R14. Resposta 401: pede um token novo e tenta uma vez. De novo 401: erro `sem-login`.
R15. Resposta 403 com falta de permissão: erro `negado`. Outro 403: erro `google` (limite, tentar de novo).
R16. `apagar` remove todas as cópias do arquivo no Drive.

## Arquivos

- `packages/sync/src/perfil.ts:70` — limites; `:148` — `normalizarPerfil`; `:216` — `mesclar`
- `packages/sync/src/perfil.ts:253` — `comSetup`
- `packages/sync/src/drive.ts:33` — `criarDrive`; `:139` — `sincronizar`

## Testes

- `packages/sync/test/perfil.test.ts` — formato, limites, junção comutativa
- `packages/sync/test/drive.test.ts` — ler, cópias repetidas, 401, só grava se mudou

## Falhas conhecidas

- `comIdioma` existe e nenhum chamador o usa: o idioma nunca é sincronizado (`packages/sync/src/perfil.ts:293`). `docs/CONTA.md:12` diz que o idioma fica salvo.
- O site filtra os escolhidos pelo catálogo local e depois chama `comSetup`: uma escolha cujo id este navegador não conhece é desligada em todos os aparelhos (`apps/web/src/features/conta/sincronia.ts:27`, `:30`; `packages/sync/src/perfil.ts:253`).
- A biblioteca e os perfis do controlador de contexto não entram neste perfil.
