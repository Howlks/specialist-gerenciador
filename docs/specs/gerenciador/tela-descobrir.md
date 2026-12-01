# Tela Descobrir

> Estado: pronto · Área: gerenciador

## O que faz

Mostra o catálogo inteiro dentro do gerenciador, com o mesmo filtro do site. A diferença é que aqui o filtro sabe o que está instalado e o que cabe neste computador. A regra do filtro fica em `packages/core/src/filtros.ts`.

## Regras

R1. Usa as mesmas funções do site: `filtrar`, `entradasDeItens`, `valoresDaFaceta`, `paraParams` e `deParams`.
R2. Barra: busca, ordem (as `ORDENS` do núcleo), chip "Roda no meu PC" com contagem e botão "Filtros (n)". O botão "Limpar tudo" só aparece com filtro ativo ou busca, e mantém a ordem.
R3. O painel abre sozinho se já há filtro marcado ao entrar; senão, a lista vem primeiro.
R4. Grupos, nesta ordem: estado, tipo, alvo, uso, sistema, placa, ambiente, segurança, mídia, tamanho, rede, acesso, categoria, licença, linguagem. Grupo sem nenhum valor some do painel.
R5. Cada valor mostra a contagem. Valor com zero fica desligado.
R6. Em categoria, licença e linguagem só aparecem valores com resultado ou já marcados.
R7. Faixas: estrelas de e até, contribuidores mínimos, dias desde a última mudança, e "aceita apoio". "Estrelas de" e "dias" mostram a contagem em cada opção; "estrelas até" e contribuidores não.
R8. O filtro fica no `#` da janela: `#descobrir?<parâmetros>`, ou `#descobrir` puro sem filtro. A troca usa `history.replaceState` e não cria entrada no histórico. Recarregar ou guardar o link abre a tela com ele.
R9. Abrir a janela já com `#descobrir…` começa nesta tela.
R10. "Estado" tem `instalado`, `nao` e `atualizar`, pelo scan e pela última verificação. Item com atualização casa também com `instalado`.
R11. "Não cabe": o veredito do PC é "não roda", ou o item pede mais disco que o livre. Sem disco livre lido, o disco é ignorado. Sem PC lido, o veredito é "configure seu PC" e o item só sai pelo disco.
R12. A data de referência dos filtros de tempo é o `atualizadoEm` do catálogo.
R13. Cartão: nome, marcas (oficial, novo, uso avançado), tipo, estrelas, selo de segurança, resumo, veredito do PC e "Instalar" ou "Instalado".
R14. "Novo" é o item com menos estrelas que o `limiteEstrelas` do catálogo (500 por padrão). Aqui os novos aparecem sempre; não há o "escondidos · mostrar" do site. Um link com `novos=1` liga o filtro, que conta em "Filtros (n)" e aparece na barra como o chip "Mostrar projetos novos" marcado; clicar nele desliga o filtro e o chip some.
R15. "Instalar" abre o plano. Clicar no cartão abre a gaveta do item.
R16. A contagem de resultados é anunciada (`aria-live`).
R17. Sair da tela limpa o `#`, mas o filtro continua guardado. Ao voltar, o `#` é reescrito e o painel abre se houver filtro.

## Arquivos

- `apps/gerenciador/src/interface/src/features/discover/DiscoverScreen.tsx:97` — a tela
- `apps/gerenciador/src/interface/src/features/discover/DiscoverScreen.tsx:89` — filtro no `#`
- `apps/gerenciador/src/interface/src/features/discover/DiscoverScreen.tsx:32` — o cartão
- `apps/gerenciador/src/interface/src/state/store.ts:124` — leitura do `#descobrir`
- `apps/gerenciador/src/interface/src/hooks/useVerdict.ts` — veredito do PC
- `apps/gerenciador/src/interface/src/lib/verdict.ts:12` — regra do veredito na janela
- `packages/core/src/filtros.ts` — o filtro
- `packages/core/src/filtros-textos.ts:85` — textos do filtro ("Limpar tudo", "Filtros")

## Testes

- `apps/gerenciador/tests/interface/descobrir.test.tsx` — grupos com contagem, valores que somam, estado no computador, "Limpar tudo"; o link `#descobrir` abre com o filtro.
- `apps/gerenciador/tests/interface/app.test.tsx` — instalar pelo Descobrir até a Fila.
- `apps/gerenciador/tests/interface/telas-instalados-descobrir.test.tsx` — o chip de novos aparece com o filtro ligado e o desliga (R14).

## Falhas conhecidas

- A regra do veredito está copiada na janela e diverge do núcleo. Mac sem RAM informada: o núcleo devolve `none` ("Informe a memória do Mac", `packages/core/src/hardware.ts:213`); a janela calcula memória 0 e devolve `no` ou o veredito de CPU (`apps/gerenciador/src/interface/src/lib/verdict.ts:22`). Assim "Roda no meu PC" tira itens que o núcleo não tiraria.
- O selo de segurança só informa. Um item com `risco` instala pelo mesmo botão: o plano só pede confirmação para uso avançado (`apps/gerenciador/src/interface/src/features/plan/PlanModal.tsx:41`).
- O `#descobrir` se perde ao entrar por `/entrar`: o servidor corta o `#` do destino (`apps/gerenciador/src/agente/servidor.ts:347`; veja `sessao-e-chave-da-janela.md`).
- Valor marcado que fica com contagem 0 está ligado e desligado ao mesmo tempo: não dá para desmarcar, só pelo "Limpar tudo" (`apps/gerenciador/src/interface/src/features/discover/DiscoverScreen.tsx:138`).
- Não há recomendação por tarefa: a busca é por texto e facetas.
