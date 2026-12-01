# Como contribuir

Obrigado por querer ajudar o Specialist Agent. Dá para contribuir sem programar: sugerindo um projeto para o catálogo, mandando um pack, relatando um erro ou ajudando nas [Discussions](https://github.com/Howlks/specialist-gerenciador/discussions). Ao participar, você concorda com o [código de conduta](CODE_OF_CONDUCT.md).

*English summary at the end.*

## Jeitos de ajudar

| Quero... | Onde |
|---|---|
| Tirar uma dúvida | Discussions > Dúvidas |
| Pedir um recurso ou um pack que ainda não existe | Discussions > Ideias |
| Sugerir um projeto do GitHub para o catálogo | [Issue "Sugerir um projeto"](https://github.com/Howlks/specialist-gerenciador/issues/new?template=sugerir-projeto.yml) |
| Mandar o meu setup para a vitrine da comunidade | No site, em **Meu setup > Enviar para a vitrine** (abre a [issue "Enviar um pack"](https://github.com/Howlks/specialist-gerenciador/issues/new?template=pack.yml) já preenchida) |
| Relatar um erro | [Issue "Relatar um erro"](https://github.com/Howlks/specialist-gerenciador/issues/new?template=erro.yml) |
| Relatar uma falha de segurança | **Nunca em issue pública.** Veja [SECURITY.md](SECURITY.md) |
| Mudar código ou documentação | Pull request (veja abaixo) |

## Regras da curadoria

O catálogo só aponta para projetos públicos do GitHub; ele não guarda código de terceiros. Um projeto entra quando:

- tem **500 estrelas ou mais** (mods do Claude Code podem entrar antes, com o selo de projeto novo);
- o README explica como instalar no **Windows ou no Mac**;
- a licença está clara no repositório (projeto sem licença ou com licença não comercial entra só com o aviso no campo `note`);
- está ativo (projeto parado há mais de um ano ganha o selo "sem atualização"; arquivado sai dos packs).

Não entra:

- o que serve para piratear, burlar licença ou pagamento, trapacear em jogo online, invadir sistemas de outras pessoas, espalhar malware ou coletar dados pessoais sem consentimento;
- clonagem de voz ou de rosto sem um aviso claro de consentimento.

Projetos de **uso duplo** (engenharia reversa, análise de malware, teste de segurança, mods que mexem em jogos instalados) podem entrar marcados como **uso avançado**, com o aviso de risco em português e em inglês. O formato está em [docs/CURATION.md](docs/CURATION.md#uso-avançado).

Apoio e links de afiliado **nunca** mudam a ordem, as estrelas, os filtros ou a entrada de um projeto. A curadoria olha as sugestões uma vez por semana.

### Packs da comunidade

1. Monte o setup no site e clique em **Enviar para a vitrine**.
2. O GitHub abre o formulário já com o código `SA-` e os itens. Conte para que serve o pack e marque as caixas das regras.
3. A issue nasce com o rótulo `pack`. Quando a curadoria aprova, ela ganha o rótulo `aprovado` e o pack aparece na vitrine do site com o seu usuário do GitHub.
4. Se o texto ou o título mudar depois da aprovação, por alguém que não é quem aprovou, o pack sai da vitrine até a curadoria aprovar de novo.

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

- Uma mudança por pull request, com testes quando mexer em código.
- `npm test` e `npm run typecheck` precisam passar. O GitHub roda os mesmos testes e instala o agente de verdade no Windows, no Mac e no Linux.
- Commits no padrão [Conventional Commits](https://www.conventionalcommits.org): `feat(catalogo): ...`, `fix(agente): ...`, `docs: ...`. O tipo decide a próxima versão (`feat` e `fix` lançam versão; `docs`, `chore`, `ci`, `test` não).
- Assine os commits com `git commit -s` ([Developer Certificate of Origin](https://developercertificate.org)): a linha `Signed-off-by` diz que você tem o direito de mandar aquele código.
- Nunca mande chave, senha, token ou arquivo `.env`.
- Texto para quem usa sempre em português e em inglês. Código e nomes em inglês ou português, seguindo o arquivo que você está mudando.
- Nada de `next/*` fora de `apps/web`, nem cor fixa fora dos tokens da marca.

## Licença das contribuições

Ao contribuir, você concorda que o seu código entra sob a licença [MIT](LICENSE) e o seu texto ou dado do catálogo sob a [CC BY 4.0](LICENSE-CONTENT.md), as mesmas do projeto. O nome e os logos do Specialist Agent não são licenciados ([BRAND.md](BRAND.md)).

---

## English summary

Questions and ideas go to [Discussions](https://github.com/Howlks/specialist-gerenciador/discussions). Suggest a catalog project, send a community pack or report a bug with the issue forms; report security issues privately (see [SECURITY.md](SECURITY.md)). Projects need 500+ stars, install instructions for Windows or Mac and a clear license; nothing for piracy, cheating in online games, attacking other people's systems or malware. Dual-use tools may be listed as **advanced use** with a risk warning in Portuguese and English. Pull requests need `npm test` and `npm run typecheck` to pass, Conventional Commits and a DCO sign-off (`git commit -s`). Code contributions are MIT, catalog data and docs are CC BY 4.0.
