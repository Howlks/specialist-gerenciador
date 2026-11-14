# Tela Descobrir

> Estado: pronto · Área: gerenciador

## O que faz

Mostra o catálogo inteiro dentro do gerenciador, com o mesmo filtro do site. A diferença é que aqui o filtro sabe o que está instalado e o que cabe neste computador. A regra do filtro fica em `packages/core/src/filtros.ts`.

## Regras

R1. Usa as mesmas funções do site: `filtrar`, `entradasDeItens`, `valoresDaFaceta`, `paraParams` e `deParams`.
R2. Barra: busca, ordem (as ordens do núcleo), "cabe no meu PC" com contagem, botão "Filtros (n)" e "Limpar" (que mantém a ordem).
R3. O painel abre sozinho se já há filtro marcado ao entrar; senão, a lista vem primeiro.
R4. Grupos, nesta ordem: estado, tipo, alvo, uso, sistema, placa, ambiente, segurança, mídia, tamanho, rede, acesso, categoria, licença, linguagem.
R5. Cada valor mostra a contagem. Valor com zero fica desligado.
R6. Em categoria, licença e linguagem só aparecem valores com resultado ou já marcados.
R7. Faixas: estrelas de e até, contribuidores mínimos, dias desde a última mudança, e "aceita apoio".
R8. O filtro fica no `#` da janela: `#descobrir?<parâmetros>`. Recarregar ou guardar o link abre a tela com ele. Sair da tela limpa o `#`.
R9. Abrir a janela já com `#descobrir…` começa nesta tela.
R10. "Estado" usa o computador: `instalado` e `atualizar`, pelo scan e pela última verificação.
R11. "Não cabe": o veredito do PC é "não roda", ou o item pede mais disco que o livre.
R12. A data de referência dos filtros de tempo é o `atualizadoEm` do catálogo.
R13. Cartão: nome, marcas (oficial, novo, uso avançado), tipo, estrelas, selo de segurança, resumo, veredito do PC e "Instalar" ou "Você tem".
R14. "Novo" é o item com menos estrelas que o `limiteEstrelas` do catálogo (500 por padrão). Aqui os novos aparecem sempre; não há o "escondidos · mostrar" do site.
R15. "Instalar" abre o plano. Clicar no cartão abre a gaveta do item.
R16. A contagem de resultados é anunciada (`aria-live`).

## Arquivos

- `apps/gerenciador/src/interface/src/features/discover/DiscoverScreen.tsx:97` — a tela
- `apps/gerenciador/src/interface/src/features/discover/DiscoverScreen.tsx:89` — filtro no `#`
- `apps/gerenciador/src/interface/src/features/discover/DiscoverScreen.tsx:32` — o cartão
- `apps/gerenciador/src/interface/src/state/store.ts:114` — leitura do `#descobrir`
- `apps/gerenciador/src/interface/src/hooks/useVerdict.ts` — veredito do PC
- `apps/gerenciador/src/interface/src/lib/verdict.ts:12` — regra do veredito na janela
- `packages/core/src/filtros.ts` — o filtro

## Testes

- `apps/gerenciador/tests/interface/descobrir.test.tsx` — grupos com contagem, valores que somam, estado no computador, limpar; o link `#descobrir` abre com o filtro.
- `apps/gerenciador/tests/interface/app.test.tsx` — instalar pelo Descobrir até a Fila.

## Falhas conhecidas

- A regra do veredito está copiada na janela ("mesma regra do site e do CLI"). Pode divergir da do núcleo. `apps/gerenciador/src/interface/src/lib/verdict.ts:1` (suspeita: não comparei linha a linha)
- O selo de segurança só informa. Um item com `risco` instala pelo mesmo botão.
- O `#descobrir` se perde ao entrar por `/entrar` (veja `sessao-e-chave-da-janela.md`).
- Não há recomendação por tarefa: a busca é por texto e facetas.
