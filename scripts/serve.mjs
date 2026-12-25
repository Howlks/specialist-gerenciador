#!/usr/bin/env node
// Local server, with no dependencies, to view the exported site (apps/web/out) as on GitHub Pages.
// Usage: npm run build && npm run serve   (opens at http://localhost:4321)
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const FOLDER = resolve(fileURLToPath(new URL("../apps/web/out", import.meta.url)));
const PORT = Number(process.env.PORT) || 4321;
const TYPES = {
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
    const filePath = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    let file = normalize(join(FOLDER, filePath));
    if (file !== FOLDER && !file.startsWith(FOLDER + sep)) {
      res.writeHead(403).end("Acesso negado");
      return;
    }
    // The file itself, the index of a folder, or the page without its extension: the first that can be read.
    const tries = [file, join(file, "index.html"), ...(extname(file) ? [] : [file.replace(/[\\/]+$/, "") + ".html"])];
    let content;
    for (file of tries) if ((content = await readFile(file).catch(() => null))) break;
    if (!content) throw new Error("no such page");
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    res.end(content);
  } catch {
    // like GitHub Pages: an address that does not exist gets the 404.html
    const page = await readFile(join(FOLDER, "404.html")).catch(() => "Não encontrado");
    res.writeHead(404, { "content-type": "text/html; charset=utf-8" }).end(page);
  }
}).listen(PORT, () => {
  console.log(`Site rodando em http://localhost:${PORT}  (Ctrl+C para parar)`);
});
