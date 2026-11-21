# Conta Google no site

> Estado: parcial · Área: site

## O que faz
Com a conta ligada, o Meu setup do site aparece no gerenciador e o que o gerenciador instalou aparece no site.
Os dados ficam num arquivo na pasta oculta do app no Google Drive da própria pessoa. Não há servidor nosso.
Hoje o botão está escondido: `conta.googleClientIdWeb` está vazio em `data/config.json`.

## Regras
R1. Sem `googleClientIdWeb`, nada da conta aparece. O HTML gerado nunca tem o botão.
R2. Login pelo Google Identity Services, modelo de token em janela. Escopos: `openid`, `email`, `profile`, `drive.appdata`.
R3. Se a pessoa desmarcar a permissão do Drive, o login é recusado.
R4. O token vale cerca de 1 hora. Passou, o topo mostra "Sincronizar" e espera o clique.
R5. Sincroniza: ao entrar, ao abrir a página com sessão válida, 2 s depois de mudar o setup, ao voltar o foco para a aba e no botão do menu.
R6. O site manda só o Meu setup. A junção é item a item: o que mudou por último vence.
R7. Depois de juntar, o setup local vira a lista do perfil, filtrada pelo catálogo.
R8. O arquivo no Drive é `specialist-agent.json`. Limites: 3000 escolhas e 24 dispositivos. Marcas de remoção somem após 120 dias.
R9. Guardado no navegador: `localStorage['sa-conta']` (usuário, token e validade) e `localStorage['sa-perfil']` (último perfil).
R10. Com o perfil guardado, os computadores continuam aparecendo depois que o token vence.
R11. "Seus computadores": nome, sistema, última vez visto, versão do gerenciador e itens instalados.
R12. Item instalado em algum computador ganha a marca "Instalado no <PC>" e conta como `instalado` no filtro.
R13. "Sair" revoga o token no Google e apaga `sa-conta` e `sa-perfil`. O setup local fica.
R14. "Apagar meus dados do Drive" pede confirmação na própria página, apaga o arquivo e o perfil guardado.
R15. Erro de conta vira aviso de 6 s. Erro `sem-login` marca a sessão como vencida.
R16. O frame do login (`accounts.google.com`) está liberado na política de conteúdo.

## Ligar o login
1. No Google Cloud, crie o projeto, ative a Google Drive API e publique a tela de consentimento como app externo.
2. Escopos: só os quatro de R2.
3. Crie o cliente "Aplicativo da Web" com a origem `https://specialistagent.com.br` (e `http://localhost:4321` para testar).
4. Ponha o ID do cliente em `data/config.json`, campo `conta.googleClientIdWeb`.
5. O cliente do gerenciador e o segredo `SA_GOOGLE_DESKTOP_SECRET` ficam na spec do gerenciador.

## Arquivos
- `apps/web/src/features/conta/ContaProvider.tsx:71` — sincronização
- `apps/web/src/features/conta/sincronia.ts:30` — setup que volta do perfil
- `packages/sync/src/web.ts:128` — sessão no navegador
- `packages/sync/src/perfil.ts:253` — `comSetup`, a junção do setup

## Testes
- `apps/web/test/conta.test.tsx` — escondida sem client ID; entrar, juntar, apagar e sair; sincronia em 2 s
- `packages/sync/test/` — perfil, Drive e login

## Falhas conhecidas
- Id que o catálogo deste site não conhece é tirado do setup local e, na sincronização seguinte, sai desligado para todos os aparelhos. `apps/web/src/features/conta/sincronia.ts:30`, `packages/sync/src/perfil.ts:253`
- O idioma nunca é sincronizado: `comIdioma` não é chamado em lugar nenhum. `packages/sync/src/perfil.ts:293`
- O token de acesso fica em claro em `localStorage['sa-conta']`. `packages/sync/src/web.ts:128`
- As páginas legais são `/privacidade` e `/termos`; no Google Cloud use esses endereços.
