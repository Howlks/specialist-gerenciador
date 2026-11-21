# Como publicar

O código está na branch `v3` do repositório `Howlks/specialist-agent` (antes `HerbertJulio/specialist-agent`; veja [Mudança de dono](#mudança-de-dono-transição)). O domínio `specialistagent.com.br` é servido pelo GitHub Pages a partir da branch `gh-pages`, de graça. Os custos e as opções grátis de cada parte estão em [CUSTO-ZERO.md](CUSTO-ZERO.md).

## Automação desligada até você ligar

Para nada sair por acidente quando o repositório virar público, as Actions que publicam, lançam versão ou gravam no repositório **só rodam sozinhas com a variável `SA_AUTOMACAO=ligada`**. Sem ela, push, agenda e eventos de issue não fazem nada nelas. **Run workflow** (aba Actions) roda sempre, porque é você pedindo.

| Action | Dispara sozinha com | Trava | Segredos e permissões |
|---|---|---|---|
| **Lançar versão** | push na `v3` ou na `main` com `feat`, `fix`, `perf`, `refactor` ou `revert` | `SA_AUTOMACAO=ligada`; o passo do npm também pede `SA_NPM=ligado` | `GITHUB_TOKEN` (automático), publicação confiável do npm (OIDC, sem segredo). Opcional: `SA_GOOGLE_DESKTOP_SECRET` (login com Google; ainda não existe). |
| **Publicar o site** | push que muda site ou dados, e depois das duas de baixo | `SA_AUTOMACAO=ligada` (chamada pela Lançar versão, segue a trava dela) | `GITHUB_TOKEN`. Pede o GitHub Pages ligado. |
| **Atualizar catálogo** | toda segunda | `SA_AUTOMACAO=ligada` | `GITHUB_TOKEN` com escrita (grava na `v3`) |
| **Vitrine da comunidade** | issue de pack muda, e todo dia | `SA_AUTOMACAO=ligada` | `GITHUB_TOKEN` com escrita em conteúdo e issues |
| **Descobrir projetos** | toda quinta | `SA_AUTOMACAO=ligada` | `GITHUB_TOKEN` (abre issue) |
| **Validar** e **Testar a instalação** | push e pull request | nenhuma: só testam | nenhum |

Segredos que sobraram da v2 e que nenhuma Action da v3 usa: `APP_ID`, `APP_PRIVATE_KEY` (robô de versões da v2), `VITEPRESS_GA_ID` (site da v2) e `NPM_TOKEN` (a Lançar versão agora publica só pela publicação confiável). Eles não vão para a organização sozinhos; não precisa criar.

Antes de tornar o repositório público, ligue o relato privado de vulnerabilidade (veja [COMUNIDADE.md](COMUNIDADE.md#antes-de-tornar-o-repositório-público)): o `SECURITY.md` aponta para ele.

Para ligar a automação, em **Settings > Secrets and variables > Actions > Variables**:

1. Depois de trocar a publicação confiável no npm (passo 2 abaixo), crie `SA_NPM` com o valor `ligado`.
2. Com o repositório público, o Pages ligado e o domínio verificado, crie `SA_AUTOMACAO` com o valor `ligada`.

Para desligar de novo, apague a variável (ou troque o valor). Nada mais muda.

## O que acontece sozinho (com a automação ligada)

| Quando | Action | O que faz |
|---|---|---|
| Chega uma funcionalidade nova (`feat`, `fix`, `perf`, `refactor`) | **Lançar versão** | Dá o próximo número, roda os testes, instala de verdade no Windows, no Mac e no Linux (**Testar a instalação**), gera o pacote do agente, cria a Release com ele, publica o mesmo arquivo no npm e atualiza o site. Os agentes já instalados se atualizam sozinhos. |
| O site ou os dados mudam | **Publicar o site** | Gera o site e publica no domínio. |
| A cada envio e pull request | **Validar** | Testes, tipos e a instalação de verdade nos três sistemas. |
| Toda segunda | **Atualizar catálogo** | Estrelas, datas, licenças e verificação de segurança; depois publica o site. |
| Uma issue de pack muda | **Vitrine da comunidade** | Monta a vitrine com os packs aprovados; depois publica o site. |

Commits só de `docs`, `ci`, `chore`, `test`, `style` ou `build` não lançam versão. Para forçar uma, abra **Actions > Lançar versão > Run workflow**.

## Configurar uma vez

1. **Deixar a `v3` como branch principal.** Em **Settings > General > Default branch**, escolha `v3`. Sem isso, o GitHub não roda as Actions agendadas (catálogo de segunda, vitrine, descoberta) e a `main` antiga ainda pode publicar o site antigo por cima com a Action **Deploy Docs**.
2. **Publicação no npm sem token.** Em [npmjs.com](https://www.npmjs.com/package/specialist-agent), entre em **Settings > Trusted Publisher**, escolha **GitHub Actions** e preencha: dono `Howlks`, repositório `specialist-agent`, arquivo `lancar-versao.yml`. A versão 3.2.0 saiu com o dono antigo (`HerbertJulio`): troque antes da próxima versão, senão o npm recusa a publicação. Pronto: a Action publica com proveniência e sem guardar senha; depois, crie a variável `SA_NPM=ligado`. Para mandar ao npm uma versão que já saiu antes disso, abra **Actions > Lançar versão > Run workflow** e preencha o campo **npm** com a tag (por exemplo `v3.2.0`).
3. **Login com Google (opcional).** Siga [CONTA.md](CONTA.md). Enquanto não configurar, o botão de entrar fica escondido.

Não precisa de loja, conta de desenvolvedor da Microsoft ou da Apple, nem certificado: o gerenciador é instalado por um comando, na pasta do usuário, e o pacote é conferido pelo sha256 (veja [APP.md](APP.md)).

## Mudança de dono (transição)

Em 07/11/2026 o repositório passou de `HerbertJulio/specialist-agent` para `Howlks/specialist-agent`. O GitHub redireciona o endereço antigo (código, páginas e downloads das Releases) enquanto ninguém criar de novo um repositório com o nome antigo. **Nunca crie `HerbertJulio/specialist-agent`:** o redirecionamento acaba e os agentes antigos param de se atualizar.

Os agentes 3.2.0 só aceitam pacotes de `github.com/HerbertJulio/specialist-agent/releases/...`. Para eles se atualizarem sozinhos, a troca acontece em dois passos:

1. **Versão de transição** (a primeira depois da 3.2.0). O agente, o site, os instaladores e o feed `/app.json` aceitam os dois donos. O endereço gravado no `data/config.json` continua o antigo (`REPO_DO_PACOTE` em `scripts/ligar-agente.mjs`), e o GitHub leva o download para a Release nova. Os agentes 3.2.0 baixam essa versão e, a partir dela, aceitam os dois donos.
2. **Endereço novo.** Quando as condições abaixo forem cumpridas, troque `REPO_DO_PACOTE` para `Howlks/specialist-agent`. A versão seguinte já sai com o endereço novo.

Quando dá para largar o endereço antigo (todas as condições):

- a versão de transição está no ar há pelo menos 30 dias **com o site publicado** (o agente lê o `/app.json` do site a cada 6 horas; com o site em manutenção ou o Pages desligado, ninguém se atualiza);
- os downloads do pacote da versão de transição pararam de crescer por atualização automática (`gh release view <tag> --json assets` mostra o `downloadCount`).

Quem continuar na 3.2.0 depois disso não se atualiza mais sozinho. Basta rodar de novo o comando de instalação do site: os instaladores aceitam os dois donos.

Quando dá para tirar `HerbertJulio` das regras que aceitam o endereço (`urlDoPacote` em `apps/gerenciador/src/agente/pacote.ts`, `pacoteAgente` em `apps/web/src/lib/config.ts` e em `scripts/feed-app.mjs`, e os dois instaladores), todas as condições:

- o passo 2 já saiu: o `data/config.json` e o `/app.json` publicado apontam para `Howlks/specialist-agent`, e nenhuma versão nova volta a gravar o endereço antigo;
- passou pelo menos uma versão inteira depois do passo 2 (assim, voltar para a versão anterior não pede o endereço antigo);
- ninguém vai precisar republicar o `/app.json` apontando para uma Release antiga (a 3.2.0 ou a de transição).

Tire o dono antigo das cinco regras na mesma versão e troque os testes que usam `HerbertJulio` por testes que recusam o dono antigo ou usam o novo: `apps/gerenciador/tests/agente/agente.test.ts`, `apps/web/test/dados.test.ts`, `apps/web/test/logica.test.ts` e `apps/web/test/componentes.test.tsx` (procure com `git grep HerbertJulio -- '*.test.*'`). Os agentes já instalados continuam aceitando os dois até se atualizarem, o que não atrapalha: o site só manda o endereço novo.

## Publicar o site à mão

```bash
npm run build      # gera os dados e o site em apps/web/out (com o CNAME e o .nojekyll)
npm run publicar   # manda apps/web/out para a branch gh-pages
```

O GitHub Pages atualiza o domínio em um ou dois minutos. Cada publicação vira um commit novo na `gh-pages`, então o site antigo continua no histórico e dá para voltar.

## Onde hospedar

| Opção | Custo | Pode ter doação, afiliado e venda? |
|---|---|---|
| GitHub Pages (atual) | Grátis | Só com repositório público. Serve para site com doação e afiliado, não para loja. |
| Cloudflare Pages | Grátis | Sim. Aceita repositório privado. |
| Vercel Hobby | Grátis | Não. O plano grátis é só para uso não comercial. |
| Vercel Pro | US$ 20 por mês | Sim. |

O site é exportado como páginas estáticas, então qualquer uma serve. Na Cloudflare Pages ou na Vercel: comando de build `npm run build` e pasta de saída `apps/web/out`. Para manter custo zero com afiliados e patrocínio, fique no GitHub Pages ou vá para a Cloudflare Pages.

## Estatísticas de visita sem cookies

A Cloudflare tem estatísticas de visita sem cookies (Web Analytics), grátis. Ao ligar, ponha o token em `"analyticsToken"` e o nome em `"analytics"` no `data/config.json`, para a política de privacidade avisar.

## Endereço do site

Confira `"url"` em `data/config.json` (hoje `https://specialistagent.com.br`). Ele vai no sitemap, no link canônico e na imagem de compartilhamento.
