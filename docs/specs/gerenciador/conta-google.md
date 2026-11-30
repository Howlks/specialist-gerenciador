# Conta Google

> Estado: parcial · Área: gerenciador

## O que faz

Entrar com a conta Google sincroniza o "Meu setup" e o retrato deste computador com a pasta oculta do app no Google Drive. Os tokens ficam só no agente; a janela nunca os vê. Hoje a conta fica escondida, porque o pacote sai sem as credenciais do Google. O formato do perfil e o login ficam em `packages/sync`.

## Regras

R1. A conta só aparece se o pacote foi gerado com `__SA_GOOGLE_CLIENT_ID__` e `__SA_GOOGLE_SECRET__`. Rodando do código, fica escondida.
R2. Login no navegador padrão (PKCE, retorno em `127.0.0.1`). Só um login por vez; dá para cancelar.
R3. O refresh token fica em `~/.specialist-agent/conta/conta.json`, gravado com modo 600. Sair apaga o arquivo. Um `invalid_grant` ao renovar o token também apaga.
R4. A cópia local do perfil fica em `conta/perfil.json`. O id do computador, aleatório e fixo, fica em `conta/dispositivo.json`; um id fora de `/^[A-Za-z0-9_-]{6,64}$/` é trocado por um novo. Sair não apaga o id.
R5. Sincroniza: ao ligar (se já há login), depois de entrar, a cada 15 minutos, 5 segundos depois de cada tarefa (várias mudanças viram uma sincronização só), quando a janela volta ao foco (a janela chama `accountFocus`; só sincroniza se a última sincronização tem mais de 2 minutos e nada está em andamento) e no botão "Sincronizar agora". O laço de 15 minutos nasce no início sempre que há credenciais e, sem login, não faz nada.
R6. Uma sincronização por vez. Quem chega durante uma espera a mesma.
R7. Retrato do computador: nome (até 60 caracteres; vazio vira "Computador"), sistema, versão do agente, o que está instalado (chave, nome, tipo, ativo, item, versão) e um resumo do PC (marca, placa, VRAM, RAM). Sem PC detectado, fica o resumo salvo antes.
R8. Sem mudança no retrato, o "visto em" só anda a cada 12 horas, para não gravar no Drive à toa.
R9. "Escolhidos no site": os itens do Meu setup que não estão neste computador e que o catálogo conhece. Aparecem em Instalados com "Instalar" e "Dispensar"; "Instalar todos" só aparece com 2 ou mais.
R10. "Dispensar" tira o item do Meu setup em todos os computadores.
R11. Gerar ou tirar um `.zip` na tela "Na web" registra o envio no perfil.
R12. Erro `sem-login` numa sincronização tira a pessoa e os escolhidos do estado (`user: null`, `chosen: []`). Não apaga o perfil local; o cofre só é apagado no caso da R3. Todo erro, `sem-login` inclusive, aparece numa faixa no cartão da conta.
R13. "Sair" limpa o perfil local. "Apagar meus dados do Drive" pede confirmação, apaga o arquivo do Drive e sai da conta. Se o Drive falhar, a pessoa continua logada e o erro aparece na faixa.
R14. Estados de ocupado: `login`, `sync`, `logout`, `erase`. Os botões ficam desligados enquanto dura.
R15. `accountLogin`, `accountLogout`, `accountDismiss` e `accountErase` pedem a chave da janela. `accountCancel`, `accountSync` e `accountFocus` não pedem.
R16. Os escolhidos são recalculados ao fim de cada tarefa, antes da sincronização.
R17. Sem login, "Dispensar" e o registro de envio da "Na web" não fazem nada.

## Arquivos

- `apps/gerenciador/src/agente/account/account.ts:30` — login, sincronização, sair, apagar
- `apps/gerenciador/src/agente/account/snapshot.ts:47` — retrato do computador e escolhidos
- `apps/gerenciador/src/agente/account/cofre.ts:7` — arquivo do refresh token
- `apps/gerenciador/src/agente/account/local.ts:6` — perfil local e id do computador
- `apps/gerenciador/src/agente/inicio.ts:119` — credenciais vindas do build
- `apps/gerenciador/src/agente/rpc.ts:244` — chamadas de conta vindas da janela
- `apps/gerenciador/src/interface/src/features/account/AccountCard.tsx:64` — cartão em Ajustes
- `apps/gerenciador/src/interface/src/features/installed/ChosenOnSite.tsx:8` — escolhidos no site
- `apps/gerenciador/src/interface/src/state/events.ts:42` — foco da janela chama `accountFocus`

## Testes

- `apps/gerenciador/tests/agente/sync.test.ts` — retrato, "visto em" parado, escolhidos, cofre só do usuário.
- `apps/gerenciador/tests/interface/app.test.tsx` — entrar, ver os escolhidos e confirmar antes de apagar (na API de demonstração).
- `apps/gerenciador/tests/agente/conta-e-drive.test.ts` — foco da janela com a espera de 2 minutos e `accountFocus` sem a chave (R5, R15).
- `apps/gerenciador/tests/interface/conta-e-drive.test.ts` — a janela de volta ao foco chama `accountFocus` (R5).
- O login de verdade e o Drive são testados em `packages/sync/test/`.
- Sem teste de `local.ts`; R6, R12, R13, R16 e R17 não têm teste no gerenciador.

## Falhas conhecidas

- Não funciona em produção: `googleClientIdDesktop` está vazio em `data/config.json` e o segredo `SA_GOOGLE_DESKTOP_SECRET` não existe no repositório.
- Só a sincronização trata `sem-login`: no login e no apagar a pessoa continua logada no estado. `apps/gerenciador/src/agente/account/account.ts:110`, `apps/gerenciador/src/agente/account/account.ts:137`
- Um 401 do Drive depois de renovar o token vira `sem-login`, mas o cofre fica: no próximo início `start()` volta logado. `packages/sync/src/drive.ts:42`, `packages/sync/src/node.ts:203`, `apps/gerenciador/src/agente/account/account.ts:95`
- O modo 600 do cofre só vale quando o arquivo é criado e não tem efeito no Windows. `apps/gerenciador/src/agente/account/cofre.ts:14`
- `accountDismiss` aceita qualquer `itemId` de até 200 caracteres, mesmo fora dos escolhidos. `apps/gerenciador/src/agente/rpc.ts:249`
- O idioma nunca é sincronizado: `comIdioma` do `packages/sync` não é chamado pelo gerenciador.
- A biblioteca e os perfis do controlador de contexto não entram no perfil sincronizado.
- `accountSync` grava no Drive sem a chave da janela (só o que o agente já sincroniza sozinho).
