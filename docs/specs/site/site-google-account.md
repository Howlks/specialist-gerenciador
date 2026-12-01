# Conta Google no site

> Estado: parcial · Área: site

## O que faz

Com a conta ligada, o Meu setup do site aparece no gerenciador e o que o gerenciador instalou aparece no site.
Os dados ficam num arquivo na pasta oculta do app no Google Drive da própria pessoa. Não há servidor nosso.
Hoje o botão está escondido: `conta.googleClientIdWeb` está vazio em `data/config.json`.
O passo a passo para ligar está em `docs/ACCOUNT.md`.

## Regras

R1. Sem `googleClientIdWeb`, nada da conta aparece. O HTML gerado nunca tem o botão.
R2. Login pelo Google Identity Services, modelo de token em janela. Escopos: `openid`, `email`, `profile`, `drive.appdata`.
R3. Se a pessoa desmarcar a permissão do Drive, o login é recusado com o erro `negado`.
R4. O token vale `expires_in` (padrão 3600 s) e conta como vencido 60 s antes. Vencido, o topo mostra "Sincronizar" e espera o clique.
R5. Sincroniza: ao entrar, ao abrir a página com sessão válida, ao voltar o foco para a aba e no botão do menu. Também 2 s depois de mudar o setup, mas só depois da primeira sincronização da sessão; sair e apagar zeram isso.
R6. O site manda o perfil guardado da última sincronização (computadores, envios web, idioma) com o Meu setup por cima. No site, só as escolhas mudam. A junção é item a item: o que mudou por último vence.
R7. Depois de juntar, o setup local vira a lista do perfil, filtrada pelo catálogo.
R8. O arquivo no Drive é `specialist-agent.json`. Ao ler: até 3000 escolhas e 24 dispositivos, e marcas de remoção com mais de 120 dias somem. Cópias repetidas do arquivo são juntadas no mais recente e as outras, apagadas. Um 401 ganha uma nova tentativa.
R9. Guardado no navegador: `localStorage['sa-conta']` (usuário, token e validade) e `localStorage['sa-perfil']` (último perfil).
R10. Com o perfil guardado, os computadores continuam aparecendo depois que o token vence.
R11. "Seus computadores": nome, sistema, última vez visto, versão do gerenciador e itens instalados.
R12. Item instalado num computador ganha a marca "Instalado no (nome do PC)"; em 2 ou mais, "Instalado em {n} computadores", com os nomes na dica. Ele conta como `instalado` no filtro.
R13. "Sair" revoga o token no Google e apaga `sa-conta` e `sa-perfil`. O setup local fica.
R14. "Apagar meus dados do Drive" pede confirmação na própria página, apaga o arquivo e o perfil guardado.
R15. Erro de conta vira aviso de 6 s. Erro `sem-login` marca a sessão como vencida.
R16. O frame do login (`accounts.google.com`) está liberado na política de conteúdo.
R17. Se a junção muda o setup local e veio mudança de outro aparelho, aparece o aviso `conta.recebido`.
R18. Entrar ou sair numa aba muda a sessão nas outras abas (evento `storage` de `sa-conta`).
R19. Ao abrir a página, o script do Google já começa a carregar. Sem resposta em 15 s, vira erro `rede`.
R20. Um novo login usa `prompt: ''` e o último e-mail como `login_hint`: se a pessoa já autorizou, a janela abre e fecha sozinha.
R21. O menu mostra nome, e-mail e a hora da última sincronização, ou "nunca" antes da primeira.
R22. A política de privacidade ganha a seção da conta se `googleClientIdWeb` ou `googleClientIdDesktop` estiver preenchido.

## Arquivos

- `apps/web/src/features/conta/ContaProvider.tsx:71` — sincronização, foco da aba e espera de 2 s
- `apps/web/src/features/conta/sincronia.ts:27` — perfil enviado e setup que volta do perfil
- `apps/web/src/features/conta/MenuConta.tsx:24` — menu: sincronizar, sair e apagar
- `apps/web/src/features/instalados/MarcasItem.tsx:50` — marca dos computadores
- `packages/sync/src/web.ts:128` — sessão no navegador
- `packages/sync/src/drive.ts:103` — leitura, cópias repetidas e gravação no Drive
- `packages/sync/src/perfil.ts:216` — `mesclar`, a junção; `comSetup` na linha 253

## Testes

- `apps/web/test/conta.test.tsx` — escondida sem client ID; entrar, juntar, marca com 1 PC, apagar e sair; sincronia em 2 s
- `packages/sync/test/` — perfil, Drive e login
- Sem teste: token vencendo com a aba em foco, marca com 2 ou mais PCs, troca de aba.

## Falhas conhecidas

- R4 não vale com a aba em foco: o token vence e `sincronizar` sai calado sem marcar a sessão como vencida (`apps/web/src/features/conta/ContaProvider.tsx:72`). A espera de 2 s e o botão do menu (`apps/web/src/features/conta/MenuConta.tsx:24`) não fazem nada nem avisam. O topo só mostra "Sincronizar" quando a aba perde e recupera o foco (`ContaProvider.tsx:120`).
- Depois de apagar, a sessão continua ativa. No próximo foco ou clique em Sincronizar, o arquivo volta ao Drive com o setup local (`apps/web/src/features/conta/ContaProvider.tsx:119`, `packages/sync/src/drive.ts:141`).
- Id que o catálogo deste site não conhece é tirado do setup local e, na sincronização seguinte, sai desligado para todos os aparelhos. `apps/web/src/features/conta/sincronia.ts:30`, `packages/sync/src/perfil.ts:253`
- O idioma nunca é sincronizado: `comIdioma` não é chamado em lugar nenhum. `packages/sync/src/perfil.ts:293`
- Os limites de 3000 e 24 só cortam o que é lido; a junção e a gravação podem passar deles. `packages/sync/src/perfil.ts:154`, `packages/sync/src/perfil.ts:164`
- No site, a recusa por falta da permissão do Drive não revoga o token já concedido. `packages/sync/src/web.ts:151`
- suspeita: item desligado (`ativo: false`) num computador conta como instalado na marca e no filtro. `packages/sync/src/perfil.ts:303`
- O token de acesso fica em claro em `localStorage['sa-conta']`. `packages/sync/src/web.ts:128`
