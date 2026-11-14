# Login com Google

> Estado: parcial · Área: núcleo

## O que faz

Entra com a conta Google para ler e gravar o perfil no Drive. Há dois fluxos: no site (Google Identity Services, token em popup) e no gerenciador (app instalado, PKCE com volta em `127.0.0.1`). Sem configuração, a conta fica escondida nos dois.

## Regras

R1. Escopos pedidos: `openid`, `email`, `profile` e `drive.appdata`.
R2. Sem o escopo do Drive concedido, o login é recusado com erro `negado`. No gerenciador, o refresh token é revogado.
R3. Erros têm código: `sem-login`, `cancelado`, `tempo`, `negado`, `rede`, `google`, `config`.

**Gerenciador (Node)**
R4. Abre o navegador padrão. O Google volta para `http://127.0.0.1:<porta livre>`.
R5. Usa PKCE com `S256`.
R6. Guarda o refresh token e o usuário num "cofre" que quem chama fornece. O token de acesso fica só em memória.
R7. `token()` renova pelo refresh token quando faltam menos de 60 s para vencer.
R8. Renovação com erro `sem-login` apaga o cofre.
R9. `sair` revoga o refresh token e apaga o cofre. `cancelar` encerra um login em andamento.
R10. O client ID vem de `conta.googleClientIdDesktop` no config; o segredo de app instalado vem só da variável `SA_GOOGLE_DESKTOP_SECRET` do build.

**Site (navegador)**
R11. Carrega o Google Identity Services e pede o token em popup, com a dica do último e-mail.
R12. Guarda `usuario`, `accessToken` e `expiraEm` em `localStorage`. Sem armazenamento, a sessão vale só na aba.
R13. Não há refresh token no site: sessão vencida exige entrar de novo.
R14. `aoMudar` avisa quando a sessão muda, inclusive por outra aba.
R15. `sair` revoga o token de acesso e apaga a sessão.
R16. Popup fechado: erro `cancelado`. Popup bloqueado: erro `negado`.

## Arquivos

- `packages/sync/src/google.ts:5` — escopos, endereços e erros
- `packages/sync/src/node.ts:75` — `criarLoginDesktop`
- `packages/sync/src/web.ts:109` — `criarLoginWeb`
- `packages/cli/scripts/empacotar.mjs:48` — client ID e segredo no build
- `docs/CONTA.md` — como configurar

## Testes

- `packages/sync/test/login.test.ts` — login no app do computador e login no site

## Falhas conhecidas

- `conta.googleClientIdWeb` e `conta.googleClientIdDesktop` estão vazios em `data/config.json`, e o segredo `SA_GOOGLE_DESKTOP_SECRET` não existe: a conta não aparece em lugar nenhum hoje.
- No site, o token de acesso do Google fica em texto claro no `localStorage` (`packages/sync/src/web.ts:130`).
- O segredo do app instalado vai embutido no pacote publicado (`__SA_GOOGLE_SECRET__`). Para app instalado o Google trata esse segredo como não confidencial, mas ele fica legível por qualquer pessoa.
