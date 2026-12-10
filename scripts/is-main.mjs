// Whether a script is the file Node was started with.
// Node gives a module its real path and keeps `process.argv[1]` as it was typed: through a link, or a junction on
// Windows, the two differ. A plain comparison would then skip `main` and end with 0 without a word, which a gate
// must never do. So both sides are resolved first.
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** True when `url` (a module's `import.meta.url`) is the script that was started. */
export function isMain(url, started = process.argv[1]) {
  if (!started) return false;
  try {
    return realpathSync(started) === realpathSync(fileURLToPath(url));
  } catch {
    return false;
  }
}
