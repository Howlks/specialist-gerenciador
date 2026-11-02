<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="packages/brand/logos/logo-completo-escuro-animado.svg"><img src="packages/brand/logos/logo-completo-animado.svg" alt="Specialist Agent" width="360"></picture></p>

<p align="center"><b>Transforme o seu Claude Code num especialista.</b><br>
O gerenciador de pacotes da sua IA: instale, atualize, ligue e desligue mods, skills, plugins e programas num app só.</p>

---

O Specialist Agent é um gerenciador de pacotes de IA: um app para Windows, Mac e Linux que instala e gerencia projetos famosos do GitHub para o Claude Code e para IA no seu computador. Você escolhe um pack pronto (ou monta o seu no site), vê o que roda na sua máquina e o app instala, atualiza, liga, desliga e remove. Site e app em português e inglês, com troca automática.

- **App para Windows, Mac e Linux**: mostra o que está instalado, o que tem atualização e o que está parado, liga e desliga skills, plugins, mods e conectores com uma chave, mostra o que você mais usa e se atualiza sozinho. Veja [docs/APP.md](docs/APP.md).
- **Conta com Google**: o que você escolhe no site aparece no app, e o que o app instalou aparece no site. Os dados ficam no Google Drive da própria pessoa, sem servidor nosso. Veja [docs/CONTA.md](docs/CONTA.md).
- **144 projetos** com estrelas, contribuidores, licença e data de atualização vindos do GitHub, e **30 packs prontos** por tema: Terminal e mods, Jogos, Design, Vídeo e voz, Programação, IA no PC e Engenharia reversa (sempre para uso autorizado).
- **Checagem do PC**: diz o que roda bem, o que roda no limite e o que não roda.
- **Terminal e conector MCP**: `npx specialist-agent app` baixa e abre o app; `npx specialist-agent` também instala pelo terminal e liga o catálogo ao Claude Code.
- **Vitrine da comunidade**: packs enviados como issue e aprovados pela curadoria aparecem no site.
- **Segurança**: verificação semanal com 8 checagens por projeto, mostrada no site e no app.
- **Custo zero**: site no GitHub Pages, robôs e instaladores no GitHub Actions, login no Drive de cada pessoa. Veja [docs/CUSTO-ZERO.md](docs/CUSTO-ZERO.md).

## Como está organizado

Monorepo com npm workspaces, TypeScript em tudo e as regras de negócio num pacote só. Detalhes em [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

```
apps/web/          o site (Next.js, exportado estático para o GitHub Pages)
apps/desktop/      o app gerenciador (Electron + React)
packages/core/     regras compartilhadas: catálogo, códigos SA-, dependências, plano de instalação, PC
packages/sync/     login com Google e o perfil no Drive do próprio usuário
packages/cli/      o pacote do npm specialist-agent (terminal, comando app e conector MCP)
packages/brand/    cores, fontes e logos
data/              catálogo, curadoria e configuração (editados à mão)
catalog/           o catálogo público gerado
scripts/           dados, segurança, curadoria, versão e publicação
docs/              arquitetura, app, conta, publicação, curadoria e monetização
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
| `npm run app` | abre o app desktop |
| `npm run cli -- catalogo voz` | usa o terminal direto do código |
| `npm test` | valida o catálogo e roda todos os testes |
| `npm run typecheck` | confere os tipos de todos os pacotes |
| `npm run atualizar` | busca estrelas e datas no GitHub (precisa de `GITHUB_TOKEN`) |
| `npm run descobrir` | lista projetos populares que ainda não estão no catálogo |

## Automação sem custo

| Quando | O que acontece |
|---|---|
| A cada funcionalidade nova | A Action **Lançar versão** dá o próximo número pelos commits, gera os instaladores do app e o pacote da Microsoft Store, cria a Release, publica o pacote no npm e atualiza o site. O app instalado se atualiza sozinho. |
| A cada envio | **Validar** roda os testes e confere os tipos. **Publicar o site** publica o site quando ele ou os dados mudam. |
| Toda segunda | **Atualizar catálogo** busca estrelas, contribuidores, licença e datas e roda a verificação de segurança. |
| Toda quinta | **Descobrir projetos** abre uma issue com projetos populares para a curadoria avaliar. Nada entra sozinho. |
| Quando uma issue de pack muda | **Vitrine da comunidade** monta a lista com os packs aprovados. |

Como publicar e o que configurar uma vez: [docs/PUBLICAR.md](docs/PUBLICAR.md).

## Ganhar dinheiro

Tudo é ligado no `data/config.json`. Campo vazio deixa o recurso escondido. O passo a passo de cada fonte está em [docs/MONETIZACAO.md](docs/MONETIZACAO.md).

## Curadoria

Como adicionar um projeto ou um pack: [docs/CURADORIA.md](docs/CURADORIA.md).

## Aviso

O Specialist Agent não é dono, autor nem mantenedor dos projetos listados. Cada projeto pertence aos seus autores e segue a própria licença. O Specialist Agent não é afiliado à Anthropic. Claude e Claude Code são marcas da Anthropic.

## Licença

[MIT](LICENSE). As fontes em `packages/brand/fonts` usam a licença SIL Open Font License 1.1.
