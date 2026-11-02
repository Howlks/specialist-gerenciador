#!/usr/bin/env node
// Build só dos dados: confere o catálogo, os cursos e o config e gera em catalog/ os arquivos públicos
// que o site publica e que o CLI e o app usam. O site em si é gerado depois, pelo Next (npm run build).
// Uso: node scripts/dados.mjs   (sem internet, o CLI conta como "ainda não publicado no npm")
//   catalog/catalog.json  catálogo com estatísticas e selo de segurança
//   catalog/app.json      feed do app para o computador (só dados públicos)
//   catalog/cursos.json   cursos públicos (títulos e vídeos de prévia)
//   catalog/npm.json      versão 3 ou mais nova do specialist-agent publicada no npm, ou vazio
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { montarCatalogoPublico } from "./catalogo-publico.mjs";
import { checarConfigCursos, montarCursosPublicos, validarCursos } from "./cursos.mjs";
import { montarFeedApp } from "./feed-app.mjs";
import { validarCatalogo } from "./validar.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const lerJSON = (p) => JSON.parse(readFileSync(join(RAIZ, p), "utf8"));
const escrever = (p, valor) => {
  mkdirSync(dirname(join(RAIZ, p)), { recursive: true });
  writeFileSync(join(RAIZ, p), JSON.stringify(valor, null, 1) + "\n");
};

/** Versão publicada do CLI no npm, só se for a 3 ou mais nova. Offline ou erro: "". */
export async function versaoNoNpm(f = globalThis.fetch, ms = 5000) {
  try {
    const r = await f("https://registry.npmjs.org/specialist-agent/latest", { signal: AbortSignal.timeout(ms), headers: { accept: "application/json" } });
    if (!r.ok) return "";
    const versao = String((await r.json())?.version || "");
    return Number(versao.split(".")[0]) >= 3 ? versao : "";
  } catch {
    return "";
  }
}

/** Confere tudo e devolve os arquivos públicos. Lança um erro com a lista de problemas. */
export function gerarDados({ catalogo, estatisticas, config, cursos = { versao: 1, cursos: [] }, agora = new Date() }) {
  const erros = [...validarCatalogo({ catalogo, estatisticas }), ...validarCursos(cursos), ...checarConfigCursos(config.cursos)];
  if (erros.length) throw new Error(`${erros.length} problema(s):\n- ` + erros.join("\n- "));
  return {
    catalogo: montarCatalogoPublico({ catalogo, estatisticas, config }),
    app: montarFeedApp({ config, agora }),
    cursos: montarCursosPublicos(cursos),
  };
}

export async function principal() {
  const cursos = existsSync(join(RAIZ, "data/cursos.json")) ? lerJSON("data/cursos.json") : undefined;
  let saida;
  try {
    saida = gerarDados({ catalogo: lerJSON("data/catalogo.json"), estatisticas: lerJSON("data/estatisticas.json"), config: lerJSON("data/config.json"), cursos });
  } catch (e) {
    console.error(`Dados parados: ${e.message}`);
    process.exit(1);
  }
  const versao = await versaoNoNpm();
  escrever("catalog/catalog.json", saida.catalogo);
  escrever("catalog/app.json", saida.app);
  escrever("catalog/cursos.json", saida.cursos);
  escrever("catalog/npm.json", { pacote: "specialist-agent", versao });
  console.log(
    `Dados gerados em catalog/: ${saida.catalogo.itens.length} projetos, ${saida.catalogo.pacotes.length} packs, ` +
      `${saida.cursos.cursos.length} cursos; CLI no npm: ${versao || "ainda não publicado (versão 3)"}.`,
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await principal();
