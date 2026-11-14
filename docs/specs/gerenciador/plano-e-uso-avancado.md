# Plano de instalação e uso avançado

> Estado: pronto · Área: gerenciador

## O que faz

Antes de instalar, a janela mostra o plano: o que entra, o que falta no computador, os avisos e todos os comandos. Só o clique em "Instalar" põe a tarefa na fila. Itens de uso avançado exigem que a pessoa marque que leu os avisos.

## Regras

R1. O plano abre por: Descobrir, gaveta, Packs, sugestões, escolhidos no site, aviso de falta do `claude`, e pedidos externos.
R2. Ids repetidos são unidos. Ids fora do catálogo viram um aviso; com todos fora, o plano não abre.
R3. Enquanto o agente monta o plano, o modal mostra "carregando". Se falhar, fecha e avisa.
R4. Cada item aparece com um estado: entra (com "vem junto de X" quando é dependência), passo manual, ou pulado (com o motivo).
R5. Pré-requisitos: cada ferramenta com "tem", "falta (será instalada)" ou "não sei", e a explicação no `title`.
R6. Avisos: não roda neste PC, roda no limite, baixa modelos grandes, projeto novo (menos estrelas que o limite do catálogo).
R7. "Ver os comandos (n)" lista tudo o que vai rodar, por item. `(terminal) $` marca o que a pessoa roda à mão; `→` marca páginas; `i` marca notas.
R8. O subtítulo diz a origem: do site, de um link, ou a pasta base.
R9. O rodapé leva o texto legal do plano.
R10. "Instalar (n)" fica desligado sem item ativo.
R11. Uso avançado: item marcado `avancado`, ou pack marcado que vale para o item.
R12. Um pack marcado vale para um item quando o item só existe em packs marcados.
R13. O plano avisa de um pack marcado quando: vale para algum item ativo, ou o pack vem inteiro no plano (mesmo com itens já instalados e pulados).
R14. O aviso lista o risco de cada pack e de cada item e, quando o item abre uma porta de rede, o aviso de rede.
R15. Com qualquer aviso de uso avançado, "Instalar" só liga depois de marcar "li os avisos".
R16. O mesmo aviso, sem a caixa, aparece na gaveta do item e no cartão do pack. Itens e packs marcados levam a marca "uso avançado".
R17. Confirmar fecha o modal, pede a permissão de avisos (se ligada) e vai para a Fila.
R18. Fechar o plano que veio do site ou de um link descarta o pedido pendente.

## Arquivos

- `apps/gerenciador/src/interface/src/features/plan/PlanModal.tsx:19` — conteúdo do plano
- `apps/gerenciador/src/interface/src/features/plan/planWarnings.ts:8` — avisos
- `apps/gerenciador/src/interface/src/features/advanced/AdvancedNotice.tsx:55` — aviso com a caixa "li os avisos"
- `apps/gerenciador/src/interface/src/lib/catalog.ts:13` — regras de uso avançado
- `apps/gerenciador/src/interface/src/state/actions.ts:37` — abrir e confirmar o plano
- `apps/gerenciador/src/agente/ops.ts:54` — plano no agente

## Testes

- `apps/gerenciador/tests/interface/app.test.tsx` — plano, confirmação e Fila; uso avançado no cartão e no plano; pack marcado com item sozinho.
- `apps/gerenciador/tests/interface/advanced.test.ts` — packs de uso avançado no plano (inteiro, item exclusivo, instalado em parte).

## Falhas conhecidas

- "Li os avisos" é só da janela. O agente não confere: `install` com a chave da janela instala item de uso avançado sem a marca. `apps/gerenciador/src/agente/rpc.ts:125`
- O selo de segurança não entra no plano: item com `risco` não gera aviso nem bloqueio aqui.
- O plano não mostra de qual commit ou versão cada item vai ser instalado, porque nada é fixado.
- O plano não mostra o custo em tokens do que vai entrar no contexto.
