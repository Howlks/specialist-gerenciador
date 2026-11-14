# Comunidade

> Estado: parcial · Área: site

## O que faz
Vitrine de packs enviados pela comunidade e aprovados pela curadoria.
O envio é uma issue no GitHub com o código do setup. Hoje a vitrine está vazia (`data/comunidade.json` sem packs).

## Regras
R1. A vitrine lê `data/comunidade.json` na hora do build. Quem gera o arquivo é `scripts/comunidade.mjs` (spec de operação).
R2. O navegador confere de novo cada pack: título, link que começa com `https://github.com/` e pelo menos um item do catálogo.
R3. Itens fora do catálogo são tirados. Pack que fica sem item some.
R4. O avatar só aparece se vier de `https://avatars.githubusercontent.com/`.
R5. O título é cortado em 80 caracteres.
R6. "Usar este pack" soma os itens ao Meu setup.
R7. "Ver a issue" abre o link do GitHub em outra aba.
R8. A página inicial mostra até 4 packs. A página de packs mostra todos.
R9. Vitrine vazia mostra o convite para enviar o primeiro setup.
R10. "Enviar meu setup" abre uma issue nova com o modelo `pack.yml`, o código do setup e os nomes dos itens preenchidos.
R11. Com o setup vazio, o botão avisa e leva para `/explorar`.
R12. O repositório da issue vem de `comunidade.repositorio` no config. Vazio ou inválido cai em `Howlks/specialist-agent`.
R13. Comentários por item usam o giscus (ver [gaveta-do-item.md](gaveta-do-item.md)).

## Arquivos
- `apps/web/src/features/comunidade/dados.ts:17` — conferência no navegador
- `apps/web/src/features/comunidade/Comunidade.tsx` — vitrine
- `apps/web/src/features/comunidade/enviar.ts:11` — link da issue
- `apps/web/src/features/comunidade/BotaoEnviar.tsx:18` — botão de enviar

## Testes
- `apps/web/test/logica.test.ts` — repositório padrão, link da issue, conferência no navegador
- `apps/web/test/comunidade.test.ts` — script que gera a vitrine
- `apps/web/test/componentes.test.tsx` — vitrine vazia

## Falhas conhecidas
- O envio depende de o repositório ser público: em repositório privado a issue pede login com acesso.
- Um pack aprovado só aparece no site depois do próximo build.
