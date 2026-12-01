# Licença do conteúdo (CC BY 4.0)

O **código** do Specialist Agent usa a licença MIT (arquivo [LICENSE](LICENSE)). O **conteúdo**, isto é, a curadoria do catálogo e a documentação, usa a licença **Creative Commons Atribuição 4.0 Internacional (CC BY 4.0)**:
<https://creativecommons.org/licenses/by/4.0/deed.pt-br> (texto legal: <https://creativecommons.org/licenses/by/4.0/legalcode.pt>).

## O que é conteúdo

| Caminho | O que tem |
|---|---|
| `data/catalogo.json` | o catálogo curado: descrições, poderes, avisos, packs, temas e instruções de uso |
| `data/seguranca-revisao.json` | as notas da curadoria sobre segurança |
| `data/cursos.json` | as ementas dos cursos |
| `catalog/` | o catálogo público gerado a partir de `data/` (e a cópia `dist/catalog.json` no pacote do npm) |
| `docs/` | a documentação, inclusive as capturas de tela em `docs/capturas/` |
| `README.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `MARCA.md` e este arquivo | os textos da raiz do repositório |

Os números vindos do GitHub em `data/estatisticas.json` e `data/seguranca.json` (estrelas, datas, licenças e resultados da verificação automática) são fatos, gerados por robô; podem ser usados livremente.

**Tudo o que não está listado acima como conteúdo é MIT**: o código (`apps/`, `packages/`, `scripts/`, `tests/`, `supabase/`, `.github/`), as configurações e os dados de funcionamento (`data/config.json`, `data/comunidade.json`, `data/ignorados.json`, `data/manutencao.json` e os arquivos de configuração da raiz), salvo o que a seção abaixo deixa de fora.

## Como dar o crédito

Ao copiar, adaptar ou publicar o conteúdo, inclusive com fins comerciais, cite assim:

> Catálogo e documentação do Specialist Agent, por Herbert Vicente Cotta Julio (Howlks), CC BY 4.0, <https://github.com/Howlks/specialist-gerenciador>

Diga também se você mudou alguma coisa.

## O que fica de fora

- **Nome e logos.** A licença não cobre o nome "Specialist Agent" nem os logos e ícones. Veja [MARCA.md](MARCA.md).
- **Fontes.** As fontes em `packages/brand/fonts` são de terceiros e usam a SIL Open Font License 1.1 (arquivos `OFL-*.txt` ao lado delas).
- **Projetos do catálogo.** O catálogo só aponta para projetos de terceiros. Cada projeto pertence aos seus autores e segue a própria licença. Os nomes deles são marcas dos donos.
- **Bibliotecas de terceiros.** JSZip (MIT ou GPLv3) e qrcode-generator (MIT) em `apps/web/public/vendor`, com as licenças no cabeçalho de cada arquivo; o React empacotado no gerenciador, com a licença MIT em `dist/licencas/TERCEIROS.txt` do pacote do npm.

---

## Content license (CC BY 4.0), in English

Specialist Agent's **code** is MIT licensed (see [LICENSE](LICENSE)); everything not listed as content below, including configuration and operational data such as `data/config.json`, is MIT. Its **content** (the curated catalog in `data/catalogo.json`, `data/seguranca-revisao.json`, `data/cursos.json` and the generated `catalog/`, the documentation in `docs/`, and the Markdown files at the repository root) is licensed under **Creative Commons Attribution 4.0 International (CC BY 4.0)**: <https://creativecommons.org/licenses/by/4.0/>.

Attribution: "Specialist Agent catalog and documentation, by Herbert Vicente Cotta Julio (Howlks), CC BY 4.0, https://github.com/Howlks/specialist-gerenciador", and say whether you changed anything.

The license does not cover the "Specialist Agent" name, logos or icons (see [MARCA.md](MARCA.md)), the bundled fonts (SIL OFL 1.1), the third-party libraries (JSZip, MIT or GPLv3, and qrcode-generator, MIT, in `apps/web/public/vendor`; React, MIT, bundled in the manager, with its notice in `dist/licencas/TERCEIROS.txt` of the npm package), or the third-party projects the catalog points to, which belong to their authors under their own licenses.
