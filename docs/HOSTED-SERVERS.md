# Hosted connector

A small server that you can publish for free on Cloudflare. It is off until you publish it; no workflow does it.

| Server | What it does | Command |
| --- | --- | --- |
| Hosted connector | ChatGPT, Claude and others search the catalog by address, with nothing installed | `npm run connector:deploy` |

## Before the first time

1. Create a free account at `dash.cloudflare.com`. The free plan is enough and asks for no card.
2. Use Node 22.22 or later (`node --version`) and run `npm ci` in the project folder.

## Publish the connector

1. Run `npm run connector:deploy`. The first time, the browser opens for you to sign in to Cloudflare, and Cloudflare may ask you to pick a `workers.dev` name.
2. The end of the output shows the address: `https://specialist-agent-connector.<your-name>.workers.dev`. The connector is that address plus `/mcp`.
3. Try it:
   - **Claude** (claude.ai): Settings > Connectors > Add custom connector, and paste the address.
   - **ChatGPT**: Plugins > plus button > Add custom MCP server, paste the address and choose no authentication. The menu depends on the plan and changes often.
4. Add `?lang=pt` to the address for answers in Portuguese.

Run the same command after a catalog update: the connector keeps the catalog of its last deploy.

## Turn off

`npx wrangler@4.175.0 delete --config workers/connector/wrangler.jsonc`.

## Limits

The free plan takes 100,000 requests a day for the whole account; above that, Cloudflare answers with an error and charges nothing. The connector accepts 300 requests a minute per address, if the free plan includes the rate limiter: Cloudflare's pages do not say so clearly. If the deploy refuses it, remove `ratelimits` from `workers/connector/wrangler.jsonc`: the connector works without it.

---

# Conector hospedado

Um servidor pequeno que você pode publicar de graça na Cloudflare. Ele fica desligado até você publicar; nenhum workflow faz isso.

| Servidor | O que faz | Comando |
| --- | --- | --- |
| Conector hospedado | ChatGPT, Claude e outros buscam no catálogo pelo endereço, sem instalar nada | `npm run connector:deploy` |

## Antes da primeira vez

1. Crie uma conta grátis em `dash.cloudflare.com`. O plano grátis basta e não pede cartão.
2. Use o Node 22.22 ou mais novo (`node --version`) e rode `npm ci` na pasta do projeto.

## Publicar o conector

1. Rode `npm run connector:deploy`. Na primeira vez, o navegador abre para você entrar na Cloudflare, e ela pode pedir para escolher um nome `workers.dev`.
2. O fim da saída mostra o endereço: `https://specialist-agent-connector.<seu-nome>.workers.dev`. O conector é esse endereço mais `/mcp`.
3. Teste:
   - **Claude** (claude.ai): Configurações > Conectores > Adicionar conector personalizado, e cole o endereço.
   - **ChatGPT**: Plugins > botão de mais > Adicionar servidor MCP personalizado, cole o endereço e escolha sem autenticação. O menu depende do plano e muda bastante.
4. Junte `?lang=pt` ao endereço para respostas em português.

Rode o mesmo comando depois de uma atualização do catálogo: o conector guarda o catálogo da última publicação.

## Desligar

`npx wrangler@4.175.0 delete --config workers/connector/wrangler.jsonc`.

## Limites

O plano grátis aceita 100.000 pedidos por dia na conta toda; acima disso, a Cloudflare responde com erro e não cobra nada. O conector aceita 300 pedidos por minuto por endereço, se o plano grátis incluir o limitador: as páginas da Cloudflare não deixam isso claro. Se a publicação recusar, tire `ratelimits` de `workers/connector/wrangler.jsonc`: o conector funciona sem ele.
