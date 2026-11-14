# Atualização do próprio agente

> Estado: pronto · Área: gerenciador

## O que faz

O agente procura versão nova de si mesmo no site, baixa o pacote das Releases do GitHub, confere o sha256 e troca de versão reiniciando. A versão anterior fica guardada.

## Regras

R1. Lê `https://specialistagent.com.br/app.json` (endereço fixo) 30 s depois de ligar e a cada 6 horas. Limite de 15 s. `SA_NO_NET` desliga.
R2. O feed só vale com versão `x.y.z`, sha256 de 64 hex e URL `https://github.com/(Howlks|HerbertJulio)/specialist-agent/releases/download/<tag>/<arquivo>.tgz`.
R3. Só há atualização se a versão do feed for maior que a atual.
R4. Estados: `idle`, `checking`, `latest`, `available`, `downloading`, `ready`, `error`. Cada mudança manda o evento `update`.
R5. Uma procura por vez: o relógio e o botão juntos não baixam duas vezes.
R6. Com "Atualizar sozinho" ligado (padrão), o download começa assim que a versão aparece. Ligar o ajuste com versão esperando também baixa.
R7. Download: limite de 10 minutos, progresso em porcentagem. O sha256 do arquivo tem de ser igual ao do feed; senão `error`.
R8. O `.tgz` é aberto por um leitor próprio. Recusa caminho absoluto, `..` e qualquer tipo que não seja arquivo ou pasta comum (links, por exemplo).
R9. O pacote é extraído em `versoes/<v>.baixando`, tem de conter `package/dist/specialist-agent.mjs` e só então vira `versoes/<v>`.
R10. Instalar grava `atual.json` com `{versao, anterior}` e reinicia pelo carregador `iniciar.mjs`. Pela janela, pede a chave da janela.
R11. Troca automática: só com "Atualizar sozinho" ligado, nenhuma janela conectada e nada rodando na fila. Roda 60 s depois de a última janela fechar.
R12. Com janela aberta, aparece a faixa "Reiniciar e atualizar". As janelas recarregam sozinhas quando o agente volta.
R13. Rodando de fora de `~/.specialist-agent/agente` (pelo `npx` ou pelo código), o modo é manual: a janela só avisa e leva para `<site>/#instalar`. O ajuste "Atualizar sozinho" some.
R14. Ao ligar, o agente apaga as versões antigas: ficam a em uso e a anterior mais próxima.
R15. Se a versão nova não abrir, o carregador volta para a anterior (regra do `packages/cli`).

## Arquivos

- `apps/gerenciador/src/agente/atualizacao.ts:12` — endereço do feed e relógios
- `apps/gerenciador/src/agente/atualizacao.ts:23` — leitura do feed
- `apps/gerenciador/src/agente/atualizacao.ts:102` — baixar, conferir e extrair
- `apps/gerenciador/src/agente/atualizacao.ts:130` — instalar e troca automática
- `apps/gerenciador/src/agente/atualizacao.ts:168` — limpeza de versões
- `apps/gerenciador/src/agente/pacote.ts:12` — URL aceita, sha256 e leitor de `.tgz`
- `apps/gerenciador/src/agente/inicio.ts:98` — reinício e condição de troca
- `apps/gerenciador/src/interface/src/features/updates/UpdateBanner.tsx:22` — faixa na janela

## Testes

- `apps/gerenciador/tests/agente/agente.test.ts` — `.tgz` com caminho para fora, URL das Releases, feed, sha256 errado, duas procuras, troca sozinho ou espera, modo manual, limpeza.
- `apps/gerenciador/tests/interface/app.test.tsx` — faixa de pronta, disponível e "como atualizar".

## Falhas conhecidas

- Sem assinatura: a confiança é o sha256 do site mais a URL das Releases. Quem controlar o site e a Release passa.
- Depende do domínio no ar e de a Release ser pública. Com o repositório privado, o download falha.
- O download não tem limite de tamanho e fica inteiro na memória. `apps/gerenciador/src/agente/atualizacao.ts:86`
- Erro ao procurar volta para `idle` sem mostrar nada à pessoa. `apps/gerenciador/src/agente/atualizacao.ts:81`
- `install()` grava `atual.json` sem conferir se `versoes/<v>` ainda existe. `apps/gerenciador/src/agente/atualizacao.ts:133` (suspeita)
