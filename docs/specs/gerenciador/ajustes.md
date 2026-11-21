# Ajustes

> Estado: pronto · Área: gerenciador

## O que faz

Guarda as preferências do gerenciador: idioma, tema, pasta dos programas, verificação automática, avisos e atualização automática. A tela também mostra a conta, a versão e como desinstalar.

## Regras

R1. Ajustes e padrões: `lang` (`auto`), `theme` (`auto`), `base` (vazio, que significa `~/SpecialistAgent`), `autoCheck` (ligado), `notify` (ligado), `autoUpdate` (ligado). `lastCheck` é só do agente.
R2. Ficam em `~/.specialist-agent/app-settings.json`.
R3. A chamada `settings` aceita só chaves conhecidas com valor válido: `lang` em `auto|pt|en`, `theme` em `auto|light|dark`, `base` texto com menos de 1000 caracteres, os demais booleanos. O resto é ignorado.
R4. Trocar `base` vale na hora para as próximas instalações e para o scan de pastas. Vazio volta ao padrão.
R5. A pasta é escolhida por diálogo nativo: PowerShell no Windows, `osascript` no Mac, `zenity` ou `kdialog` no Linux. Sem nenhum, nada acontece.
R6. Idioma `auto`: usa o `Accept-Language` do navegador que chamou; sem ele, o idioma do sistema e o fuso. Português no Brasil ou com sistema em português; inglês fora.
R7. Tema: `light` e `dark` viram `data-theme` no `<html>`; `auto` segue o sistema.
R8. "Avisos": ao ligar, a janela pede a permissão de notificação do navegador. A permissão também é pedida no clique que começa uma tarefa.
R9. "Atualizar sozinho" só aparece quando o agente roda da instalação. Ligar com versão disponível começa o download.
R10. A linha da verificação automática mostra há quanto tempo foi a última.
R11. "Sobre": versão, situação da atualização, botão "Procurar agora" ou "Reiniciar e atualizar", e link do site.
R12. "Dados": abre `~/.specialist-agent`. "Desinstalar": mostra e copia `specialist-agent agente remover`.
R13. Os textos da janela existem em português e em inglês, com as mesmas chaves.

## Arquivos

- `apps/gerenciador/src/agente/store.ts:6` — padrões e gravação
- `apps/gerenciador/src/agente/rpc.ts:56` — validação dos ajustes
- `apps/gerenciador/src/agente/rpc.ts:196` — chamada `settings` e `pickFolder`
- `apps/gerenciador/src/agente/sistema.ts:179` — diálogo de pasta
- `apps/gerenciador/src/agente/lang.ts` — idioma do sistema e textos do agente
- `apps/gerenciador/src/agente/inicio.ts:53` — idioma por chamada
- `apps/gerenciador/src/interface/src/features/settings/SettingsScreen.tsx:48` — a tela
- `apps/gerenciador/src/interface/src/i18n/` — textos da janela

## Testes

- `apps/gerenciador/tests/agente/agente.test.ts` — só ajustes conhecidos e válidos.
- `apps/gerenciador/tests/agente/core.test.ts` — idioma pelo sistema e pelo fuso.
- `apps/gerenciador/tests/agente/textos.test.ts` — mesmas chaves nos dois idiomas; nenhum "em breve".
- `apps/gerenciador/tests/interface/app.test.tsx` — trocar o idioma muda os textos.

## Falhas conhecidas

- A pasta base muda sem a chave da janela e sem conferir se existe, se é gravável ou se é um caminho absoluto. `apps/gerenciador/src/agente/rpc.ts:59`
- O diálogo de pasta roda com `spawnSync`, com limite de 10 minutos. Enquanto está aberto, o servidor, os eventos e a fila param. `apps/gerenciador/src/agente/sistema.ts:107`
- Trocar a pasta base não move o que já foi instalado: as pastas antigas somem da lista de instalados.
