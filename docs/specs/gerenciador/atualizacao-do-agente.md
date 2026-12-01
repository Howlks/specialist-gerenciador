# Atualização do próprio agente

> Estado: pronto · Área: gerenciador

## O que faz

O agente procura versão nova de si mesmo no site, baixa o pacote das Releases do GitHub, confere o sha256 e troca de versão reiniciando. A versão anterior fica guardada.

## Regras

**Procurar**

R1. Lê `https://specialistagent.com.br/app.json` (endereço fixo) 30 s depois de ligar e a cada 6 horas. Limite de 15 s. Com `SA_NO_NET`, o relógio não liga e o botão "Procurar" também não vai à rede.
R2. The feed is only valid with version `x.y.z`, a 64-hex sha256 and a URL that is exactly `https://github.com/Howlks/specialist-gerenciador/releases/download/<tag>/<file>.tgz` or `https://github.com/HerbertJulio/specialist-agent/releases/download/<tag>/<file>.tgz` (the old name of this repository, which redirects here, kept for the owner transition; see `docs/PUBLICAR.md`). `Howlks/specialist-agent` is a different repository and is never accepted. `<tag>` is `vX.Y.Z` (ASCII digits) and `<file>` starts with a letter or digit and only has letters, digits, `.`, `_` and `-`. `urlDoPacote` matches the whole raw string, case-sensitive, without parsing it: a query, fragment, user info, port, host in another case, dot segment, `\` or `%` escape is refused. The download (`fetch`) turns `\` into `/`, decodes `%2e` and resolves dot segments, so a looser tag or file segment could lead to another repository. The same rule is copied in `apps/web/src/lib/config.ts`, `scripts/feed-app.mjs` and both installers (`operacao/cadeia-de-suprimentos.md` R4).
R3. Só há atualização se a versão do feed for maior que a atual e não estiver marcada como ruim (R15). Feed com HTTP de erro, inválido, erro de rede ou de tempo dão `error` com `falha: 'procura'`, e a Configuração mostra "Não consegui procurar versão nova". `latest` é só feed válido sem versão nova.
R4. Estados: `idle`, `checking`, `latest`, `available`, `downloading`, `ready`, `error`. Cada mudança manda o evento `update`.
R5. Uma procura por vez: o relógio e o botão juntos não baixam duas vezes. Em `downloading` ou `ready`, procurar não vai à rede.

**Baixar e instalar**

R6. "Atualizar sozinho" vem desligado: a janela mostra a versão nova e a pessoa clica em "Baixar". Quem gravou ligado por escolha própria continua ligado; com ele ligado, o download começa assim que a versão aparece. Ligar o ajuste com versão esperando também baixa.
R7. Download: limite de 10 minutos e de 150 MB (passou do teto, pelo `content-length` ou pelos bytes lidos, vira `error` com `falha: 'download'` sem esperar o sha256). Segue redirecionamentos para qualquer host; só a URL inicial é conferida. O sha256 do arquivo tem de ser igual ao do feed; senão `error`. A porcentagem só aparece com `content-length` e fica em no máximo 99 até `ready`, que marca 100.
R8. O `.tgz` é aberto por um leitor próprio. Recusa caminho absoluto, letra de disco e `..`. Grava os tipos `0`, `7` e vazio como arquivo e `5` como pasta. Lê o nome longo dos cabeçalhos pax `x` e GNU `L` e pula o pax `g`. Outro tipo (links, por exemplo) é recusado.
R9. O pacote é extraído em `versoes/<v>.baixando`, tem de conter `package/dist/specialist-agent.mjs` e só então vira `versoes/<v>`.
R10. Instalar com tarefa na fila ou rodando é recusado (estado `ready` com `falha: 'fila'`, mensagem "reinicie quando terminar"). Uma tarefa que começa nos 300 ms antes do reinício também cancela a troca e devolve o `atual.json`. Instalar grava `atual.json` com `{versao, anterior, prova: 0}` e reinicia pelo carregador `iniciar.mjs`. `updateInstall` pede a chave da janela, e todo `settings` (inclusive o ajuste `autoUpdate`) também; `updateCheck` e `updateDownload` pedem só a sessão.
R11. Troca automática: só com "Atualizar sozinho" ligado, nenhuma janela conectada e nada rodando na fila. É tentada 60 s depois de a última janela fechar, logo ao fim do download e a cada procura com o estado em `ready`.

**Janela**

R12. A faixa mostra "Reiniciar e atualizar" em `ready`, "Baixar" (ou "Como atualizar" no modo manual) em `available` e o progresso em `downloading`. Na Configuração, a linha da versão mostra o estado, com o botão "Procurar" (girando em `checking`) ou "Reiniciar e atualizar" em `ready`. As janelas recarregam sozinhas quando o agente volta.
R13. Rodando de fora de `~/.specialist-agent/agente` (pelo `npx` ou pelo código), o modo é manual. A procura segue (relógio e botão), mas baixar e instalar não fazem nada. A janela leva para `<site>/#instalar` e o ajuste "Atualizar sozinho" some.

**Versões guardadas**

R14. Ao ligar, o agente deixa em `versoes/` só a versão em uso e a anterior mais próxima. Apaga o resto: versões mais novas, pastas `.baixando` e qualquer nome fora de `x.y.z`.
R15. O carregador volta para a anterior quando o `import` da versão nova falha ou quando a versão recém-trocada (`prova` no `atual.json`) já foi tentada e não confirmou que subiu em 2 minutos (`provaEm`). Só a partida do reinício da atualização (variável `SA_PROVA=1`) gasta a prova de 0 para 1; comando, MCP, link e início em segundo plano que passam pelo carregador antes disso não contam. O agente apaga `SA_PROVA` do ambiente ao ligar e confirma ao ficar no ar, apagando a `prova`. Ao voltar, o carregador grava a versão nova em `ruins` no `atual.json`: ela não é oferecida nem reinstalada sozinha. A procura dá `latest` com `version` e `falha: 'ruim'`, e a tela diz que essa versão não abriu neste computador.
R16. Quem já tinha o agente instalado usa o carregador antigo, que não conhece `prova` nem `ruins`. Por isso, ao ligar de dentro da instalação, o agente regrava o `iniciar.mjs` com o carregador da sua versão (só se o arquivo já existe e é diferente). A primeira troca ainda passa pelo carregador antigo; a partir daí vale o novo. A `falha: 'fila'` some quando a fila esvazia.
R17. `atual.json` e `iniciar.mjs` são sempre gravados num temporário, mandados para o disco (`fsync`) e trocados de nome (instalar, desfazer a troca, confirmar, regravar o carregador, e o carregador ao voltar ou ao gastar a prova): quem lê nunca pega o arquivo pela metade, e uma queda de energia não deixa o arquivo novo vazio. Se o `atual.json` não existe, não é JSON ou não tem `versao`, o carregador usa a última versão que subiu (a `versao` que o agente anota em `~/.specialist-agent/agente.json` ao ligar), se ela está instalada (pasta `versoes/x.y.z` com `dist/specialist-agent.mjs`): uma versão baixada que ainda espera instalar não é aberta por conta própria. Sem essa pista (arquivo ausente, ilegível ou com versão que não está instalada), usa a instalada mais nova. Põe em `anterior` a instalada mais nova abaixo da escolhida, regrava o arquivo e avisa na saída de erro. Se a regravação falha (disco cheio, arquivo só de leitura), o carregador avisa com o código do erro e abre a versão escolhida assim mesmo; o conserto é tentado de novo a cada partida. Sem versão instalada, sai com 1, diz para instalar de novo e não cria o arquivo.

## Arquivos

- `apps/gerenciador/src/agente/atualizacao.ts` — feed, procura, download, instalação, troca automática, limpeza de versões, `prova`/`ruins` e regravar o carregador
- `apps/gerenciador/src/agente/pacote.ts` — URL aceita, sha256 e leitor de `.tgz`
- `apps/gerenciador/src/agente/inicio.ts` — reinício (`SA_PROVA`), condição de troca e carregador regravado ao ligar
- `apps/gerenciador/src/agente/rpc.ts` — chamadas da janela
- `packages/cli/src/agente/caminhos.ts` — carregador `iniciar.mjs`
- `apps/gerenciador/src/interface/src/features/updates/UpdateBanner.tsx` — faixa na janela
- `apps/gerenciador/src/interface/src/features/settings/SettingsScreen.tsx` — botões na Configuração

## Testes

- `apps/gerenciador/tests/agente/agente.test.ts` — `.tgz` com caminho para fora, URL das Releases, feed, sha256 errado, duas procuras, troca sozinho ou espera, modo manual, limpeza.
- `apps/web/test/package-url-allowlist.test.ts` — R2: the same accepted and refused URLs against `urlDoPacote` and the four other copies of the rule.
- `apps/gerenciador/tests/interface/app.test.tsx` — faixa de pronta, disponível e "como atualizar".
- `apps/gerenciador/tests/agente/gravacao-atomica.test.ts` e `packages/cli/test/gravacao-atomica.test.ts` — troca de nome do `atual.json` e do `iniciar.mjs`, o `fsync` antes dela e a prova gasta no carregador, e o carregador com `atual.json` cortado, vazio, sem versão ou ausente, com a versão do `agente.json` e sem ela, e com a regravação que falha (R17).
- Também cobertos: procura com falha, `SA_NO_NET`, teto do download, recusa com tarefa na fila, versão ruim e a volta do carregador (`packages/cli/test/agente.test.ts`).
- Sem teste: porcentagem, tipos `7`/`L`/`x`, limpeza de nomes fora de `x.y.z` e botões da Configuração.

## Falhas conhecidas

- Sem assinatura: a confiança é o sha256 do site mais a URL das Releases. Quem controlar o site e a Release passa.
- Depende do domínio no ar e de a Release ser pública. Com o repositório privado, o download falha.
- O download ainda fica inteiro na memória (até o teto de 150 MB).
- O instalador do site (`instalar.sh`, `instalar.ps1`) confia no sha256 do `app.json` e no SHASUMS256.txt do nodejs.org, sem assinatura: falta a assinatura do pacote e do catálogo (entrega à parte).
- O `atual.json` consertado pelo carregador (R17) não tem `prova` nem `ruins`: a lista de versões que não abriram neste computador se perde (uma delas pode ser oferecida de novo), e, se a versão escolhida carrega e cai depois, nenhuma partida volta sozinha para a anterior. Sem a `versao` no `agente.json`, uma versão baixada que esperava instalar é a mais nova e passa a ser a versão em uso.
- suspeita: `updateDownload` roda sem a chave da janela (grava o arquivo da versão nova; instalar pede a chave). Quem já gravou `autoUpdate` ligado troca sem clique. `apps/gerenciador/src/agente/rpc.ts`
- suspeita: `install()` grava `atual.json` sem conferir se `versoes/<v>` ainda existe. `apps/gerenciador/src/agente/atualizacao.ts:152`
