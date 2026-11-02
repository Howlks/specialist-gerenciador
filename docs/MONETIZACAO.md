# Como o Specialist Agent ganha dinheiro

Este é o caminho das pedras para ligar cada fonte de renda. Tudo é configurado no `data/config.json`. Campo vazio deixa o recurso escondido no site. Depois de mudar, rode `npm run build` e confira com `npm run dev`.

Regra de ouro: os projetos do catálogo não são nossos, então nunca são vendidos. Cobramos pelo nosso trabalho: curadoria, instalador, packs feitos pela casa, suporte e espaço de patrocínio sinalizado.

## 0. Antes de ligar qualquer coisa

1. Preencha o responsável no `data/config.json`. Os termos, a política de privacidade e a página de transparência usam esses dados.
   ```json
   "responsavel": { "nome": "Herbert Vicente Cotta Julio", "cnpj": "", "email": "hvcotta@gmail.com" }
   ```
   Troque o e-mail pelo profissional quando tiver um.
2. Fale com o contador antes de faturar. Programação e criação de sites não entram na lista do MEI (instrutor de informática entra). O caminho comum é uma empresa de um sócio só (SLU) como ME no Simples, que começa em 6% com fator R ou 15,5% sem ele. O teto do MEI em 2026 é R$ 81 mil por ano.
3. Peça para um advogado revisar `site/termos.html` e `site/privacidade.html` antes de lançar o Pro.

## 1. GitHub Sponsors (sem taxa para quem apoia com conta pessoal)

1. Entre em https://github.com/sponsors e clique para criar o seu perfil.
2. Conecte a conta bancária pelo Stripe (o Brasil é aceito desde 2022) e preencha o formulário fiscal que o GitHub pedir.
3. Crie níveis de apoio. Sugestão:
   - Apoiador: valor baixo, mensal, sem recompensa além do agradecimento.
   - Pro: valor maior, com **acesso ao repositório privado** `specialist-agent-pro` (o GitHub convida a pessoa sozinho). É assim que o Pro funciona sem servidor (veja a seção 6).
4. Publique o perfil e ligue no config:
   ```json
   "apoio": { "githubSponsors": "HerbertJulio" }
   ```

O GitHub não cobra taxa sobre patrocínios de contas pessoais. De organizações, cobra até 6%.

## 2. Pix (doação direta)

1. Crie uma chave aleatória ou use um e-mail. Evite CPF e telefone, que ficam visíveis para todo mundo.
2. Preencha no config. O nome vai em até 25 letras e a cidade em até 15, sem acento:
   ```json
   "pix": { "chave": "sua-chave", "nome": "Herbert Julio", "cidade": "Guapimirim" }
   ```
3. O site gera o QR Code e o Pix copia e cola sozinho, sem servidor.
4. Antes de divulgar, pague R$ 1 para você mesmo pelo QR Code e confira se caiu.

## 3. GPU na nuvem (RunPod)

Quando um programa não roda no PC da pessoa, o site oferece "Rodar na nuvem", com o aviso de link de afiliado.

1. Crie uma conta em https://www.runpod.io e pegue o seu link de indicação na área de indicações.
2. Regras de hoje: a indicação rende 5% do gasto em serverless e 3% em pods por 6 meses, pagos em créditos. Com 25 indicados que pagam, você pode entrar no programa de afiliados, que paga 10% em dinheiro por 6 meses pela PartnerStack.
3. Ligue no config:
   ```json
   "afiliados": { "nuvem": { "nome": "RunPod", "url": "https://runpod.io?ref=SEU_CODIGO" } }
   ```

## 4. Peças para o PC (Amazon Associados)

Quando falta placa de vídeo, o site sugere a peça certa, por exemplo "placa de vídeo NVIDIA RTX 12GB", com o aviso de afiliado.

1. Cadastre-se em https://associados.amazon.com.br e informe o site como canal.
2. Você recebe uma tag, como `seunome-20`. Ligue no config:
   ```json
   "afiliados": { "amazonTag": "seunome-20" }
   ```
3. Referência de comissão: até 7% em Eletrônicos, TVs e Informática. O cookie vale 24 horas, ou até 90 dias se o item ficar no carrinho. O pagamento sai cerca de 60 dias depois do mês. Confira as regras de ativação e a tabela oficial ao entrar.
4. Prefere outra loja? Use `"lojaPecas": { "nome": "Mercado Livre", "url": "seu link de afiliado" }`.

## 5. Patrocínio

Uma faixa "Patrocinado" aparece no início do site, separada da vitrine.

1. Venda por mês, com contrato por escrito. Comece com um valor baixo e suba conforme as visitas crescerem.
2. O contrato precisa dizer: período, valor, onde aparece (faixa patrocinada), texto aprovado, saída imediata se o produto ficar inseguro ou enganoso, e nota fiscal.
3. Ligue no config (a data `ate` tira o patrocínio do ar sozinha):
   ```json
   "patrocinios": [ { "nome": "Empresa", "url": "https://...", "texto": "Uma frase curta.", "ate": "2026-12-31" } ],
   "anuncieEmail": "anuncie@seudominio.com.br"
   ```

O patrocínio nunca muda ordem, estrelas nem filtros. Isso está escrito na página de transparência e precisa continuar verdadeiro.

## 6. Versão Pro

O Pro são packs premium feitos pela casa, que só existem no Specialist Agent. Ideias: Pix e Asaas, nota fiscal, LGPD, validação de CPF e CNPJ, frete dos Correios, WhatsApp, narração em português.

Como entregar sem custo:

1. Crie um repositório **privado** `specialist-agent-pro` com uma pasta por pack: `packs/nome-do-pack/agents/` e `packs/nome-do-pack/skills/`.
2. No GitHub Sponsors, crie o nível Pro com acesso a esse repositório. Quem apoia é convidado sozinho.
3. A pessoa instala com `npx specialist-agent pro instalar`, que usa o acesso dela ao GitHub.
4. Para quem prefere pagar por Pix ou cartão (Kiwify, Hotmart), adicione a pessoa no repositório com permissão de leitura. Dá para automatizar depois.
5. Ligue no config:
   ```json
   "pro": { "proUrl": "https://github.com/sponsors/HerbertJulio", "proPreco": "R$ 29 por mês" }
   ```

Venda pela internet dá ao comprador 7 dias para desistir (Código de Defesa do Consumidor, art. 49). Deixe o reembolso fácil e emita nota fiscal.

## 7. Dentro do app

O app desktop lê o arquivo `site/app.json`, que o build gera a partir deste mesmo `config.json`. Assim, o patrocínio, o afiliado de nuvem, o Pro e o botão de apoio aparecem também no app, sem lançar versão nova:

- **Patrocínio:** o espaço "Patrocinado" fica na barra lateral do app, com a mesma data de término do site. Venda os dois juntos (site e app) por um valor maior.
- **Afiliado de nuvem:** aparece em "Meu PC" e no detalhe de um programa que não roda no computador da pessoa, sempre com o aviso de afiliado.
- **Pro:** o card do Pro aparece na tela de Packs.

Para o texto do patrocínio em inglês, use o campo `textoEn` no patrocínio. O aviso de afiliado em inglês fica em `en.avisoAfiliado`.

## 8. Cursos

A aba Cursos vende os cursos da casa (veja [CURSOS.md](CURSOS.md)). Para cobrar, use a Hotmart ou a Kiwify: elas cuidam do pagamento por Pix e cartão e do reembolso em 7 dias, e se ligam a emissores de nota fiscal (a nota de cada venda continua sendo sua, fale com o contador). As duas têm programa de afiliados pronto, então dá para pagar comissão a quem divulgar o curso sem montar nada.

## 9. Ideias para depois (inspiradas no Agensi)

- **Afiliados do Pro e dos cursos:** comissão de 20% a 30% para quem indicar, pela própria Hotmart ou Kiwify. O Agensi paga 20% por 6 meses.
- **Loja de criadores:** criadores brasileiros vendendo skills e packs próprios dentro do Specialist Agent, com 80% para o criador (o Agensi fica com 30%). Só depois de ter CNPJ, contrato de criador, nota fiscal e política de reembolso. Tudo o que for vendido passa pela verificação de segurança antes de entrar.
- **Pedidos de pack:** a pessoa pede um pack que ainda não existe e a comunidade monta. Hoje dá para fazer pelas issues do GitHub.

## 10. Anúncios éticos (mais para frente)

O EthicalAds só aceita sites com 50 mil visualizações por mês. A média que eles citam é de US$ 2,50 por mil visualizações com público dos EUA e da Europa. Público brasileiro tende a pagar menos.

## 11. Lista antes de divulgar

- [ ] `responsavel`, `apoio` e `afiliados` preenchidos no config
- [ ] `npm run build` e `npm run dev` conferidos
- [ ] Pix testado com R$ 1
- [ ] Termos e privacidade revisados por advogado
- [ ] CNPJ e nota fiscal acertados com o contador
- [ ] Site publicado (veja `docs/PUBLICAR.md`)

## Regras que não podem ser quebradas

- Todo link de afiliado e todo patrocínio aparecem sinalizados. Desde 1º de junho de 2026, o guia do Conar trata comissão de afiliado como publicidade.
- Nada de logo do Claude ou da Anthropic, nem frase que sugira parceria.
- Projetos com licença não comercial (como os modelos do F5-TTS e partes do LivePortrait) nunca entram em pack pago.
