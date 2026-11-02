# Como publicar

O código está na branch `v3` do repositório público `HerbertJulio/specialist-agent`. O domínio `specialistagent.com.br` é servido pelo GitHub Pages a partir da branch `gh-pages`, de graça. Os custos e as opções grátis de cada parte estão em [CUSTO-ZERO.md](CUSTO-ZERO.md).

## O que acontece sozinho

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
2. **Publicação no npm sem token.** Em [npmjs.com](https://www.npmjs.com/package/specialist-agent), entre em **Settings > Trusted Publisher**, escolha **GitHub Actions** e preencha: dono `HerbertJulio`, repositório `specialist-agent`, arquivo `lancar-versao.yml`. Pronto: a Action publica com proveniência e sem guardar senha. (Alternativa: criar um token "Automation" no npm e guardar como segredo `NPM_TOKEN` no GitHub.) Para mandar ao npm uma versão que já saiu antes disso, abra **Actions > Lançar versão > Run workflow** e preencha o campo **npm** com a tag (por exemplo `v3.2.0`).
3. **Login com Google (opcional).** Siga [CONTA.md](CONTA.md). Enquanto não configurar, o botão de entrar fica escondido.

Não precisa de loja, conta de desenvolvedor da Microsoft ou da Apple, nem certificado: o gerenciador é instalado por um comando, na pasta do usuário, e o pacote é conferido pelo sha256 (veja [APP.md](APP.md)).

## Publicar o site à mão

```bash
npm run build      # gera os dados e o site em apps/web/out (com o CNAME e o .nojekyll)
npm run publicar   # manda apps/web/out para a branch gh-pages
```

O GitHub Pages atualiza o domínio em um ou dois minutos. Cada publicação vira um commit novo na `gh-pages`, então o site antigo continua no histórico e dá para voltar.

## Onde hospedar

| Opção | Custo | Pode ter afiliado, patrocínio e venda? |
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
