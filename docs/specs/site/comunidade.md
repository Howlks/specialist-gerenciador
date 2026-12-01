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
R6. "Usar este setup" soma os itens ao Meu setup. Itens que já estavam e itens repetidos no pack são ignorados.
R7. "Ver no GitHub" abre o link da issue em outra aba.
R8. A página inicial mostra até 4 packs. A página de packs mostra todos.
R9. Vitrine vazia mostra o convite para enviar o primeiro setup.
R10. "Enviar meu setup" abre uma issue nova com o modelo `pack.yml`, o código do setup e os nomes dos itens preenchidos.
R11. Com o setup vazio, o botão avisa e leva para `/explorar`.
R12. O repositório da issue vem de `comunidade.repositorio` no config. Tira `.git` e as barras do fim, e aceita `dono/repo` ou `https://github.com/dono/repo`. Vazio ou fora desse formato cai em `Howlks/specialist-gerenciador`.
R13. Comentários por item usam o giscus (ver [gaveta-do-item.md](gaveta-do-item.md)).
R14. Número de pack que não é número vira 0. Com número 0, a chave do cartão passa a ser a url.
R15. Com packs na vitrine, o botão "Enviar meu setup" e a nota aparecem abaixo da grade.
R16. Na página inicial, a seção tem o link "Ver packs" para `/packs`.
R17. O cartão mostra "por" e o login só com login preenchido, e a data de criação formatada só com data preenchida.
R18. O avatar ganha `s=44` na URL (`?s=44`, ou `&s=44` se a URL já tem `?`) e `referrerPolicy="no-referrer"`.
R19. O cartão lista os nomes dos itens do pack no idioma da página.
R20. Depois de somar, o aviso diz quantos itens entraram, com o título do pack. Se nenhum entrou, o aviso é `toast.already`.
R21. A issue nova já vem com o título "Pack: " (com espaço no fim).
R22. A lista de nomes inclui as dependências do setup e usa o nome do catálogo (`name`), sem tradução.

## Arquivos

- `apps/web/src/features/comunidade/dados.ts:17` — conferência no navegador
- `apps/web/src/features/comunidade/Comunidade.tsx:12` — cartão e vitrine
- `apps/web/src/features/comunidade/enviar.ts:5` — repositório e link da issue
- `apps/web/src/features/comunidade/BotaoEnviar.tsx:18` — botão de enviar
- `apps/web/src/features/setup/useSetup.ts:26` — somar os itens e o aviso
- `apps/web/src/features/inicio/Inicio.tsx:72` — seção da página inicial
- `apps/web/src/lib/config.ts:59` — repositório do config

## Testes

- `apps/web/test/logica.test.ts` — repositório padrão, link da issue, conferência no navegador
- `apps/web/test/comunidade.test.ts` — script que gera a vitrine
- `apps/web/test/componentes.test.tsx` — vitrine vazia

## Falhas conhecidas

- O envio depende de o repositório ser público: em repositório privado a issue pede login com acesso.
- Um pack aprovado só aparece no site depois do próximo build.
