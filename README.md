<p align="center"><img src="site/logo-completo.svg" alt="Specialist Agent" width="360"></p>

<p align="center"><b>Transforme o seu Claude Code num especialista.</b><br>
Packs prontos de mods, skills, plugins e programas de IA, com checagem do PC e instalador para Windows e Mac.</p>

---

O Specialist Agent é um catálogo de projetos famosos do GitHub para o Claude Code e para IA no seu computador. Você escolhe um pack pronto (ou monta o seu), vê o que roda na sua máquina e baixa um instalador que põe tudo de uma vez.

- **103 projetos** com estrelas, contribuidores, licença e data de atualização vindos do GitHub.
- **20 packs prontos**, como Agentes como jogo, Kit dos 9 mods, Dublagem com a voz original e IA grátis no seu PC.
- **Checagem do PC**: diz o que roda bem, o que roda no limite e o que não roda.
- **Instalador** para Windows e Mac, que mostra cada comando antes de rodar.
- **Linha de comando**: `npx specialist-agent` com catálogo, packs, instalador e checagem do PC (ainda não publicado no npm).
- **Atualização automática e grátis** pelo GitHub Actions.

## Rodar no seu computador

Precisa só do [Node.js](https://nodejs.org) 18 ou mais novo. Não tem dependência para instalar.

```bash
npm run dev
```

Abra http://localhost:4321. Para parar, aperte Ctrl+C.

Outros comandos:

| Comando | O que faz |
|---|---|
| `npm run build` | Gera o site em `site/` e o catálogo do terminal em `catalog/` |
| `npm run previa` | Gera uma página única em `dist/artifact.html`, para pré-visualizar no Claude |
| `npm test` | Valida o catálogo, o site e o CLI |
| `npm run atualizar` | Busca estrelas e datas no GitHub (precisa de `GITHUB_TOKEN`) |
| `npm run descobrir` | Lista projetos populares que ainda não estão no catálogo |
| `node cli/main.mjs ajuda` | Usa a versão de terminal sem instalar nada |

## Como está organizado

```
data/catalogo.json       projetos e packs (editado à mão)
data/estatisticas.json   números do GitHub (o robô atualiza toda semana)
data/config.json         nome, links, apoio, afiliados, patrocínios e Pro
src/app.html             o site (um arquivo só, sem framework)
scripts/                 build, validação, atualização, descoberta e servidor local
site/                    o site pronto para publicar
cli/                     a versão de terminal (npx specialist-agent)
catalog/                 o catálogo que vai junto com o CLI
docs/                    guias de monetização, publicação e curadoria
```

## Automação sem custo

| Quando | O que acontece |
|---|---|
| Toda segunda | A Action **Atualizar catálogo** busca estrelas, contribuidores, apoio, licença e datas, gera o site e salva no repositório. |
| Toda quinta | A Action **Descobrir projetos** procura projetos populares que ainda não estão no catálogo e abre uma issue para a curadoria. Nada entra sozinho. |
| A cada push | A Action **Validar** roda os testes. |

Num repositório privado, o plano grátis do GitHub inclui 2.000 minutos de Actions por mês. Estas rodam em poucos minutos por semana.

## Ganhar dinheiro

Tudo é ligado no `data/config.json`. Campo vazio deixa o recurso escondido no site. O passo a passo de cada fonte (GitHub Sponsors, Pix, GPU na nuvem, Amazon, patrocínio e Pro) está em [docs/MONETIZACAO.md](docs/MONETIZACAO.md).

## Publicar

Nada está no ar ainda. Quando decidir, siga [docs/PUBLICAR.md](docs/PUBLICAR.md).

## Curadoria

Como adicionar um projeto ou um pack: [docs/CURADORIA.md](docs/CURADORIA.md).

## Aviso

O Specialist Agent não é dono, autor nem mantenedor dos projetos listados. Cada projeto pertence aos seus autores e segue a própria licença. O Specialist Agent não é afiliado à Anthropic. Claude e Claude Code são marcas da Anthropic.

## Licença

[MIT](LICENSE). As fontes em `site/fonts` usam a licença SIL Open Font License 1.1.
