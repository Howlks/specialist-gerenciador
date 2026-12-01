# Voltar versão, ignorar versão e novidades

> Estado: pronto · Área: gerenciador

## O que faz

Antes de cada atualização, o agente guarda a versão em uso. Com isso a pessoa pode voltar para ela. Também dá para esconder o aviso de uma versão específica e ler as novidades antes de atualizar.

## Regras

R1. Antes de atualizar, guarda por coisa: commit do git, versão (menos `latest`), pacote do npm, versões do pip (`uv pip freeze`, 30 s, só os pacotes do item) e o código `SA-` do plano.
R2. Sem commit, versão nem pip, nada é guardado.
R3. Guarda até 5 versões por coisa, da mais nova para a mais velha, em `~/.specialist-agent/versoes-anteriores.json`. Ao guardar, sai da lista a que tem o mesmo `version`, o mesmo `commit` e as mesmas versões do pip da nova.
R4. Como volta: skill e pasta com commit, por `git -C <pasta> reset --keep <commit>`, mais o pip guardado, se houver. Nada é apagado: o git recusa só se houver mudança local num arquivo que difere entre o commit atual e o alvo; as outras mudanças locais ficam.
R5. Pasta só com pip: `uv pip install --torch-backend=auto "pacote==versão" …`.
R6. Programa do npm: `npm install -g <pacote>@<versão>`.
R7. Plugin e programa sem npm: a página de releases do GitHub filtrada pela versão, como passo da pessoa.
R8. Sem jeito de voltar, a coisa não mostra o botão.
R9. A volta pede a chave da janela e sempre passa pelo modal, que mostra a versão alvo, de quando é, o código do plano e se é passo manual.
R10. Depois de uma volta com resultado `ok`, a versão usada sai da lista. A cada leitura do que está instalado (a do início do agente, a do fim de cada tarefa, inclusive a cancelada na fila, e o botão), a versão guardada mais nova que ficou igual à em uso (mesmos `version`, `commit` e pip) sai da lista e a anterior volta ao topo: a atualização não mudou nada (falhou, já estava na última, foi cancelada ou se perdeu ao fechar o agente) ou a volta já aconteceu (inclusive a feita pela pessoa, como a do plugin pela página). Ficam de fora as coisas que estiveram numa tarefa na fila, rodando ou em espera em algum momento da leitura (antes dela, depois dela ou depois de cada espera da conferência), as que estão sendo guardadas para uma atualização e as que ganharam uma versão guardada nova durante a leitura: a leitura pode ser de antes da tarefa. Com versão ou commit diferentes, nem lê o pip; com pip guardado e sem conseguir ler o pip de agora, nada sai. O pip já lido diferente do guardado não é lido de novo enquanto a versão guardada mais nova e a hora da última mudança do `site-packages` do `.venv` da pasta ficam as mesmas; sem `.venv`, é lido a cada leitura.
R11. Ignorar: `ignoreVersion(chave, versão)`, só com a chave da janela (sem ela, 403 `confirmar`). A versão segue `^[\w.+-]{1,64}$`. Chave desconhecida ou versão inválida dá erro.
R12. Versão ignorada: a situação vira `atualizado` com a marca `ignored`, enquanto a última versão for igual à ignorada. A marca fica gravada até `ignoreVersion(chave, null)`, que volta a avisar.
R13. Novidades por commit: só o link `https://github.com/<repo>/compare/<de>...<para|HEAD>`, sem chamar a rede. Com atualização pendente (situação `atualizar` para uma versão diferente da em uso: a gaveta e a tarefa que ainda não rodou), o `de` é o commit em uso; sem ele, o commit guardado mais novo. Senão (a tarefa terminada na Fila, com a versão nova já em uso), o `de` é o commit guardado mais novo; sem ele, o em uso. O `from` das novidades por versão segue a mesma regra com a versão.
R14. Novidades por versão: API do GitHub, nesta ordem: `releases/tags/v<versão>`, `releases/tags/<versão>`. Sem tag correspondente, só os links (nunca as notas de outra versão). `releases/latest` só vale quando a última versão não é conhecida. 8 s cada.
R15. As notas perdem as tags HTML e são cortadas em 6000 caracteres. A janela mostra como texto puro (`<pre>`). O título é cortado em 200 caracteres e aparece mesmo sem notas.
R16. O link da release só vale se for do próprio repositório; senão usa a página de releases.
R17. Sem internet, sem notas ou com `SA_NO_NET`: só os links. Sem repositório conhecido: nada.
R18. As novidades só são buscadas quando a pessoa abre a seção. Na gaveta, aparecem só com a situação `atualizar`. Na Fila, só em tarefas `update` e só para os 5 primeiros itens.
R19. Só a versão guardada mais nova é mostrada e restaurada; as outras ficam no arquivo.
R20. O link `?voltar=<chave>` (chave `^[\w:@./-]{1,200}$`) abre o modal de voltar. Sem versão guardada para a chave, nada abre.
R21. Depois de instalar, atualizar ou voltar, o agente verifica de novo as atualizações só das coisas da tarefa.
R22. Se `versoes-anteriores.json` não grava antes de uma atualização, a versão guardada vale na memória (o botão de voltar aparece) e a tarefa começa com um passo de aviso: a linha no log cita o arquivo, o erro e que o Voltar versão vale só até o agente reiniciar. A atualização segue. A gravação seguinte que dá certo leva tudo o que está na memória.
R23. `ignoreVersion` sem conseguir gravar dá erro e a marca não fica valendo; a janela mostra `Não consegui fazer isso agora.` e a situação fica como estava.

## Arquivos

- `apps/gerenciador/src/agente/versoes.ts:60` — o que é guardado; `:84` — a marca do pip (R10); `:112` — a mesma versão (R3, R10)
- `apps/gerenciador/src/agente/versoes.ts:124` — como cada coisa volta
- `apps/gerenciador/src/agente/versoes.ts:137` — passos de voltar
- `apps/gerenciador/src/agente/versoes.ts:162` — versão ignorada
- `apps/gerenciador/src/agente/versoes.ts:181` — gravação e a falha guardada; `:222` — a guardada igual à em uso sai (R10); `:354` — passo de aviso da tarefa
- `apps/gerenciador/src/agente/versoes.ts:315` — novidades
- `apps/gerenciador/src/agente/rpc.ts:150` — chamadas `rollback`, `ignoreVersion`, `changelog`
- `apps/gerenciador/src/agente/controller.ts:236` — depois da tarefa: tira a versão usada e verifica de novo; `:102` — a cada leitura, a guardada igual à em uso sai (R10); `apps/gerenciador/src/agente/jobs.ts:259` — a tarefa cancelada na fila também passa pelo fim
- `apps/gerenciador/src/interface/src/features/versoes/Versoes.tsx:14` — novidades, ações na gaveta e modal de voltar
- `apps/gerenciador/src/interface/src/pedido-da-url.ts:26` — link `?voltar=`

## Testes

- `apps/gerenciador/tests/agente/versoes.test.ts` — o que é guardado, limite de 5 (só com commit), cada jeito de voltar, ignorar, novidades por commit e por versão, sem internet.
- `apps/gerenciador/tests/agente/status-e-versoes.test.ts` — tirar a repetida com pip (R3), atualização que não mudou nada, pip que não deu para ler, volta manual, a versão sendo guardada, a atualização guardada no meio da conferência e o pip que não é lido de novo até o `.venv` mudar (R10), `de` das novidades antes e depois de atualizar (R13); com o agente numa casa falsa: atualização que termina sem mudar o commit, cancelada na fila, terminada no meio de uma leitura, perdida ao reiniciar, volta `ok` e volta feita pela pessoa (R10).
- `apps/gerenciador/tests/interface/versoes.test.tsx` — modal de voltar, ignorar e desfazer, novidades só ao abrir.
- `apps/gerenciador/tests/agente/gravacao-atomica.test.ts` — arquivo que não grava: versão na memória, aviso na tarefa em português e inglês, gravação seguinte e erro ao ignorar (R22, R23); `apps/gerenciador/tests/interface/versao-nao-gravada.test.ts` — o aviso na janela (R23).

## Falhas conhecidas

- Se o filtro tira todos os pacotes do pip, o passo vira `uv pip install --torch-backend=auto` sem pacote (suspeita: o uv recusa e a volta falha). `apps/gerenciador/src/agente/versoes.ts:153`
- A API do GitHub é chamada sem token: o limite de 60 pedidos por hora por IP esgota fácil. `apps/gerenciador/src/agente/versoes.ts:337`
- Plugin não tem como fixar versão: voltar de verdade depende de a pessoa baixar à mão.
