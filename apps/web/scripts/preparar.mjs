#!/usr/bin/env node
// Before dev and build: copies the brand logos to public/ and checks whether the data was already generated.
import { cpSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const WEB = join(dirname(fileURLToPath(import.meta.url)), "..");
const RAIZ = join(WEB, "..", "..");
const LOGOS = join(RAIZ, "packages", "brand", "logos");

mkdirSync(join(WEB, "public"), { recursive: true });
for (const nome of readdirSync(LOGOS)) cpSync(join(LOGOS, nome), join(WEB, "public", nome));

const faltam = ["catalog.json", "app.json", "cursos.json", "npm.json"].filter((f) => !existsSync(join(RAIZ, "catalog", f)));
if (faltam.length) {
  console.error(`Faltam os dados em catalog/ (${faltam.join(", ")}). Rode antes: npm run dados`);
  process.exit(1);
}
