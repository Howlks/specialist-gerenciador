// Every class a component reads from a CSS module must exist in that module.
// A renamed class in the CSS with the old name left in the code gives `undefined`
// at run time, with no type error and no test failure: the element just loses its style.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SOURCES = ["apps/web/src", "apps/manager/src/interface/src"];

function codeFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) codeFiles(path, out);
    else if (/\.(tsx?|jsx?)$/.test(name)) out.push(path);
  }
  return out;
}

/** The class names a CSS file defines (`:global(...)` and `url(...)` left out). */
export function cssClasses(text) {
  const clean = text
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/:global\([^)]*\)/g, "")
    .replace(/url\([^)]*\)/g, "");
  return new Set([...clean.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1]));
}

/** The members read from `name` in the code: `name.x` and `name['x']`, not inside a string like `t('s.x')`. */
export function usedMembers(src, name) {
  const used = new Set();
  for (const m of src.matchAll(new RegExp(`(?<![\\w.'"\`-])${name}\\.([_a-zA-Z]\\w*)`, "g"))) used.add(m[1]);
  for (const m of src.matchAll(new RegExp(`(?<![\\w.'"\`-])${name}\\[['"]([\\w-]+)['"]\\]`, "g"))) used.add(m[1]);
  return used;
}

const IMPORT_CSS = /import\s+(\w+)\s+from\s+['"](\.[^'"]+\.module\.css)['"]/g;

function resolveModule(from, spec) {
  const base = resolve(dirname(from), spec);
  for (const ext of [".tsx", ".ts", "/index.tsx", "/index.ts"]) if (existsSync(base + ext)) return base + ext;
  return null;
}

/** Problems as "file: name.class not in module.css". */
export function missingClasses(files) {
  const read = (f) => readFileSync(f, "utf8");
  // `export const quickClasses = s`: the alias carries the CSS module to the files that import it.
  const reexports = new Map();
  for (const f of files) {
    const src = read(f);
    for (const m of src.matchAll(IMPORT_CSS)) {
      const css = resolve(dirname(f), m[2]);
      for (const e of src.matchAll(new RegExp(`export\\s+const\\s+(\\w+)\\s*=\\s*${m[1]}\\s*;?\\r?$`, "gm"))) {
        if (!reexports.has(f)) reexports.set(f, new Map());
        reexports.get(f).set(e[1], css);
      }
    }
  }
  const problems = [];
  for (const f of files) {
    const src = read(f);
    const bindings = [...src.matchAll(IMPORT_CSS)].map((m) => [m[1], resolve(dirname(f), m[2])]);
    for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"](\.[^'"]+)['"]/g)) {
      const target = resolveModule(f, m[2]);
      const names = target && reexports.get(target);
      if (!names) continue;
      for (const part of m[1].split(",")) {
        const [orig, alias] = part.trim().split(/\s+as\s+/);
        if (names.has(orig)) bindings.push([alias || orig, names.get(orig)]);
      }
    }
    for (const [name, css] of bindings) {
      const rel = f.slice(ROOT.length + 1).replaceAll("\\", "/");
      if (!existsSync(css)) {
        problems.push(`${rel}: ${css} does not exist`);
        continue;
      }
      const have = cssClasses(read(css));
      for (const u of usedMembers(src, name)) if (!have.has(u)) problems.push(`${rel}: ${name}.${u} not in ${css.split(/[\\/]/).pop()}`);
    }
  }
  return problems;
}

test("cssClasses reads class names and skips :global and url()", () => {
  const set = cssClasses(".a{color:red} .b:hover .c-d{} :global(.e) .f{} .g{background:url(x.png)} /* .h */");
  assert.deepEqual([...set].sort(), ["a", "b", "c-d", "f", "g"]);
});

test("usedMembers skips the same text inside a string", () => {
  const src = "const a = s.row; const b = t('s.update'); const c = s['grid-x']; const d = xs.other";
  assert.deepEqual([...usedMembers(src, "s")].sort(), ["grid-x", "row"]);
});

test("every class read from a CSS module exists in it", () => {
  const files = SOURCES.flatMap((d) => codeFiles(join(ROOT, d)));
  assert.ok(files.length > 100, "found the site and manager sources");
  assert.deepEqual(missingClasses(files), []);
});
