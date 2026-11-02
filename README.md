<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="site/logo-completo-escuro-animado.svg"><img src="site/logo-completo-animado.svg" alt="Specialist Agent" width="360"></picture></p>

<p align="center"><b>Transforme o seu Claude Code num especialista.</b><br>
Packs prontos de mods, skills, plugins e programas de IA, com checagem do PC e instalador para Windows e Mac.</p>

---

O Specialist Agent é um catálogo de projetos famosos do GitHub para o Claude Code e para IA no seu computador, com um app que gerencia tudo o que você instalou. Você escolhe um pack pronto (ou monta o seu), vê o que roda na sua máquina e instala de uma vez. Site e app em português e inglês, com troca automática (português no Brasil, inglês no resto do mundo).

- **144 projetos** com estrelas, contribuidores, licença e data de atualização vindos do GitHub.
- **30 packs prontos separados por tema**: Terminal e mods, Jogos (Roblox, Unity, Unreal, Godot e celular, navegador, arte 3D e som), Design, Vídeo e voz, Programação, IA no PC e Engenharia reversa (programas do PC, apps Android, sites e APIs, firmware, CTF e análise de malware, sempre para uso autorizado).
- **App para Windows, Mac e Linux**: mostra o que está instalado, avisa o que tem atualização, o que foi descontinuado e o que está parado, ativa e desativa skills, plugins, mods e conectores com uma chave, mostra quais skills você mais usa e sugere o que combina com o seu setup. Veja [docs/APP.md](docs/APP.md).
- **Checagem do PC**: diz o que roda bem, o que roda no limite e o que não roda.
- **Scripts de instalação** para quem prefere não instalar o app, mostrando cada comando antes de rodar.
- **Linha de comando**: `npx specialist-agent` com catálogo, packs, instalador e checagem do PC (ainda não publicado no npm).
- **Conector MCP**: `npx specialist-agent mcp` liga o catálogo ao Claude Code (e a outros agentes). O próprio Claude busca projetos, vê packs, confere o PC e manda o pedido para o app, que pede a sua confirmação antes de instalar.
- **Verificação de segurança semanal** com 8 checagens por projeto (origem, licença, manutenção, popularidade, comunidade, oficial, comandos e varredura do código das skills e plugins), mostrada no site e no app.
- **Custo zero**: site no GitHub Pages, robôs no GitHub Actions, área do aluno no Supabase grátis com login do Google. Veja [docs/CUSTO-ZERO.md](docs/CUSTO-ZERO.md).
- **Cursos** com ementa pública e área do aluno (login pelo e-mail, vídeos não listados do YouTube e PDFs privados), grátis com o Supabase. Veja [docs/CURSOS.md](docs/CURSOS.md).
- **Página de segurança** (`/seguranca` e `/security`) e `/.well-known/security.txt`, gerados no build.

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
| `npm run app` | Abre o app desktop (antes, `cd app && npm install` uma vez) |
| `npm run app:previa` | Gera a janela do app com dados de exemplo em `app/dist-previa/` |

## Como está organizado

```
data/catalogo.json       projetos e packs (editado à mão)
data/estatisticas.json   números do GitHub (o robô atualiza toda semana)
data/config.json         nome, links, apoio, afiliados, patrocínios, Pro e área do aluno
data/cursos.json         cursos e ementas (só o que é público)
supabase/cursos.sql      tabelas e regras da área do aluno, para rodar no Supabase
src/app.html             o site (um arquivo só, sem framework)
src/textos.mjs           os textos do site em português e inglês, lado a lado
scripts/                 build, validação, atualização, descoberta e servidor local
site/                    o site pronto para publicar (com site/app.json, o feed que o app lê)
cli/                     a versão de terminal (npx specialist-agent)
catalog/                 o catálogo que vai junto com o CLI e o app
app/                     o app desktop (Electron) e os instaladores
docs/                    guias de monetização, publicação, curadoria e cursos
```

## Automação sem custo

| Quando | O que acontece |
|---|---|
| Toda segunda | A Action **Atualizar catálogo** busca estrelas, contribuidores, apoio, licença e datas, gera o site e salva no repositório. |
| Toda quinta | A Action **Descobrir projetos** procura projetos populares que ainda não estão no catálogo e abre uma issue para a curadoria. Nada entra sozinho. |
| A cada push | A Action **Validar** roda os testes. |
| Quando você pede | A Action **App (instaladores)** gera o .exe, o .dmg e o .AppImage como arquivos privados. |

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
