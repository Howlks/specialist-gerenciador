#!/usr/bin/env node
// Publishes the exported site (apps/web/out) to the gh-pages branch, which GitHub Pages serves at specialistagent.com.br. Free.
// Does not erase the history: each publish becomes a new commit on gh-pages, so you can go back.
// Usage: npm run build && npm run publicar
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = join(RAIZ, "apps", "web", "out");
const git = (args, cwd = RAIZ) => execFileSync("git", args, { cwd, stdio: ["ignore", "pipe", "inherit"] }).toString().trim();

for (const f of ["index.html", "CNAME", ".nojekyll", "catalog.json"]) {
  if (!existsSync(join(SITE, f))) {
    console.error(`Falta apps/web/out/${f}. Rode npm run build antes.`);
    process.exit(1);
  }
}

const remoto = "origin";
git(["fetch", remoto, "gh-pages"]);
const pasta = mkdtempSync(join(tmpdir(), "sa-pages-"));
try {
  git(["worktree", "add", "--detach", pasta, `${remoto}/gh-pages`]);
  for (const n of readdirSync(pasta)) if (n !== ".git") rmSync(join(pasta, n), { recursive: true, force: true });
  cpSync(SITE, pasta, { recursive: true });
  git(["add", "-A"], pasta);
  if (!git(["status", "--porcelain"], pasta)) {
    console.log("O site publicado já está igual a este. Nada para fazer.");
  } else {
    const versao = git(["rev-parse", "--short", "HEAD"]);
    git(["commit", "-q", "-m", `Publica o site (${versao})`], pasta);
    git(["push", remoto, "HEAD:gh-pages"], pasta);
    console.log("Site publicado. O GitHub Pages atualiza o domínio em um ou dois minutos.");
  }
} finally {
  try {
    git(["worktree", "remove", "--force", pasta]);
  } catch {
    // the temporary folder is deleted right below
  }
  rmSync(pasta, { recursive: true, force: true });
}
