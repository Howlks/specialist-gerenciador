# @specialist-agent/sync

Login com Google e o perfil do usuário guardado na pasta oculta do app no Google Drive dele (`appDataFolder`). Não existe servidor do Specialist Agent no meio: o site e o gerenciador falam direto com o Google, e o arquivo fica na conta da própria pessoa.

## O que fica salvo

Um único arquivo, `specialist-agent.json`, com:

- `escolhas`: os itens do Meu setup (ligados e os que saíram, para a remoção valer nos outros aparelhos);
- `dispositivos`: cada computador com o gerenciador, com o que está instalado e um resumo do PC;
- `web`: as skills preparadas para o Claude.ai na tela "Na web" do gerenciador;
- `idioma`.

Nada de senha, histórico de conversa ou arquivo do usuário. A mesclagem é item a item e o que mudou por último vence, então site e gerenciador podem salvar em qualquer ordem.

## Módulos

| Importação | Onde roda | O que faz |
|---|---|---|
| `@specialist-agent/sync/perfil` | qualquer lugar | tipos, `perfilVazio`, `normalizarPerfil`, `mesclar`, `escolher`, `comSetup`, `escolhidos`, `salvarDispositivo`, `salvarEnvioWeb`, `instaladosPorItem` |
| `@specialist-agent/sync/drive` | qualquer lugar (fetch) | `criarDrive({ token })` com `ler`, `gravar`, `apagar`; `sincronizar(drive, local)` |
| `@specialist-agent/sync/web` | navegador | `criarLoginWeb({ clientId })`: Google Identity Services, token de 1 hora |
| `@specialist-agent/sync/node` | agente local do gerenciador (Node) | `criarLoginDesktop({ clientId, clientSecret, abrirNavegador, cofre })`: navegador do sistema, volta em `http://127.0.0.1:<porta>` com PKCE, refresh token no cofre |
| `@specialist-agent/sync/google` | qualquer lugar | escopos, endereços, `ErroConta` e seus códigos |

Escopos pedidos: `openid email profile https://www.googleapis.com/auth/drive.appdata`. O `drive.appdata` só enxerga a pasta do próprio app e não exige verificação do Google. Para ligar o login, veja `docs/ACCOUNT.md`.
