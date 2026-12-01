# Login com Google

> Estado: parcial · Área: núcleo

## O que faz

Entra com a conta Google para ler e gravar o perfil no Drive. Há dois fluxos: no site (Google Identity Services, token em popup) e no gerenciador (app instalado, PKCE com volta em `127.0.0.1`). Sem configuração, a conta fica escondida nos dois.

## Regras

R1. Escopos pedidos: `openid`, `email`, `profile` e `drive.appdata`.
R2. Sem o escopo do Drive concedido, o login é recusado com erro `negado`. No gerenciador, o refresh token é revogado. No site, o token de acesso não é revogado.
R3. Erros têm código: `sem-login`, `cancelado`, `tempo`, `negado`, `rede`, `google`, `config`.

**Gerenciador (Node)**
R4. Abre o navegador padrão. O Google volta para `http://127.0.0.1:<porta livre>`.
R5. Usa PKCE com `S256`.
R6. Guarda o refresh token e o usuário num "cofre" que quem chama fornece. O token de acesso fica só em memória. `usuario()` lê a conta do cofre, sem ir à internet.
R7. `token()` devolve o token da memória só se `expiraEm - 60_000 > agora()`. Sem token na memória, com 60 s ou menos para vencer, ou com `token(true)`, renova pelo refresh token.
R8. Renovação com erro `sem-login` apaga o cofre.
R9. `sair` revoga o refresh token e apaga o cofre. `esquecer` apaga o cofre e o token da memória sem revogar: a revogação derruba o acesso do app à conta em todos os computadores. `cancelar` encerra um login em andamento, e `entrar()` também cancela o anterior antes de começar.
R10. O client ID vem de `conta.googleClientIdDesktop` no config; o segredo de app instalado vem só da variável `SA_GOOGLE_DESKTOP_SECRET` do build.

**Site (navegador)**
R11. Carrega o Google Identity Services e pede o token em popup, com a dica do último e-mail.
R12. Guarda `usuario`, `accessToken` e `expiraEm` em `localStorage`. Sem armazenamento, a sessão vale só na aba.
R13. Não há refresh token no site: sessão vencida exige entrar de novo.
R14. `aoMudar` avisa quando a sessão muda, inclusive por outra aba.
R15. `sair` revoga o token de acesso e apaga a sessão.
R16. Popup fechado: erro `cancelado`. Popup bloqueado: erro `negado`. Outro erro do popup: `google`. Resposta do token com `access_denied` vira `negado`; outro erro, ou resposta sem token, vira `google`.

**Gerenciador: volta, prazos e erros**
R17. A volta só vale com o `state` do pedido: pedido ao `127.0.0.1` sem o `state` certo é ignorado e o login continua esperando. A página de volta, em pt ou en, mostra sucesso ou erro. Caminho diferente de `/` recebe 404.
R18. O pedido ao Google leva `access_type=offline` e `prompt=consent`. O login espera até 5 minutos (trocável por `tempoLimiteMs`); passou disso, erro `tempo`.
R19. Na volta, `access_denied` vira `negado` e qualquer outro erro vira `google`. Troca sem `access_token` ou sem `refresh_token` vira `google`. `invalid_grant` na troca vira `sem-login`.
R20. `criarLoginDesktop` lança `config` sem client ID ou sem segredo. O agente esconde a conta se faltar um dos dois.

**Site: sessão e script**
R21. A sessão só vale se `expiraEm - 60_000 > agora()`. Fora disso, `sessao()` devolve null e `token()` falha com `sem-login`, mas `ultimoUsuario()` ainda devolve a última conta guardada.
R22. Chamar `entrar()` com um pedido pendente rejeita o pedido anterior com `cancelado`.
R23. O script do Google tem 15 s para carregar. Falha ou tempo esgotado viram `rede`, e `preparar()` pode tentar de novo.

**Comum**
R24. Falha de rede num pedido vira `rede`. A busca da conta com resposta 401 vira `sem-login`, e a foto só entra se começar por `https://`. A revogação ignora qualquer falha: a sessão local é apagada do mesmo jeito.

## Arquivos

- `packages/sync/src/google.ts:5` — escopos, endereços, erros, busca da conta e revogação
- `packages/sync/src/node.ts:77` — `criarLoginDesktop`
- `packages/sync/src/web.ts:109` — `criarLoginWeb`; a carga do script fica em `carregarGIS` (linha 70)
- `apps/gerenciador/src/agente/account/account.ts:31` — conta escondida sem client ID ou segredo
- `packages/cli/scripts/empacotar.mjs:48` — client ID e segredo no build
- `docs/ACCOUNT.md` — como configurar

## Testes

- `packages/sync/test/login.test.ts` — login no app do computador (PKCE, `state` ignorado, `access_type`, cofre, `token(true)`, sair, esquecer sem revogar, sem Drive, `invalid_grant`, cancelar) e login no site (entrar, sessão vencida, último usuário, sair, sem Drive, sem client ID). Sem teste: a folga de 60 s (R7 e R21), o tempo limite, a página de volta e a carga do script.

## Falhas conhecidas

- `conta.googleClientIdWeb` e `conta.googleClientIdDesktop` estão vazios em `data/config.json`, e o segredo `SA_GOOGLE_DESKTOP_SECRET` não existe: a conta não aparece em lugar nenhum hoje.
- No site, o token de acesso do Google fica em texto claro no `localStorage` (`packages/sync/src/web.ts:130`).
- O segredo do app instalado vai embutido no pacote publicado (`__SA_GOOGLE_SECRET__`). Para app instalado o Google trata esse segredo como não confidencial, mas ele fica legível por qualquer pessoa.
- Sair em outra aba não encerra a sessão desta: o evento `storage` só avisa os ouvintes e não limpa `memoria` (`packages/sync/src/web.ts:213-215`), e `sessao()` e `token()` leem `memoria` primeiro (`packages/sync/src/web.ts:200` e `packages/sync/src/web.ts:226`). O token revogado continua sendo devolvido até vencer.
