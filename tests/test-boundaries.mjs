// The six modules keep to their limits: docs/specs/operations/method-gates.md R1 to R9.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { bareErrors, compare, explain, key, readModules, specifiers, violations } from "../scripts/boundaries.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * The imports that break a rule today, as "rule file -> import" (R7).
 * A line leaves when its import is fixed. None is ever added: fix the new import instead.
 */
const KNOWN = [
  // The site's tests compare its texts and its download allowlist with the manager's.
  "R2 apps/web/test/account-page.test.tsx -> ../../manager/src/interface/src/i18n/en/base",
  "R2 apps/web/test/account-page.test.tsx -> ../../manager/src/interface/src/i18n/en/sync",
  "R2 apps/web/test/account-page.test.tsx -> ../../manager/src/interface/src/i18n/pt/base",
  "R2 apps/web/test/account-page.test.tsx -> ../../manager/src/interface/src/i18n/pt/sync",
  "R2 apps/web/test/package-url-allowlist.test.ts -> ../../manager/src/agent/agent-package",
  // The tests of the manager and of the terminal borrow the made-up home folder of the core's tests.
  "R3 apps/manager/tests/agent/drive-backup.test.ts -> ../../../../packages/core/test/fake-home",
  "R3 apps/manager/tests/agent/drive-backup.test.ts -> ../../../../packages/core/test/temp-folder",
  "R3 apps/manager/tests/agent/hooks-and-permissions.test.ts -> ../../../../packages/core/test/fake-home",
  "R3 apps/manager/tests/agent/hooks-and-permissions.test.ts -> ../../../../packages/core/test/report-home",
  "R3 apps/manager/tests/agent/security-report.test.ts -> ../../../../packages/core/test/fake-home",
  "R3 apps/manager/tests/agent/security-report.test.ts -> ../../../../packages/core/test/report-home",
  "R3 packages/cli/test/controller.test.ts -> ../../core/test/fake-home.ts",
  "R3 packages/cli/test/install-ai.test.ts -> ../../core/test/fake-home.ts",
  "R3 packages/cli/test/manager-store.test.ts -> ../../core/test/fake-home.ts",
  "R3 packages/cli/test/profile-share.test.ts -> ../../core/test/fake-home.ts",
  "R3 packages/cli/test/profile-update.test.ts -> ../../core/test/fake-home.ts",
  "R3 packages/cli/test/project.test.ts -> ../../core/test/fake-home.ts",
  "R3 packages/cli/test/remove.test.ts -> ../../core/test/fake-home.ts",
  "R3 packages/cli/test/report.test.ts -> ../../core/test/fake-home.ts",
  "R3 packages/cli/test/report.test.ts -> ../../core/test/report-home.ts",
  // Two styles of `app` read from a feature, and the site's settings read two texts of the community feature.
  "R5 apps/web/src/features/legal/LegalRoot.tsx -> @/app/globals.css",
  "R5 apps/web/src/features/redirect/RedirectPage.tsx -> @/app/not-found.module.css",
  "R5 apps/web/src/lib/config.ts -> @/features/community/hub",
  "R5 apps/web/src/lib/config.ts -> @/features/community/submit",
];

/** `new Error(` in the `src` folders of the modules. The number only goes down (R9). */
const ERROR_CEILING = 43;

/** The six modules of a made-up repository, with the names and the `exports` the rules read. */
const PACKAGES = {
  "apps/manager": { name: "@specialist-agent/manager", exports: { "./agent": "./src/agent/start.ts", "./agent/*": "./src/agent/*.ts", "./shared/*": "./src/shared/*.ts" } },
  "apps/web": { name: "@specialist-agent/web" },
  "packages/core": { name: "@specialist-agent/core", exports: { "./node/*": "./src/node/*.ts", "./*": "./src/*.ts" } },
  "packages/cli": { name: "specialist-agent" },
  "packages/sync": { name: "@specialist-agent/sync", exports: { "./drive": "./src/drive.ts" } },
  "packages/brand": { name: "@specialist-agent/brand", exports: { "./tokens.css": "./tokens.css", "./fonts/*": "./fonts/*" } },
};

const repo = (files) => ({ packages: PACKAGES, files: Object.entries(files).map(([path, text]) => ({ path, text })) });
/** What one made-up file breaks when it imports `specs`, as "rule -> import". */
const broken = (path, ...specs) =>
  violations(repo({ [path]: specs.map((spec) => `import x from "${spec}";`).join("\n") })).map((v) => `${v.rule} -> ${v.spec}`);

test("every way a file names another is read, and nothing else", () => {
  const text = [
    'import a from "./default";',
    'import { b,\n  c as d,\n} from "./named";',
    'import * as e from "./namespace";',
    'import f, { g } from "./both";',
    'import type { H } from "./type";',
    'import "./side-effect.css";',
    "import i from './single-quotes';",
    'export { j } from "./export-named";',
    'export * from "./export-all";',
    'export * as k from "./export-namespace";',
    'export type { L } from "./export-type";',
    'const m = await import("./dynamic");',
    'type N = typeof import("./type-query");',
    'const o = require("./require");',
    'vi.mock("./mocked", () => ({}));',
    'const p = await vi.importActual<typeof import("./actual")>("./actual");',
    "const here = import.meta.url;",
    'const important = "from";',
    'export const q = "./not-an-import";',
    "const r = await import(`./built-${name}`);",
    // With a comment in the way, with no space at all, between backticks.
    'import {\n  s, // one\n  t /* two */,\n} from "./commented";',
    'import{u}from"./tight";',
    'export{v}from"./export-tight";',
    'const w = await import(/* @vite-ignore */ "./hinted");',
    "const x = await import(`./backticks`);",
    'const y = require.resolve("./resolved");',
    'const z = import.meta.glob("./pages/*.tsx");',
    'vi.doMock("./do-mock");\nvi.unmock("./unmock");\nvi.doUnmock("./do-unmock");\nawait vi.importMock("./import-mock");',
  ].join("\n");
  assert.deepEqual(specifiers(text), [
    "./default",
    "./named",
    "./namespace",
    "./both",
    "./type",
    "./side-effect.css",
    "./single-quotes",
    "./export-named",
    "./export-all",
    "./export-namespace",
    "./export-type",
    "./dynamic",
    "./type-query",
    "./require",
    "./mocked",
    "./actual",
    "./actual",
    "./commented",
    "./tight",
    "./export-tight",
    "./hinted",
    "./backticks",
    "./resolved",
    "./pages/*.tsx",
    "./do-mock",
    "./unmock",
    "./do-unmock",
    "./import-mock",
  ]);
});

test("core, sync and brand import no other module, by name or by path (R1)", () => {
  assert.deepEqual(broken("packages/core/src/catalog.ts", "@specialist-agent/sync/drive", "specialist-agent", "../../sync/src/drive"), [
    "R1 -> @specialist-agent/sync/drive",
    "R1 -> specialist-agent",
    "R1 -> ../../sync/src/drive",
  ]);
  assert.deepEqual(broken("packages/sync/src/drive.ts", "@specialist-agent/core/catalog"), ["R1 -> @specialist-agent/core/catalog"]);
  assert.deepEqual(broken("packages/brand/build.mjs", "@specialist-agent/manager/agent"), ["R1 -> @specialist-agent/manager/agent"]);
  // Its own files, a package from npm with a similar name and the files outside the modules are not another module.
  assert.deepEqual(broken("packages/core/test/core.test.ts", "../src/catalog", "specialist-context", "specialist-agent-extra", "../../../scripts/validate.mjs"), []);
  // A script at the root is in no module: nothing judges it.
  assert.deepEqual(broken("scripts/data.mjs", "../packages/core/src/catalog.ts", "@specialist-agent/manager/agent"), []);
});

test("the site and the manager import neither each other nor the terminal (R2)", () => {
  assert.deepEqual(broken("apps/web/src/lib/a.ts", "@specialist-agent/manager/shared/api", "specialist-agent/x", "../../../manager/src/shared/api"), [
    "R2 -> @specialist-agent/manager/shared/api",
    "R2 -> specialist-agent/x",
    "R2 -> ../../../manager/src/shared/api",
  ]);
  assert.deepEqual(broken("apps/manager/src/agent/a.ts", "@specialist-agent/web", "specialist-agent", "../../../../packages/cli/src/index"), [
    "R2 -> @specialist-agent/web",
    "R2 -> specialist-agent",
    "R2 -> ../../../../packages/cli/src/index",
  ]);
  // Through the site's alias, and with a bundler's query after the path.
  assert.deepEqual(broken("apps/web/src/lib/a.ts", "@/../../manager/src/shared/api", "../../../manager/src/shared/texts.txt?raw"), [
    "R2 -> @/../../manager/src/shared/api",
    "R2 -> ../../../manager/src/shared/texts.txt?raw",
  ]);
  assert.deepEqual(broken("apps/web/src/lib/a.ts", "@specialist-agent/core/catalog", "@specialist-agent/sync/drive", "@specialist-agent/brand/tokens.css"), []);
  assert.deepEqual(broken("apps/web/src/lib/a.ts", "@specialist-agent/brand/tokens.css?inline", "./a.txt?raw"), []);
  assert.deepEqual(broken("apps/manager/src/agent/a.ts", "@specialist-agent/core/node/hardware", "@specialist-agent/sync/drive"), []);
  assert.deepEqual(broken("packages/cli/src/index.ts", "@specialist-agent/core/catalog", "@specialist-agent/manager/agent"), []);
});

test("another module is imported by its name and a path its exports declare (R3)", () => {
  // By path: relative, or through the manager's alias for the repository.
  assert.deepEqual(broken("packages/cli/test/a.test.ts", "../../core/test/fake-home.ts"), ["R3 -> ../../core/test/fake-home.ts"]);
  assert.deepEqual(broken("apps/manager/tests/a.test.ts", "@repo/packages/core/src/catalog"), ["R3 -> @repo/packages/core/src/catalog"]);
  // The folder of the module itself, and the link npm makes to it.
  assert.deepEqual(broken("packages/cli/src/a.ts", "../../core"), ["R3 -> ../../core"]);
  assert.deepEqual(broken("packages/cli/test/a.test.ts", "../../../node_modules/@specialist-agent/core/test/fake-home.ts"), [
    "R3 -> ../../../node_modules/@specialist-agent/core/test/fake-home.ts",
  ]);
  assert.deepEqual(broken("apps/manager/tests/a.test.ts", "@repo/node_modules/@specialist-agent/core", "@repo/node_modules/vitest/config"), [
    "R3 -> @repo/node_modules/@specialist-agent/core",
  ]);
  // By name, through a path that is not declared, or into a module that declares none.
  assert.deepEqual(broken("packages/cli/src/a.ts", "@specialist-agent/manager/interface/App", "@specialist-agent/manager", "@specialist-agent/web/lib/config"), [
    "R3 -> @specialist-agent/manager/interface/App",
    "R3 -> @specialist-agent/manager",
    "R3 -> @specialist-agent/web/lib/config",
  ]);
  assert.deepEqual(broken("apps/web/src/lib/a.ts", "@specialist-agent/sync/src/drive", "@specialist-agent/brand/logos/mark.svg"), [
    "R3 -> @specialist-agent/sync/src/drive",
    "R3 -> @specialist-agent/brand/logos/mark.svg",
  ]);
  // Declared: the exact path, and a `*` that takes folders too.
  assert.deepEqual(
    broken("apps/web/src/lib/a.ts", "@specialist-agent/core/backup/copies", "@specialist-agent/core/node/hardware", "@specialist-agent/brand/fonts/inter.woff2"),
    [],
  );
  assert.deepEqual(broken("packages/cli/src/a.ts", "@specialist-agent/manager/agent", "@specialist-agent/manager/agent/server"), []);
  // The files outside the modules, and a module's own files through an alias, are not judged.
  assert.deepEqual(broken("apps/manager/tests/a.test.ts", "@repo/catalog/catalog.json", "@repo/apps/manager/package.json", "../../../data/config.json"), []);
  assert.deepEqual(broken("apps/web/test/a.test.ts", "../../../scripts/data.mjs", "@/lib/config"), []);
});

test("the exports of a package are read as Node reads them (R3)", () => {
  /** The imports of `@specialist-agent/sync` that a site file may not make, when its `exports` are these. */
  const refused = (exports, ...subs) =>
    violations({
      packages: { ...PACKAGES, "packages/sync": { name: "@specialist-agent/sync", exports } },
      files: [{ path: "apps/web/src/lib/a.ts", text: subs.map((sub) => `import x from "@specialist-agent/sync${sub}";`).join("\n") }],
    }).map((v) => v.spec.slice("@specialist-agent/sync".length));
  // One file for the whole package, as a text or as conditions: only the package itself.
  assert.deepEqual(refused("./src/index.ts", "", "/drive"), ["/drive"]);
  assert.deepEqual(refused({ types: "./index.d.ts", import: "./index.mjs" }, "", "/drive"), ["/drive"]);
  assert.deepEqual(refused({ ".": { import: "./index.mjs" }, "./drive": "./src/drive.ts" }, "", "/drive", "/web"), ["/web"]);
  // A `*` takes one character or more, and what comes after it must match too.
  assert.deepEqual(refused({ "./*.css": "./styles/*.css" }, "/a.css", "/themes/dark.css", "/a.js", "/.css"), ["/a.js", "/.css"]);
  // A path set to null is closed, and the longer pattern wins over the shorter.
  assert.deepEqual(refused({ "./*": "./src/*.ts", "./internal/*": null, "./closed": null }, "/drive", "/internal/a", "/closed"), ["/internal/a", "/closed"]);
});

test("in the manager, interface and agent do not import each other and shared imports neither (R4)", () => {
  assert.deepEqual(broken("apps/manager/src/interface/src/App.tsx", "../../agent/server"), ["R4 -> ../../agent/server"]);
  assert.deepEqual(broken("apps/manager/src/agent/server.ts", "../interface/src/api"), ["R4 -> ../interface/src/api"]);
  assert.deepEqual(broken("apps/manager/src/shared/api.ts", "../agent/server", "../interface/src/api"), ["R4 -> ../agent/server", "R4 -> ../interface/src/api"]);
  // Through the manager's alias, and through the manager's own package name.
  assert.deepEqual(broken("apps/manager/src/agent/server.ts", "@repo/apps/manager/src/interface/src/api"), ["R4 -> @repo/apps/manager/src/interface/src/api"]);
  assert.deepEqual(broken("apps/manager/src/interface/src/App.tsx", "@specialist-agent/manager/agent/server", "@specialist-agent/manager/shared/api"), [
    "R4 -> @specialist-agent/manager/agent/server",
  ]);
  assert.deepEqual(broken("apps/manager/src/interface/src/App.tsx", "../../shared/api", "./pages/Home"), []);
  assert.deepEqual(broken("apps/manager/src/agent/server.ts", "../shared/api", "./state"), []);
  // The rule is about `src`: a test may set up both sides.
  assert.deepEqual(broken("apps/manager/tests/a.test.ts", "../src/agent/server", "../src/interface/src/api"), []);
});

test("in the site, components and lib import no feature and nothing imports app (R5)", () => {
  assert.deepEqual(broken("apps/web/src/lib/config.ts", "@/features/community/hub", "../features/community/submit"), [
    "R5 -> @/features/community/hub",
    "R5 -> ../features/community/submit",
  ]);
  assert.deepEqual(broken("apps/web/src/components/Button.tsx", "@/features/setup/useSetup"), ["R5 -> @/features/setup/useSetup"]);
  assert.deepEqual(broken("apps/web/src/features/legal/LegalRoot.tsx", "@/app/globals.css"), ["R5 -> @/app/globals.css"]);
  assert.deepEqual(broken("apps/web/src/lib/config.ts", "../app/layout"), ["R5 -> ../app/layout"]);
  assert.deepEqual(broken("apps/web/src/components/Button.tsx", "@/app/globals.css"), ["R5 -> @/app/globals.css"]);
  // Through the site's own package name, and from a file that is in no layer.
  assert.deepEqual(broken("apps/web/src/lib/config.ts", "@specialist-agent/web/src/features/community/hub"), ["R5 -> @specialist-agent/web/src/features/community/hub"]);
  assert.deepEqual(broken("apps/web/src/instrumentation.ts", "@/app/layout", "./app", "@/features/packs/Packs", "@/lib/config"), ["R5 -> @/app/layout", "R5 -> ./app"]);
  // Downwards and sideways.
  assert.deepEqual(broken("apps/web/src/app/packs/page.tsx", "@/features/packs/Packs", "@/components/Button", "@/lib/config", "../layout"), []);
  assert.deepEqual(broken("apps/web/src/features/packs/Packs.tsx", "../explore/filters", "@/features/setup/useSetup", "@/components/Button", "@/lib/config"), []);
  assert.deepEqual(broken("apps/web/src/components/Button.tsx", "@/lib/config", "./Icon"), []);
  assert.deepEqual(broken("apps/web/src/lib/config.ts", "@/components/Button"), []);
  // The rule is about `src`: a test renders a page and a feature together.
  assert.deepEqual(broken("apps/web/test/a.test.tsx", "@/app/packs/page", "@/features/packs/Packs"), []);
});

test("the core files that also run in the browser import nothing of Node (R6)", () => {
  assert.deepEqual(broken("packages/core/src/catalog.ts", "node:fs", "fs", "fs/promises", "./node/hardware"), [
    "R6 -> node:fs",
    "R6 -> fs",
    "R6 -> fs/promises",
    "R6 -> ./node/hardware",
  ]);
  assert.deepEqual(broken("packages/core/src/backup/copies.ts", "node:path", "../node/drive-backup"), ["R6 -> node:path", "R6 -> ../node/drive-backup"]);
  assert.deepEqual(broken("packages/core/src/catalog.ts", "@specialist-agent/core/node/hardware", "@specialist-agent/core/codes"), ["R6 -> @specialist-agent/core/node/hardware"]);
  // `buffer/` is the package from npm, not the built-in.
  assert.deepEqual(broken("packages/core/src/catalog.ts", "./codes", "./backup/copies", "specialist-context", "buffer/"), []);
  // The Node side of the core and its tests are free to.
  assert.deepEqual(broken("packages/core/src/node/hardware.ts", "node:os", "../hardware"), []);
  assert.deepEqual(broken("packages/core/test/core.test.ts", "node:fs", "../src/node/hardware"), []);
});

test("an import named twice in a file is one violation, and the list tells new from gone (R7)", () => {
  const found = violations(
    repo({
      "apps/web/src/lib/a.ts": 'import x from "@/features/packs/Packs";\nvi.mock("@/features/packs/Packs");',
      "packages/cli/test/a.test.ts": 'import { home } from "../../core/test/fake-home.ts";',
    }),
  );
  assert.deepEqual(found.map(key), ["R5 apps/web/src/lib/a.ts -> @/features/packs/Packs", "R3 packages/cli/test/a.test.ts -> ../../core/test/fake-home.ts"]);

  const { fresh, gone } = compare(found, ["R3 packages/cli/test/a.test.ts -> ../../core/test/fake-home.ts", "R4 apps/manager/src/agent/old.ts -> ../interface/src/api"]);
  assert.deepEqual(fresh.map(key), ["R5 apps/web/src/lib/a.ts -> @/features/packs/Packs"]);
  assert.deepEqual(gone, ["R4 apps/manager/src/agent/old.ts -> ../interface/src/api"]);
  assert.deepEqual(compare(found, found.map(key)), { fresh: [], gone: [] });
});

test("a failure names the rule, the file and the import, and says how to fix it (R8)", () => {
  const all = violations(
    repo({
      "packages/core/src/catalog.ts": 'import a from "@specialist-agent/sync/drive";\nimport b from "node:fs";',
      "apps/web/src/lib/a.ts": 'import a from "@specialist-agent/manager/agent";\nimport b from "@specialist-agent/sync/src/drive";\nimport c from "@/features/packs/Packs";',
      "packages/cli/test/a.test.ts": 'import a from "../../core/test/fake-home.ts";\nimport b from "@specialist-agent/manager";',
      "apps/manager/src/agent/server.ts": 'import a from "../interface/src/api";',
    }),
  );
  assert.deepEqual(all.map(explain), [
    'R1 packages/core/src/catalog.ts imports "@specialist-agent/sync/drive". `packages/core` is a base module: it imports no other module of the repository. Move the code it needs into `packages/core`, or have the caller pass the value in.',
    'R6 packages/core/src/catalog.ts imports "node:fs". This file also runs in the browser: no Node built-in and no file of `src/node`. Node code goes in `packages/core/src/node`.',
    'R2 apps/web/src/lib/a.ts imports "@specialist-agent/manager/agent". `apps/web` does not import `apps/manager`. What both need goes in `packages/core`.',
    'R3 apps/web/src/lib/a.ts imports "@specialist-agent/sync/src/drive". `@specialist-agent/sync` does not export `./src/drive`. Import a path that `packages/sync/package.json` declares in `exports`, or add this one there when it is meant to be public.',
    'R5 apps/web/src/lib/a.ts imports "@/features/packs/Packs". In the site the layers point one way: `app`, then `features`, then `components` and `lib`. Move the code down to the layer of the file that needs it, or pass it in from above.',
    'R3 packages/cli/test/a.test.ts imports "../../core/test/fake-home.ts". Another module is imported by its package name, `@specialist-agent/core`, through a path its `exports` declare. A file that is not exported is private to `packages/core`.',
    'R3 packages/cli/test/a.test.ts imports "@specialist-agent/manager". `@specialist-agent/manager` does not export `.`. Import a path that `apps/manager/package.json` declares in `exports`, or add this one there when it is meant to be public.',
    'R4 apps/manager/src/agent/server.ts imports "../interface/src/api". In the manager, `interface` and `agent` do not import each other and `shared` imports neither. Code that both sides need goes in `apps/manager/src/shared`.',
  ]);
});

test("the bare errors are counted in the src folders only (R9)", () => {
  const { files } = repo({
    "packages/cli/src/a.ts": 'throw new Error("a");\nif (x) throw new Error(`b`);',
    "packages/cli/src/commands/b.ts": 'throw new Error("d");',
    "packages/core/src/node/b.ts": 'throw new Error("c");\nthrow new TypeError("typed");\nthrow new CatalogError("coded");',
    "apps/manager/src/agent/c.ts": "const error = new Error (text);",
    "packages/cli/test/a.test.ts": 'throw new Error("in a test");',
    "apps/web/scripts/prepare.mjs": 'throw new Error("in a build script");',
  });
  assert.deepEqual(bareErrors(files), { total: 5, byModule: { "packages/cli": 3, "packages/core": 1, "apps/manager": 1 } });
});

test("the modules are read from the disk: code files only, no installed, built or static folder", (t) => {
  const root = mkdtempSync(join(tmpdir(), "boundaries-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const write = (path, text) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  for (const [folder, pkg] of Object.entries(PACKAGES)) write(`${folder}/package.json`, JSON.stringify(pkg));
  write("packages/core/src/catalog.ts", "export const a = 1;");
  write("packages/core/src/node/hardware.ts", "export const b = 2;");
  write("apps/web/src/app/page.tsx", "export default 1;");
  write("apps/web/scripts/prepare.mjs", "export {};");
  write("apps/web/src/app/globals.css", "body {}");
  write("apps/web/README.md", "# site");
  // Skipped directly in a module: built and static folders, and names that start with a dot. Installed files, anywhere.
  write("apps/web/node_modules/react/index.js", "module.exports = {};");
  write("apps/web/src/features/packs/node_modules/x/index.js", "module.exports = {};");
  write("apps/web/.next/server/page.js", "module.exports = {};");
  write("apps/web/out/_next/chunk.js", "0;");
  write("apps/web/public/vendor/lib.js", "0;");
  write("apps/web/coverage/report.js", "0;");
  write("packages/cli/dist/index.js", "0;");
  write("apps/manager/dist-demo/a.js", "0;");
  write("apps/manager/dist-previa/a.js", "0;");
  write("scripts/data.mjs", "export {};");
  // Deeper down the same names are code like any other.
  write("apps/web/src/app/.well-known/security.txt/route.ts", "export {};");
  write("apps/web/src/features/out/Out.tsx", "export {};");
  write("apps/manager/src/agent/dist/pack.ts", "export {};");

  const read = readModules(root);
  assert.deepEqual(read.packages, PACKAGES);
  assert.deepEqual(read.files.map((f) => f.path).sort(), [
    "apps/manager/src/agent/dist/pack.ts",
    "apps/web/scripts/prepare.mjs",
    "apps/web/src/app/.well-known/security.txt/route.ts",
    "apps/web/src/app/page.tsx",
    "apps/web/src/features/out/Out.tsx",
    "packages/core/src/catalog.ts",
    "packages/core/src/node/hardware.ts",
  ]);
  assert.equal(read.files.find((f) => f.path === "packages/core/src/catalog.ts").text, "export const a = 1;");
});

const real = readModules(ROOT);

test("this repository: no import breaks a rule, apart from the listed ones (R1 to R6)", () => {
  const { fresh } = compare(violations(real), KNOWN);
  assert.equal(fresh.length, 0, `\n${fresh.map(explain).join("\n")}\n`);
});

test("this repository: every listed exception is still in the code, in order and once (R7)", () => {
  const { gone } = compare(violations(real), KNOWN);
  assert.equal(gone.length, 0, `\nFixed, so delete from KNOWN in tests/test-boundaries.mjs:\n${gone.join("\n")}\n`);
  assert.deepEqual(KNOWN, [...new Set(KNOWN)].sort(), "KNOWN is sorted and has no line twice");
});

test("this repository: the bare errors stay at the ceiling, which only goes down (R9)", () => {
  const { total, byModule } = bareErrors(real.files);
  const where = JSON.stringify(byModule);
  assert.ok(
    total <= ERROR_CEILING,
    `\`new Error(\` appears ${total} times in the src folders and the ceiling is ${ERROR_CEILING} (${where}). An error that leaves a module is a class of that module with a \`code\`.`,
  );
  assert.equal(total, ERROR_CEILING, `\`new Error(\` appears ${total} times in the src folders: lower ERROR_CEILING in tests/test-boundaries.mjs to ${total}.`);
});
