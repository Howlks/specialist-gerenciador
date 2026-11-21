# Gaveta de detalhes, segurança e mídia

> Estado: parcial · Área: gerenciador

## O que faz

A gaveta lateral mostra tudo sobre uma coisa instalada ou um item do catálogo: situação, ações, números, segurança, prévia e vídeos. A prévia está pronta no código, mas nenhum item do catálogo tem prévia hoje.

## Regras

R1. A gaveta abre por uma coisa instalada (chave) ou por um item do catálogo (id). Com os dois, mostra a parte do instalado e depois a do catálogo.
R2. Cabeçalho: nome, tipo, oficial, uso avançado, desligado e estrelas.
R3. Parte do instalado: situação com a hora da verificação; botões ligar ou desligar, atualizar, abrir pasta e remover, conforme as permissões.
R4. Remover sempre abre o modal de confirmação, que diz o que acontece com aquele tipo.
R5. Ações de versão: voltar versão, ignorar a versão nova, voltar a avisar e novidades (veja `voltar-ignorar-novidades.md`).
R6. Números: versão, usos em 30 dias, último uso, tokens, instalado em, atualizado em.
R7. Os tokens de um plugin vêm de `claude plugin details <nome>` (30 s), lidos de "Always-on: ~N tok". São buscados uma vez, ao abrir a gaveta. Skill usa a estimativa do scan.
R8. "Onde fica" mostra o caminho. "O que tem dentro" lista até 18 skills, comandos e agentes do plugin.
R9. Bloco "Na web" aparece para o que tem skills (veja `na-web.md`).
R10. Parte do catálogo: o que faz, aviso de uso avançado, prévia, vídeos, poderes, números do GitHub, segurança, veredito do PC, como usar, nota e packs que o contêm.
R11. Ações do catálogo: "Instalar" e "Já tenho" (não instalado), "Gerenciar" (instalado) e link do GitHub.
R12. Segurança: o selo, a data da verificação, as 8 checagens (passou, falhou ou sem dado), os achados, o "bom saber" (achados `info`), a nota da curadoria e o link "como verificamos".
R13. O nível mostrado é o revisado pela curadoria, quando existe; senão o automático.
R14. Com veredito "não roda", aparece a oferta de nuvem (se o feed traz o afiliado).
R15. Prévia: tarefa, imagem antes e depois, clipe opcional (mudo, sem tocar sozinho, `preload="none"`) e crédito. Os arquivos vêm de `<site do catálogo> + src`.
R16. Sem prévia, mostra um vazio honesto com um resumo do item ou do pack.
R17. Vídeos de criadores: só YouTube e Instagram. O `iframe` do player só entra depois do clique. Sempre com link para o original e para o canal.
R18. `Esc` e o botão fechar fecham a gaveta. Trocar de tela também.

## Arquivos

- `apps/gerenciador/src/interface/src/features/drawer/ItemDrawer.tsx:10` — a gaveta
- `apps/gerenciador/src/interface/src/features/drawer/EntryDetails.tsx:20` — parte do instalado
- `apps/gerenciador/src/interface/src/features/drawer/CatalogDetails.tsx:18` — parte do catálogo
- `apps/gerenciador/src/interface/src/features/drawer/SecuritySection.tsx:14` — segurança
- `apps/gerenciador/src/interface/src/features/midia/Midia.tsx:13` — prévia e vídeos
- `apps/gerenciador/src/agente/claude.ts:167` — tokens do plugin
- `packages/core/src/midia.ts` — regras de vídeo e player

## Testes

- `apps/gerenciador/tests/interface/midia.test.tsx` — vazio honesto e vídeo só no clique.
- `apps/gerenciador/tests/agente/midia.test.ts` — política de conteúdo para frames e prévia.
- `apps/gerenciador/tests/interface/regressoes.test.tsx` — títulos sem pular nível.
- `apps/gerenciador/tests/agente/textos.test.ts` — títulos da gaveta não se repetem.

## Falhas conhecidas

- Nenhum item tem `previa` e a pasta `apps/web/public/previas/` não existe: só o vazio aparece.
- O `src` da prévia é colado ao site sem conferir. Um `src` sem barra inicial mudaria o endereço. `apps/gerenciador/src/interface/src/features/midia/Midia.tsx:31` (suspeita; a CSP limita o estrago)
- A segurança só informa. Não há botão de "ver o relatório", nem o commit analisado ao lado do que está instalado.
- Para uma coisa instalada fora do catálogo, não há nenhuma informação de segurança.
