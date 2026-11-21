# Vitrine de perfis

> Estado: planejado · Área: site e operação

## O que faz

Para quem não sabe o que instalar: uma página `/perfis` com perfis por tarefa (web, vídeo, jogos, dados e escrita), uns curados no repositório e outros enviados pela comunidade. Cada cartão mostra a prévia (o que liga, o que guarda e o que instala), o custo de contexto, o selo de cada item e o "funcionou?" de quem usou. O site só mostra e entrega o comando: quem instala é `perfil importar`, que pergunta antes de gravar (`planejado/perfis-compartilhados.md`). Sem servidor, sem conta nova e sem contagem de uso. Constrói-se depois de `perfis-compartilhados.md` (R1 a R5 e R16 a R18) e de `conselheiro.md` R18, em três PRs: (1) R1, R2, R10, R12 a R14, R16 e R18, só com os curados; (2) R3 a R9, R11 e R15; (3) R17 e R19.

## Regras

**Perfis curados**
R1. `data/perfis.json` (novo) é `{ versao: 1, perfis: [{ id, tarefa, nome, nota, palavras[], categorias[], ligados[], guardados[], en: { nome, nota } }] }`: o formato de `perfis-compartilhados.md` R1 mais `tarefa` e o texto em inglês. Nasce com cinco perfis, um por tarefa `web`, `video`, `jogos`, `dados` e `escrita`, com id `<tarefa>-curado`.
R2. `scripts/perfis.mjs` (novo), chamado por `gerarDados` depois do catálogo público, para o build com a lista de erros quando: o perfil não passa em `decodePerfil(encodePerfil(p))` (mesmos limites de `perfis-compartilhados.md` R3); `tarefa` não é uma das cinco; `en.nome` não tem de 1 a 40 letras ou `en.nota` de 1 a 280; o id repete, é de perfil padrão (`perfisPadrao`) ou é `exportar`, `importar`, `fixar` ou `soltar`; um id de item não está no catálogo; um item tem selo efetivo `risco` (`nivelEfetivo`). Item de uso avançado pode entrar.

**Envio e curadoria da comunidade**
R3. `.github/ISSUE_TEMPLATE/perfil.yml` (novo), "Enviar um perfil": rótulo `perfil`, título `Perfil: `, campos `Código do perfil` (obrigatório, começa com `SAP-`; o texto manda rodar `npx specialist-agent perfil exportar <id>`), `Tarefa` (lista: `web`, `video`, `jogos`, `dados`, `escrita`, `outra`; obrigatório), `Para que serve` e as três caixas de `pack.yml`.
R4. A Action cria ou força o rótulo `perfil` e também roda por issue com `perfil`. `buscarIssues` ganha a opção `rotulos` (lista de rótulos aceitos; padrão `['pack', 'perfil']`) e guarda a issue aprovada com algum deles; `planejado/dicas-da-comunidade.md` R4 a usa com `['dica']`. Com `perfil` ela é perfil, mesmo com `pack`; sem lista de rótulos (formato de teste) é pack, como hoje. Muda `operacao/vitrine-da-comunidade.md` R1, R2, R12 e R19.
R5. `montarComunidade` devolve `{ versao: 1, packs, perfis }`. `packs` não muda. `perfis` vai do número mais alto ao mais baixo, com no máximo 100, cada um `{ numero, autor, url, criadoEm, tarefa, codigo, funcionou: { sim, nao } }`. Muda `operacao/vitrine-da-comunidade.md` R11.
R6. Para perfil valem as regras R2, R6, R7 e R8 de `operacao/vitrine-da-comunidade.md` e a do link de R4: issue aberta, aprovada, sem edição depois da aprovação por quem não aprovou, autor e avatar conferidos, link do GitHub. O título da issue não é guardado: o cartão usa o `nome` do código.
R7. O `codigo` é o primeiro `SAP-` do texto da issue que não vem colado a letra, número, `_` ou `-`, lido por `decodePerfil`. `forma` ou `versao` deixa o perfil de fora. Um id de `ligados` ou `guardados` fora de `data/catalogo.json` também o deixa de fora inteiro, porque `importar` o recusaria (`perfis-compartilhados.md` R12). O arquivo guarda o `encodePerfil` do que foi lido: campo que o leitor não conhece não fica.
R8. `tarefa` é o texto sob o título `### Tarefa` do corpo, em minúscula; fora das seis vira `outra`.
R9. `funcionou` conta as reações 👍 (`THUMBS_UP`) e 👎 (`THUMBS_DOWN`) da issue, lidas na consulta GraphQL que já existe (`reactions(content:)`, `totalCount`). Outra reação não conta; valor ausente ou inválido vale 0. As reações são relidas a cada execução, inclusive a diária, porque reação não dispara o evento. Nada é medido no site, no terminal nem no agente.

**Página**
R10. `/perfis` (grupo `(site)`) entra no cabeçalho (`nav.perfis`), no título da página e no `sitemap.xml`. Lista os curados e depois os da comunidade, do número mais alto ao mais baixo. Chips `Todas` e as cinco tarefas filtram; `outra` só aparece em `Todas`. `?tarefa=` escolhe o chip; valor fora da lista vale `Todas`. Sem perfil na tarefa, a tela diz isso e mostra "Enviar meu perfil", que abre uma issue nova com o modelo `perfil.yml` no repositório de `comunidade.repositorio` (`site/comunidade.md` R12).
R11. O navegador confere de novo (como `site/comunidade.md` R2): fica de fora o perfil da comunidade cujo `url` não começa com `https://github.com/`, cujo `codigo` `decodePerfil` não lê, com id fora do catálogo carregado ou com item de selo efetivo `risco`; `tarefa` inválida vira `outra`; o avatar segue `site/comunidade.md` R4.
R12. O cartão mostra nome, nota, tarefa, "Curado" ou "por <login>" com a data, quantos itens ligam e quantos ficam guardados, o custo (R14) e a prévia (R13). Tem "Copiar comando" (`npx specialist-agent perfil importar <código>`) e "Copiar código". O texto diz que vale só para o Claude Code e que o comando mostra a prévia de novo e pergunta antes de gravar. O cartão não instala, não grava e não faz pedido de rede. Nos curados o nome e a nota vêm no idioma da página; nos da comunidade, como a pessoa escreveu.
R13. `previaDoPerfil` (`packages/core/src/controlador/vitrine.ts`, novo, puro) devolve os itens `ligados` e `guardados` com o nome do catálogo, o selo (a função de `perfis-compartilhados.md` R18, com `sem selo`), a marca de uso avançado (`isAdvancedItem`) e as dependências dos ligados (R16 de lá) como "e mais N que eles pedem", mais a contagem de itens por selo.
R14. O custo é a soma de `tok` (`planejado/conselheiro.md` R18) dos itens ligados e das dependências deles, cada id uma vez; item guardado não pesa. Sai como `~N tokens sempre ligados`. Item sem `tok` vale 0 e o cartão diz quantos são; sem nenhum `tok`, diz "sem estimativa" no lugar do número.
R15. "Funcionou?" só nos da comunidade. Com `sim + nao` de 3 ou mais, o cartão diz "<sim> de <sim + nao> dizem que funcionou"; com menos, mostra "poucos votos" e os dois números. O link "Contar se funcionou" leva à issue e o texto diz que o voto é uma reação 👍 ou 👎 de quem tem conta no GitHub e não prova que a pessoa instalou.
R16. Os textos novos (`apps/web/src/lib/i18n/textos/perfis.ts`, novo) existem em português e inglês e não têm "seguro", "segura", "safe" nem "secure" (`planejado/seguranca-fase-2.md` R15). "Perfil" é o do controlador; o que o Drive guarda é "conta sincronizada".
R17. O campo de colar código de `/packs` lê `SAP-`: mostra a prévia e o comando de R12 e R13 e não soma nada ao Meu setup. `versao` mostra "atualize o Specialist Agent"; `forma` ou id fora do catálogo mostra `import.bad`. `SA-`, `PLUG-` e `PAC-` seguem como hoje.
R18. A página lê só `data/perfis.json` e `data/comunidade.json` do build: nenhum servidor, conta nova ou contagem de uso do perfil. `site/paginas-legais.md` não muda.
R19. Em "Ache o seu pack", o resultado com pack de tema `design`, `midia` ou `jogos` ganha o link "Ver perfis de <tarefa>" para `/perfis?tarefa=web`, `video` ou `jogos`. Muda `site/ache-o-seu-pack.md` R12.

## Arquivos

- `data/perfis.json`, `scripts/perfis.mjs` (novos) e `scripts/dados.mjs:37` — perfis curados e a conferência do build (R1, R2)
- `.github/ISSUE_TEMPLATE/perfil.yml` (novo) e `.github/workflows/comunidade.yml:26` e `:36` — formulário, filtro por rótulo e rótulo `perfil` (R3, R4)
- `scripts/comunidade.mjs:49` — `montarComunidade`; `:65` — consulta com `reactions`; `:110` — `buscarIssues` (R4 a R9)
- `packages/core/src/controlador/vitrine.ts` (novo), com `encodePerfil`, `decodePerfil` e `compartilhar.ts` de `perfis-compartilhados.md` — prévia e custo (R13, R14)
- `apps/web/src/app/(site)/perfis/page.tsx` e `apps/web/src/features/perfis/` (novos) — página, dados, cartão e chips (R10 a R15); `apps/web/src/features/comunidade/dados.ts:17` — modelo da conferência (R11)
- `apps/web/src/features/comunidade/enviar.ts:11` — `urlEnviarPerfil` ao lado de `urlEnviarPack` (R10)
- `apps/web/src/features/layout/Cabecalho.tsx:16`, `apps/web/src/features/layout/TituloPagina.tsx:11` e `apps/web/src/features/arquivos/publicos.ts:22` — rota (R10)
- `apps/web/src/features/packs/ImportarCodigo.tsx:16` — leitura de `SAP-` (R17); `apps/web/src/features/achar-pack/CartaoAchar.tsx:23` — link (R19)
- `apps/web/src/lib/i18n/textos/index.ts:11` — junta `perfis.ts` (R16); `CONTRIBUTING.md` e `docs/COMUNIDADE.md` — o envio de perfil

## Testes

- **Curados:** `apps/web/test/perfis-dados.test.ts` (novo) — o `data/perfis.json` real passa; um caso por erro de R2, com id `video`, item inexistente e item `risco` (R1, R2).
- **Comunidade:** `apps/web/test/comunidade.test.ts` — perfil válido vira a entrada de R5 com o código normalizado; `SAP-abc-SA-defg` não dá `SA-`; `forma`, `versao`, id fora do catálogo, edição depois da aprovação e `pack` e `perfil` juntos; `tarefa` com valor estranho vira `outra`; `funcionou` de `reactions` falsas; 101 perfis dão 100; `packs` igual ao de hoje (R4 a R9).
- **Prévia e custo:** `packages/core/test/vitrine.test.ts` (novo) — selos, uso avançado, dependências, soma de `tok` sem repetir id, item sem `tok` contado, guardado sem peso (R13, R14).
- **Página:** `apps/web/test/perfis.test.tsx` (novo) — chips e `?tarefa=`, estado vazio e o botão, os filtros de R11, cartão com comando e código copiados, "funcionou?" com 2 e com 5 votos, `fetch` falso que falha sem ser chamado, textos sem as palavras de R16 (R10 a R16, R18). `apps/web/test/componentes.test.tsx` — colar `SAP-` mostra a prévia, `SA-` segue somando ao setup, `versao` e `forma` avisam; o link do "Ache o seu pack" (R17, R19).

## Falhas conhecidas

- O campo de colar só lê `decodeCode` (`apps/web/src/lib/codigos.ts:10`) e mostra `import.bad` para `SAP-` (`apps/web/src/features/packs/ImportarCodigo.tsx:16-19`).
- `codigoDaIssue` usa `\b` e tira `SA-defg` de dentro de um `SAP-` (`scripts/comunidade.mjs:25`); o conserto é de `perfis-compartilhados.md` R7, e a leitura de R7 daqui não depende dele.
- A consulta e o filtro só olham `pack` (`scripts/comunidade.mjs:123`, `.github/workflows/comunidade.yml:26`), e `data/comunidade.json` não tem `perfis`.
- O catálogo não tem `tok`: o custo sai "sem estimativa" até `planejado/conselheiro.md` R18 entrar; só `ctx` existe, em 81 dos 144 itens.
- `dados` e `escrita` têm poucos itens: nas categorias de hoje só `docs` (3 itens: `anthropic-skills`, `anythingllm`, `graphify`) e `local`; a curadoria decide os itens antes do PR 1.
- suspeita: reação de GitHub se infla com contas novas e conta a do próprio autor; R15 só avisa que não prova uso, e o número fica sem mínimo de idade de conta.
- Depende de repositório público com issues, como a vitrine de packs (`operacao/vitrine-da-comunidade.md`).
- Fora desta spec: levar os perfis curados ao catálogo público, para o terminal e a janela os listarem (`perfil importar <id>`); a tela de perfis no gerenciador e o link `specialist-agent://` para importar, que seguem a confirmação na janela (`tela-de-perfis` R19 a R22; sem spec dona ainda).
- Fora desta spec: "funcionou?" nos perfis curados; perfis para Cursor e Codex (`perfis-compartilhados.md` R14); contar quantas vezes um perfil foi importado, que pediria a contagem opcional de `planejado/ranking-por-instalacao.md`.
