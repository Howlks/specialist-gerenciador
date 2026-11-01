# Curadoria do catálogo

## Regras da vitrine

- Entra o projeto com 500 estrelas ou mais e instalação conferida no README.
- Mods do Claude Code podem entrar antes, com o aviso de projeto novo, porque são recentes.
- Projeto parado há mais de um ano ganha o selo "sem atualização". Projeto arquivado sai do catálogo.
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
| `official`, `house` | Selos de oficial da Anthropic e de projeto da casa |
| `note` | Algo importante, como licença não comercial |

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
{ "id": "ia-local", "name": "IA grátis no seu PC", "goal": "Uma frase sobre o que o pack resolve.", "mods": ["ollama", "open-webui", "anythingllm"] }
```

Antes de salvar, rode `npm test`. Ele avisa id repetido, categoria errada, pack com item que não existe e instalação incompleta.
