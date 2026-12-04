// Publishing by hand (npm run publish-site): the check before touching gh-pages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkExport } from "../scripts/publish-site.mjs";

test("publishing requires the four files and a CNAME that is not empty", () => {
  const site = mkdtempSync(join(tmpdir(), "sa-publish-"));
  try {
    for (const f of ["index.html", ".nojekyll", "catalog.json"]) writeFileSync(join(site, f), "x");
    writeFileSync(join(site, "CNAME"), "specialistagent.com.br\n");
    assert.equal(checkExport(site), null);
    writeFileSync(join(site, "CNAME"), "");
    assert.match(checkExport(site), /CNAME is empty/, "an empty CNAME would drop the custom domain");
    unlinkSync(join(site, "catalog.json"));
    assert.match(checkExport(site), /catalog\.json/);
  } finally {
    rmSync(site, { recursive: true, force: true });
  }
});
