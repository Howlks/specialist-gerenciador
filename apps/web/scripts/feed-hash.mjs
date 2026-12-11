// The exported site's feed against its catalog (operations/data-pipeline.md R7): app.json must carry the sha256 of the
// bytes of catalog.json, or every terminal and agent refuses every catalog it downloads (core/catalog-validate-download.md
// R23). post-build.mjs stops the build on a problem, so a publish without the tests cannot ship a mismatch.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** null when `<out>/app.json` carries the sha256 of `<out>/catalog.json`; otherwise the problem, in Portuguese. */
export function feedHashProblem(out) {
  const served = createHash("sha256").update(readFileSync(join(out, "catalog.json"))).digest("hex");
  let feed;
  try {
    feed = JSON.parse(readFileSync(join(out, "app.json"), "utf8"));
  } catch {
    return "o app.json exportado não é um JSON válido";
  }
  const expected = feed?.catalogo?.sha256;
  if (expected === served) return null;
  return typeof expected === "string" ? `o sha256 do catálogo no app.json (${expected}) não é o do catalog.json exportado (${served})` : "o app.json exportado não traz o sha256 do catálogo";
}
