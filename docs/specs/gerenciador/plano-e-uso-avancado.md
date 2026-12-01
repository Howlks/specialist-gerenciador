# Plano de instalação e uso avançado

> Estado: pronto · Área: gerenciador

## O que faz

Antes de instalar, a janela mostra o plano: o que entra, o que falta no computador, os avisos e todos os comandos. Só o clique em "Instalar" põe a tarefa na fila. Itens de uso avançado exigem que a pessoa marque que leu os avisos.

## Regras

R1. O plano abre por: Descobrir, gaveta, Packs, sugestões, escolhidos no site, aviso de falta do `claude`, e pedidos externos.
R2. Ids repetidos são unidos. Ids fora do catálogo viram um aviso, em qualquer origem (também a própria janela); com todos fora, o plano não abre.
R3. Enquanto o agente monta o plano, o modal mostra "carregando", sem botão de fechar (o Esc fecha). A resposta só entra se esse plano ainda está aberto: fechado ou trocado por outro modal, nada reabre nem é trocado. Se falhar, fecha o plano (só ele) e avisa.
R4. Cada item aparece com um estado: entra (com "vem junto porque X precisa" quando é dependência), passo manual, ou pulado (com o motivo).
R5. Pré-requisitos: cada ferramenta vira um chip com um ícone (certo quando tem, x quando falta, i quando não se sabe), o nome e, só quando falta, " · vou instalar". O ícone tem nome para o leitor de tela: "já tem", "falta" ou "não verificado" (em inglês, "already there", "missing" ou "not checked"). A explicação vai no `title`.
R6. Avisos: os do núcleo (`nucleo/plano-de-instalacao.md`, R15 e R22), que o agente manda com o tipo e os ids: risco na análise de segurança, não roda neste PC, roda no limite, não sei se roda, baixa modelos grandes, projeto novo (com o `limiteEstrelas` do catálogo no texto, 500 quando não vem) e versão do PyTorch. A janela só escreve o texto, em português ou em inglês, com os nomes no idioma dela. O aviso de risco não pede a marca "li os avisos" (R15 vale só para uso avançado). Na gaveta, o alerta de projeto novo e o ponto "popular" da segurança também levam o `limiteEstrelas` do catálogo.
R7. "Ver os comandos (n)" lista tudo o que vai rodar, por item. `(terminal) $` marca o que a pessoa roda à mão; `→` marca páginas; `i` marca notas.
R8. O subtítulo diz a origem: do site, de um link, ou a pasta base.
R9. O rodapé leva o texto legal do plano.
R10. "Instalar (n)" fica desligado sem item ativo.
R11. Uso avançado: item marcado `avancado`, ou pack marcado que vale para o item.
R12. Um pack marcado vale para um item quando o item só existe em packs marcados.
R13. O plano avisa de um pack marcado quando: vale para algum item ativo, ou o pack vem inteiro no plano (mesmo com itens já instalados e pulados).
R14. O aviso do plano lista o risco de cada pack da R13 e, para cada item ativo com a marca própria `avancado`, o risco e, quando há, o aviso de rede. Item que é de uso avançado só pelo pack não aparece nessa lista: o catálogo não deixa item sem a marca própria ter `risco` nem `rede` (`scripts/validar.mjs:41`), então não há aviso de rede dele que falte.
R15. Com qualquer aviso de uso avançado, "Instalar" só liga depois de marcar "li os avisos".
R16. A gaveta do item mostra o aviso completo, sem a caixa: o risco do item marcado, o risco de cada pack que vale para ele, a rede e o rodapé.
R17. O cartão do pack mostra outro aviso: o risco do pack marcado e "Tem item de uso avançado" com os nomes dos itens de marca própria.
R18. A marca "uso avançado" sai no item (Descobrir e gaveta) quando ele vale pela R11, e no pack quando ele é marcado ou tem algum item de marca própria.
R19. Confirmar pede a permissão de avisos (se ligada) e manda ao agente os ids pedidos e a marca "li os avisos". Com a tarefa criada, fecha o modal e a gaveta e vai para a Fila. Sem tarefa (403 `confirmar`), a janela não vai para a Fila (veja `confirmacao-na-janela.md`, R10 e R17).
R20. No `install`, o agente exige a chave da janela e monta o plano de novo com os ids recebidos. Com item ou pack de uso avançado nesse plano (a conta de R11 a R13, a mesma da janela) e sem a marca "li os avisos", a chamada falha com 400 `avisos`, sem tarefa. Plano sem uso avançado não pede a marca. Aceita, a chamada tira esses ids do pedido pendente de instalar (sem id sobrando, ele sai) e põe a tarefa na fila. O `plan` só lê e não exige a chave.
R21. Fechar o plano aberto pelo pedido pendente do agente descarta esse pedido, de qualquer origem (site, link, terminal ou conector). O plano da URL ou de um clique na janela não descarta nada. O pedido pendente cujo plano falha ou não abre (todos os ids fora) também sai do agente, depois do aviso.

## Arquivos

- `apps/gerenciador/src/interface/src/features/plan/PlanModal.tsx:18` — conteúdo do plano
- `apps/gerenciador/src/interface/src/features/plan/planWarnings.ts:6` — texto dos avisos; `apps/gerenciador/src/agente/ops.ts:82` — os avisos do núcleo no plano
- `apps/gerenciador/src/interface/src/features/advanced/AdvancedNotice.tsx:10` — avisos da gaveta, do cartão do pack e do plano (com a caixa, linha 55)
- `apps/gerenciador/src/interface/src/lib/catalog.ts:13` — regras de uso avançado; `packages/core/src/catalog.ts:300` — a conta do plano, uma só para a janela e o agente
- `apps/gerenciador/src/interface/src/features/packs/PacksScreen.tsx:36` — marca e aviso no cartão do pack
- `apps/gerenciador/src/interface/src/state/actions.ts:45` — abrir o plano; `:138` — fechar; `:221` — confirmar
- `apps/gerenciador/src/agente/rpc.ts:129` — `plan`; `:133` — `install`, com a marca "li os avisos"
- `apps/gerenciador/src/agente/ops.ts:56` — plano no agente

## Testes

- `apps/gerenciador/tests/interface/app.test.tsx` — plano, confirmação e Fila; marca no cartão do item e caixa no plano; pack marcado com item sozinho.
- `apps/gerenciador/tests/interface/advanced.test.ts` — packs de uso avançado no plano (inteiro, item exclusivo, instalado em parte).
- `apps/gerenciador/tests/agente/confirmacao.test.ts:166` — `install` de uso avançado sem a marca falha com `avisos` e não cria tarefa; com a marca, roda (R20).
- `apps/gerenciador/tests/interface/janela.test.tsx:98` — confirmar com 403 não vai para a Fila, e a chamada leva a marca (R19).
- `apps/gerenciador/tests/interface/plano-de-instalacao.test.tsx` — avisos de risco, `none`, PyTorch e projeto novo com o limite do catálogo; ponto "popular" da gaveta com o limite, nos dois idiomas (R6); nome do ícone de cada pré-requisito para o leitor de tela (R5).
- `apps/gerenciador/tests/agente/plano-de-instalacao.test.ts` — o plano do agente leva os avisos do núcleo (R6).
- `apps/gerenciador/tests/interface/pedidos-e-modais.test.tsx` — fechar o plano do pedido pendente de origem `app` o descarta; o da URL não; o do pedido pendente que falha descarta e o de um clique na janela não (R21); a resposta que chega depois de fechar não reabre nem troca outro modal, e o erro não fecha modal alheio (R3).
- Sem teste: aviso da gaveta e do cartão do pack (R16, R17).

## Falhas conhecidas

- A marca do pack e o aviso do cartão contam só itens de marca própria; a marca do item conta também o pack. As duas regras divergem. `apps/gerenciador/src/interface/src/features/packs/PacksScreen.tsx:36`, `apps/gerenciador/src/interface/src/lib/catalog.ts:26`
- suspeita: o agente remonta o plano no `install`; se o PC ou o catálogo mudou desde que o plano foi mostrado, o que roda pode diferir do que a pessoa viu. `apps/gerenciador/src/agente/rpc.ts:135`
- O modal "carregando" não tem como cancelar se o agente demorar. `apps/gerenciador/src/interface/src/features/plan/PlanModal.tsx:100`
- O plano não mostra de qual commit ou versão cada item vai ser instalado, porque nada é fixado.
- O plano não mostra o custo em tokens do que vai entrar no contexto.
