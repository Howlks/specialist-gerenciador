# Páginas legais e termo

> Estado: pronto · Área: site

## O que faz
Termos, privacidade, transparência e segurança, gerados no build a partir de `data/config.json`.
Cada idioma tem o seu endereço. O site também mostra o termo de responsabilidade e o aviso do topo.

## Regras
R1. Endereços: `/termos`, `/privacidade`, `/transparencia`, `/seguranca` e `/terms`, `/privacy`, `/transparency`, `/security`.
R2. Cada página tem `canonical` próprio e `hreflang` para o outro idioma. `x-default` é o português.
R3. O responsável (nome, CNPJ, e-mail) vem do config. Mudar lá atualiza todas as páginas.
R4. Sem e-mail no config, o contato aponta para os canais do projeto no GitHub.
R5. Seções opcionais só entram quando o recurso está ligado: cursos, conta Google, comentários, analytics.
R6. Os títulos numerados são renumerados na ordem em que aparecem.
R7. Privacidade e termos descrevem o agente local: lê `~/.claude`, `~/.claude.json` e `~/.claude/projects` só no computador, sem telemetria.
R8. A seção da conta Google cita o escopo `drive.appdata` e como apagar os dados.
R9. O direito de desistir em 7 dias só aparece quando há curso à venda.
R10. Não há texto de patrocínio pago nem de Pro à venda.
R11. O rodapé das páginas diz que o projeto não é afiliado à Anthropic.
R12. `/.well-known/security.txt` segue a RFC 9116: contato, validade de um ano a partir do build, idiomas, endereço canônico e política.
R13. O config bruto só é lido no servidor. Ao navegador chega só a `ConfigPublica`, sem responsável e sem chaves dos cursos.
R14. Termo de responsabilidade: as mesmas frases na janela do site e no LEIA-ME do `.zip`.
R15. Aviso do topo: aparece até a pessoa clicar em "Entendi" (`notice` no estado local).

## Arquivos
- `apps/web/src/features/legal/PaginaLegal.tsx:27` — metadados e página
- `apps/web/src/features/legal/comum.ts:46` — renumeração e seções opcionais
- `apps/web/src/features/legal/termos.ts`, `privacidade.ts`, `transparencia.ts`, `seguranca.ts` — textos
- `apps/web/src/features/legal/app.ts` — trechos sobre o agente local
- `apps/web/src/features/legal/security-txt.ts:6` — security.txt
- `apps/web/src/lib/config.ts:44` — `ConfigPublica`
- `apps/web/src/features/termo/Termo.tsx:21` — janela do termo
- `apps/web/src/features/layout/AvisoTopo.tsx:12` — aviso do topo

## Testes
- `apps/web/test/legal.test.ts` — responsável, seções opcionais, numeração, security.txt, sem anúncio
- `apps/web/test/dados.test.ts` — o config do navegador não leva o responsável nem chaves
- `apps/web/test/exportacao.test.ts` — páginas nos dois idiomas, ligadas entre si; nenhum segredo no site

## Falhas conhecidas
- Os trechos sobre o agente citam `specialistagent.com.br` fixo, sem ler `marca.url`. `apps/web/src/features/legal/app.ts`
- Os textos não passaram por revisão de advogado.
