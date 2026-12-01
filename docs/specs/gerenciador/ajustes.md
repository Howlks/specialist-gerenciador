# Ajustes

> Estado: pronto · Área: gerenciador

## O que faz

Guarda as preferências do gerenciador: idioma, tema, pasta dos programas, verificação automática, avisos e atualização automática. A tela também mostra a conta, a versão e como desinstalar.

## Regras

R1. Ajustes e padrões: `lang` (`auto`), `theme` (`auto`), `base` (vazio, que significa `~/SpecialistAgent`), `autoCheck` (ligado), `notify` (ligado), `autoUpdate` (desligado), `placa` (nulo: a placa detectada; veja `meu-pc.md`, R15). `lastCheck` é só do agente.
R2. Ficam em `~/.specialist-agent/app-settings.json`.
R3. A chamada `settings` aceita só chaves conhecidas com valor válido: `lang` em `auto|pt|en`, `theme` em `auto|light|dark`, `base` texto com menos de 1000 caracteres, `placa` nulo ou `{ gpu, vram }` com os valores que o `--gpu` e o `--vram` do terminal aceitam, os demais booleanos. O resto é ignorado. Todo ajuste, com ou sem `base`, pede a chave da janela; sem ela, 403 `confirmar` e nada muda (veja `confirmacao-na-janela.md`, R1).
R4. Trocar `base` vale na hora para as próximas instalações, para o scan de pastas, para a pasta de exportação para a web e para o disco livre do Meu PC, que é detectado de novo. Vazio volta ao padrão. Um `base` gravado no arquivo vale desde o início do agente.
R5. A pasta é escolhida por diálogo nativo: PowerShell no Windows, `osascript` no Mac, `zenity` ou `kdialog` no Linux. Sem nenhum, nada acontece. O título do diálogo segue o idioma da chamada. `pickFolder` pede a chave da janela. Com o diálogo aberto, o agente continua respondendo às outras chamadas e ao `/saude`. Passados 10 minutos, o diálogo é encerrado e nada muda.
R6. Idioma `auto` numa chamada da janela: com `Accept-Language`, é português se algum idioma da lista começa por `pt` (qualquer variante, em qualquer posição) ou se o fuso do sistema é do Brasil; sem o cabeçalho, conta o idioma do sistema (locale, `LC_ALL`, `LANG`) e o fuso. Fora disso, inglês.
R7. Tema: `light` e `dark` viram `data-theme` no `<html>`; `auto` segue o sistema.
R8. "Avisar quando uma tarefa terminar": ao ligar, a tela pede a permissão de notificação do navegador. Com o ajuste ligado, a permissão também é pedida no clique de atualizar, atualizar tudo e confirmar a instalação. O navegador só pergunta se a permissão ainda não foi decidida.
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

- `apps/gerenciador/src/agente/store.ts:6` — padrões, leitura e gravação
- `apps/gerenciador/src/agente/rpc.ts:69` — validação dos ajustes; `:238` chamada `settings`, `:270` `pickFolder`
- `apps/gerenciador/src/agente/sistema.ts:214` — diálogo de pasta; `:27` — programa do sistema sem travar o agente, com o limite de 10 minutos
- `apps/gerenciador/src/agente/lang.ts:8` — regra do idioma e textos do agente
- `apps/gerenciador/src/agente/inicio.ts:81` — `base` no início; `:87` idioma do sistema e por chamada; `:153` troca de versão sem janela
- `apps/gerenciador/src/agente/controller.ts:237` — verificação automática
- `apps/gerenciador/src/agente/atualizacao.ts:141` — troca de versão sem perguntar
- `apps/gerenciador/src/interface/src/features/settings/SettingsScreen.tsx:48` — a tela
- `apps/gerenciador/src/interface/src/lib/avisos.ts:6` — permissão e notificação; pedido no clique em `apps/gerenciador/src/interface/src/state/actions.ts:16`, notificação em `apps/gerenciador/src/interface/src/state/events.ts:25`
- `apps/gerenciador/src/interface/src/App.tsx:16` — `data-theme` e `lang` no `<html>`

## Testes

- `apps/gerenciador/tests/agente/agente.test.ts` — só ajustes conhecidos e válidos; troca de versão sozinha só sem ninguém usando; `:219` — com o diálogo de pasta aberto, as outras chamadas e o `/saude` respondem (R5).
- `apps/gerenciador/tests/agente/confirmacao.test.ts:185` — ajuste sem a chave da janela dá 403 e nada muda (R3).
- `apps/gerenciador/tests/agente/core.test.ts` — idioma pela lista e pelo fuso, inclusive `en-US` com fuso do Brasil.
- `apps/gerenciador/tests/agente/textos.test.ts` — mesmas chaves nos dois idiomas; nenhum "em breve".
- `apps/gerenciador/tests/interface/app.test.tsx` — trocar o idioma muda os textos.
- Sem teste para os avisos (R8, R16), a verificação automática (R18) e o `lang` do `<html>` (R15).

## Falhas conhecidas

- A pasta base muda sem conferir se existe, se é gravável ou se é um caminho absoluto. `apps/gerenciador/src/agente/rpc.ts:72`, `:243`
- Trocar a pasta base não move o que já foi instalado: as pastas antigas somem da lista de instalados. Também não faz um novo scan: a lista só muda no próximo. `apps/gerenciador/src/agente/rpc.ts:243`
- O arquivo de ajustes é lido sem validação: um `base` inválido gravado à mão vale no início, e booleano inválido passa. `set` só corrige `lang` e `theme`. `apps/gerenciador/src/agente/store.ts:11`, `:19`; `apps/gerenciador/src/agente/inicio.ts:81`
- Ligar/desligar, remover e voltar versão começam tarefa sem pedir a permissão de aviso: sem a permissão já dada, essas tarefas não notificam. `apps/gerenciador/src/interface/src/state/actions.ts:141`, `:156`; `apps/gerenciador/src/interface/src/state/request-actions.ts:46`
