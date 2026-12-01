# Comunidade

Tudo da comunidade acontece de graça, dentro do GitHub. O site só mostra o que acontece lá. Quem participa precisa de uma conta grátis do GitHub. Discord fica para depois, quando o GitHub não der mais conta da conversa.

## O que já está pronto no repositório

| Peça | Onde | Para quê |
|---|---|---|
| Regras para contribuir | [CONTRIBUTING.md](../CONTRIBUTING.md) | Como rodar, como sugerir um projeto, como mandar um pack, commits e regras da curadoria |
| Código de conduta | [CODE_OF_CONDUCT.md](../CODE_OF_CONDUCT.md) | Contributor Covenant 2.1, com o contato hello@howlks.com |
| Segurança | [SECURITY.md](../SECURITY.md) | Como relatar uma falha em particular |
| Formulários de issue | `.github/ISSUE_TEMPLATE/` | Sugerir um projeto, enviar um pack, relatar um erro. Issue em branco desligada; dúvidas vão para as Discussions |
| Modelo de pull request | `.github/pull_request_template.md` | Caixas de testes, segredos, licença e uso avançado |
| Formulários das Discussions | `.github/DISCUSSION_TEMPLATE/` | Ideias, dúvidas e "mostre seu setup", com campos prontos |
| Comentários nos pacotes | `apps/web/src/features/gaveta/Comentarios.tsx` | giscus, escondido até o config ter os quatro campos |
| Página de apoio | `/apoie` no site | Pix e GitHub Sponsors do config; "em breve" enquanto estiverem vazios |

## Antes de tornar o repositório público

Ligue o **relato privado de vulnerabilidade** em **Settings > Code security > Private vulnerability reporting**. O `SECURITY.md` e o formulário de issue apontam para `https://github.com/Howlks/specialist-gerenciador/security/advisories/new`, que dá 404 enquanto ele estiver desligado. Ligue também a varredura de segredos com bloqueio no push, na mesma tela.

## Ligar as Discussions

1. Em **Settings > General > Features**, marque **Discussions**.
2. Crie (ou renomeie) as categorias. Os nomes dos arquivos em `.github/DISCUSSION_TEMPLATE/` precisam ser iguais ao *slug* da categoria:

   | Categoria | Slug | Formato | Para quê |
   |---|---|---|---|
   | Novidades | `novidades` | Anúncio | Versões, packs novos, mudança de regras |
   | Dúvidas | `duvidas` | Pergunta e resposta | Ajuda para instalar e usar |
   | Ideias | `ideias` | Aberta | Pedidos de recurso e de pack que ainda não existe |
   | Mostre seu setup | `mostre-seu-setup` | Aberta | O que cada pessoa montou, com o código SA- |
   | Pacotes | `pacotes` | Anúncio | Uma conversa por projeto do catálogo, aberta pelo giscus |

3. Fixe uma conversa "Comece aqui" em Novidades, com as regras e o link do código de conduta.

## Ligar os comentários (giscus)

Os comentários de cada pacote ficam guardados como respostas nas Discussions. O site só carrega o giscus quando a pessoa clica em "Ver comentários".

1. Com o repositório público e as Discussions ligadas, instale o app giscus só neste repositório: <https://github.com/apps/giscus>.
2. Abra <https://giscus.app>, informe `Howlks/specialist-gerenciador`, escolha a categoria **Pacotes** e o mapeamento "termo específico". A página mostra o `data-repo-id` e o `data-category-id`.
3. Preencha em `data/config.json`:
   ```json
   "comunidade": {
    "repositorio": "",
    "giscus": { "repo": "Howlks/specialist-gerenciador", "repoId": "R_...", "categoria": "Pacotes", "categoriaId": "DIC_..." }
   }
   ```
4. Rode `npm test` e publique o site. Com os quatro campos preenchidos, a ficha de cada pacote ganha a área de comentários e a política de privacidade ganha a seção "Comentários". Com qualquer campo vazio, nada aparece.

Cada pacote usa o termo fixo `pacote:<id>` (por exemplo `pacote:ollama`). Assim, mudar o endereço da página não perde os comentários.

## Apoio: Pix e GitHub Sponsors

Os dois ficam em `apoio` no `data/config.json`. Vazio, a página `/apoie` mostra "em breve", sem link.

- **Pix:** use uma chave aleatória (nunca CPF nem telefone). O QR Code e o copia e cola são gerados no navegador, sem serviço de fora. Teste com R$ 1 antes de divulgar.
- **GitHub Sponsors:** `apoio.githubSponsors` é a **única** configuração de dono. Ela liga o botão do site. Depois de preencher, troque o `custom:` do `.github/FUNDING.yml` por `github: [<conta>]`.
- **Pro:** fica fechado enquanto `pro.ligado` for `false` (o padrão), mesmo com o Sponsors preenchido para doações. Com `true`, o `specialist-agent pro instalar` passa a baixar `<conta patrocinada>/specialist-agent-pro`, porque o GitHub Sponsors só dá acesso a repositório da conta patrocinada.
- **Decisão pendente do dono:** patrocinar a conta pessoal (`HerbertJulio`) ou a organização (`Howlks`). Enquanto não decidir, o campo fica vazio e o Pro continua fechado.

## Curadoria dos packs da comunidade

| Etapa | Rótulo | Quem |
|---|---|---|
| Chegou | `pack` (automático) | Formulário "Enviar um pack" |
| Aprovado | `aprovado` | Curadoria. A Action **Vitrine da comunidade** monta `data/comunidade.json` e o site publica |
| Recusado | fecha a issue, com a resposta explicando o motivo | Curadoria |

Pack editado (texto ou título) depois do último `aprovado`, por quem não aprovou, sai da vitrine na próxima execução da Action, mesmo que o rótulo continue lá: o `scripts/comunidade.mjs` lê o histórico de edições pela API GraphQL do GitHub (por isso pede `GITHUB_TOKEN`). Para aprovar de novo, tire e ponha o rótulo `aprovado`.

Pacotes de uso avançado entram na vitrine só com o aviso de risco de cada item (veja [CURADORIA.md](CURADORIA.md#uso-avançado)).

## Moderação

- Regras escritas: o código de conduta e a conversa "Comece aqui".
- Ferramentas grátis do GitHub: esconder comentário, travar conversa, bloquear a pessoa na organização e limitar a interação por um tempo.
- Nunca peça chave, senha ou `.env` em comentário. Se alguém colar, esconda na hora e avise a pessoa para trocar.
- Link de afiliado nunca entra em issue, discussão ou comentário.
