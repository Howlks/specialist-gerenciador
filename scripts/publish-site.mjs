#!/usr/bin/env node
// Publishes the exported site (apps/web/out) to the gh-pages branch, which GitHub Pages serves at specialistagent.com.br. Free.
// Does not erase the history: each publish becomes a new commit on gh-pages, so you can go back.
// Usage: npm run build && npm run publicar
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = join(ROOT, "apps", "web", "out");
const git = (args, cwd = ROOT) => execFileSync("git", args, { cwd, stdio: ["ignore", "pipe", "inherit"] }).toString().trim();

for (const f of ["index.html", "CNAME", ".nojekyll", "catalog.json"]) {
  if (!existsSync(join(SITE, f))) {
    console.error(`Falta apps/web/out/${f}. Rode npm run build antes.`);
    process.exit(1);
  }
}

const remote = "origin";
git(["fetch", remote, "gh-pages"]);
const folder = mkdtempSync(join(tmpdir(), "sa-pages-"));
try {
  git(["worktree", "add", "--detach", folder, `${remote}/gh-pages`]);
  for (const n of readdirSync(folder)) if (n !== ".git") rmSync(join(folder, n), { recursive: true, force: true });
  cpSync(SITE, folder, { recursive: true });
  git(["add", "-A"], folder);
  if (!git(["status", "--porcelain"], folder)) {
    console.log("O site publicado já está igual a este. Nada para fazer.");
  } else {
    const version = git(["rev-parse", "--short", "HEAD"]);
    git(["commit", "-q", "-m", `Publica o site (${version})`], folder);
    git(["push", remote, "HEAD:gh-pages"], folder);
    console.log("Site publicado. O GitHub Pages atualiza o domínio em um ou dois minutos.");
  }
} finally {
  try {
    git(["worktree", "remove", "--force", folder]);
  } catch {
    // the temporary folder is deleted right below
  }
  rmSync(folder, { recursive: true, force: true });
}
