# Perfil sincronizado e Drive

> Estado: pronto · Área: núcleo

## O que faz

Guarda o setup da conta (escolhas do site, computadores e o que cada um tem instalado, skills enviadas ao Claude.ai) num arquivo na pasta oculta do app no Google Drive da própria pessoa. O site e o gerenciador usam o mesmo pacote. Quando cada app sincroniza, o que "Apagar" e "Dispensar" fazem lá estão em `site/site-google-account.md` e `manager/google-account.md`. Este "perfil" não tem relação com os perfis do controlador de contexto.

## Regras

R1. O perfil tem `versao: 1`, `atualizadoEm`, `escolhas`, `dispositivos`, `web` e `idioma` opcional.
R2. Limites de quantidade: 3.000 escolhas, 24 dispositivos, 3.000 instalados por dispositivo, 600 envios web.
R3. `normalizarPerfil` pega só as primeiras N entradas de cada mapa (N do R2) e só depois valida: uma entrada inválida ocupa vaga e as válidas depois do limite somem.
R4. `mesclar(a, b)` é comutativa e idempotente: o resultado não depende da ordem.
R5. Escolha e envio web: vence o `em` mais novo; no empate, ligado vence desligado.
R6. Dispositivo: vence o `vistoEm` mais novo, com o retrato inteiro.
R7. Marca de remoção (escolha ou envio web desligado) some depois de 120 dias (`DIAS_MARCA`).
R8. `comSetup(ids)` liga o que está na lista e desliga o resto do que estava ligado.
R9. `escolhidos` devolve os ids ligados, do mais antigo para o mais novo.
R10. O arquivo no Drive se chama `specialist-agent.json`, em `appDataFolder`. O app não enxerga nenhum outro arquivo do Drive.
R11. `ler` lista até 10 cópias com esse nome, da mais recente para a mais antiga, e baixa até 5. Junta as que deram para ler, grava a junção na primeira lida e apaga as outras lidas. Cópia com JSON inválido é pulada e fica no Drive. Nenhuma lida: devolve `null`.
R12. `gravar` com id faz `PATCH`; se o arquivo sumiu (404), cria outro.
R13. `sincronizar`: lê o Drive, junta com o local e só grava quando a junção difere do que está no Drive. Sem arquivo lido, cria um com o perfil local. Devolve `enviado` e `recebido`.
R14. Resposta 401: `criarDrive` chama `token(true)` e tenta uma vez. De novo 401: erro `sem-login`.
R15. Resposta 403 com falta de permissão: erro `negado`. Outro 403: erro `google` (limite, tentar de novo).
R16. `apagar` remove, uma por vez, as cópias que a listagem devolve (até 10). Um erro no meio interrompe e deixa o resto.
R17. Texto acima do teto é cortado, não descartado. Teto geral de 200 caracteres; `tipo` e `marca` 24, `versao` e `app` 40, nome do PC 60, `gpu` 80. Nome de PC vazio vira `Computador`.
R18. Id de escolha e `itemId` seguem `^[a-z0-9][a-z0-9._-]{0,63}$`. Id de dispositivo segue `^[A-Za-z0-9_-]{6,64}$`; `novoIdDispositivo` gera 24 caracteres hex. A chave de envio web só precisa de texto não vazio. Escolha ou dispositivo com id fora do formato é descartado; `itemId` fora do formato só some do item.
R19. Dispositivo com `so` fora de `win`, `mac`, `linux` ou `vistoEm` inválido é descartado. Escolha ou envio web sem data válida em `em` é descartado. `atualizadoEm` inválido vira `1970-01-01T00:00:00.000Z`.
R20. Padrões: escolha sem `on: true` vale desligada; envio web sem `on: false` vale ligado; instalado sem `ativo: false` vale ativo.
R21. Fora 401 e 403: resposta 404 passa sem erro, outro status não-ok vira `google` e falha de rede vira `rede`.
R22. `salvarEnvioWeb` devolve o mesmo perfil quando `on` e `itemId` não mudaram. `salvarDispositivo` normaliza o computador e troca o retrato inteiro; computador inválido é ignorado.
R23. `instaladosPorItem` devolve, para cada `itemId`, os computadores que têm o item instalado.

## Arquivos

- `packages/sync/src/perfil.ts:70` — limites; `:74` — formato de id; `:148` — `normalizarPerfil`; `:216` — `mesclar`
- `packages/sync/src/perfil.ts:253` — `comSetup`; `:268` — `salvarDispositivo`; `:283` — `salvarEnvioWeb`
- `packages/sync/src/drive.ts:33` — `criarDrive`; `:103` — `ler`; `:139` — `sincronizar`
- `packages/sync/src/google.ts:46` — `pedir` (falha de rede)

## Testes

- `packages/sync/test/perfil.test.ts` — formato, id inválido, marca velha, junção comutativa, `comSetup`, retrato mais novo, envio web sem regravar. Os limites de quantidade e o corte de texto não têm teste.
- `packages/sync/test/drive.test.ts` — ler, duas cópias válidas juntadas, primeiro 401 com nova tentativa, só grava se mudou, apagar com 1 arquivo. O segundo 401 virando `sem-login`, cópia corrompida e mais de 10 cópias não têm teste.

## Falhas conhecidas

- O site não pede token novo depois de um 401: passa `token: () => login.token()`, que ignora `forcarNovo`, e `token()` devolve o mesmo `accessToken` guardado. A segunda tentativa repete o token recusado (`apps/web/src/features/conta/ContaProvider.tsx:76`, `:150`; `packages/sync/src/web.ts:199`). O gerenciador repassa o parâmetro (`apps/gerenciador/src/agente/account/account.ts:54`).
- `ler` grava a junção na cópia mais recente que deu para ler, não na mais recente do Drive. Cópias corrompidas e as que passam de 5 nunca são apagadas; se todas estiverem corrompidas, `sincronizar` cria mais uma a cada vez (`packages/sync/src/drive.ts:107`, `:109`, `:141`).
- `apagar` não pagina a listagem (`pageSize` 10): acima de 10 cópias, sobram arquivos no Drive (`packages/sync/src/drive.ts:58`, `:122`).
- `gravar` faz `PATCH` sem `If-Match`: dois aparelhos que leem e gravam ao mesmo tempo perdem a mudança um do outro, porque a última gravação troca o arquivo inteiro (`packages/sync/src/drive.ts:83`).
- O corte por quantidade vem antes da validação: um arquivo com muitas entradas inválidas no começo faz entradas válidas sumirem (`packages/sync/src/perfil.ts:154`, `:164`, `:170`).
- `esquecerDispositivo` não tem chamador e não deixa marca de remoção: um computador tirado só localmente volta na próxima junção com o Drive (`packages/sync/src/perfil.ts:275`).
- `comIdioma` existe e nenhum chamador o usa: o idioma nunca é sincronizado (`packages/sync/src/perfil.ts:293`). `docs/ACCOUNT.md:12` diz que o idioma fica salvo.
- O site filtra os escolhidos pelo catálogo local e depois chama `comSetup`: uma escolha cujo id este navegador não conhece é desligada em todos os aparelhos (`apps/web/src/features/conta/sincronia.ts:27`, `:30`; `packages/sync/src/perfil.ts:253`).
- A biblioteca e os perfis do controlador de contexto não entram neste perfil.
