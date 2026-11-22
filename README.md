<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="packages/brand/logos/logo-completo-escuro-animado.svg"><img src="packages/brand/logos/logo-completo-animado.svg" alt="Specialist Agent" width="360"></picture></p>

# Specialist Agent (gerenciador)

Este repositório é o **gerenciador fechado** do Specialist Agent, da Howlks, **para uso interno**. Não é distribuído de graça e não vai para o npm. Ele reúne o agente local e a janela do gerenciador, o catálogo, os instaladores, o site specialistagent.com.br, a sincronização com o Google e as automações.

O controlador de contexto (biblioteca, perfis, roteador, medição de tokens, conector MCP, plugin e marketplace do Claude Code) é um projeto aberto à parte, e o nome `specialist-agent` no npm e no comando é dele. Aqui ficam só o gerenciador e o catálogo.

O Specialist Agent gerencia projetos famosos do GitHub para o Claude Code e para IA no computador: o gerenciador instala, atualiza, liga, desliga e remove, depois de a pessoa confirmar. Site e gerenciador em português e inglês.

## O que tem

- **Gerenciador**: mostra o que está instalado, o que tem atualização e o que está parado, liga e desliga skills, plugins, mods e conectores com uma chave, mostra o que você mais usa e se atualiza sozinho. Veja [docs/APP.md](docs/APP.md).
- **Seguro por padrão**: o agente só escuta no próprio computador (`127.0.0.1`), exige um código secreto criado na instalação, recusa pedidos de outros sites e só instala o que está no catálogo, depois da sua confirmação. Cada versão é instalada de verdade no Windows, no Mac e no Linux antes de sair.
- **Conta com Google**: o que você escolhe no site aparece no gerenciador, e o que o gerenciador instalou aparece no site. Os dados ficam no Google Drive da própria pessoa, sem servidor nosso. Veja [docs/CONTA.md](docs/CONTA.md).
- **144 projetos** com estrelas, contribuidores, licença e data de atualização vindos do GitHub, e **30 packs prontos** por tema: Terminal e mods, Jogos, Design, Vídeo e voz, Programação, IA no PC e Engenharia reversa (marcada como uso avançado, com aviso de risco antes de instalar).
- **Checagem do PC**: diz o que roda bem, o que roda no limite e o que não roda.
- **Filtros**: tipo, com qual IA funciona (Claude Code, Cursor, Codex, ChatGPT), para que serve, sistema, se roda no seu PC (memória, placa e disco), placa de vídeo, licença, estrelas, atualização, segurança, vídeo ou prévia, linguagem, tamanho, internet, conta ou chave e o que já está instalado. Cada valor mostra quantos sobram, a busca aceita erro de digitação e o filtro fica no link, igual no site e no gerenciador. O que o catálogo não informa aparece como "não informado".
- **Vitrine da comunidade**: packs enviados e aprovados pela curadoria aparecem no site.
- **Projetos verificados**: verificação semanal com 8 checagens por projeto, mostrada no site e no gerenciador.

## Como está organizado

Monorepo com npm workspaces, TypeScript em tudo e as regras de negócio num pacote só. Detalhes em [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

```
apps/web/          o site (Next.js, exportado estático para o GitHub Pages) e os instaladores
apps/gerenciador/  o agente local (Node, em 127.0.0.1) e a janela do gerenciador (React, PWA)
packages/core/     regras compartilhadas: catálogo, códigos SA-, dependências, plano de instalação, PC
packages/sync/     login com Google e o perfil no Drive do próprio usuário
packages/cli/      o terminal e o instalador do agente (não vai para o npm)
packages/brand/    cores, fontes e logos
data/              catálogo, curadoria e configuração (editados à mão)
catalog/           o catálogo público gerado
scripts/           dados, segurança, curadoria, versão e publicação
docs/              arquitetura, gerenciador, conta, publicação e curadoria
```

## Rodar no seu computador

Precisa do [Node.js](https://nodejs.org) 24 (ou 22.22 em diante).

```bash
npm install
npm run dev
```

Abra http://localhost:4321. Para parar, aperte Ctrl+C.

| Comando | O que faz |
|---|---|
| `npm run dev` | site em modo de desenvolvimento |
| `npm run build` | gera os dados e o site exportado em `apps/web/out` |
| `npm run servir` | serve `apps/web/out` como no GitHub Pages |
| `npm run app` | abre o gerenciador direto do código, sem instalar |
| `npm run cli -- catalogo voz` | usa o terminal direto do código |
| `npm test` | valida o catálogo e roda todos os testes |
| `npm run typecheck` | confere os tipos de todos os pacotes |
| `npm run atualizar` | busca estrelas e datas no GitHub (precisa de `GITHUB_TOKEN`) |
| `npm run descobrir` | lista projetos populares que ainda não estão no catálogo |

## Automação sem custo

As Actions que publicam, lançam versão ou gravam no repositório ficam desligadas até a variável `SA_AUTOMACAO=ligada` existir no repositório. Detalhes em [docs/PUBLICAR.md](docs/PUBLICAR.md#automação-desligada-até-você-ligar).

| Quando (com a automação ligada) | O que acontece |
|---|---|
| A cada funcionalidade nova | A Action **Lançar versão** dá o próximo número pelos commits, roda os testes, instala de verdade no Windows, no Mac e no Linux, cria a Release com o pacote do agente e atualiza o site. Os gerenciadores instalados se atualizam sozinhos. |
| A cada envio | **Validar** roda os testes, confere os tipos e testa a instalação nos três sistemas. **Publicar o site** publica o site quando ele ou os dados mudam. |
| Toda segunda | **Atualizar catálogo** busca estrelas, contribuidores, licença e datas e roda a verificação de segurança. |
| Toda quinta | **Descobrir projetos** abre uma issue com projetos populares para a curadoria avaliar. Nada entra sozinho. |
| Quando uma issue de pack muda | **Vitrine da comunidade** monta a lista com os packs aprovados. |

Como publicar e o que configurar uma vez: [docs/PUBLICAR.md](docs/PUBLICAR.md).

## Segurança

Falha de segurança: veja [SECURITY.md](SECURITY.md). Contato: hello@howlks.com.

## Aviso

O Specialist Agent não é dono, autor nem mantenedor dos projetos listados. Cada projeto pertence aos seus autores e segue a própria licença. O Specialist Agent não é afiliado à Anthropic. Claude e Claude Code são marcas da Anthropic.

## Licença

Código fechado: todos os direitos reservados à Howlks ([LICENSE](LICENSE)). O catálogo e a documentação usam a [CC BY 4.0](LICENSE-CONTENT.md). O nome e os logos não são licenciados ([MARCA.md](MARCA.md)). As fontes em `packages/brand/fonts` usam a SIL Open Font License 1.1.
