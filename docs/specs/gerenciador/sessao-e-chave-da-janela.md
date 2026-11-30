# Sessão, código secreto e chave da janela

> Estado: pronto · Área: gerenciador

## O que faz

Três credenciais, com poderes diferentes. O código secreto é do terminal e do conector MCP. O cookie dá leitura e pedidos à janela. A chave da janela é o que autoriza mudar o computador.

## Regras

R1. Código secreto: 256 bits aleatórios, em `~/.specialist-agent/agente.json`, modo 600. É criado quando o agente liga e o arquivo não tem um válido: arquivo ausente ou ilegível, sem `token` ou com `token` de menos de 32 caracteres. Um código novo muda também o cookie.
R2. O arquivo guarda a geração do código (hoje 2). Código de outra geração é trocado quando o agente liga; o resto do arquivo fica.
R3. O terminal e o conector MCP mandam `Authorization: Bearer <código secreto>`. A comparação é em tempo constante.
R4. O código secreto nunca vai numa URL. Para abrir a janela, o agente gera um código de entrada de uso único, válido por 2 minutos.
R5. `GET /entrar?c=<código de entrada>&ir=<caminho>`: código inválido, usado ou vencido recebe uma página 403.
R6. Código aceito grava o cookie `sa_sessao_<porta>` (a porta no nome: dois agentes no mesmo navegador não pisam um no outro): HMAC-SHA256 do código secreto, `HttpOnly`, `SameSite=Strict`, `Path=/`, 1 ano. O cookie não é o código secreto e não serve no `Authorization`.
R7. Depois de entrar, o servidor redireciona para `<ir>#sa-janela=<reivindicação>`. `ir` só vale se começar com `/`, sem `//`, sem `\` e sem caractere de controle (TAB, `\r`, `\n` e os demais) nem espaço, que o navegador tira da URL e poderia formar `//`; senão vira `/`. O `#` que vier em `ir` é descartado.
R8. A reivindicação é de uso único e vale 2 minutos. A janela troca por `POST /api/janela {codigo}` e recebe a chave da janela (256 bits). Reivindicação inválida recebe 403 `janela`.
R9. O agente guarda só o sha256 das chaves, as 20 mais novas, em `~/.specialist-agent/janelas.json` (modo 600). Cada chave nova empurra para fora a mais antiga além da 20ª, que deixa de valer. Elas valem depois de reiniciar o agente. Se a gravação do arquivo falha, o erro é ignorado e a chave nova vale só até o agente reiniciar.
R10. A janela guarda a chave na memória e em `localStorage['sa-janela']`. Ela vai em `X-SA-Janela` só nas chamadas `POST /api/chamar/<método>`; `/api/nova-janela` e `/api/eventos` vão sem ela. A janela lê a reivindicação do `#` só se tiver de 16 a 100 caracteres `[A-Za-z0-9_-]`; senão o `#` fica na URL. Lida, a reivindicação sai da URL antes do `POST /api/janela`, mesmo que a troca falhe. A troca roda antes de `api.boot()` e antes de os pedidos da URL (`?instalar=` e outros) limparem a URL.
R11. `POST /api/entrada` (gera código de entrada) e `POST /api/desligar` só aceitam o código secreto; com cookie, 403 `terminal`.
R12. `POST /api/nova-janela` e `POST /api/pedido` aceitam o cookie. `/api/nova-janela` abre uma janela por vez: pedidos em menos de 15 s da última se juntam nela (a resposta é a mesma). `GET /api/sessao` devolve 200 com sessão válida (401 sem ela).
R13. Sem sessão (401), a janela mostra a tela "Entre pelo atalho" e o comando `specialist-agent abrir`. Se o fluxo de eventos fecha de vez (o navegador desiste com 401, por exemplo porque o código secreto mudou com a janela aberta), a janela espera um pouco e confere `/api/sessao`: com 401 recarrega (e cai na tela acima); com 200 ou sem resposta do agente, reabre o fluxo.
R14. Toda rota `/api/`, `/api/janela` incluída, pede o cookie ou o código secreto (senão 401 `sem-sessao`). O cookie só vale se o pedido se diz da própria janela: `Origin` deste endereço ou `Sec-Fetch-Site: same-origin` (o navegador manda sozinho); cookie repetido sem isso, por outro servidor local em outra porta, recebe 401. O código secreto no `Authorization` não pede isso. A API recusa `Origin` de fora de `http://127.0.0.1:<porta>` e `http://localhost:<porta>` ou `Sec-Fetch-Site` diferente de `same-origin`/`none` (403 `origem`).
R15. A chave da janela só é conferida em `/api/chamar`. Quem não a manda, nem o terminal com o código secreto, não muda nada: a chamada de mudança recebe 403 `confirmar`. Pedem a chave estas mudanças, inclusive de metadado e lista (ficam de fora, por ora, `dismissRequest`, `updateDownload`, `accountSync` e `accountFocus`): ignorar versão, marcar, cancelar tarefa, limpar a fila, ajustes (com ou sem `base`), escolher pasta, entrar, sair e dispensar na conta. O 403 leva `guardado`: `true` só se o pedido virou pedido pendente de verdade (instalar, atualizar, ligar, desligar, remover e voltar de item que existe); nas demais, `false`. A janela só diz "o pedido ficou guardado" quando `guardado` é `true`, e depois de um 403 a interface não lê campo da resposta vazia nem diz que entrou na fila.
R16. Só vale como chave um texto de 32 a 99 caracteres cujo sha256 esteja na lista.
R17. O código de entrada e a reivindicação têm 192 bits aleatórios cada.

## Arquivos

- `apps/gerenciador/src/agente/estado.ts:40` — criação, geração e arquivo do código secreto
- `apps/gerenciador/src/agente/servidor.ts:39` — valor do cookie
- `apps/gerenciador/src/agente/servidor.ts:127` — `destinoSeguro`
- `apps/gerenciador/src/agente/servidor.ts:134` — chaves de janela (resumo, limite de 20, `vale`)
- `apps/gerenciador/src/agente/servidor.ts:208` — código de entrada e reivindicação
- `apps/gerenciador/src/agente/servidor.ts:298` — rotas `/api/`, troca da reivindicação (303)
- `apps/gerenciador/src/agente/servidor.ts:383` — `/entrar`
- `apps/gerenciador/src/agente/inicio.ts:92` — URL de entrada
- `apps/gerenciador/src/interface/src/api/http.ts:26` — troca e guarda da chave na janela
- `apps/gerenciador/src/interface/src/main.tsx:57` — ordem da troca na abertura da janela

## Testes

- `apps/gerenciador/tests/agente/agente.test.ts` — entrada de uso único, cookie, destino seguro, geração do código, 256 bits.
- `apps/gerenciador/tests/agente/confirmacao.test.ts` — cookie não abre janela, não troca código inventado, não desliga; chave vale depois de reiniciar.
- `apps/gerenciador/tests/interface/janela.test.tsx` — troca do `#` pela chave, URL limpa, cabeçalho em cada chamada.

## Falhas conhecidas

- A chave em `localStorage` não expira e não é revogada. Qualquer aba aberta depois nessa origem (`127.0.0.1:47821`) herda o poder de confirmar. `apps/gerenciador/src/interface/src/api/http.ts:15`
- Não há como revogar uma chave, a não ser apagando `janelas.json` ou esperando 20 chaves mais novas a empurrarem para fora. `apps/gerenciador/src/agente/servidor.ts:153`
- Trocar o código secreto (geração nova ou arquivo corrompido) invalida o cookie, mas não as chaves de `janelas.json`: uma chave antiga continua valendo. `apps/gerenciador/src/agente/estado.ts:42`, `apps/gerenciador/src/agente/servidor.ts:137`
- O cookie é parte da defesa, não toda: quem repete o cookie fora do navegador só precisa pôr `Sec-Fetch-Site: same-origin`. A defesa de verdade é a chave da janela, que não vai em cookie. Fechar de vez pede mandar a sessão num cabeçalho guardado no `localStorage` (separado por porta), com os eventos por `fetch` em fluxo em vez de `EventSource`. Decisão de desenho, ainda não feita.
- Um link `#descobrir?...` não atravessa o `/entrar`: o `#` de `ir` é cortado. `apps/gerenciador/src/agente/servidor.ts:390`
