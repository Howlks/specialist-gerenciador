#!/usr/bin/env node
// After next build: checks what GitHub Pages needs and also leaves each page at <rota>/index.html.
// Next writes the navigation data for /packs into a folder out/packs/; if the server treats /packs as
// that folder, it finds the index.html in it. /termos.html and /termos keep working.
import { copyFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../out", import.meta.url));

for (const nome of readdirSync(OUT)) {
  if (!nome.endsWith(".html") || nome === "index.html") continue;
  const pasta = join(OUT, nome.slice(0, -5));
  if (existsSync(pasta) && statSync(pasta).isDirectory() && !existsSync(join(pasta, "index.html"))) copyFileSync(join(OUT, nome), join(pasta, "index.html"));
}

// Per-segment navigation data: the export writes out/explorar/__next.<grupo>/explorar/__PAGE__.txt, but the browser
// requests out/explorar/__next.<grupo>.explorar.__PAGE__.txt (with dots). Without the copy, each top link gave a 404 in the console.
const arquivosDe = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? arquivosDe(join(d, n)).map((f) => [n, ...f]) : [[n]]));
const pastasNext = (d) => readdirSync(d).flatMap((n) => {
  const p = join(d, n);
  if (!statSync(p).isDirectory() || n === "_next") return [];
  return n.startsWith("__next.") ? [[d, n]] : pastasNext(p);
});
for (const [pai, nome] of pastasNext(OUT)) {
  for (const partes of arquivosDe(join(pai, nome))) {
    const plano = join(pai, [nome, ...partes].join("."));
    if (!existsSync(plano)) copyFileSync(join(pai, nome, ...partes), plano);
  }
}

const faltam = [".nojekyll", "index.html", "404.html", "catalog.json", "app.json", "cursos.json", "termos.html", "terms.html", ".well-known/security.txt", "robots.txt"].filter((f) => !existsSync(join(OUT, f)));
if (faltam.length) {
  console.error("Export incompleto, faltam: " + faltam.join(", "));
  process.exit(1);
}
console.log("Site estático pronto em apps/web/out" + (existsSync(join(OUT, "CNAME")) ? " (com CNAME)." : "."));
