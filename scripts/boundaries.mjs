// The limits between the six modules, read from what each code file imports
// (docs/specs/operations/method-gates.md R1 to R9). tests/test-boundaries.mjs runs this on the repository and holds the
// list of known exceptions and the ceiling of bare errors.
import { readdirSync, readFileSync } from "node:fs";
import { builtinModules } from "node:module";
import { join, posix } from "node:path";
import { MODULES as BY_NAME } from "./check.mjs";

/** The folders of the six modules. */
export const MODULES = Object.values(BY_NAME).filter(Boolean);
/** R1: the modules that import no other. */
const BASE = new Set(["packages/core", "packages/sync", "packages/brand"]);
/** R2: who does not import whom. */
const APART = { "apps/web": ["apps/manager", "packages/cli"], "apps/manager": ["apps/web", "packages/cli"] };
/** The aliases that stand for a folder: `@/` in the site, `@repo/` (the repository) in the manager. */
const ALIASES = { "apps/web": ["@/", "apps/web/src/"], "apps/manager": ["@repo/", ""] };
/** R4: the three sides of the manager. */
const SIDES = /^apps\/manager\/src\/(interface|agent|shared)\//;
/** R5: the layers of the site. */
const LAYERS = /^apps\/web\/src\/(app|features|components|lib)\//;
/** R6: the core files that also run in the browser. */
const CORE_SHARED = /^packages\/core\/src\/(?:backup\/)?[^/]+$/;
const CORE_NODE = "packages/core/src/node/";
const BUILT_IN = new Set(builtinModules);
/** Folders with installed or built files. A folder whose name starts with a dot is skipped too. */
const SKIPPED = new Set(["node_modules", "dist", "dist-demo", "dist-previa", "out", "coverage"]);
const CODE = /\.(?:[cm]?[jt]s|[jt]sx)$/;

const IMPORTS = [
  /\bimport\s+(?:type\s+)?(?:[\w$*\s{},]+?\s*from\s*)?["']([^"'\n]+)["']/g,
  /\bexport\s+(?:type\s+)?(?:\*(?:\s+as\s+[\w$]+)?|\{[^}]*\})\s*from\s*["']([^"'\n]+)["']/g,
  /\b(?:import|require)\s*\(\s*["']([^"'\n]+)["']/g,
  /\bvi\.(?:mock|doMock|unmock|importActual|importMock)\s*(?:<[^>]*>)?\(\s*["']([^"'\n]+)["']/g,
];

/** What a file imports, in the order it is written: `import`, `export ... from`, `import()`, `require()` and `vi.mock()`. */
export function specifiers(text) {
  const found = [];
  for (const pattern of IMPORTS) for (const m of text.matchAll(pattern)) found.push([m.index, m[1]]);
  return found.sort((a, b) => a[0] - b[0]).map(([, spec]) => spec);
}

const moduleOf = (path) => MODULES.find((folder) => path === folder || path.startsWith(`${folder}/`));

/** The repository path an import lands on, or null when it names a package. */
function landing(file, module, spec) {
  if (/^\.\.?(?:\/|$)/.test(spec)) return posix.join(posix.dirname(file), spec);
  const [prefix, folder] = ALIASES[module] ?? [];
  return prefix && spec.startsWith(prefix) ? posix.normalize(folder + spec.slice(prefix.length)) : null;
}

/** Whether the `exports` of a package declare a subpath (`""` is the package itself). A `*` takes one character or more. */
function declared(exports, sub) {
  if (exports === undefined) return false;
  const paths = exports !== null && typeof exports === "object" ? Object.keys(exports).filter((k) => k.startsWith(".")) : [];
  const wanted = sub ? `./${sub}` : ".";
  return (paths.length ? paths : ["."]).some((path) => {
    const star = path.indexOf("*");
    if (star < 0) return path === wanted;
    return wanted.length >= path.length && wanted.startsWith(path.slice(0, star)) && wanted.endsWith(path.slice(star + 1));
  });
}

/** The rule one import breaks and how to fix it, or null. */
function judge(packages, file, module, spec) {
  const path = landing(file, module, spec);
  const named = path === null ? Object.keys(packages).find((folder) => spec === packages[folder].name || spec.startsWith(`${packages[folder].name}/`)) : undefined;
  const target = path === null ? named : moduleOf(path);

  if (target && target !== module) {
    const name = packages[target]?.name ?? target;
    if (BASE.has(module)) {
      return ["R1", `\`${module}\` is a base module: it imports no other module of the repository. Move the code it needs into \`${module}\`, or have the caller pass the value in.`];
    }
    if (APART[module]?.includes(target)) return ["R2", `\`${module}\` does not import \`${target}\`. What both need goes in \`packages/core\`.`];
    if (path !== null) {
      return ["R3", `Another module is imported by its package name, \`${name}\`, through a path its \`exports\` declare. A file that is not exported is private to \`${target}\`.`];
    }
    const sub = spec.slice(name.length + 1);
    if (declared(packages[target].exports, sub)) return null;
    return ["R3", `\`${name}\` does not export \`${sub ? `./${sub}` : "."}\`. Import a path that \`${target}/package.json\` declares in \`exports\`, or add this one there when it is meant to be public.`];
  }

  const shared = CORE_SHARED.test(file);
  const ofNode = path === null ? spec.startsWith("node:") || BUILT_IN.has(spec) || BUILT_IN.has(spec.split("/")[0]) : `${path}/`.startsWith(CORE_NODE);
  if (shared && ofNode) return ["R6", "This file also runs in the browser: no Node built-in and no file of `src/node`. Node code goes in `packages/core/src/node`."];
  if (path === null) return null;

  const side = SIDES.exec(file)?.[1];
  const otherSide = SIDES.exec(`${path}/`)?.[1];
  if (side && otherSide && otherSide !== side && otherSide !== "shared") {
    return ["R4", "In the manager, `interface` and `agent` do not import each other and `shared` imports neither. Code that both sides need goes in `apps/manager/src/shared`."];
  }
  const layer = LAYERS.exec(file)?.[1];
  const otherLayer = LAYERS.exec(`${path}/`)?.[1];
  if (layer && otherLayer && otherLayer !== layer && (otherLayer === "app" || (otherLayer === "features" && layer !== "app"))) {
    return ["R5", "In the site the layers point one way: `app`, then `features`, then `components` and `lib`. Move the code down to the layer of the file that needs it, or pass it in from above."];
  }
  return null;
}

/** A violation as the list of known exceptions writes it. */
export const key = (v) => `${v.rule} ${v.file} -> ${v.spec}`;
/** One line that says what is wrong and what to do. */
export const explain = (v) => `${v.rule} ${v.file} imports "${v.spec}". ${v.fix}`;

/**
 * Every import that breaks a rule, in the order of the files: `{ rule, file, spec, fix }`.
 * `files` are `{ path, text }` with repository paths; `packages` gives, by module folder, its `name` and `exports`.
 * An import named twice in a file counts once.
 */
export function violations({ files, packages }) {
  const found = new Map();
  for (const { path: file, text } of files) {
    const module = moduleOf(file);
    if (!module) continue;
    for (const spec of specifiers(text)) {
      const broken = judge(packages, file, module, spec);
      if (!broken) continue;
      const violation = { rule: broken[0], file, spec, fix: broken[1] };
      if (!found.has(key(violation))) found.set(key(violation), violation);
    }
  }
  return [...found.values()];
}

/** Against the list of known exceptions: the violations that are new, and the listed lines that are gone from the code. */
export function compare(found, known) {
  const listed = new Set(known);
  const present = new Set(found.map(key));
  return { fresh: found.filter((v) => !listed.has(key(v))), gone: known.filter((line) => !present.has(line)) };
}

/** How many times `new Error(` is written in the `src` folder of each module (R9). */
export function bareErrors(files) {
  const byModule = {};
  let total = 0;
  for (const { path, text } of files) {
    const module = moduleOf(path);
    if (!module || !path.startsWith(`${module}/src/`)) continue;
    const count = text.match(/\bnew Error\s*\(/g)?.length ?? 0;
    if (!count) continue;
    byModule[module] = (byModule[module] ?? 0) + count;
    total += count;
  }
  return { total, byModule };
}

function walk(dir, path, out) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || SKIPPED.has(entry.name)) continue;
    const next = `${path}/${entry.name}`;
    if (entry.isDirectory()) walk(join(dir, entry.name), next, out);
    else if (entry.isFile() && CODE.test(entry.name)) out.push({ path: next, text: readFileSync(join(dir, entry.name), "utf8") });
  }
}

/** The code files of the six modules under `root` and, by module folder, the `name` and the `exports` of its package. */
export function readModules(root) {
  const packages = {};
  const files = [];
  for (const folder of MODULES) {
    const { name, exports } = JSON.parse(readFileSync(join(root, folder, "package.json"), "utf8"));
    packages[folder] = exports === undefined ? { name } : { name, exports };
    walk(join(root, folder), folder, files);
  }
  return { packages, files };
}
