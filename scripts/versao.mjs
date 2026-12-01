#!/usr/bin/env node
// Product version: a single one for the app and for the npm package.
// Picks the next one from the commits since the last tag (pattern "tipo(escopo): mensagem"):
//   feat -> new version (3.1.0); fix, perf, refactor, revert -> fix (3.0.1);
//   "!" after the type or "BREAKING CHANGE" in the text -> major version (4.0.0);
//   only docs, ci, chore, test, style or build -> releases nothing.
// Without the tag of the version in package.json (first time), releases that version.
//
// Usage:
//   node scripts/versao.mjs [--tipo auto|patch|minor|major]   writes lancar=, versao= and tag= (for GITHUB_OUTPUT)
//   node scripts/versao.mjs --aplicar 3.1.0                    writes the version to the product's package.json files
//   node scripts/versao.mjs --notas                            release notes in Markdown, since the last tag
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
/** Where the product version lives. The app and the npm package always come out with the same number. */
export const ARQUIVOS = ["package.json", "packages/cli/package.json", "apps/gerenciador/package.json"];
const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const ORDEM = { patch: 1, minor: 2, major: 3 };

/** The weight of a commit: major, minor, patch or null (does not release). */
export function classificar(mensagem) {
  const [titulo = "", ...resto] = String(mensagem).split("\n");
  const m = titulo.match(/^(\w+)(\([^)]*\))?(!)?:\s/);
  if (!m) return null;
  if (m[3] || /^BREAKING[ -]CHANGE:/m.test(resto.join("\n"))) return "major";
  if (m[1] === "feat") return "minor";
  if (["fix", "perf", "refactor", "revert"].includes(m[1])) return "patch";
  return null;
}

export function somar(versao, tipo) {
  const m = String(versao).match(SEMVER);
  if (!m) throw new Error(`versão inválida: ${versao}`);
  const [maj, min, pat] = m.slice(1).map(Number);
  if (tipo === "major") return `${maj + 1}.0.0`;
  if (tipo === "minor") return `${maj}.${min + 1}.0`;
  return `${maj}.${min}.${pat + 1}`;
}

/** Decides whether it releases and which number. `tags` are the versions already published (without the "v"). */
export function proximaVersao({ atual, tags, commits, tipo = "auto" }) {
  if (!tags.includes(atual)) return { lancar: true, versao: atual };
  const pesos = commits.map(classificar).filter(Boolean);
  const peso = tipo !== "auto" ? tipo : pesos.sort((a, b) => ORDEM[b] - ORDEM[a])[0];
  if (!peso) return { lancar: false, versao: atual };
  return { lancar: true, versao: somar(atual, peso) };
}

const TITULOS = { minor: "Novidades", patch: "Correções e melhorias", major: "Mudanças grandes" };

/** Release notes grouped, with only the title of each commit (without the type). */
export function notas(commits) {
  const grupos = { major: [], minor: [], patch: [] };
  for (const c of commits) {
    const peso = classificar(c);
    if (!peso) continue;
    const titulo = c.split("\n")[0].replace(/^\w+(\([^)]*\))?!?:\s*/, "");
    grupos[peso].push(titulo.charAt(0).toUpperCase() + titulo.slice(1));
  }
  return ["major", "minor", "patch"]
    .filter((k) => grupos[k].length)
    .map((k) => `### ${TITULOS[k]}\n\n${grupos[k].map((t) => `- ${t}`).join("\n")}`)
    .join("\n\n");
}

const git = (...args) => execFileSync("git", args, { cwd: RAIZ, encoding: "utf8" }).trim();
const lerJSON = (p) => JSON.parse(readFileSync(join(RAIZ, p), "utf8"));

function tagsPublicadas() {
  return git("tag", "--list", "v*")
    .split("\n")
    .map((t) => t.trim().replace(/^v/, ""))
    .filter((t) => SEMVER.test(t));
}

function ultimaTag(tags) {
  const ordenadas = [...tags].sort((a, b) => {
    const pa = a.split(".").map(Number);
    const pb = b.split(".").map(Number);
    return pa[0] - pb[0] || pa[1] - pb[1] || pa[2] - pb[2];
  });
  return ordenadas.pop() || null;
}

function commitsDesde(tag) {
  const faixa = tag ? [`v${tag}..HEAD`] : ["HEAD"];
  const saida = git("log", ...faixa, "--format=%s%n%b%x1e");
  return saida.split("\x1e").map((c) => c.trim()).filter(Boolean);
}

export function aplicar(versao) {
  if (!SEMVER.test(versao)) throw new Error(`versão inválida: ${versao}`);
  for (const p of ARQUIVOS) {
    const texto = readFileSync(join(RAIZ, p), "utf8");
    const recuo = (texto.match(/^\{\r?\n( +)/) || [])[1]?.length || 2;
    const json = JSON.parse(texto);
    json.version = versao;
    writeFileSync(join(RAIZ, p), JSON.stringify(json, null, recuo) + "\n");
  }
}

function principal(argv) {
  const pos = (nome) => argv.indexOf(nome);
  if (pos("--aplicar") >= 0) {
    aplicar(argv[pos("--aplicar") + 1]);
    console.log(`Versão ${argv[pos("--aplicar") + 1]} gravada em ${ARQUIVOS.join(", ")}.`);
    return;
  }
  const tags = tagsPublicadas();
  const anterior = ultimaTag(tags);
  if (pos("--notas") >= 0) {
    console.log(notas(commitsDesde(anterior)) || "Ajustes internos.");
    return;
  }
  const tipo = pos("--tipo") >= 0 ? argv[pos("--tipo") + 1] : "auto";
  if (!["auto", "patch", "minor", "major"].includes(tipo)) throw new Error(`tipo inválido: ${tipo}`);
  const atual = lerJSON("package.json").version;
  const r = proximaVersao({ atual, tags, commits: commitsDesde(anterior), tipo });
  console.log(`lancar=${r.lancar}`);
  console.log(`versao=${r.versao}`);
  console.log(`tag=v${r.versao}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) principal(process.argv.slice(2));
