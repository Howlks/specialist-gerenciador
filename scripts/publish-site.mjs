#!/usr/bin/env node
// Publishes the exported site (apps/web/out) to the gh-pages branch, which GitHub Pages serves at specialistagent.com.br. Free.
// Does not erase the history: each publish becomes a new commit on gh-pages, so you can go back.
// Usage: npm run build && npm run publish-site
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = join(ROOT, "apps", "web", "out");
const git = (args, cwd = ROOT) => execFileSync("git", args, { cwd, stdio: ["ignore", "pipe", "inherit"] }).toString().trim();

/**
 * What stops the publish, or null. The same check as the "Publicar o site" Action: the four files exist, and CNAME is
 * not empty, because the site is only published to its own domain (marca.url). An empty CNAME on gh-pages would drop
 * the custom domain; it only comes out empty for serving on the computer or on *.github.io.
 */
export function checkExport(site) {
  for (const f of ["index.html", "CNAME", ".nojekyll", "catalog.json"]) {
    if (!existsSync(join(site, f))) return `Falta apps/web/out/${f}. Rode npm run build antes.`;
  }
  if (statSync(join(site, "CNAME")).size === 0) return "apps/web/out/CNAME is empty: the site is only published to its own domain (marca.url in data/config.json).";
  return null;
}

function publish() {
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
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const problem = checkExport(SITE);
  if (problem) {
    console.error(problem);
    process.exit(1);
  }
  publish();
}
