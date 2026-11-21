# Sessão, código secreto e chave da janela

> Estado: pronto · Área: gerenciador

## O que faz

Três credenciais, com poderes diferentes. O código secreto é do terminal e do conector MCP. O cookie dá leitura e pedidos à janela. A chave da janela é o que autoriza mudar o computador.

## Regras

R1. Código secreto: 256 bits aleatórios, em `~/.specialist-agent/agente.json`, modo 600. É criado uma vez.
R2. O arquivo guarda a geração do código (hoje 2). Código de outra geração é trocado quando o agente liga; o resto do arquivo fica.
R3. O terminal e o conector MCP mandam `Authorization: Bearer <código secreto>`. A comparação é em tempo constante.
R4. O código secreto nunca vai numa URL. Para abrir a janela, o agente gera um código de entrada de uso único, válido por 2 minutos.
R5. `GET /entrar?c=<código de entrada>&ir=<caminho>`: código inválido, usado ou vencido recebe uma página 403.
R6. Código aceito grava o cookie `sa_sessao`: HMAC-SHA256 do código secreto, `HttpOnly`, `SameSite=Strict`, `Path=/`, 1 ano. O cookie não é o código secreto e não serve no `Authorization`.
R7. Depois de entrar, o servidor redireciona para `<ir>#sa-janela=<reivindicação>`. `ir` só vale se começar com `/`, sem `//`, `\` nem quebra de linha; senão vira `/`. O `#` que vier em `ir` é descartado.
R8. A reivindicação é de uso único e vale 2 minutos. A janela troca por `POST /api/janela {codigo}` e recebe a chave da janela (256 bits). Reivindicação inválida recebe 403 `janela`.
R9. O agente guarda só o sha256 das chaves, as 20 mais novas, em `~/.specialist-agent/janelas.json` (modo 600). Elas valem depois de reiniciar o agente.
R10. A janela guarda a chave na memória e em `localStorage['sa-janela']`, e manda em `X-SA-Janela` a cada chamada. Tira a reivindicação da URL antes de qualquer outra coisa.
R11. `POST /api/entrada` (gera código de entrada) e `POST /api/desligar` só aceitam o código secreto; com cookie, 403 `terminal`.
R12. `POST /api/nova-janela` e `POST /api/pedido` aceitam o cookie.
R13. Sem sessão (401), a janela mostra a tela "Entre pelo atalho" e o comando `specialist-agent abrir`.

## Arquivos

- `apps/gerenciador/src/agente/estado.ts:11` — geração e arquivo do código secreto
- `apps/gerenciador/src/agente/servidor.ts:32` — valor do cookie
- `apps/gerenciador/src/agente/servidor.ts:119` — chaves de janela (resumo, limite de 20)
- `apps/gerenciador/src/agente/servidor.ts:196` — código de entrada
- `apps/gerenciador/src/agente/servidor.ts:303` — troca da reivindicação pela chave
- `apps/gerenciador/src/agente/servidor.ts:340` — `/entrar`
- `apps/gerenciador/src/agente/inicio.ts:59` — URL de entrada
- `apps/gerenciador/src/interface/src/api/http.ts:26` — troca e guarda da chave na janela

## Testes

- `apps/gerenciador/tests/agente/agente.test.ts` — entrada de uso único, cookie, destino seguro, geração do código, 256 bits.
- `apps/gerenciador/tests/agente/confirmacao.test.ts` — cookie não abre janela, não troca código inventado, não desliga; chave vale depois de reiniciar.
- `apps/gerenciador/tests/interface/janela.test.tsx` — troca do `#` pela chave, URL limpa, cabeçalho em cada chamada.

## Falhas conhecidas

- A chave em `localStorage` não expira e não é revogada. Qualquer aba aberta depois nessa origem (`127.0.0.1:47821`) herda o poder de confirmar. `apps/gerenciador/src/interface/src/api/http.ts:15`
- Não há como revogar uma chave nem limpar `janelas.json`, a não ser apagando o arquivo.
- `/api/nova-janela` aceita só o cookie e não tem limite de frequência: uma aba sem chave pode fazer o agente abrir várias janelas. `apps/gerenciador/src/agente/servidor.ts:311`
- Um link `#descobrir?...` não atravessa o `/entrar`: o `#` de `ir` é cortado. `apps/gerenciador/src/agente/servidor.ts:347`
