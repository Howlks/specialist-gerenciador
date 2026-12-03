#!/usr/bin/env node
// Data-only build: checks the catalog, the courses and the config and builds in catalog/ the public files
// that the site publishes and that the CLI and the app use. The site itself is built afterwards, by Next (npm run build).
// Usage: node scripts/data.mjs   (without internet, the CLI counts as "ainda não publicado no npm")
//   catalog/catalog.json  catalog with stats and security seal
//   catalog/app.json      app feed for the computer (only public data)
//   catalog/cursos.json   public courses (titles and preview videos)
//   catalog/npm.json      version 3 or newer of specialist-agent published on npm, or empty
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { validateCatalog as validateCoreCatalog } from "../packages/core/src/catalog.ts";
import { buildPublicCatalog } from "./public-catalog.mjs";
import { checkCoursesConfig, buildPublicCourses, validateCourses } from "./courses.mjs";
import { buildAppFeed } from "./feed-app.mjs";
import { validateCatalog } from "./validate.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const write = (p, value) => {
  mkdirSync(dirname(join(ROOT, p)), { recursive: true });
  writeFileSync(join(ROOT, p), JSON.stringify(value, null, 1) + "\n");
};

/** Published CLI version on npm, only if it is 3 or newer. Offline or error: "". */
export async function npmVersion(f = globalThis.fetch, ms = 5000) {
  try {
    const r = await f("https://registry.npmjs.org/specialist-agent/latest", { signal: AbortSignal.timeout(ms), headers: { accept: "application/json" } });
    if (!r.ok) return "";
    const version = String((await r.json())?.version || "");
    return Number(version.split(".")[0]) >= 3 ? version : "";
  } catch {
    return "";
  }
}

const problems = (errors) => new Error(`${errors.length} problema(s):\n- ` + errors.join("\n- "));

/**
 * Checks everything and returns the public files. Throws an error with the list of problems.
 * The public catalog also goes through the core validation, the one the terminal, the manager and the connector
 * apply to a downloaded catalog, so the build never publishes a catalog they would refuse.
 */
export function generateData({ catalogo, estatisticas, config, cursos = { versao: 1, cursos: [] }, agora = new Date() }) {
  const errors = [...validateCatalog({ catalogo, estatisticas }), ...validateCourses(cursos), ...checkCoursesConfig(config.cursos)];
  if (errors.length) throw problems(errors);
  const publicCatalog = buildPublicCatalog({ catalogo, estatisticas, config });
  const coreErrors = validateCoreCatalog(publicCatalog).map((e) => `catálogo público (validação do core): ${e}`);
  if (coreErrors.length) throw problems(coreErrors);
  return {
    catalogo: publicCatalog,
    app: buildAppFeed({ config, agora }),
    cursos: buildPublicCourses(cursos),
  };
}

export async function main() {
  const cursos = existsSync(join(ROOT, "data/cursos.json")) ? readJson("data/cursos.json") : undefined;
  let output;
  try {
    output = generateData({ catalogo: readJson("data/catalogo.json"), estatisticas: readJson("data/estatisticas.json"), config: readJson("data/config.json"), cursos });
  } catch (e) {
    console.error(`Dados parados: ${e.message}`);
    process.exit(1);
  }
  const versao = await npmVersion();
  write("catalog/catalog.json", output.catalogo);
  write("catalog/app.json", output.app);
  write("catalog/cursos.json", output.cursos);
  write("catalog/npm.json", { pacote: "specialist-agent", versao });
  console.log(
    `Dados gerados em catalog/: ${output.catalogo.itens.length} projetos, ${output.catalogo.pacotes.length} packs, ` +
      `${output.cursos.cursos.length} cursos; CLI no npm: ${versao || "ainda não publicado (versão 3)"}.`,
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
