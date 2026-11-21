# Atualização do próprio agente

> Estado: pronto · Área: gerenciador

## O que faz

O agente procura versão nova de si mesmo no site, baixa o pacote das Releases do GitHub, confere o sha256 e troca de versão reiniciando. A versão anterior fica guardada.

## Regras

**Procurar**

R1. Lê `https://specialistagent.com.br/app.json` (endereço fixo) 30 s depois de ligar e a cada 6 horas. Limite de 15 s. Com `SA_NO_NET`, o relógio não liga; o botão "Procurar" continua indo à rede.
R2. O feed só vale com versão `x.y.z`, sha256 de 64 hex e URL `https://github.com/(Howlks|HerbertJulio)/specialist-agent/releases/download/<tag>/<arquivo>.tgz`.
R3. Só há atualização se a versão do feed for maior que a atual. Feed com HTTP de erro ou inválido também dá `latest`. Erro de rede ou de tempo volta para `idle`.
R4. Estados: `idle`, `checking`, `latest`, `available`, `downloading`, `ready`, `error`. Cada mudança manda o evento `update`.
R5. Uma procura por vez: o relógio e o botão juntos não baixam duas vezes. Em `downloading` ou `ready`, procurar não vai à rede.

**Baixar e instalar**

R6. Com "Atualizar sozinho" ligado (padrão), o download começa assim que a versão aparece. Ligar o ajuste com versão esperando também baixa.
R7. Download: limite de 10 minutos. Segue redirecionamentos para qualquer host; só a URL inicial é conferida. O sha256 do arquivo tem de ser igual ao do feed; senão `error`. A porcentagem só aparece com `content-length` e fica em no máximo 99 até `ready`, que marca 100.
R8. O `.tgz` é aberto por um leitor próprio. Recusa caminho absoluto, letra de disco e `..`. Grava os tipos `0`, `7` e vazio como arquivo e `5` como pasta. Lê o nome longo dos cabeçalhos pax `x` e GNU `L` e pula o pax `g`. Outro tipo (links, por exemplo) é recusado.
R9. O pacote é extraído em `versoes/<v>.baixando`, tem de conter `package/dist/specialist-agent.mjs` e só então vira `versoes/<v>`.
R10. Instalar grava `atual.json` com `{versao, anterior}` e reinicia pelo carregador `iniciar.mjs`. Só `updateInstall` pede a chave da janela; `updateCheck`, `updateDownload` e o ajuste `autoUpdate` pedem só a sessão.
R11. Troca automática: só com "Atualizar sozinho" ligado, nenhuma janela conectada e nada rodando na fila. É tentada 60 s depois de a última janela fechar, logo ao fim do download e a cada procura com o estado em `ready`.

**Janela**

R12. A faixa mostra "Reiniciar e atualizar" em `ready`, "Baixar" (ou "Como atualizar" no modo manual) em `available` e o progresso em `downloading`. Na Configuração, a linha da versão mostra o estado, com o botão "Procurar" (girando em `checking`) ou "Reiniciar e atualizar" em `ready`. As janelas recarregam sozinhas quando o agente volta.
R13. Rodando de fora de `~/.specialist-agent/agente` (pelo `npx` ou pelo código), o modo é manual. A procura segue (relógio e botão), mas baixar e instalar não fazem nada. A janela leva para `<site>/#instalar` e o ajuste "Atualizar sozinho" some.

**Versões guardadas**

R14. Ao ligar, o agente deixa em `versoes/` só a versão em uso e a anterior mais próxima. Apaga o resto: versões mais novas, pastas `.baixando` e qualquer nome fora de `x.y.z`.
R15. O carregador volta para a anterior só quando o `import` da versão nova falha. Erro depois de o módulo carregar não faz voltar.

## Arquivos

- `apps/gerenciador/src/agente/atualizacao.ts:12` — endereço do feed e relógios
- `apps/gerenciador/src/agente/atualizacao.ts:62` — procura, download, instalação e troca automática
- `apps/gerenciador/src/agente/atualizacao.ts:168` — limpeza de versões
- `apps/gerenciador/src/agente/pacote.ts:12` — URL aceita, sha256 e leitor de `.tgz`
- `apps/gerenciador/src/agente/inicio.ts:98` — reinício e condição de troca
- `apps/gerenciador/src/agente/rpc.ts:241` — chamadas da janela
- `packages/cli/src/agente/caminhos.ts:49` — carregador `iniciar.mjs`
- `apps/gerenciador/src/interface/src/features/updates/UpdateBanner.tsx:22` — faixa na janela
- `apps/gerenciador/src/interface/src/features/settings/SettingsScreen.tsx:24` — botões na Configuração

## Testes

- `apps/gerenciador/tests/agente/agente.test.ts` — `.tgz` com caminho para fora, URL das Releases, feed, sha256 errado, duas procuras, troca sozinho ou espera, modo manual, limpeza.
- `apps/gerenciador/tests/interface/app.test.tsx` — faixa de pronta, disponível e "como atualizar".
- Sem teste: `SA_NO_NET`, feed com erro, porcentagem, tipos `7`/`L`/`x`, limpeza de nomes fora de `x.y.z`, volta do carregador e botões da Configuração.

## Falhas conhecidas

- Sem assinatura: a confiança é o sha256 do site mais a URL das Releases. Quem controlar o site e a Release passa.
- Depende do domínio no ar e de a Release ser pública. Com o repositório privado, o download falha.
- O download não tem limite de tamanho e fica inteiro na memória. `apps/gerenciador/src/agente/atualizacao.ts:86`
- Erro ao procurar volta para `idle` sem mostrar nada à pessoa. `apps/gerenciador/src/agente/atualizacao.ts:81`
- Feed fora do ar (HTTP de erro) ou inválido aparece como "já está na versão mais nova". `apps/gerenciador/src/agente/atualizacao.ts:73`
- O botão "Procurar" ignora `SA_NO_NET`, que nas outras specs desliga a rede do agente (o `changelog` respeita, `apps/gerenciador/src/agente/rpc.ts:181`). `apps/gerenciador/src/agente/rpc.ts:241`
- suspeita: `updateDownload` e o ajuste `autoUpdate` rodam sem a chave da janela. Quem tem só a sessão baixa a versão e, com o ajuste ligado e nenhuma janela, a troca acontece sem confirmação. `apps/gerenciador/src/agente/rpc.ts:200`, `apps/gerenciador/src/agente/rpc.ts:242`
- suspeita: `install()` grava `atual.json` sem conferir se `versoes/<v>` ainda existe. `apps/gerenciador/src/agente/atualizacao.ts:133`
