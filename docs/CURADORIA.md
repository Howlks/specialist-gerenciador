# Curadoria do catálogo

## Regras da vitrine

- Entra o projeto com 500 estrelas ou mais e instalação conferida no README.
- Mods do Claude Code podem entrar antes, com o aviso de projeto novo, porque são recentes.
- Projeto parado há mais de um ano ganha o selo "sem atualização". Projeto arquivado sai dos packs; o item pode ficar no catálogo para o gerenciador avisar quem já tem que ele foi descontinuado.
- Patrocínio nunca muda nada disso.

## Toda semana

Na quinta, a Action **Descobrir projetos** abre uma issue com candidatos. Para cada um:

1. Leia o README, a licença e o jeito de instalar no Windows e no Mac.
2. Se entrar, adicione o projeto em `data/catalogo.json` (veja o formato abaixo).
3. Se não servir, ponha o `dono/projeto` em `data/ignorados.json` para não aparecer de novo.
4. Rode `npm run atualizar` (com `GITHUB_TOKEN`) ou espere a segunda-feira, e depois `npm test`.

## Formato de um projeto

```json
{
 "id": "ollama",
 "name": "Ollama",
 "repo": "ollama/ollama",
 "kind": "app",
 "cats": ["local"],
 "env": ["app"],
 "sub": "IA no seu PC, de graça",
 "what": "Uma ou duas frases sobre o que faz, para quem não é técnico.",
 "lvl": "Fácil",
 "req": { "v": 0, "r": 8, "ram": 16, "gpu": "any", "cpu": 1 },
 "models": 1,
 "need": [],
 "i": { "t": "one", "win": "irm https://ollama.com/install.ps1 | iex", "mac": "curl -fsSL https://ollama.com/install.sh | sh" },
 "run": "No terminal: ollama run llama3.2"
}
```

| Campo | O que é |
|---|---|
| `kind` | Tipo: `plugin`, `mod`, `skill`, `mcp`, `app`, `lib` ou `cli` |
| `cats` | Categorias (lista em `categorias` no começo do arquivo) |
| `env` | Onde funciona: `chat` (Claude no navegador), `ccweb` (Claude Code na web), `ccpc` (Claude Code no PC), `app` (programa no PC) |
| `req` | Placa: `v` mínimo e `r` ideal em GB, `ram` em GB, `gpu` (`nvidia`, `nv+apple` ou `any`), `cpu: 1` se roda no processador, `cpuFast: 1` se roda bem nele |
| `os` | Só quando falta algum sistema, por exemplo `{ "mac": 0 }` |
| `need` | O que o instalador põe antes: `git`, `uv`, `node`, `ffmpeg`, `espeak`, `docker`, `claude` |
| `deps` | Outros projetos do catálogo que precisam vir junto |
| `official`, `house` | Selo de oficial (feito pela empresa dona do produto: Anthropic, Unity, Epic, Roblox, Supabase...) e de projeto da casa |
| `note` | Algo importante, como licença não comercial |
| `poderes` | De 2 a 4 frases curtas com o que dá para fazer com o projeto. Aparecem em "Mais detalhes" no Meu setup. Inglês em `en.poderes`. |
| `video` | Opcional. Link de um tutorial no YouTube (`https://www.youtube.com/watch?v=...`). Sem ele, o "Mais detalhes" mostra uma busca de tutorial no YouTube. Quando houver vídeos próprios, é só pôr o link aqui. |
| `detect` | Opcional. Como o gerenciador reconhece o programa no computador: `{ "cmd": ["ollama"], "paths": { "mac": ["/Applications/Ollama.app"], "win": ["%LOCALAPPDATA%\\Programs\\Ollama\\ollama.exe"] } }`. Plugins, skills, conectores e pastas são reconhecidos sozinhos pelos comandos de instalação. |
| `en` | Textos em inglês: `name` (só quando o nome é traduzível), `sub`, `what`, `run`, `note`, `msg`, `msgWin`, `msgMac`. Sem o campo, o site e o gerenciador mostram o português. |

### Tipos de instalação (`i.t`)

| Tipo | Campos | O que o instalador faz |
|---|---|---|
| `cmd` | `c` (lista) | Roda os comandos em ordem |
| `one` | `win`, `mac` | Um comando por sistema |
| `pip` | `dir`, `pkgs` | Cria um ambiente Python com o uv e instala os pacotes |
| `repo` | `url`, `dir`, `all`, `venv`, `pipLocal`, `msg` | Clona o repositório e roda os passos |
| `skilldir` | `url`, `dir` | Clona uma skill em `~/.claude/skills` |
| `open` | `win`, `mac`, `msg` | Abre a página de download (passo manual) |
| `info` | `msg` | Só mostra uma instrução (passo manual) |

## Formato de um pack

```json
{
 "id": "ia-local",
 "name": "IA grátis no seu PC",
 "goal": "Uma frase sobre o que o pack resolve.",
 "tema": "local",
 "pitch": "A frase de venda, do jeito que vai no anúncio: Quer usar IA de graça e sem internet?",
 "mods": ["ollama", "open-webui", "anythingllm"],
 "en": { "name": "Free AI on your PC", "goal": "...", "pitch": "..." }
}
```

| Campo | O que é |
|---|---|
| `tema` | Um dos temas de `temas` no começo do arquivo: `terminal`, `jogos`, `design`, `midia`, `dev` ou `local`. O site e o gerenciador filtram os packs por ele. |
| `pitch` | Uma linha de marketing, curta, que aparece em destaque no card do pack. |
| `en` | O nome, o objetivo e o pitch em inglês. |

Antes de salvar, rode `npm test`. Ele avisa id repetido, categoria errada, pack com item que não existe e instalação incompleta.
