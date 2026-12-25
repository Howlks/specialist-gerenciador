#!/usr/bin/env node
// Before dev and build: copies the brand logos and fonts to public/ and checks whether the data was already generated.
// The fonts go to public/fonts/ for the example pages (/examples/<slug>/), which are plain HTML outside Next.
import { cpSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { makeCoverSizes } from "./cover-sizes.mjs";

const WEB = join(dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = join(WEB, "..", "..");
const LOGOS = join(ROOT, "packages", "brand", "logos");
const FONTS = join(ROOT, "packages", "brand", "fonts");

mkdirSync(join(WEB, "public"), { recursive: true });
for (const name of readdirSync(LOGOS)) cpSync(join(LOGOS, name), join(WEB, "public", name));
mkdirSync(join(WEB, "public", "fonts"), { recursive: true });
for (const name of readdirSync(FONTS)) cpSync(join(FONTS, name), join(WEB, "public", "fonts", name));

await makeCoverSizes(join(WEB, "public", "covers"), join(WEB, "public", "cover-sizes"));

const missing = ["catalog.json", "app.json", "courses.json", "npm.json", "repo.json", "community.json", "newsletter.json", "tips.json", "numbers.json"].filter((f) => !existsSync(join(ROOT, "catalog", f)));
if (missing.length) {
  console.error(`Faltam os dados em catalog/ (${missing.join(", ")}). Rode antes: npm run data`);
  process.exit(1);
}
