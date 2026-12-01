#!/usr/bin/env node
// Local server, with no dependencies, to view the exported site (apps/web/out) as on GitHub Pages.
// Usage: npm run build && npm run servir   (opens at http://localhost:4321)
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PASTA = resolve(fileURLToPath(new URL("../apps/web/out", import.meta.url)));
const PORTA = Number(process.env.PORT) || 4321;
const TIPOS = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};

createServer(async (req, res) => {
  try {
    const caminho = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    let arquivo = normalize(join(PASTA, caminho));
    if (!arquivo.startsWith(PASTA)) {
      res.writeHead(403).end("Acesso negado");
      return;
    }
    const info = await stat(arquivo).catch(() => null);
    if (info?.isDirectory()) arquivo = join(arquivo, "index.html");
    else if (!info && !extname(arquivo)) arquivo += ".html";
    if (caminho.endsWith(".txt") || caminho.endsWith(".json")) arquivo = normalize(join(PASTA, caminho));
    const conteudo = await readFile(arquivo);
    res.writeHead(200, { "content-type": TIPOS[extname(arquivo)] || "application/octet-stream", "cache-control": "no-store" });
    res.end(conteudo);
  } catch {
    // like GitHub Pages: an address that does not exist gets the 404.html
    const pagina = await readFile(join(PASTA, "404.html")).catch(() => "Não encontrado");
    res.writeHead(404, { "content-type": "text/html; charset=utf-8" }).end(pagina);
  }
}).listen(PORTA, () => {
  console.log(`Site rodando em http://localhost:${PORTA}  (Ctrl+C para parar)`);
});
