// The curated profiles of the showcase (docs/specs/planned/profile-showcase.md R1, R2): data/profiles.json, checked
// against the public catalog by the data build. The rule is the core's, the same the site runs again in the browser.
import { curatedProfileProblems } from "../packages/core/src/profile-showcase.ts";

/** The problems of data/profiles.json (absent: none) against the public catalog, each starting with "profiles:". */
export function checkProfiles(profiles, publicCatalog) {
  if (profiles === undefined) return [];
  return curatedProfileProblems(profiles, publicCatalog).map((e) => `profiles: ${e}`);
}
