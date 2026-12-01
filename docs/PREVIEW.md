# Prévia e vídeos de um item ou pack

Cada item e cada pack do catálogo pode mostrar, no site e no gerenciador:

- uma **prévia**: o mesmo pedido feito sem e com o item (ou pack), em duas imagens, e um clipe curto opcional;
- **vídeos de criadores** do YouTube ou do Instagram que mostram a ferramenta.

Sem prévia, o site e o gerenciador mostram um estado vazio que diz o que o item ou pack instala e faz. Nada fica quebrado sem ela.

## Prévia

### O que mostrar

Escolha **um pedido** e faça duas vezes, do mesmo jeito:

1. **Antes:** sem o item ou pack instalado (o Claude Code puro, por exemplo).
2. **Depois:** com ele instalado, mesmo pedido, mesmo projeto, mesmo tamanho de janela.

A diferença tem que ser honesta: nada de editar o resultado, escolher a melhor de dez tentativas só no "depois" ou cortar o que deu errado. Se o resultado varia muito, diga isso no texto da tarefa.

### Arquivos

- Ficam em `apps/web/public/previas/<id do item ou pack>/`, por exemplo `apps/web/public/previas/agencia/antes.webp`.
- Imagens em **WebP** (ou AVIF, PNG, JPG) de até **400 KB** cada. Largura de 1200 px basta.
- Clipe opcional em **MP4 ou WebM**, de até **3 MB** e até **20 segundos**, **sem som** (o site toca mudo; tire a faixa de áudio com `ffmpeg -i entrada.mp4 -an -c:v copy saida.mp4`).
- Nunca use um endereço de fora (`https://...`) nem aponte para a imagem no site de outra pessoa. O validador recusa.

### Formato no `data/catalogo.json`

```json
"previa": {
 "antes": { "src": "/previas/agencia/antes.webp", "alt": "Página de preços com layout padrão, sem hierarquia visual", "altEn": "Pricing page with a default layout and no visual hierarchy" },
 "depois": { "src": "/previas/agencia/depois.webp", "alt": "A mesma página de preços com tipografia marcante e destaque no plano do meio", "altEn": "The same pricing page with bold typography and the middle plan highlighted" },
 "tarefa": "Pedido nas duas: \"crie uma página de preços com três planos\".",
 "tarefaEn": "Same request in both: \"build a pricing page with three plans\".",
 "clipe": { "src": "/previas/agencia/clipe.mp4", "alt": "A página nova rolando, com as animações de entrada", "altEn": "The new page scrolling, with its entrance animations", "segundos": 12 },
 "credito": { "autor": "Specialist Agent", "licenca": "proprio" }
}
```

| Campo | Regra |
|---|---|
| `antes`, `depois` | Obrigatórios. `src` em `/previas/<id>/`, `alt` e `altEn` com 10 a 300 letras, descrevendo o que aparece (não "imagem 1"). |
| `tarefa`, `tarefaEn` | Obrigatórios. O pedido feito nas duas imagens, de 20 a 500 letras. |
| `clipe` | Opcional. Mesmas regras de `src` e `alt`, mais `segundos` (1 a 20). |
| `credito.autor` | Obrigatório. Quem fez as imagens. |
| `credito.licenca` | Obrigatório: `proprio` (feito para o projeto, publicado em CC BY 4.0 como o resto do catálogo), `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `MIT`, `Apache-2.0`, `BSD-2-Clause` ou `BSD-3-Clause`. |
| `credito.fonte` | Obrigatório quando a licença não é `proprio`: o link https de onde a imagem veio. |

### Imagens de terceiros

Só entram com licença compatível (da lista acima) e com crédito. Antes de copiar:

1. Confira a licença **da imagem**, não só a do código. Captura de tela do README de um projeto MIT normalmente segue a licença do repositório; na dúvida, pergunte ao autor numa issue e guarde o link da resposta em `fonte`.
2. Copie o arquivo para `apps/web/public/previas/<id>/` (nunca link direto para o site de outra pessoa).
3. Não corte, não ponha marca d'água e não mude o sentido da imagem. Com `CC-BY-SA-4.0`, qualquer mudança precisa sair com a mesma licença.
4. Preencha `credito.autor`, `credito.licenca` e `credito.fonte`.

Imagem gerada por IA não vale como "antes" ou "depois": a prévia mostra o resultado real do pedido.

## Vídeos de criadores

### Regras

- Só **YouTube** (`https://www.youtube.com/watch?v=<id>`) ou **Instagram** (`https://www.instagram.com/p/<id>/` ou `/reel/<id>/`).
- O vídeo precisa **mostrar a ferramenta** (instalar, usar, comparar). Nada de reupload, compilado ou vídeo que só cita o nome.
- Prefira um vídeo em português e um em inglês por item (`idioma`: `pt` ou `en`). Até 6 por item ou pack.
- **Nunca** baixe, corte ou hospede o vídeo, nem a miniatura. O site e o gerenciador mostram um cartão próprio com o título e o criador; o player oficial (`youtube-nocookie.com/embed/<id>` ou `instagram.com/p/<id>/embed`) só carrega depois do clique, sem tocar sozinho. O link do vídeo original e o do canal ficam sempre à vista.

### Conferir antes de pôr

Para o YouTube, o oEmbed diz se o vídeo existe e se o dono deixa embutir. Só entra o que responder **200**:

```bash
curl -s -o /dev/null -w "%{http_code}\n" "https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=<id>&format=json"
```

Copie `titulo`, `criador` e `canal` dos campos `title`, `author_name` e `author_url` da resposta (sem inventar) e ponha a data da conferência em `verificado`. O Instagram pede login no oEmbed, então confira abrindo o link do embed no navegador.

### Formato

```json
"videos": [
 { "url": "https://www.youtube.com/watch?v=UtSSMs6ObqY", "titulo": "Learn Ollama in 15 Minutes - Run LLM Models Locally for FREE", "criador": "Tech With Tim", "canal": "https://www.youtube.com/@TechWithTim", "idioma": "en", "verificado": "2026-11-09" }
]
```

Num pack sem `videos`, o site e o gerenciador mostram o primeiro vídeo de cada item dele.

### Privacidade e segurança

- A política de conteúdo do site (meta tag em `apps/web/src/lib/csp.ts`) e a do gerenciador (`apps/gerenciador/src/agente/servidor.ts`) só deixam abrir em frame `https://www.youtube-nocookie.com` e `https://www.instagram.com` (o site também deixa o login do Google e o giscus).
- O frame do player usa `referrerpolicy="strict-origin-when-cross-origin"`: o YouTube recebe só a origem da página, nunca o caminho. No gerenciador, o `Referrer-Policy` é o mesmo, porque o YouTube recusa tocar sem referência.
- Antes do clique, nenhum pedido vai para o YouTube ou o Instagram.

## Depois de mudar

```bash
npm run validar   # confere prévias, arquivos, tamanhos, licenças e vídeos
npm test
```
