# Voltar versão, ignorar versão e novidades

> Estado: pronto · Área: gerenciador

## O que faz

Antes de cada atualização, o agente guarda a versão em uso. Com isso a pessoa pode voltar para ela. Também dá para esconder o aviso de uma versão específica e ler as novidades antes de atualizar.

## Regras

R1. Antes de atualizar, guarda por coisa: commit do git, versão (menos `latest`), pacote do npm, versões do pip (`uv pip freeze`, 30 s, só os pacotes do item) e o código `SA-` do plano.
R2. Sem commit, versão nem pip, nada é guardado.
R3. Guarda até 5 versões por coisa, da mais nova para a mais velha, em `~/.specialist-agent/versoes-anteriores.json`. Uma versão igual à já guardada não se repete.
R4. Como volta: skill e pasta com commit, por `git -C <pasta> reset --keep <commit>` (recusa se houver mudança local; nada é apagado), mais o pip guardado, se houver.
R5. Pasta só com pip: `uv pip install --torch-backend=auto "pacote==versão" …`.
R6. Programa do npm: `npm install -g <pacote>@<versão>`.
R7. Plugin e programa sem npm: a página de releases do GitHub filtrada pela versão, como passo da pessoa.
R8. Sem jeito de voltar, a coisa não mostra o botão.
R9. A volta pede a chave da janela e sempre passa pelo modal, que mostra a versão alvo, de quando é, o código do plano e se é passo manual.
R10. Depois de uma volta com resultado `ok`, a versão usada sai da lista.
R11. Ignorar: `ignoreVersion(chave, versão)`. A versão segue `^[\w.+-]{1,64}$`. Chave desconhecida ou versão inválida dá erro.
R12. Versão ignorada: a situação vira `atualizado` com a marca `ignored`, enquanto a última versão for igual à ignorada. `ignoreVersion(chave, null)` volta a avisar.
R13. Novidades por commit: só o link `https://github.com/<repo>/compare/<de>...<para|HEAD>`, sem chamar a rede.
R14. Novidades por versão: API do GitHub, nesta ordem: `releases/tags/v<versão>`, `releases/tags/<versão>`, `releases/latest`. 8 s cada.
R15. As notas perdem as tags HTML e são cortadas em 6000 caracteres. A janela mostra como texto puro (`<pre>`).
R16. O link da release só vale se for do próprio repositório; senão usa a página de releases.
R17. Sem internet, sem notas ou com `SA_NO_NET`: só os links. Sem repositório conhecido: nada.
R18. As novidades só são buscadas quando a pessoa abre a seção. Aparecem na gaveta e em cada tarefa de atualizar.

## Arquivos

- `apps/gerenciador/src/agente/versoes.ts:59` — o que é guardado
- `apps/gerenciador/src/agente/versoes.ts:88` — como cada coisa volta
- `apps/gerenciador/src/agente/versoes.ts:101` — passos de voltar
- `apps/gerenciador/src/agente/versoes.ts:126` — versão ignorada
- `apps/gerenciador/src/agente/versoes.ts:210` — novidades
- `apps/gerenciador/src/agente/rpc.ts:159` — chamadas `rollback`, `ignoreVersion`, `changelog`
- `apps/gerenciador/src/interface/src/features/versoes/Versoes.tsx:14` — novidades, ações na gaveta e modal de voltar

## Testes

- `apps/gerenciador/tests/agente/versoes.test.ts` — o que é guardado, limite de 5, cada jeito de voltar, ignorar, novidades por commit e por versão, sem internet.
- `apps/gerenciador/tests/interface/versoes.test.tsx` — modal de voltar, ignorar e desfazer, novidades só ao abrir.

## Falhas conhecidas

- Plugin e programa sem npm voltam por passo manual, o resultado fica `manual` e a versão guardada nunca sai da lista. `apps/gerenciador/src/agente/controller.ts:170`
- Sem tag correspondente, as novidades mostram as notas da última release, que podem ser de outra versão. `apps/gerenciador/src/agente/versoes.ts:221`
- A API do GitHub é chamada sem token: o limite de 60 pedidos por hora por IP esgota fácil.
- Plugin não tem como fixar versão: voltar de verdade depende de a pessoa baixar à mão.
