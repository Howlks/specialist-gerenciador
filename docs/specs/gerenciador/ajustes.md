# Ajustes

> Estado: pronto · Área: gerenciador

## O que faz

Guarda as preferências do gerenciador: idioma, tema, pasta dos programas, verificação automática, avisos e atualização automática. A tela também mostra a conta, a versão e como desinstalar.

## Regras

R1. Ajustes e padrões: `lang` (`auto`), `theme` (`auto`), `base` (vazio, que significa `~/SpecialistAgent`), `autoCheck` (ligado), `notify` (ligado), `autoUpdate` (desligado), `placa` (nulo: a placa detectada; veja `meu-pc.md`, R15). `lastCheck` é só do agente.
R2. Ficam em `~/.specialist-agent/app-settings.json`.
R3. A chamada `settings` aceita só chaves conhecidas com valor válido: `lang` em `auto|pt|en`, `theme` em `auto|light|dark`, `base` texto com menos de 1000 caracteres, `placa` nulo ou `{ gpu, vram }` com os valores que o `--gpu` e o `--vram` do terminal aceitam, os demais booleanos. O resto é ignorado. O arquivo de ajustes passa pela mesma regra ao ser lido e ao ser gravado: chave desconhecida sai e valor inválido volta ao padrão. Todo ajuste, com ou sem `base`, pede a chave da janela; sem ela, 403 `confirmar` e nada muda (veja `confirmacao-na-janela.md`, R1).
R4. Trocar `base` vale na hora para as próximas instalações, para o scan de pastas, para a pasta de exportação para a web e para o disco livre do Meu PC, que é detectado de novo, e refaz a lista de instalados na hora. Nada é movido: o que está na pasta antiga fica nela e sai da lista, e a tela diz isso ao lado do ajuste. O item que o app instalou numa pasta da base antiga perde a marca do app no `registry.json` (`via: 'app'`), para não voltar como "já tenho" sem a pasta; a marca "já tenho" que a pessoa pôs fica. Voltar para a base antiga traz as pastas de novo, sem essa marca. Vazio volta ao padrão. Um `base` válido gravado no arquivo vale desde o início do agente.
R5. A pasta é escolhida por diálogo nativo: PowerShell no Windows, `osascript` no Mac, `zenity` ou `kdialog` no Linux. Sem nenhum, nada acontece. O título do diálogo segue o idioma da chamada. `pickFolder` pede a chave da janela. Com o diálogo aberto, o agente continua respondendo às outras chamadas e ao `/saude`. Passados 10 minutos, o diálogo é encerrado e nada muda.
R6. Idioma `auto` numa chamada da janela: com `Accept-Language`, é português se algum idioma da lista começa por `pt` (qualquer variante, em qualquer posição) ou se o fuso do sistema é do Brasil; sem o cabeçalho, conta o idioma do sistema (locale, `LC_ALL`, `LANG`) e o fuso. Fora disso, inglês.
R7. Tema: `light` e `dark` viram `data-theme` no `<html>`; `auto` segue o sistema.
R8. "Avisar quando uma tarefa terminar": ao ligar, a tela pede a permissão de notificação do navegador e só liga se a pessoa permitir; recusada, o interruptor fica desligado. Com os avisos bloqueados no navegador, o interruptor aparece desligado, não liga e a linha diz que o navegador bloqueou e onde liberar (`set.notifyBlocked`). O clique segue o que o interruptor mostra, não o ajuste gravado: ligado e bloqueado, depois de a pessoa liberar pelo cadeado com a tela aberta, o primeiro clique liga (pergunta antes, se a permissão voltou a ficar em aberto) e nunca grava desligado. Com o ajuste ligado, a permissão também é pedida no clique de toda ação que começa tarefa (atualizar, atualizar tudo, confirmar a instalação, ligar/desligar, desativar os sem uso, remover, voltar versão e confirmar um lote), antes de a ação esperar o agente. O navegador só pergunta se a permissão ainda não foi decidida.
R9. "Atualizar sozinho" só aparece quando o agente roda da instalação. Ligar com versão disponível começa o download.
R10. A linha da verificação automática mostra há quanto tempo foi a última.
R11. "Sobre": versão, situação da atualização, botão "Procurar agora" ou "Reiniciar e atualizar", e link do site.
R12. "Dados": abre `~/.specialist-agent`. "Desinstalar": mostra e copia `specialist-agent agente remover`.
R13. Os textos da janela existem em português e em inglês, com as mesmas chaves.
R14. Fora de uma chamada da janela, o `auto` do agente segue só o idioma do sistema e o fuso, nunca o navegador.
R15. O idioma escolhido vira o atributo `lang` do `<html>`: `en` ou `pt-BR`.
R16. Com "Avisar quando uma tarefa terminar" ligado e a permissão dada, uma tarefa que termina (pronta, com erro ou com passo manual) gera uma notificação do navegador, só com a janela em segundo plano. O toast na janela aparece com o ajuste ligado ou desligado.
R17. Com "Atualizar sozinho" ligado e a versão nova baixada, o agente troca de versão sem perguntar um minuto depois de a última janela fechar, se nenhuma tarefa estiver rodando.
R18. Com a verificação automática ligada, o agente verifica ao iniciar, se a última passou de 6 horas, e depois a cada 6 horas. `lastCheck` só é gravado na verificação de todos os itens, não na de itens escolhidos.

## Arquivos

- `apps/gerenciador/src/agente/store.ts:7` — padrões; `:10` — o valor válido de cada ajuste; `:46` — leitura e gravação
- `apps/gerenciador/src/agente/rpc.ts:68` — o que a janela pode ajustar; `:219` chamada `settings`, `:256` `pickFolder`
- `apps/gerenciador/src/agente/sistema.ts:245` — diálogo de pasta; `:28` — programa do sistema sem travar o agente, com o limite de 10 minutos
- `apps/gerenciador/src/agente/lang.ts:8` — regra do idioma e textos do agente
- `apps/gerenciador/src/agente/inicio.ts:81` — `base` no início; `:87` idioma do sistema e por chamada; `:153` troca de versão sem janela
- `apps/gerenciador/src/agente/controller.ts:264` — verificação automática
- `apps/gerenciador/src/agente/atualizacao.ts:141` — troca de versão sem perguntar
- `apps/gerenciador/src/interface/src/features/settings/SettingsScreen.tsx:79` — a tela; `:54` — o interruptor de avisos
- `apps/gerenciador/src/interface/src/lib/avisos.ts:12` — pedido de permissão; `:22` — pedido nas ações, só com o ajuste ligado; `:26` — notificação; pedido no clique em `apps/gerenciador/src/interface/src/state/actions.ts:18` e `apps/gerenciador/src/interface/src/state/request-actions.ts:127`, notificação em `apps/gerenciador/src/interface/src/state/events.ts:26`
- `apps/gerenciador/src/interface/src/App.tsx:12-22` — `data-theme` e `lang` no `<html>`

## Testes

- `apps/gerenciador/tests/agente/agente.test.ts` — só ajustes conhecidos e válidos; troca de versão sozinha só sem ninguém usando; `:219` — com o diálogo de pasta aberto, as outras chamadas e o `/saude` respondem (R5).
- `apps/gerenciador/tests/agente/pasta-base-e-remocao.test.ts` — trocar a pasta base refaz a lista na hora, e o item que o app instalou na base antiga sai dela, com a marca "já tenho" da pessoa mantida; arquivo de ajustes com valor inválido volta ao padrão (R3, R4).
- `apps/gerenciador/tests/agente/confirmacao.test.ts:187` — ajuste sem a chave da janela dá 403 e nada muda (R3).
- `apps/gerenciador/tests/agente/core.test.ts` — idioma pela lista e pelo fuso, inclusive `en-US` com fuso do Brasil.
- `apps/gerenciador/tests/agente/textos.test.ts` — mesmas chaves nos dois idiomas; nenhum "em breve".
- `apps/gerenciador/tests/interface/app.test.tsx` — trocar o idioma muda os textos.
- `apps/gerenciador/tests/interface/telas-instalados-descobrir.test.tsx` — cada ação que começa tarefa pede a permissão antes de esperar o agente, e nenhuma pede com o ajuste desligado; o interruptor com o navegador bloqueando, com a permissão recusada, com a permissão dada e com a permissão liberada depois de a tela abrir (R8).
- Sem teste para a notificação (R16), a verificação automática (R18) e o `lang` do `<html>` (R15).

## Falhas conhecidas

- A pasta base muda sem conferir se existe, se é gravável ou se é um caminho absoluto. `apps/gerenciador/src/agente/store.ts:13`, `apps/gerenciador/src/agente/rpc.ts:226`
