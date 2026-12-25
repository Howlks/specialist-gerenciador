// The creator pages of an export (site/creator-page.md R1), as post-build.mjs reads them from the exported files.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

/** `creators/<name>` for each creator page in `<out>/creators`. `index.html` is the copy of /creators that post-build.mjs itself makes there: a second run on the same export must not take it for a creator. */
export function creatorPagesOf(out) {
  const dir = join(out, "creators");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((n) => n.endsWith(".html") && n !== "index.html").map((n) => `creators/${n.slice(0, -5)}`);
}
