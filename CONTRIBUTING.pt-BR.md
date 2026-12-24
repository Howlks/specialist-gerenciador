# Como contribuir

Obrigado por querer ajudar o Specialist Agent. Dá para contribuir sem programar: sugerindo um projeto para o catálogo, mandando um pack, relatando um erro ou ajudando nas [Discussions](https://github.com/Howlks/specialist-gerenciador/discussions). Ao participar, você concorda com o [código de conduta](CODE_OF_CONDUCT.md).

*In English: [CONTRIBUTING.md](CONTRIBUTING.md) (a versão de referência).*

## Jeitos de ajudar

| Quero... | Onde |
|---|---|
| Tirar uma dúvida | Discussions > Q&A (Dúvidas até o dono renomear a categoria, veja [docs/COMMUNITY.md](docs/COMMUNITY.md)) |
| Pedir uma função ou um pack que ainda não existe | Discussions > Ideas (Ideias até a troca de nome) |
| Sugerir um projeto do GitHub para o catálogo | [Issue "Sugerir um projeto"](https://github.com/Howlks/specialist-gerenciador/issues/new?template=suggest-project.yml) |
| Reivindicar um item do catálogo que eu mantenho | [Issue "Reivindicar um item"](https://github.com/Howlks/specialist-gerenciador/issues/new?template=claim.yml) (veja abaixo) |
| Mandar o meu setup para a vitrine da comunidade | No site, com **Enviar meu pack**, em Meu setup > Compartilhar, na página Comunidade ou na sua conta (abre a [issue "Enviar um pack"](https://github.com/Howlks/specialist-gerenciador/issues/new?template=pack.yml) já preenchida) |
| Mandar um perfil (o que fica ligado e o que fica guardado para uma tarefa) | No site, em [Perfis](https://specialistagent.com.br/profiles?lang=pt#make), **Fazer o meu perfil** (abre a [issue "Enviar um perfil"](https://github.com/Howlks/specialist-gerenciador/issues/new?template=profile.yml) já preenchida) |
| Sugerir um vídeo sobre um projeto, meu ou não | [Issue "Sugerir um vídeo"](https://github.com/Howlks/specialist-gerenciador/issues/new?template=creator-video.yml) |
| Relatar um erro | [Issue "Relatar um erro"](https://github.com/Howlks/specialist-gerenciador/issues/new?template=bug.yml) |
| Relatar uma falha de segurança | **Nunca numa issue pública.** Veja [SECURITY.pt-BR.md](SECURITY.pt-BR.md) |
| Mudar código ou documentação | Pull request (veja abaixo) |

## Regras da curadoria

O catálogo só aponta para projetos públicos do GitHub; ele não guarda código de terceiros. Um projeto entra quando:

- tem **500 estrelas ou mais** (mods do Claude Code podem entrar antes, com o selo de projeto novo);
- o README explica como instalar no **Windows ou no Mac**;
- a licença está clara no repositório (projeto sem licença ou com licença não comercial só entra com o aviso no campo `note`);
- está ativo (projeto parado há mais de um ano ganha o selo "sem atualização"; projeto arquivado sai dos packs).

O que não entra:

- nada de pirataria, de burlar licença ou pagamento, de trapaça em jogo online, de invadir sistema dos outros, de espalhar malware ou de coletar dados pessoais sem consentimento;
- clonagem de voz ou de rosto sem um aviso claro de consentimento.

Projetos de **uso duplo** (engenharia reversa, análise de malware, testes de segurança, mods que mudam jogos instalados) podem entrar marcados como **uso avançado**, com o aviso de risco em português e em inglês. O formato está em [docs/CURATION.md](docs/CURATION.md#advanced-use).

Links de apoio e de afiliado **nunca** mudam a ordem, as estrelas, os filtros ou a entrada de um projeto. A curadoria revisa as sugestões uma vez por semana. Um robô lê o repositório que você sugeriu, sem rodar nada, e comenta na issue um rascunho de ficha com o que achou e uma varredura de segurança; quem decide é a curadoria.

### Packs da comunidade

1. Monte o setup no site e clique em **Enviar meu pack**.
2. O GitHub abre o formulário já com o código `SA-` e os itens. Diga para que serve o pack e marque as caixas das regras.
3. A issue é criada com o rótulo `pack`. Quando a curadoria aprova, ela ganha o rótulo `approved` (`aprovado` antes da troca de nome, que ainda vale) e o pack aparece na vitrine do site com o seu usuário do GitHub.
4. Se o texto ou o título mudar depois da aprovação, por alguém que não seja quem aprovou, o pack sai da vitrine até a curadoria aprovar de novo.

### Reivindicações de autor

Se você mantém um projeto que está no catálogo, pode reivindicar o item dele e depois propor a descrição, os links e os vídeos.

1. Abra a [issue "Reivindicar um item"](https://github.com/Howlks/specialist-gerenciador/issues/new?template=claim.yml) com o endereço da página do item (`/items/<id>`).
2. Prova, uma das duas: você abre a issue com a conta do GitHub dona do repositório (só para repositório pessoal), ou o branch padrão do repositório tem o arquivo `.github/specialist-agent-claim` com o endereço da issue. Repositório de uma organização só aceita o arquivo. Um robô confere a prova e comenta; depois de adicionar o arquivo, edite a issue para ele conferir de novo.
3. A curadoria revisa a reivindicação e aprova com o rótulo `approved` (`aprovado` antes da troca de nome, que ainda vale). O item passa a registrar o seu login (`claim`).
4. Proponha mudanças por pull request, só na descrição do item (`sub`, `what`, `powers`, `run`, `note` e os mesmos campos em `en`), nos links e nos vídeos (`videos`, `preview`). A ordem dos itens e dos packs, as estrelas, o selo, a instalação e o uso avançado ficam com a curadoria e com a análise automática.
5. Quando a curadoria faz o merge da sua mudança, o item ganha `claim.reviewedAt` e o site mostra "O autor revisou" com o seu login.

## Rodar no seu computador

Precisa do [Node.js](https://nodejs.org) 24 (ou 22.22 em diante). Detalhes em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```bash
npm install
npm run dev        # site em http://localhost:4321
npm run app        # gerenciador direto do código
npm test           # valida o catálogo, gera o site e roda todos os testes
npm run typecheck  # confere os tipos
```

## Pull requests

- Uma mudança por pull request, com testes quando mexe em código. Um pull request cujo título tem o tipo `fix` (`fix:`, `fix(scope):`) e que muda código dentro de uma pasta `src` ou em `scripts/` precisa adicionar ou mudar um arquivo de teste.
- `npm test` e `npm run typecheck` precisam passar. O GitHub roda os mesmos testes e instala o agente de verdade no Windows, no Mac e no Linux.
- Commits no padrão [Conventional Commits](https://www.conventionalcommits.org), em inglês: `feat(catalog): ...`, `fix(agent): ...`, `docs: ...`. O tipo decide a próxima versão (`feat` e `fix` lançam versão; `docs`, `chore`, `ci`, `test` não).
- Assine os commits com `git commit -s` ([Developer Certificate of Origin](https://developercertificate.org)): a linha `Signed-off-by` diz que você tem o direito de mandar aquele código.
- Só pessoas assinam commits: nada de ferramenta de IA ou robô como autor, committer ou `Co-authored-by`, e nada de linha "Generated with" de ferramenta. A checagem "Pull request policy" lê cada commit do pull request.
- Nunca mande chave, senha, token ou arquivo `.env`.
- Texto para quem usa sempre em português e em inglês. Código e documentação em inglês; contratos públicos (chaves do catálogo, variáveis `SA_*`, parâmetros de URL, nomes de arquivo na pasta do usuário, chaves de i18n, ids dos campos dos formulários de issue) mantêm o nome. Os rótulos têm nome em inglês; os antigos em português (`aprovado`, `curadoria`, `em-analise`) foram renomeados no lugar e ainda são lidos ([docs/specs/operations/github-surfaces.md](docs/specs/operations/github-surfaces.md)).
- Tudo o que as pessoas veem no GitHub (rótulos, formulários, categorias das Discussions, nomes de workflow e de passo, issues e comentários de robô) vem primeiro em inglês, com a tradução em português depois: "Video suggestions · Sugestões de vídeos". Comandos, subcomandos e opções da CLI são em inglês; não têm apelido em português (`docs/specs/core/cli-commands.md` R21).
- Nada de `next/*` fora de `apps/web`, e nada de cor fixa no código fora dos tokens da marca.

## Licença das contribuições

Ao contribuir, você concorda que o seu código entra sob a licença [MIT](LICENSE) e o seu texto ou os seus dados de catálogo sob [CC BY 4.0](LICENSE-CONTENT.md), as mesmas do projeto. O nome e os logos do Specialist Agent não estão licenciados ([BRAND.md](BRAND.md)).
