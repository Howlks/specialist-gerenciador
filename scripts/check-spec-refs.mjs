#!/usr/bin/env node
// Checks the `path:line` references in docs/**/*.md against the tracked code.
//
// A reference is an inline code span `path:N`, `path:N-M` or a comma list `path:N,M-K`.
// A continuation span `:N` reuses the last file path written earlier on the same line, with
// or without a line number; a span without a line number is a base only when it has a "/".
// Fenced code blocks are skipped. When the span is followed by " — " and backticked names
// (`naJanela`, `Store.load`, `principal()`, `sem-login`, `cmd /c npx`), those are the cited names.
// A single reference must contain every name after it. In a list of references
// ("`:3` e `:9` — `x` e `y`"), each reference gets the name in the same position; a single name
// after a list ("`:3`, `:9` — `x`") must be on one of its lines; with any other count, no name
// is checked.
//
// Containers: a name followed by "em `Y`", "in `Y`", "ao lado de `Y`" or "next to `Y`" (after an
// optional "(novo)" or "(new)" mark) may be cited at its container `Y`; a dotted name
// (`Perfil.ferramentas`) may be cited at its first segment (`Perfil`). Planned code: in
// docs/specs/planejado/, a name that is nowhere in the cited file does not exist yet, so only
// its line range is checked.
//
// Rules:
//   1. the path resolves to exactly one tracked file: the full path, a unique path suffix,
//      or a unique file name;
//   2. every N and M is within the file length (and N <= M);
//   3. every cited name is on a cited line: the last dotted segment of an identifier (or the
//      whole name, when it is a file name like `AGENTS.md`), the whole text of any other
//      single word (`sem-login`, `--todos`), or the first or last word of a name with spaces.
//      A last name followed by its own reference ("`x` e `y` (`:9`)") is checked on that one.
// A problem suggests a new line number when the only cited name is an identifier with exactly
// one declaration in the file (function, variable, class, type, method or export) and is not
// written as a call (`x()`) of a function the file also calls elsewhere, since such a reference
// may cite the call; otherwise it lists the lines where the names are declared, are called, are
// keys or are mentioned, for a person.
//
// Usage:
//   node scripts/check-spec-refs.mjs          lists the problems; exits with 1 when there are any
//   node scripts/check-spec-refs.mjs --fix    applies the unique suggestions, then lists what is left
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

const CODE_SPAN = /`([^`\n]+)`/g;
const REF = /^([^\s`:]*[\w)\]])?:(\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*)$/;
const NAMES = "(`[^`\\n]+`(?:(?:\\s*,\\s*|\\s+(?:e|and)\\s+)`[^`\\n]+`)*)";
const NAME_LIST = new RegExp(`^\\s*—\\s*${NAMES}`);
const NEW_MARK = /^\s*\(?(?:nov[oa]s?|new)\b\)?\s*,?/;
const OWN_REF = /^\s*\(`:\d[\d,-]*`\)/;
const PLANNED_SPECS = "docs/specs/planejado/";
const CONTAINER = new RegExp(`^\\s*(?:em|in|ao lado de|next to)\\s+${NAMES}`);
const SYMBOL = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*(?:\(\))?$/;
const FENCE = /^\s*(```|~~~)/;

/** True when the text before `:N` looks like a file path and not like a host or a number. */
function looksLikePath(path) {
  if (/^[\d.]+$/.test(path)) return false;
  return path.includes("/") || /(^|\/)\.?[\w-]*\.[A-Za-z][\w]*$/.test(path) || /^\.[\w-]+$/.test(path);
}

const backticked = (list) => [...list.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]);

/**
 * Every reference in one Markdown text, in order. Each one:
 * { line, column, raw, path, ranges, start, end, symbols, containers, continuation }.
 * `ranges` lists every { start, end } of the span (`:6,25` has two); `start` and `end` are the
 * first one. `path` is the written path; for a continuation, it is the last path written earlier
 * on the line, with or without a line number (`a/b.ts` — `x`; `:12` — `y`), or null.
 * `symbols` are the names this reference must contain; `containers` are names whose lines also
 * count. A single name after a list of references is
 * kept on the last one as `sharedSymbol`, with the list in `group`.
 * `isFile(span)` says whether a code span without a line number names a file and so becomes
 * the base of later continuations (by default, any span with a "/" and a file extension).
 */
export function parseRefs(text, isFile = (span) => span.includes("/") && looksLikePath(span)) {
  const refs = [];
  let inFence = false;
  text.split(/\r?\n/).forEach((content, index) => {
    if (FENCE.test(content)) {
      inFence = !inFence;
      return;
    }
    if (inFence) return;
    let lastPath = null;
    const onLine = [];
    for (const match of content.matchAll(CODE_SPAN)) {
      const ref = match[1].match(REF);
      if (!ref) {
        if (!/[\s`:]/.test(match[1]) && isFile(match[1])) lastPath = match[1];
        continue;
      }
      const written = ref[1];
      if (written !== undefined && !looksLikePath(written)) continue;
      if (written !== undefined) lastPath = written;
      const ranges = ref[2].split(",").map((part) => {
        const [start, end] = part.split("-").map(Number);
        return { start, end: end ?? null };
      });
      onLine.push({
        line: index + 1,
        column: match.index,
        raw: match[0],
        path: written ?? lastPath,
        ranges,
        start: ranges[0].start,
        end: ranges[0].end,
        symbols: [],
        containers: [],
        continuation: written === undefined,
      });
    }
    const ownLine = new Map(); // a reference in parentheses -> the name just before it
    for (const group of groupRefs(content, onLine)) {
      const last = group[group.length - 1];
      const { names, containers, lastHasRef } = namesAfter(content.slice(last.column + last.raw.length));
      for (const r of group) r.containers = containers;
      // "`a.ts:3` — `x` e `y` (`:9`)": `y` belongs to `:9`, the next reference on the line.
      if (lastHasRef && names.length > 1) ownLine.set(onLine[onLine.indexOf(last) + 1], names.pop());
      // `a.ts:3` — `x`, `y`: every name. `:3` e `:9` — `x` e `y`: one name per reference, in order.
      // `:3`, `:9` e `:12` — `x`: one name for the whole list, kept on the last reference.
      if (group.length === 1) group[0].symbols = names;
      else if (names.length === group.length) group.forEach((r, i) => (r.symbols = [names[i]]));
      else if (names.length === 1) {
        last.sharedSymbol = names[0];
        last.group = group.map(({ path, ranges }) => ({ path, ranges }));
      }
    }
    for (const [ref, name] of ownLine) if (ref && !ref.symbols.length) ref.symbols = [name];
    refs.push(...onLine);
  });
  return refs;
}

/** Splits the references of a line into lists written as "`:3` e `:9`", "`:3`, `:9`" or "`:3` and `:9`". */
function groupRefs(content, refs) {
  const groups = [];
  refs.forEach((ref, i) => {
    const previous = refs[i - 1];
    const between = previous ? content.slice(previous.column + previous.raw.length, ref.column) : null;
    if (between !== null && /^\s*(,|e|and)?\s*$/.test(between)) groups[groups.length - 1].push(ref);
    else groups.push([ref]);
  });
  return groups;
}

/**
 * The backticked names after " — " ("— `x`", "— `x` e `y`", "— `x`, `y` and `z`"), the
 * containers named next ("em `Y`", "(novo), ao lado de `Y`", "next to `Y`"), and whether the
 * last name is followed by its own reference in parentheses ("`y` (`:9`)").
 */
function namesAfter(rest) {
  const list = rest.match(NAME_LIST);
  if (!list) return { names: [], containers: [], lastHasRef: false };
  const names = backticked(list[1]);
  // "— `executar` e `:278` — `economia`": the list ends at the next reference.
  const nextRef = names.findIndex((n) => REF.test(n));
  if (nextRef >= 0) return { names: names.slice(0, nextRef), containers: [], lastHasRef: false };
  const after = rest.slice(list[0].length);
  const lastHasRef = OWN_REF.test(after);
  const inside = after.replace(NEW_MARK, "").match(CONTAINER);
  return { names, containers: inside ? backticked(inside[1]) : [], lastHasRef };
}

/**
 * Resolves a written path against the tracked files. A leading "./", ".../" or "…/" is dropped.
 * Returns { file } when exactly one file matches; otherwise { ambiguous } (several files end
 * with the path) or { missing, sameName } (no file ends with it; files with the same name).
 */
export function createResolver(files) {
  const byName = new Map();
  for (const file of files) {
    const name = file.split("/").pop();
    byName.set(name, [...(byName.get(name) ?? []), file]);
  }
  const exact = new Set(files);
  return (written) => {
    const path = written.replace(/^(\.\.\.|…|\.)\//, "");
    if (exact.has(path)) return { file: path };
    const sameName = byName.get(path.split("/").pop()) ?? [];
    const matches = path.includes("/") ? sameName.filter((f) => f.endsWith("/" + path)) : sameName;
    if (matches.length === 1) return { file: matches[0] };
    if (matches.length > 1) return { ambiguous: matches };
    return { missing: true, sameName };
  };
}

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wordRegExp = (name) => new RegExp(`(?<![\\w$])${escapeRegExp(name)}(?![\\w$])`);

/**
 * The 1-based lines that declare `name` in a source file: a function, variable, class, type,
 * method or export. With `{ keys: true }`, the lines where `name` is an object, JSON or YAML key.
 */
export function findDeclarations(lines, name, { keys = false } = {}) {
  const n = escapeRegExp(name);
  const patterns = keys
    ? [new RegExp(`^\\s*(?:(?:public|private|protected|static|readonly)\\s+)*["']?${n}["']?\\??\\s*:(?!:)`)]
    : [
        new RegExp(`\\b(function\\*?|const|let|var|class|interface|type|enum|namespace)\\s+${n}(?![\\w$])`),
        new RegExp(`^\\s*(export\\s+)?(default\\s+)?(async\\s+)?function\\*?\\s+${n}(?![\\w$])`, "i"),
        new RegExp(`^\\s*(?:(?:public|private|protected|static|readonly|async|get|set|override)\\s+)*${n}\\s*(<[^>]*>)?\\([^;]*\\)\\s*(:[^=;]*)?\\{\\s*$`),
        new RegExp(`^\\s*${n}\\s*\\(\\)\\s*\\{`),
        new RegExp(`^\\s*export\\s*\\{[^}]*(?<![\\w$])${n}(?![\\w$])`),
      ];
  const found = [];
  lines.forEach((line, i) => {
    if (patterns.some((p) => p.test(line))) found.push(i + 1);
  });
  return found;
}

/** The 1-based lines where `name` is followed by "(": its calls, and its declaration if it has one. */
const callLines = (lines, name) => {
  const call = new RegExp(`(?<![\\w$])${escapeRegExp(name)}\\s*\\(`);
  return lines.flatMap((l, i) => (call.test(l) ? [i + 1] : []));
};

const splitLines = (text) => {
  const lines = text.split(/\r?\n/);
  if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
  return lines;
};

/**
 * Where `name` is now. `line`: its only declaration, the one suggestion `--fix` applies.
 * Otherwise a hint for a person: the declarations, the keys or the lines that mention it.
 * `word` is the text searched for mentions (by default, `name`).
 */
function locate(lines, name, word = name) {
  const single = !/\s/.test(name);
  const declared = single ? findDeclarations(lines, name) : [];
  if (declared.length === 1) return { line: declared[0] };
  if (declared.length > 1) return { hint: `\`${name}\` is declared on lines ${declared.join(", ")}` };
  const keys = single ? findDeclarations(lines, name, { keys: true }) : [];
  if (keys.length) return { hint: `\`${name}\` is a key on line${keys.length > 1 ? "s" : ""} ${keys.join(", ")}` };
  const pattern = wordRegExp(word);
  const seen = [];
  lines.forEach((l, i) => {
    if (pattern.test(l)) seen.push(i + 1);
  });
  return seen.length ? { hint: `\`${word}\` is on line${seen.length > 1 ? "s" : ""} ${seen.join(", ")}` } : {};
}

/**
 * Checks every reference of every Markdown file under docs/.
 * `files` is the list of tracked files (paths with "/"); `read(file)` returns the text or null.
 * Returns the problems: { spec, line, column, ref, file, reason, suggestion, fix }, where `fix`
 * ({ line, column, from, to }) is set only when the suggestion is unique.
 */
export function checkSpecRefs(files, read) {
  const resolve = createResolver(files);
  const cache = new Map();
  const linesOf = (file) => {
    if (!cache.has(file)) {
      const text = read(file);
      cache.set(file, text == null ? null : splitLines(text));
    }
    return cache.get(file);
  };
  // Only a span with a "/" is a base for continuations: a bare `index.html` in the text is often
  // another file than the one the line is about.
  const isFile = (span) => span.includes("/") && looksLikePath(span) && Boolean(resolve(span).file);
  const docs = files.filter((f) => f.startsWith("docs/") && f.endsWith(".md"));
  const problems = [];
  for (const spec of docs) {
    const text = read(spec);
    if (text == null) continue;
    const planned = spec.startsWith(PLANNED_SPECS);
    for (const ref of parseRefs(text, isFile)) {
      const problem = checkRef(ref, resolve, linesOf, planned) ?? checkShared(ref, resolve, linesOf, planned);
      if (problem) problems.push({ spec, line: ref.line, column: ref.column, ref: describe(ref), ...problem });
    }
  }
  return problems;
}

const FILE_NAME = /\.(md|json|jsonc|toml|ya?ml|txt|ts|tsx|mjs|cjs|js|sh|ps1)$/;

/**
 * The text that must be on a cited line: the last dotted segment of an identifier, a whole file
 * name, a whole single word (`sem-login`), or the first word of a name with spaces (`cmd /c npx`).
 * Flag dashes and URL or tag punctuation around a word are dropped: `--todos` is `todos`,
 * `?setup=` is `setup`, `<html lang>` is `html`, `packs[]` is `packs`.
 */
export function symbolName(symbol) {
  if (!SYMBOL.test(symbol)) return literalWord(symbol.trim().split(/\s+/)[0]);
  const bare = symbol.replace(/\(\)$/, "");
  return FILE_NAME.test(bare) ? bare : bare.split(".").pop();
}

/** A word of a literal name without URL or tag punctuation; with `dashes: false`, also without flag dashes. */
function literalWord(word, { dashes = false } = {}) {
  const trimmed = word.replace(dashes ? /^[?<]+/ : /^[-?<]+/, "").replace(/[=\[\]>()]+$/, "");
  return trimmed || word;
}

/**
 * The texts whose presence on a line satisfies `symbol`: its name; for `A.b`, also `A`; for a
 * name with spaces, also its last word (`agente configurar` is on `if (acao === 'configurar')`).
 */
function acceptedWords(symbol) {
  const words = [symbolName(symbol)];
  const bare = symbol.replace(/\(\)$/, "");
  if (SYMBOL.test(symbol) && bare.includes(".") && !FILE_NAME.test(bare)) words.push(bare.split(".")[0]);
  const parts = symbol.trim().split(/\s+/);
  if (!SYMBOL.test(symbol) && parts.length > 1) words.push(literalWord(parts[parts.length - 1]));
  return words;
}

/** True when a line of `cited` has `symbol`, its first segment or one of the containers. */
function isCited(cited, symbol, containers) {
  const words = [...acceptedWords(symbol), ...containers.map(symbolName)].map(wordRegExp);
  return cited.some((l) => words.some((w) => w.test(l)));
}

/**
 * In a planned spec, a name that is nowhere in the file is code still to write: it has no line yet.
 * A flag keeps its dashes here: `--ferramentas` is new even where the word `ferramentas` is not.
 */
const isNew = (lines, symbol) => {
  const word = wordRegExp(SYMBOL.test(symbol) ? symbolName(symbol) : literalWord(symbol.trim().split(/\s+/)[0], { dashes: true }));
  return !lines.some((l) => word.test(l));
};

const describe = (ref) => {
  if (ref.symbols.length) return `${ref.raw} — ${ref.symbols.join(", ")}`;
  if (ref.sharedSymbol) return `${ref.raw} (last of a list) — ${ref.sharedSymbol}`;
  return ref.raw;
};

const range = ({ start, end }) => (end === null ? `${start}` : `${start}-${end}`);
const rangesText = (ranges) => ranges.map(range).join(",");

/** The cited lines of `ranges`, or a reason when a range is outside the file or reversed. */
function citedLines(lines, ranges) {
  const cited = [];
  for (const r of ranges) {
    const last = r.end ?? r.start;
    if (r.start < 1 || last > lines.length) return { reason: `line ${range(r)} is outside the file (${lines.length} lines)` };
    if (last < r.start) return { reason: `range ${r.start}-${r.end} ends before it starts` };
    cited.push(...lines.slice(r.start - 1, last));
  }
  return { cited };
}

/** Hint for a name that is not on its cited lines: where it is declared or mentioned. */
function where(lines, symbol) {
  const name = symbolName(symbol);
  const found = locate(lines, name);
  return found.line ? `\`${name}\` is declared on line ${found.line}` : found.hint;
}

/**
 * A single name after a list of references must be on a line of one of them. Lists with a
 * reference that is already wrong on its own are left to that reference's problem. No fix.
 */
function checkShared(ref, resolve, linesOf, planned) {
  if (!ref.sharedSymbol) return null;
  const name = symbolName(ref.sharedSymbol);
  const cited = [];
  for (const member of ref.group) {
    const file = member.path == null ? null : resolve(member.path).file;
    const lines = file ? linesOf(file) : null;
    if (!lines) return null;
    const result = citedLines(lines, member.ranges);
    if (result.reason || isCited(result.cited, ref.sharedSymbol, ref.containers)) return null;
    cited.push({ file, lines });
  }
  if (planned && cited.every((c) => isNew(c.lines, ref.sharedSymbol))) return null;
  const files = [...new Set(cited.map((c) => c.file))];
  const hints = files
    .map((file) => where(cited.find((c) => c.file === file).lines, ref.sharedSymbol))
    .map((hint, i) => hint && (files.length > 1 ? `${files[i]}: ${hint}` : hint))
    .filter(Boolean);
  const reason = `\`${name}\` is not on any line of the list`;
  return {
    file: files.length === 1 ? files[0] : null,
    reason: hints.length ? reason : `${reason}; \`${name}\` is not in ${files.join(", ")}`,
    suggestion: hints.length ? hints.join("; ") : null,
    fix: null,
  };
}

function checkRef(ref, resolve, linesOf, planned) {
  if (ref.path == null) {
    return { file: null, reason: "continuation reference with no path earlier on the line", suggestion: null, fix: null };
  }
  const resolved = resolve(ref.path);
  if (resolved.ambiguous) {
    const reason = `path matches ${resolved.ambiguous.length} tracked files; write a longer path`;
    return { file: null, reason, suggestion: resolved.ambiguous.join(", "), fix: null };
  }
  if (resolved.missing) {
    const suggestion = resolved.sameName.length ? `files with that name: ${resolved.sameName.join(", ")}` : null;
    return { file: null, reason: "path matches no tracked file", suggestion, fix: null };
  }
  const file = resolved.file;
  const lines = linesOf(file);
  if (!lines) return { file, reason: "file is tracked but cannot be read", suggestion: null, fix: null };
  const { cited, reason: outside } = citedLines(lines, ref.ranges);
  if (outside) return { file, reason: outside, suggestion: null, fix: null };
  const missing = ref.symbols.filter((s) => !isCited(cited, s, ref.containers) && !(planned && isNew(lines, s)));
  if (!missing.length) return null;
  const reason = `${missing.map((s) => `\`${symbolName(s)}\``).join(", ")} ${missing.length > 1 ? "are" : "is"} not on line ${rangesText(ref.ranges)}`;
  const hints = missing.map((s) => where(lines, s) ?? `\`${symbolName(s)}\` is not in ${file}`);
  const [symbol] = ref.symbols;
  const found = ref.symbols.length === 1 && ref.ranges.length === 1 && SYMBOL.test(symbol) ? locate(lines, symbolName(symbol)) : {};
  if (!found.line) return { file, reason, suggestion: hints.join("; "), fix: null };
  // `ajuda.url`: a declaration of `url` may belong to another object, so a person decides.
  if (acceptedWords(symbol).length > 1) {
    const suggestion = `\`${symbolName(symbol)}\` is declared on line ${found.line}; check that it belongs to \`${symbol}\``;
    return { file, reason, suggestion, fix: null };
  }
  // `principal()` may cite a call (`principal().catch(...)`), not the declaration: a person decides.
  if (symbol.endsWith("()")) {
    const calls = callLines(lines, symbolName(symbol)).filter((l) => l !== found.line);
    if (calls.length) {
      const where = `called on line${calls.length > 1 ? "s" : ""} ${calls.join(", ")}`;
      const suggestion = `\`${symbolName(symbol)}\` is declared on line ${found.line} and ${where}; check which one is meant`;
      return { file, reason, suggestion, fix: null };
    }
  }
  const { start, end } = ref.ranges[0];
  const length = end !== null && end >= start ? end - start : null;
  const target = range({ start: found.line, end: length === null ? null : Math.min(found.line + length, lines.length) });
  const to = ref.raw.replace(/:\d+(?:-\d+)?`$/, `:${target}\``);
  return {
    file,
    reason,
    suggestion: `${ref.continuation ? "" : ref.path}:${target}`,
    fix: { line: ref.line, column: ref.column, from: ref.raw, to },
  };
}

/** Applies fixes ({ line, column, from, to }) to a Markdown text, keeping its line endings. */
export function applyFixes(text, fixes) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  const ordered = [...fixes].sort((a, b) => a.line - b.line || b.column - a.column);
  for (const fix of ordered) {
    const content = lines[fix.line - 1];
    if (content === undefined || content.slice(fix.column, fix.column + fix.from.length) !== fix.from) continue;
    lines[fix.line - 1] = content.slice(0, fix.column) + fix.to + content.slice(fix.column + fix.from.length);
  }
  return lines.join(eol);
}

/** Tracked files of the repository at `root`. */
export function trackedFiles(root = ROOT) {
  return execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 })
    .split("\0")
    .filter(Boolean);
}

/** Reads a tracked file of `root`, or returns null when it is missing from the disk. */
export function fileReader(root = ROOT) {
  return (file) => {
    try {
      return readFileSync(join(root, file), "utf8");
    } catch {
      return null;
    }
  };
}

/** One line per problem, for the terminal and for the test failure message. */
export function formatProblem(p) {
  return `${p.spec}:${p.line}  ${p.ref}  ${p.reason}${p.suggestion ? `  => ${p.suggestion}` : ""}`;
}

function main(argv) {
  const files = trackedFiles();
  const read = fileReader();
  let problems = checkSpecRefs(files, read);
  if (argv.includes("--fix")) {
    const bySpec = new Map();
    for (const p of problems.filter((p) => p.fix)) bySpec.set(p.spec, [...(bySpec.get(p.spec) ?? []), p.fix]);
    for (const [spec, fixes] of bySpec) writeFileSync(join(ROOT, spec), applyFixes(read(spec), fixes));
    const fixed = [...bySpec.values()].reduce((sum, list) => sum + list.length, 0);
    console.log(`Fixed ${fixed} reference(s) in ${bySpec.size} file(s).`);
    problems = checkSpecRefs(files, read);
  }
  for (const p of problems) console.log(formatProblem(p));
  console.log(problems.length ? `${problems.length} reference problem(s).` : "All path:line references are correct.");
  if (problems.length) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main(process.argv.slice(2));
