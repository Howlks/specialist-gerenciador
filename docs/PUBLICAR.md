# Como publicar

Hoje nada está no ar. O projeto está num repositório privado, com prévia local (`npm run dev`) e prévia no Claude. Este guia é para quando vocês decidirem publicar.

## Onde hospedar

| Opção | Custo | Pode ter afiliado, patrocínio e venda? |
|---|---|---|
| Vercel Hobby | Grátis | Não. O plano grátis é só para uso não comercial. Pedir doação pode; afiliado, anúncio e venda não. |
| Vercel Pro | US$ 20 por mês | Sim. |
| Cloudflare Pages | Grátis | Sim. Aceita repositório privado. |
| GitHub Pages | Grátis | Só com repositório público. Serve para site com doação e afiliado, não para loja. |

Se a ideia é usar a Vercel, dá para começar no Hobby só com doações e ligar afiliados e patrocínio quando passar para o Pro.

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
