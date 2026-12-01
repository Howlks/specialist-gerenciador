# Páginas legais e termo

> Estado: parcial · Área: site

## O que faz
Termos, privacidade, transparência e segurança, gerados no build a partir de `data/config.json`.
Cada idioma tem o seu endereço. O site também mostra o termo de responsabilidade e o aviso do topo.

## Regras
R1. Endereços: `/termos`, `/privacidade`, `/transparencia`, `/seguranca` e `/terms`, `/privacy`, `/transparency`, `/security`.
R2. Com `marca.url` no config, cada página tem `canonical` próprio e `hreflang` `pt-BR` e `en`, com `x-default` em português. Sem `marca.url`, sai sem `canonical` e sem `hreflang`. O menu sempre tem o link para a mesma página no outro idioma, com `hrefLang` e `lang`.
R3. O responsável (nome, CNPJ, e-mail) vem do config. Mudar lá atualiza todas as páginas.
R4. Sem e-mail no config, o contato vira o texto fixo "pelos canais do projeto no GitHub" ("through the project's channels on GitHub"), sem link.
R5. Seções opcionais da privacidade: Cursos entra com a área do aluno ligada (`cursos.supabaseUrl`) ou com algum vídeo de aula; Conta Google, com `googleClientIdWeb` ou `googleClientIdDesktop`; Comentários, com os quatro campos do giscus. Nos termos, Cursos entra com a área do aluno ligada ou com curso à venda (`checkout`). A seção de estatísticas sai sempre: só o texto muda com `analytics`.
R6. Em termos e privacidade, os títulos numerados são renumerados na ordem em que aparecem. Segurança tem os itens fixos de 1 a 6; transparência não numera.
R7. Privacidade e termos descrevem o agente local: lê `~/.claude`, `~/.claude.json` e `~/.claude/projects` só no computador, sem telemetria.
R8. A seção da conta Google cita o escopo `drive.appdata` e como apagar os dados.
R9. O direito de desistir em 7 dias só aparece quando há curso à venda.
R10. Não há texto de patrocínio pago nem de Pro à venda.
R11. O rodapé das páginas diz que o projeto não é afiliado à Anthropic.
R12. `/.well-known/security.txt` segue a RFC 9116: contato, validade de um ano a partir do build (às 00:00 UTC), idiomas `pt, en`, endereço canônico e política. Sem e-mail, o `Contact` é a URL de `/seguranca`. Sem e-mail e sem `marca.url`, o arquivo sai vazio.
R13. O config bruto só é lido no servidor. Ao navegador chega só a `ConfigPublica`, sem responsável e sem chaves dos cursos.
R14. Termo de responsabilidade: as mesmas frases (`termo.1`, `termo.2`…) na janela do site e no LEIA-ME do `.zip`.
R15. Aviso do topo: aparece até a pessoa clicar em "Entendi" (`notice` no estado local). Ele também linka a transparência e abre a janela do termo.
R16. Segurança lista as 8 verificações e os avisos com os mesmos textos dos selos do site, cita resposta em até 72 horas e linka o código só quando `comunidade.repositorio` começa com `https://`.
R17. A data "Atualizado em" vem de `CATALOGO.atualizadoEm`.
R18. Termos, privacidade e segurança em inglês dizem que a versão em português prevalece. A transparência em inglês não diz.
R19. Cada idioma tem a sua raiz, com `<html lang>` próprio (`pt-BR` ou `en`) e a CSP numa tag `meta`.

## Arquivos
- `apps/web/src/features/legal/PaginaLegal.tsx:27` — metadados (canonical e hreflang) e página
- `apps/web/src/features/legal/comum.ts:46` — renumeração, seções opcionais (`alunoLigado`, `temVenda`…), contato e rodapé
- `apps/web/src/features/legal/termos.ts`, `privacidade.ts`, `transparencia.ts`, `seguranca.ts` — textos
- `apps/web/src/features/legal/app.ts` — trechos sobre o agente local
- `apps/web/src/features/legal/RaizLegal.tsx:8` — `<html lang>` e CSP
- `apps/web/src/features/legal/security-txt.ts:6` e `apps/web/src/app/.well-known/security.txt/route.ts:9` — security.txt
- `apps/web/src/lib/paginas.ts:4` — endereço de cada página em cada idioma
- `apps/web/src/lib/dados.server.ts:7` e `apps/web/src/lib/config.ts:18` — config bruto no servidor e `ConfigPublica` (montada em `config.ts:44`)
- `apps/web/src/features/termo/Termo.tsx:21` e `apps/web/src/features/instalador/pacote.ts:21` — janela do termo e `frasesTermo`, também usada por `leiaMe`
- `apps/web/src/features/layout/AvisoTopo.tsx:12` — aviso do topo

## Testes
- `apps/web/test/legal.test.ts` — responsável, seções opcionais (cursos, conta Google, comentários), numeração, 7 dias com venda, segurança, security.txt, sem anúncio
- `apps/web/test/dados.test.ts` — o config do navegador não leva o responsável nem chaves
- `apps/web/test/exportacao.test.ts` — páginas nos dois idiomas, ligadas entre si; nenhum segredo no site. Só roda com `apps/web/out` gerado (linha 12); sem build, é pulado.
- Sem teste: `canonical` e `x-default` (R2), contato sem e-mail nas páginas (R4), texto de estatísticas (R5), área do aluno sem venda nos termos (R9), R11, R14, R15, R17 a R19.

## Falhas conhecidas
- R9 não vale com a área do aluno ligada e nenhum curso à venda: os termos põem a seção Cursos, com o art. 49 e os 7 dias. `apps/web/src/features/legal/termos.ts:26`
- Sem e-mail, o texto de contato quebra a frase: "Fale com a gente em pelos canais…", "Contact us at through…", "Escreva para pelos canais…", "Write to through…". `apps/web/src/features/legal/termos.ts:57`, `termos.ts:87`, `apps/web/src/features/legal/seguranca.ts:61`, `apps/web/src/features/legal/seguranca.ts:114`
- Sem e-mail, o contato das páginas não tem link nem usa `comunidade.repositorio`. `apps/web/src/features/legal/comum.ts:100`
- Os trechos sobre o agente citam `specialistagent.com.br` fixo, sem ler `marca.url`. `apps/web/src/features/legal/app.ts:7`, `apps/web/src/features/legal/app.ts:17`, `apps/web/src/features/legal/app.ts:30`, `apps/web/src/features/legal/app.ts:39`
- suspeita: as remissões fixas ("veja o item 8", "item 4", "item 1", "item 3") só batem com a ordem atual das seções; mudar a ordem as quebra sem aviso. `apps/web/src/features/legal/privacidade.ts:105`, `privacidade.ts:139`, `apps/web/src/features/legal/app.ts:11`
- Os textos não passaram por revisão de advogado.
