# Pack compartilhado

> Estado: planejado · Área: site

## O que faz

Hoje o link `?setup=<código>` soma os itens ao setup de quem abre, sem mostrar o que veio e sem perguntar. A página `/pack` passa a abrir o código como um pack: mostra o que ele traz e o selo de cada item, e só põe no setup quando a pessoa aceita. É a página que se manda para um amigo.

## Regras

R1. Rota `/pack`, no grupo `(site)`, sem conteúdo próprio no build: o código é lido de `?c=<código>` no navegador. Aceita `SA-`, `PLUG-` e `PAC-` pela leitura do core (`site/setup-code-and-sharing.md` R2 e R3). `SAP-` entra com nome e nota quando `planned/shared-profiles.md` existir.
R2. Código que o core não lê, ou sem nenhum id do catálogo, mostra `import.bad` e o campo de colar. Nada entra no setup.
R3. Com ids válidos, a página mostra: quantos itens são; cada item com nome, tipo, selo efetivo e a marca de uso avançado; as dependências como "e mais N que eles pedem"; o veredito do PC e os avisos de uso avançado. Id que não existe no catálogo de hoje vira a contagem "N itens deste código não existem mais".
R4. Item com selo efetivo `risco` aparece marcado e não entra no setup por este caminho. A página diz quantos ficaram de fora e que código de outra pessoa não traz item em `risco`, como em `planned/shared-profiles.md` R18.
R5. "Pôr no meu setup" soma os itens, menos os de R4, com o aviso `toast.setupLink`. Itens que já estavam não repetem (`site/setup-code-and-sharing.md` R9). "Agora não" não muda nada. Nada entra sem o clique.
R6. `?setup=<código>`, em qualquer página do grupo `(site)`, deixa de somar direto: leva a `/pack?c=<código>`, uma vez por carga. Muda `site/setup-code-and-sharing.md` R14 a R16.
R7. "Compartilhar" no Meu setup passa a gerar `<origem>/pack?c=<código>`. Muda `site/setup-code-and-sharing.md` R5.
R8. A página não faz pedido de rede com o código e não o guarda no navegador: ele fica só na URL, que continua igual depois de aceitar ou recusar, para a pessoa poder mandar adiante.
R9. Título fixo, `noindex` e fora do sitemap. A imagem de compartilhamento é a padrão (`/og.png`): site estático não gera imagem por código.
R10. Todo texto novo existe em português e inglês e não usa "seguro", "segura", "safe" nem "secure".

## Arquivos

- `apps/web/src/app/(site)/pack/page.tsx` (novo) — rota e metadados (R1, R9)
- `apps/web/src/features/packs/PackRecebido.tsx` (novo) — prévia, itens de fora, aceitar e recusar (R2 a R5, R8)
- `apps/web/src/lib/codigos.ts:9` — `idsDoCodigo` passa a devolver também os ids que o catálogo não tem (R3)
- `packages/core/src/codes.ts:6` — leitura dos prefixos (R1)
- `apps/web/src/features/layout/EfeitosDeUrl.tsx:41` — `?setup=` leva à página nova (R6)
- `apps/web/src/features/setup/Compartilhar.tsx:10` — link novo (R7)
- `apps/web/src/features/setup/useSetup.ts:26` — `adicionar` e os avisos (R5)
- `apps/web/src/features/packs/ImportarCodigo.tsx:16` — campo de colar, reaproveitado em R2

## Testes

- `apps/web/test/pack-recebido.test.tsx` (novo) — código inválido e código sem id do catálogo; prévia com selo e uso avançado; contagem de ids que não existem mais; item em `risco` de fora; aceitar soma, recusar não muda nada; `fetch` falso que falha sem ser chamado; URL igual depois do clique (R1 a R5, R8).
- `apps/web/test/logica.test.ts` — `?setup=` vira `/pack?c=` uma vez só; link do Compartilhar (R6, R7).
- `apps/web/test/legal.test.ts:89` — `/pack` fora do sitemap (R9). `apps/web/test/textos.test.ts` — textos novos nos dois idiomas (R10).

## Falhas conhecidas

- Hoje `?setup=` soma os itens sem perguntar e sem mostrar o selo (`apps/web/src/features/layout/EfeitosDeUrl.tsx:36`).
- A caixa de compartilhar, o `?setup=` e o campo de colar não têm teste (`site/setup-code-and-sharing.md`, "Testes").
- O código `SA-` leva só a lista de itens: sem nome, nota nem autor. Quem recebe vê "Pack compartilhado" e a lista.
- Link antigo já enviado continua valendo, mas passa a pedir o aceite (R6).
- Fora desta spec: nome, nota e o que fica ligado ou guardado (`planned/shared-profiles.md`); capa escolhida por quem envia; receber o código pelo gerenciador (`site/one-click.md`).
