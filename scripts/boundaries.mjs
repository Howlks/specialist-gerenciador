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
/** R5: the site's code, one layer in each folder. */
const SITE = "apps/web/src/";
/** R6: the core files that also run in the browser. */
const CORE_SHARED = /^packages\/core\/src\/(?:backup\/)?[^/]+$/;
const CORE_NODE = "packages/core/src/node/";
const BUILT_IN = new Set(builtinModules);
/** Directly in a module: the folders with built or static files. A name that starts with a dot is skipped there too. */
const SKIPPED = new Set(["dist", "dist-demo", "dist-previa", "out", "coverage", "public"]);
const CODE = /\.(?:[cm]?[jt]s|[jt]sx)$/;

/** Blank space and comments, where the language lets them sit between two words. */
const GAP = String.raw`(?:\s|/\*[\s\S]*?\*/|//[^\n]*)*`;
const NAMES = String.raw`(?:[\w$*\s{},]|/\*[\s\S]*?\*/|//[^\n]*)+?`;
const QUOTED = "(?<quote>[\"'`])(?<spec>(?:(?!\\k<quote>)[^\\n])+)\\k<quote>";
const IMPORTS = [
  String.raw`\bimport(?![\w$])(?:${NAMES}\bfrom)?${GAP}${QUOTED}`,
  String.raw`\bexport(?![\w$])${GAP}(?:type${GAP})?(?:\*(?:${GAP}as${GAP}[\w$]+)?|\{[^}]*\})${GAP}from${GAP}${QUOTED}`,
  String.raw`\b(?:import|require(?:\.resolve)?|import\.meta\.glob)${GAP}\(${GAP}${QUOTED}`,
  String.raw`\bvi\.(?:mock|doMock|unmock|doUnmock|importActual|importMock)${GAP}(?:<[^>]*>)?${GAP}\(${GAP}${QUOTED}`,
].map((source) => new RegExp(source, "g"));

/**
 * What a file imports, in the order it is written: `import`, `export ... from`, `import()`, `require()`,
 * `import.meta.glob()` and `vi.mock()`. A path built at run time (a template with `${}`) is not one.
 */
export function specifiers(text) {
  const found = [];
  for (const pattern of IMPORTS) {
    for (const m of text.matchAll(pattern)) if (m.groups.quote !== "`" || !m.groups.spec.includes("${")) found.push([m.index, m.groups.spec]);
  }
  return found.sort((a, b) => a[0] - b[0]).map(([, spec]) => spec);
}

const moduleOf = (path) => MODULES.find((folder) => path === folder || path.startsWith(`${folder}/`));

/** The repository path an import lands on, or null when it is not a path. */
function landing(packages, file, module, spec) {
  const [prefix, folder] = ALIASES[module] ?? [];
  let path = null;
  if (spec.startsWith(".")) path = posix.join(posix.dirname(file), spec);
  else if (prefix && spec.startsWith(prefix)) path = posix.normalize(folder + spec.slice(prefix.length));
  if (path === null) return null;
  // The link npm makes for a workspace is one more path into that module.
  const link = /(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)(\/.*)?$/.exec(path);
  const linked = link && Object.keys(packages).find((other) => packages[other].name === link[1]);
  return linked ? linked + (link[2] ?? "") : path;
}

/** The first file a target of `exports` names: a text, or the first of its conditions that gives one. */
function fileOf(target, taken) {
  if (typeof target === "string") return target.replaceAll("*", taken);
  if (target === null || typeof target !== "object") return null;
  for (const value of Object.values(target)) {
    const file = fileOf(value, taken);
    if (file !== null) return file;
  }
  return null;
}

/**
 * The file the `exports` of a package give for a subpath (`""` is the package itself), or null when they declare none.
 * As Node reads them: the exact path first, then the pattern with the longest start; a `*` takes one character or more,
 * and a path set to `null` is closed.
 */
function exported(exports, sub) {
  if (exports === undefined) return null;
  const paths = exports !== null && typeof exports === "object" && Object.keys(exports).some((k) => k.startsWith(".")) ? exports : { ".": exports };
  const wanted = sub ? `./${sub}` : ".";
  if (Object.hasOwn(paths, wanted) && !wanted.includes("*")) return fileOf(paths[wanted], "");
  let best = null;
  for (const path of Object.keys(paths)) {
    const star = path.indexOf("*");
    if (star < 0 || wanted.length < path.length || !wanted.startsWith(path.slice(0, star)) || !wanted.endsWith(path.slice(star + 1))) continue;
    if (!best || star > best.star || (star === best.star && path.length > best.path.length)) best = { path, star };
  }
  return best && fileOf(paths[best.path], wanted.slice(best.star, wanted.length - (best.path.length - best.star - 1)));
}

/** The rule one import breaks and how to fix it, or null. */
function judge(packages, file, module, spec) {
  // A bundler's query (`?raw`, `?url`) is not part of the path.
  const clean = spec.replace(/(?!^)[?#].*$/, "");
  const named = Object.keys(packages).find((folder) => clean === packages[folder].name || clean.startsWith(`${packages[folder].name}/`));
  const sub = named ? clean.slice(packages[named].name.length + 1) : "";
  // A module's own name is a path into itself, through its `exports`.
  const path = named === module ? posix.join(module, exported(packages[module].exports, sub) ?? sub) : named ? null : landing(packages, file, module, clean);
  const target = named ?? (path === null ? undefined : moduleOf(path));

  if (target && target !== module) {
    const name = packages[target]?.name ?? target;
    if (BASE.has(module)) {
      return ["R1", `\`${module}\` is a base module: it imports no other module of the repository. Move the code it needs into \`${module}\`, or have the caller pass the value in.`];
    }
    if (APART[module]?.includes(target)) return ["R2", `\`${module}\` does not import \`${target}\`. What both need goes in \`packages/core\`.`];
    if (!named) {
      return ["R3", `Another module is imported by its package name, \`${name}\`, through a path its \`exports\` declare. A file that is not exported is private to \`${target}\`.`];
    }
    if (exported(packages[target].exports, sub) !== null) return null;
    return ["R3", `\`${name}\` does not export \`${sub ? `./${sub}` : "."}\`. Import a path that \`${target}/package.json\` declares in \`exports\`, or add this one there when it is meant to be public.`];
  }

  const ofNode = path === null ? clean.startsWith("node:") || BUILT_IN.has(clean) : `${path}/`.startsWith(CORE_NODE);
  if (ofNode && CORE_SHARED.test(file)) return ["R6", "This file also runs in the browser: no Node built-in and no file of `src/node`. Node code goes in `packages/core/src/node`."];
  if (path === null) return null;

  const side = SIDES.exec(file)?.[1];
  const otherSide = SIDES.exec(`${path}/`)?.[1];
  if (side && otherSide && otherSide !== side && otherSide !== "shared") {
    return ["R4", "In the manager, `interface` and `agent` do not import each other and `shared` imports neither. Code that both sides need goes in `apps/manager/src/shared`."];
  }
  if (file.startsWith(SITE) && path.startsWith(SITE)) {
    const layer = file.slice(SITE.length).split("/")[0];
    const otherLayer = path.slice(SITE.length).split("/")[0];
    if ((otherLayer === "app" && layer !== "app") || (otherLayer === "features" && (layer === "components" || layer === "lib"))) {
      return ["R5", "In the site the layers point one way: `app`, then `features`, then `components` and `lib`. Move the code down to the layer of the file that needs it, or pass it in from above."];
    }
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
 * An import named twice in a file counts once. A file outside the modules is not judged.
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

function walk(dir, path, out, top) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || (top && (entry.name.startsWith(".") || SKIPPED.has(entry.name)))) continue;
    const next = `${path}/${entry.name}`;
    if (entry.isDirectory()) walk(join(dir, entry.name), next, out, false);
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
    walk(join(root, folder), folder, files, true);
  }
  return { packages, files };
}
