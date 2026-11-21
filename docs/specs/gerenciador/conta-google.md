# Conta Google

> Estado: parcial · Área: gerenciador

## O que faz

Entrar com a conta Google sincroniza o "Meu setup" e o retrato deste computador com a pasta oculta do app no Google Drive. Os tokens ficam só no agente; a janela nunca os vê. Hoje a conta fica escondida, porque o pacote sai sem as credenciais do Google. O formato do perfil e o login ficam em `packages/sync`.

## Regras

R1. A conta só aparece se o pacote foi gerado com `__SA_GOOGLE_CLIENT_ID__` e `__SA_GOOGLE_SECRET__`. Rodando do código, fica escondida.
R2. Login no navegador padrão (PKCE, retorno em `127.0.0.1`). Só um login por vez; dá para cancelar.
R3. O refresh token fica em `~/.specialist-agent/conta/conta.json`, modo 600. Sair apaga o arquivo.
R4. A cópia local do perfil fica em `conta/perfil.json`. O id do computador, aleatório e fixo, fica em `conta/dispositivo.json`.
R5. Sincroniza: ao ligar (se já há login), depois de entrar, a cada 15 minutos, 5 segundos depois de cada tarefa (várias mudanças viram uma sincronização só) e no botão "Sincronizar agora".
R6. Uma sincronização por vez. Quem chega durante uma espera a mesma.
R7. Retrato do computador: nome (até 60 caracteres), sistema, versão do agente, o que está instalado (chave, nome, tipo, ativo, item, versão) e um resumo do PC (marca, placa, VRAM, RAM).
R8. Sem mudança no retrato, o "visto em" só anda a cada 12 horas, para não gravar no Drive à toa.
R9. "Escolhidos no site": os itens do Meu setup que não estão neste computador e que o catálogo conhece. Aparecem em Instalados com "Instalar", "Instalar todos" e "Dispensar".
R10. "Dispensar" tira o item do Meu setup em todos os computadores.
R11. Gerar ou tirar um `.zip` na tela "Na web" registra o envio no perfil.
R12. Erro `sem-login` derruba a sessão local. Os outros erros aparecem numa faixa no cartão da conta.
R13. "Sair" limpa o perfil local. "Apagar meus dados do Drive" pede confirmação, apaga o arquivo do Drive e sai da conta.
R14. Estados de ocupado: `login`, `sync`, `logout`, `erase`. Os botões ficam desligados enquanto dura.
R15. Nenhuma chamada de conta pede a chave da janela.

## Arquivos

- `apps/gerenciador/src/agente/account/account.ts:30` — login, sincronização, sair, apagar
- `apps/gerenciador/src/agente/account/snapshot.ts:47` — retrato do computador e escolhidos
- `apps/gerenciador/src/agente/account/cofre.ts:7` — arquivo do refresh token
- `apps/gerenciador/src/agente/account/local.ts:6` — perfil local e id do computador
- `apps/gerenciador/src/agente/inicio.ts:119` — credenciais vindas do build
- `apps/gerenciador/src/interface/src/features/account/AccountCard.tsx:64` — cartão em Ajustes
- `apps/gerenciador/src/interface/src/features/installed/ChosenOnSite.tsx:8` — escolhidos no site

## Testes

- `apps/gerenciador/tests/agente/sync.test.ts` — retrato, "visto em" parado, escolhidos, cofre só do usuário.
- `apps/gerenciador/tests/interface/app.test.tsx` — entrar, ver os escolhidos e confirmar antes de apagar (na API de demonstração).
- O login de verdade e o Drive são testados em `packages/sync/test/`.

## Falhas conhecidas

- Não funciona em produção: `googleClientIdDesktop` está vazio em `data/config.json` e o segredo `SA_GOOGLE_DESKTOP_SECRET` não existe no repositório.
- `onFocus` (sincronizar quando a janela volta ao foco) existe e nunca é chamado. `apps/gerenciador/src/agente/account/account.ts:88`
- O idioma nunca é sincronizado: `comIdioma` do `packages/sync` não é chamado pelo gerenciador.
- A biblioteca e os perfis do controlador de contexto não entram no perfil sincronizado.
- "Dispensar" e "Apagar" mudam dados em outros computadores sem a chave da janela.
