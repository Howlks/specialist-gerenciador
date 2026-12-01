# Gaveta de detalhes, segurança e mídia

> Estado: parcial · Área: gerenciador

## O que faz

A gaveta lateral mostra tudo sobre uma coisa instalada ou um item do catálogo: situação, ações, números, segurança, prévia e vídeos. A prévia está pronta no código, mas nenhum item do catálogo tem prévia hoje.

## Regras

R1. A gaveta abre por uma coisa instalada (chave) ou por um item do catálogo (id), nunca pelos dois. Pela chave, com item do catálogo ligado, mostra a parte do instalado e depois a do catálogo. Pelo id, mostra só a parte do catálogo, mesmo com o item instalado.
R2. Cabeçalho: nome, tipo, oficial, uso avançado, desligado e estrelas.
R3. Parte do instalado: situação com a hora da verificação; botões ligar ou desligar, atualizar, abrir pasta e remover, conforme as permissões.
R4. Remover sempre abre o modal de confirmação, que diz o que acontece com aquele tipo.
R5. Ações de versão: voltar versão, ignorar a versão nova, voltar a avisar e novidades (veja `rollback-skip-whats-new.md`).
R6. Números: versão, usos em 30 dias, último uso, tokens, instalado em, atualizado em.
R7. Os tokens de um plugin vêm de `claude plugin details <nome>` (30 s), lidos de "Always-on: ~N tok". São buscados uma vez por sessão, ao abrir pela chave; se a busca falha, fica a estimativa do scan e não há nova tentativa. Skill usa a estimativa do scan.
R8. "Onde fica" mostra o caminho. "O que tem dentro" lista até 18 skills, comandos e agentes do plugin.
R9. Bloco "Na web" aparece para o que tem skills (veja `on-the-web.md`).
R10. Parte do catálogo: o que faz, aviso de uso avançado, prévia, vídeos, poderes, números (estrelas, contribuidores, licença, último push, nível e ambientes), segurança, veredito do PC, como usar, nota e packs que o contêm.
R11. Ações do catálogo: "Instalar" e "Já tenho" (não instalado), "Gerenciar" (aberta pelo id de um item instalado; reabre a gaveta pela chave) e link do GitHub.
R12. Segurança: o selo, a data da análise, as 8 checagens (passou, falhou ou sem dado), os achados, o "bom saber" (achados `info`), a nota da curadoria e o link "como analisamos". Sem `seg` ou sem nível, a seção não aparece. Os textos do selo (`seg.*` e o subtítulo de Descobrir, `disc.sub`) dizem "Analisado" ("Analyzed") e "análise" ("analysis"), nunca verificado, seguro ou garantido; o filtro do selo (`packages/core/src/filtros-textos.ts`) também.
R13. O nível mostrado é o revisado pela curadoria, quando existe; senão o automático.
R14. Com veredito "não roda", aparece a oferta de nuvem (se o feed traz o afiliado). Com veredito `addon`, o bloco do PC não aparece.
R15. Prévia: tarefa, imagem antes e depois, clipe opcional (mudo, sem tocar sozinho, `preload="none"`) e crédito. Os arquivos vêm de `<site do catálogo> + src`. Licença `proprio` aparece como "feitas pelo Specialist Agent, CC BY 4.0".
R16. Sem prévia, mostra um vazio honesto com um resumo do item ou do pack.
R17. Vídeos de criadores: só YouTube e Instagram; link fora desse formato some. Os do idioma da tela vêm primeiro. O `iframe` do player só entra depois do clique. Sempre com link para o original e para o canal.
R18. `Esc`, o botão fechar e o clique no fundo fecham a gaveta. Trocar de tela também. Com um modal aberto, `Esc` fecha só o modal.
R19. Coisa instalada sem item do catálogo mostra "O que ele faz" com a descrição dela.
R20. "Como usar" troca `{TORCH}` por `cuda` (placa nvidia, fora do mac) ou `cpu`.
R21. Confirmar instalação, remover, voltar versão, atualizar tudo, confirmar ação em lote e gerar "Na web" fecham a gaveta.

## Arquivos

- `apps/gerenciador/src/interface/src/features/drawer/ItemDrawer.tsx:10` — a gaveta
- `apps/gerenciador/src/interface/src/features/drawer/EntryDetails.tsx:20` — parte do instalado
- `apps/gerenciador/src/interface/src/features/drawer/CatalogDetails.tsx:18` — parte do catálogo
- `apps/gerenciador/src/interface/src/features/drawer/SecuritySection.tsx:14` — segurança
- `apps/gerenciador/src/interface/src/features/midia/Midia.tsx:13` — prévia e vídeos
- `apps/gerenciador/src/interface/src/state/actions.ts:33` — abrir, fechar e buscar tokens
- `apps/gerenciador/src/interface/src/App.tsx:26` — atalho `Esc`
- `apps/gerenciador/src/agente/claude.ts:176` — tokens do plugin
- `packages/core/src/midia.ts` — regras de vídeo e player

## Testes

- `apps/gerenciador/tests/interface/app.test.tsx` — a linha abre a gaveta e o `Esc` fecha.
- `apps/gerenciador/tests/interface/midia.test.tsx` — vazio honesto e vídeo só no clique.
- `apps/gerenciador/tests/agente/midia.test.ts` — política de conteúdo para frames e prévia.
- `apps/gerenciador/tests/interface/regressoes.test.tsx` — títulos sem pular nível.
- `apps/gerenciador/tests/agente/textos.test.ts` — títulos da gaveta não se repetem.
- `apps/gerenciador/tests/interface/textos-e-ci.test.ts` — textos do selo, nos dois idiomas e no filtro do core, sem verificado, seguro nem garantido (R12).

## Falhas conhecidas

- Nenhum item tem `previa` e a pasta `apps/web/public/previas/` não existe: só o vazio aparece.
- O `src` da prévia é colado ao site sem conferir. Um `src` sem barra inicial mudaria o endereço. `apps/gerenciador/src/interface/src/features/midia/Midia.tsx:31` (suspeita; a CSP limita o estrago)
- A prévia usa `siteUrl(catalog)`, que vem de `site` do feed (`apps/gerenciador/src/interface/src/lib/catalog.ts:57`), mas a CSP só aceita `ORIGEM_SITE` (`apps/gerenciador/src/agente/servidor.ts:37-44`). Com outro `site` no feed, a prévia não carrega. Hoje os dois são iguais.
- A segurança só informa. Não há botão de "ver o relatório", nem o commit analisado ao lado do que está instalado.
- Para uma coisa instalada fora do catálogo, não há nenhuma informação de segurança.
