# Ajustes

> Estado: pronto · Área: gerenciador

## O que faz

Guarda as preferências do gerenciador: idioma, tema, pasta dos programas, verificação automática, avisos e atualização automática. A tela também mostra a conta, a versão e como desinstalar.

## Regras

R1. Ajustes e padrões: `lang` (`auto`), `theme` (`auto`), `base` (vazio, que significa `~/SpecialistAgent`), `autoCheck` (ligado), `notify` (ligado), `autoUpdate` (ligado). `lastCheck` é só do agente.
R2. Ficam em `~/.specialist-agent/app-settings.json`.
R3. A chamada `settings` aceita só chaves conhecidas com valor válido: `lang` em `auto|pt|en`, `theme` em `auto|light|dark`, `base` texto com menos de 1000 caracteres, os demais booleanos. O resto é ignorado.
R4. Trocar `base` vale na hora para as próximas instalações, para o scan de pastas e para a pasta de exportação para a web. Vazio volta ao padrão. Um `base` gravado no arquivo vale desde o início do agente.
R5. A pasta é escolhida por diálogo nativo: PowerShell no Windows, `osascript` no Mac, `zenity` ou `kdialog` no Linux. Sem nenhum, nada acontece. O título do diálogo segue o idioma da chamada.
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
- `apps/gerenciador/src/agente/rpc.ts:56` — validação dos ajustes; `:196` chamada `settings`, `:219` `pickFolder`
- `apps/gerenciador/src/agente/sistema.ts:179` — diálogo de pasta
- `apps/gerenciador/src/agente/lang.ts:8` — regra do idioma e textos do agente
- `apps/gerenciador/src/agente/inicio.ts:48` — `base` no início; `:54` idioma do sistema e por chamada; `:116` troca de versão sem janela
- `apps/gerenciador/src/agente/controller.ts:195` — verificação automática
- `apps/gerenciador/src/agente/atualizacao.ts:140` — troca de versão sem perguntar
- `apps/gerenciador/src/interface/src/features/settings/SettingsScreen.tsx:48` — a tela
- `apps/gerenciador/src/interface/src/lib/avisos.ts:6` — permissão e notificação; pedido no clique em `apps/gerenciador/src/interface/src/state/actions.ts:16`, notificação em `apps/gerenciador/src/interface/src/state/events.ts:25`
- `apps/gerenciador/src/interface/src/App.tsx:16` — `data-theme` e `lang` no `<html>`

## Testes

- `apps/gerenciador/tests/agente/agente.test.ts` — só ajustes conhecidos e válidos; troca de versão sozinha só sem ninguém usando.
- `apps/gerenciador/tests/agente/core.test.ts` — idioma pela lista e pelo fuso, inclusive `en-US` com fuso do Brasil.
- `apps/gerenciador/tests/agente/textos.test.ts` — mesmas chaves nos dois idiomas; nenhum "em breve".
- `apps/gerenciador/tests/interface/app.test.tsx` — trocar o idioma muda os textos.
- Sem teste para os avisos (R8, R16), a verificação automática (R18) e o `lang` do `<html>` (R15).

## Falhas conhecidas

- A pasta base muda sem a chave da janela e sem conferir se existe, se é gravável ou se é um caminho absoluto. `apps/gerenciador/src/agente/rpc.ts:59`, `:196`
- `pickFolder` também roda sem a chave da janela. `apps/gerenciador/src/agente/rpc.ts:219`
- O diálogo de pasta roda com `spawnSync`, com limite de 10 minutos. Enquanto está aberto, o servidor, os eventos e a fila param. `apps/gerenciador/src/agente/sistema.ts:107`
- Trocar a pasta base não move o que já foi instalado: as pastas antigas somem da lista de instalados. Também não faz um novo scan: a lista só muda no próximo. `apps/gerenciador/src/agente/rpc.ts:199`
- O arquivo de ajustes é lido sem validação: um `base` inválido gravado à mão vale no início, e booleano inválido passa. `set` só corrige `lang` e `theme`. `apps/gerenciador/src/agente/store.ts:11`, `:19`; `apps/gerenciador/src/agente/inicio.ts:48`
- Ligar/desligar, remover e voltar versão começam tarefa sem pedir a permissão de aviso: sem a permissão já dada, essas tarefas não notificam. `apps/gerenciador/src/interface/src/state/actions.ts:118`, `:131`; `apps/gerenciador/src/interface/src/state/request-actions.ts:46`
