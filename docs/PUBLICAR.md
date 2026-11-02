# Como publicar

O código novo está na branch `v3` do repositório público `HerbertJulio/specialist-agent`. O domínio `specialistagent.com.br` é servido pelo GitHub Pages a partir da branch `gh-pages`, de graça. Os custos e as opções grátis de cada parte estão em [CUSTO-ZERO.md](CUSTO-ZERO.md).

## Publicar o site no domínio (grátis, GitHub Pages)

```bash
npm run build      # gera a pasta site/ (com o CNAME do domínio e o .nojekyll)
npm run publicar   # manda a pasta site/ para a branch gh-pages
```

O GitHub Pages atualiza o domínio em um ou dois minutos. Cada publicação vira um commit novo na `gh-pages`, então o site antigo continua no histórico e dá para voltar.

Quando a `v3` virar a branch principal (Settings → Branches → Default branch), a Action **Publicar o site** faz isso sozinha: a cada mudança no site e depois do robô semanal. Até lá, use o `npm run publicar`.

Atenção: enquanto a `main` antiga existir, qualquer coisa mesclada nela roda a Action antiga **Deploy Docs**, que publica o site antigo por cima. Não mescle nada na `main` antiga, ou troque a branch principal para a `v3`.

## Onde hospedar

| Opção | Custo | Pode ter afiliado, patrocínio e venda? |
|---|---|---|
| Vercel Hobby | Grátis | Não. O plano grátis é só para uso não comercial. Pedir doação pode; afiliado, anúncio e venda não. |
| Vercel Pro | US$ 20 por mês | Sim. |
| Cloudflare Pages | Grátis | Sim. Aceita repositório privado. |
| GitHub Pages | Grátis | Só com repositório público. Serve para site com doação e afiliado, não para loja. |

Para manter custo zero com afiliados, patrocínio e venda de cursos, fique no GitHub Pages (o repositório já é público) ou na Cloudflare Pages. A Vercel grátis só serve enquanto o site tiver apenas doações.

## Vercel

1. Em https://vercel.com, clique em **Add New → Project** e importe o repositório `specialist-agent`.
2. O `vercel.json` já diz o que fazer: build com `node scripts/build.mjs` e saída na pasta `site`. Não precisa mudar nada.
3. Clique em **Deploy**. Você recebe um endereço `.vercel.app` para conferir.
4. Para usar o domínio, vá em **Settings → Domains**, adicione `specialistagent.com.br` e crie no registro.br os registros DNS que a Vercel mostrar.

Atenção: hoje o domínio aponta para o site antigo, publicado pelo GitHub Pages do repositório antigo. Antes de trocar, desligue o Pages lá (Settings → Pages) para liberar o domínio.

## Cloudflare Pages

1. Em https://dash.cloudflare.com, vá em **Workers & Pages → Create → Pages → Connect to Git** e escolha o repositório.
2. Build command: `node scripts/build.mjs`. Build output directory: `site`.
3. Clique em **Save and Deploy** e depois adicione o domínio em **Custom domains**.

## Estatísticas de visita sem cookies

A Vercel e a Cloudflare têm estatísticas de visita que não usam cookies. Ao ligar uma delas, escreva o nome em `"analytics"` no `data/config.json`, para a política de privacidade avisar.

## Endereço do site

Quando o domínio estiver pronto, confira `"url"` em `data/config.json` (hoje `https://specialistagent.com.br`). Ele vai no sitemap, no link canônico e na imagem de compartilhamento.

## Publicar a versão de terminal no npm

1. No `package.json`, apague a linha `"private": true` e troque a versão para `3.0.0`.
2. Rode `npm login` e depois `npm publish`.
3. As versões antigas continuam marcadas como descontinuadas.

## Publicar o app

Os instaladores do app (Windows, Mac e Linux) saem da Action **App (instaladores)**. Como gerar, onde hospedar os arquivos e como ligar o botão "Baixar o app" do site está em [APP.md](APP.md).

## Abrir o repositório (opcional)

Se o repositório virar público, ponha o endereço em `"comunidade": { "repositorio": "https://github.com/HerbertJulio/specialist-agent" }`. O botão "Enviar meu pack" passa a abrir uma issue com o setup da pessoa.
