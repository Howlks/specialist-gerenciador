#!/usr/bin/env node
// Before the site is built to be published: does the agent package data/config.json names answer at its address? The
// release writes the version and pushes it before creating the Release, so a release that stops in between leaves an address
// with no file (docs/specs/operations/site-publishing-and-maintenance.md R3a). Then the build goes on with the package the
// published site already has, and the next publish after the Release exists takes the new one.
// Usage: node scripts/live-package.mjs <app.json of the published site>
// It changes data/config.json only in the run's own copy, which is never committed.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { agentPackage } from "./feed-app.mjs";
import { isMain } from "./is-main.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const TRIES = 3;
const WAIT_MS = 5000;
const TIMEOUT_MS = 15000;

/** Whether the address has a file: a 404 is a no at once; another answer or none is asked again, up to three times. */
export async function answers(url, { fetch = globalThis.fetch, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (r.ok) return true;
      if (r.status === 404) return false;
    } catch {
      // no answer: asked again below
    }
    if (i === TRIES) return false;
    await wait(WAIT_MS);
  }
}

/**
 * The `app` block to build with: the same one when its package answers or it names none; otherwise the version and the
 * package of `published` (the feed on the site), or no package when that one has none that can be used.
 */
export async function livePackage(app, published, options) {
  const { url } = agentPackage(app.agent);
  if (!url || (await answers(url, options))) return app;
  const agent = agentPackage(published?.app?.agent);
  const version = /^\d+\.\d+\.\d+$/.test(published?.app?.version) ? published.app.version : "";
  return { ...app, version: agent.url ? version : "", agent };
}

if (isMain(import.meta.url)) {
  const file = join(ROOT, "data/config.json");
  const config = JSON.parse(readFileSync(file, "utf8"));
  let published = null;
  try {
    published = JSON.parse(readFileSync(process.argv[2] ?? "", "utf8"));
  } catch {
    // no site published yet, or a feed that cannot be read: there is no previous package
  }
  const app = await livePackage(config.app || {}, published);
  if (app === config.app) console.log(`agent package: ${app.version || "none"}, the address answers.`);
  else {
    writeFileSync(file, JSON.stringify({ ...config, app }, null, 1) + "\n");
    console.log(`::warning::The package of version ${config.app.version} does not answer at ${config.app.agent.url}. The site goes out with ${app.version || "no package"}. Finish the release ("Re-run failed jobs") and publish again. · O pacote da versão ${config.app.version} não responde; o site sai com ${app.version || "nenhum pacote"}.`);
  }
}
