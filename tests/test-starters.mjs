// The site and app starters of the catalog: what the category promises and a seal state that says only what was read
// (docs/specs/core/catalog-format.md, docs/specs/planned/security-phase-2.md R13).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeCatalog } from "../packages/core/src/catalog.ts";
import { securityLabel } from "../packages/core/src/filters.ts";
import { itemGuide } from "../packages/core/src/guide.ts";
import { guideText } from "../packages/core/src/guide-texts.ts";
import { buildPublicCatalog } from "../scripts/public-catalog.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const json = (path) => JSON.parse(readFileSync(join(ROOT, path), "utf8"));
const catalog = json("data/catalog.json");
const security = json("data/security.json");
const starters = (records) => normalizeCatalog(buildPublicCatalog({ catalog, stats: json("data/stats.json"), config: json("data/config.json"), security: records })).items.filter((m) => m.cats.includes("starters"));
const analysis = (m, lang) => guideText(itemGuide(m, { os: "linux", base: "~/SpecialistAgent", home: "~" }), lang).security.summary;

test("the starters are sites and apps to download, and nothing in them promises a spreadsheet or a Notion page", () => {
  assert.deepEqual([catalog.categories.starters, catalog.en.categories.starters], ["Modelos de site e app", "Site & app starters"]);
  const items = catalog.items.filter((m) => m.cats.includes("starters"));
  assert.ok(items.length >= 5);
  for (const m of items) {
    assert.equal(m.i.t, "repo", m.id);
    assert.doesNotMatch(JSON.stringify([m.sub, m.what, m.powers, m.en]), /planilha|spreadsheet|notion/i, m.id);
  }
});

test("a starter that no scan read says not analyzed, on the label and in the guide", () => {
  for (const m of starters({ repos: {} })) {
    assert.equal(securityLabel(m), "not-analyzed", m.id);
    assert.match(analysis(m, "en"), /The code was not read/, m.id);
    assert.match(analysis(m, "pt"), /O código não foi lido/, m.id);
  }
});

test("a starter's label follows its record: pinned only with a released commit", () => {
  for (const m of starters(security)) {
    const record = security.repos[m.repo];
    const label = securityLabel(m);
    if (!record) assert.equal(label, "not-analyzed", m.id);
    else if (label === "pinned") assert.match(m.security.commit, /^[0-9a-f]{40}$/, m.id);
    else assert.ok(!m.security.commit || label !== "analyzed", `${m.id}: ${label}`);
  }
});
