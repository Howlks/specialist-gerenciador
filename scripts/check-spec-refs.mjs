#!/usr/bin/env node
// Checks the `path:line` references in docs/**/*.md against the tracked code.
//
// A reference is an inline code span `path:N` or `path:N-M`. A continuation span `:N` reuses
// the last file path written earlier on the same line, with or without a line number.
// Fenced code blocks are skipped. When the span is followed by " — " and a
// backticked name (`naJanela`, `Store.load`, `principal()`), that name is the cited symbol.
//
// Rules:
//   1. the path resolves to exactly one tracked file: the full path, a unique path suffix,
//      or a unique file name;
//   2. N and M are within the file length (and N <= M);
//   3. when a symbol follows, line N (or a line in N..M) contains the last dotted segment
//      of the symbol (or the whole name, when the symbol is a file name like `AGENTS.md`).
// A problem suggests a new line number when the symbol has exactly one declaration in the file
// (or, without any declaration, appears on exactly one line).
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
const REF = /^([^\s`:]*[\w)\]])?:(\d+)(?:-(\d+))?$/;
const SYMBOL_AFTER = /^\s*—\s*`([^`\n]+)`/;
const SYMBOL = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*(?:\(\))?$/;
const FENCE = /^\s*(```|~~~)/;

/** True when the text before `:N` looks like a file path and not like a host or a number. */
function looksLikePath(path) {
  if (/^[\d.]+$/.test(path)) return false;
  return path.includes("/") || /(^|\/)\.?[\w-]*\.[A-Za-z][\w]*$/.test(path) || /^\.[\w-]+$/.test(path);
}

/**
 * Every reference in one Markdown text, in order.
 * Each one: { line, column, raw, path, start, end, symbol, continuation }.
 * `path` is the written path; for a continuation, it is the last path written earlier on the
 * line, with or without a line number (`a/b.ts` — `x`; `:12` — `y`), or null.
 * `isFile(span)` says whether a code span without a line number names a file (by default,
 * any span with a "/" and a file extension). Fenced code blocks are skipped.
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
    for (const match of content.matchAll(CODE_SPAN)) {
      const ref = match[1].match(REF);
      if (!ref) {
        if (!/[\s`:]/.test(match[1]) && isFile(match[1])) lastPath = match[1];
        continue;
      }
      const written = ref[1];
      if (written !== undefined && !looksLikePath(written)) continue;
      if (written !== undefined) lastPath = written;
      const after = content.slice(match.index + match[0].length).match(SYMBOL_AFTER);
      const symbol = after && SYMBOL.test(after[1]) ? after[1] : null;
      refs.push({
        line: index + 1,
        column: match.index,
        raw: match[0],
        path: written ?? lastPath,
        start: Number(ref[2]),
        end: ref[3] === undefined ? null : Number(ref[3]),
        symbol,
        continuation: written === undefined,
      });
    }
  });
  return refs;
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

/** The 1-based lines that declare `name` in a source file (function, variable, type, method, key). */
export function findDeclarations(lines, name) {
  const n = escapeRegExp(name);
  const patterns = [
    new RegExp(`\\b(function\\*?|const|let|var|class|interface|type|enum|namespace)\\s+${n}(?![\\w$])`),
    new RegExp(`^\\s*(export\\s+)?(default\\s+)?(async\\s+)?function\\*?\\s+${n}(?![\\w$])`, "i"),
    new RegExp(`^\\s*(?:(?:public|private|protected|static|readonly|async|get|set|override)\\s+)*${n}\\s*(<[^>]*>)?\\([^;]*\\)\\s*(:[^=;]*)?\\{\\s*$`),
    new RegExp(`^\\s*(?:(?:public|private|protected|static|readonly)\\s+)*["']?${n}["']?\\??\\s*:(?!:)`),
    new RegExp(`^\\s*${n}\\s*\\(\\)\\s*\\{`),
    new RegExp(`^\\s*export\\s*\\{[^}]*(?<![\\w$])${n}(?![\\w$])`),
  ];
  const found = [];
  lines.forEach((line, i) => {
    if (patterns.some((p) => p.test(line))) found.push(i + 1);
  });
  return found;
}

const splitLines = (text) => {
  const lines = text.split(/\r?\n/);
  if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
  return lines;
};

/** A new line number for `name`: its only declaration, or its only occurrence when nothing declares it. */
function suggestLine(lines, name) {
  const declared = findDeclarations(lines, name);
  if (declared.length === 1) return { line: declared[0] };
  if (declared.length > 1) return { many: declared };
  const word = wordRegExp(name);
  const seen = [];
  lines.forEach((l, i) => {
    if (word.test(l)) seen.push(i + 1);
  });
  return seen.length === 1 ? { line: seen[0] } : seen.length ? { many: seen } : {};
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
  const docs = files.filter((f) => f.startsWith("docs/") && f.endsWith(".md"));
  const problems = [];
  for (const spec of docs) {
    const text = read(spec);
    if (text == null) continue;
    for (const ref of parseRefs(text, (span) => looksLikePath(span) && Boolean(resolve(span).file))) {
      const problem = checkRef(ref, resolve, linesOf);
      if (problem) problems.push({ spec, line: ref.line, column: ref.column, ref: describe(ref), ...problem });
    }
  }
  return problems;
}

const FILE_NAME = /\.(md|json|jsonc|toml|ya?ml|txt|ts|tsx|mjs|cjs|js|sh|ps1)$/;

/** What must be on the cited line: the last dotted segment of the symbol, or a whole file name. */
export function symbolName(symbol) {
  const bare = symbol.replace(/\(\)$/, "");
  return FILE_NAME.test(bare) ? bare : bare.split(".").pop();
}

const describe = (ref) => (ref.symbol ? `${ref.raw} — ${ref.symbol}` : ref.raw);
const range = (start, end) => (end === null ? `${start}` : `${start}-${end}`);

function checkRef(ref, resolve, linesOf) {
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
  const { start, end } = ref;
  const last = end ?? start;
  let reason = null;
  if (start < 1 || last > lines.length) reason = `line ${range(start, end)} is outside the file (${lines.length} lines)`;
  else if (end !== null && end < start) reason = `range ${start}-${end} ends before it starts`;
  const name = ref.symbol ? symbolName(ref.symbol) : null;
  if (!reason && name) {
    const word = wordRegExp(name);
    if (!lines.slice(start - 1, last).some((l) => word.test(l))) reason = `\`${name}\` is not on line ${range(start, end)}`;
  }
  if (!reason) return null;
  if (!name) return { file, reason, suggestion: null, fix: null };
  const found = suggestLine(lines, name);
  if (!found.line) {
    const suggestion = found.many ? `\`${name}\` is on lines ${found.many.join(", ")}` : null;
    return { file, reason: found.many ? reason : `${reason}; \`${name}\` is not in ${file}`, suggestion, fix: null };
  }
  const length = end !== null && end >= start ? end - start : null;
  const target = range(found.line, length === null ? null : Math.min(found.line + length, lines.length));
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
