#!/usr/bin/env node
// Before dev and build: copies the brand logos to public/ and checks whether the data was already generated.
import { cpSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const WEB = join(dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = join(WEB, "..", "..");
const LOGOS = join(ROOT, "packages", "brand", "logos");

mkdirSync(join(WEB, "public"), { recursive: true });
for (const name of readdirSync(LOGOS)) cpSync(join(LOGOS, name), join(WEB, "public", name));

const missing = ["catalog.json", "app.json", "cursos.json", "npm.json"].filter((f) => !existsSync(join(ROOT, "catalog", f)));
if (missing.length) {
  console.error(`Faltam os dados em catalog/ (${missing.join(", ")}). Rode antes: npm run dados`);
  process.exit(1);
}
