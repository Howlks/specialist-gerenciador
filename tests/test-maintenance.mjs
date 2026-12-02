// Maintenance mode tests: when it acts, the bilingual notice and what changes in the exported site.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { applyMaintenance, filterSitemap, noticePage, run, shouldApply } from "../scripts/maintenance.mjs";

test("it acts only with ligada as the boolean true and MANUTENCAO=1", () => {
  assert.equal(shouldApply({ ligada: true }, { MANUTENCAO: "1" }), true);
  // The tests of "Lançar versão" and Validar run the build in an Action without the variable: the real site is tested.
  assert.equal(shouldApply({ ligada: true }, { GITHUB_ACTIONS: "true", GITHUB_WORKFLOW: "Lançar versão" }), false);
  assert.equal(shouldApply({ ligada: true }, { GITHUB_ACTIONS: "true", GITHUB_WORKFLOW: "Validar" }), false);
  assert.equal(shouldApply({ ligada: true }, {}), false);
  assert.equal(shouldApply({ ligada: false }, { MANUTENCAO: "1" }), false);
  for (const ligada of ["false", "true", 1, "sim"]) assert.equal(shouldApply({ ligada }, { MANUTENCAO: "1" }), false, JSON.stringify(ligada));
  assert.equal(shouldApply({}, { MANUTENCAO: "1" }), false);
});

test("the notice is in Portuguese and English, with the brand and the e-mail of the config, escaped", () => {
  const page = noticePage({ texto: "Volta <logo> & já", marca: "Marca \"X\"", email: "a@b.example" });
  assert.match(page, /<html lang="pt-BR">/);
  assert.match(page, /<meta name="robots" content="noindex">/);
  assert.match(page, /<title>Em manutenção · Under maintenance · Marca &quot;X&quot;<\/title>/);
  assert.match(page, /Estamos preparando uma versão nova/);
  assert.match(page, /<span class="en" lang="en">We are preparing a new version<\/span>/);
  assert.match(page, /<p>Volta &lt;logo&gt; &amp; já<\/p>/);
  assert.match(page, /<p lang="en">The site will be back soon.<\/p>/);
  assert.match(page, /href="mailto:a@b.example"/);
  assert.match(noticePage({ textoEn: "Back <soon>" }), /<p lang="en">Back &lt;soon&gt;<\/p>/);
  const noMail = noticePage({});
  assert.doesNotMatch(noMail, /mailto:/, "with no e-mail in the config, no contact line");
  assert.match(noMail, /<p>O site volta em breve.<\/p>/);
  assert.match(noMail, /<span>Specialist Agent<\/span>/);
});

test("the sitemap keeps only the pages that stay live", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://x.example/</loc></url>
  <url><loc>https://x.example/?lang=en</loc></url>
  <url><loc>https://x.example/explorar</loc></url>
  <url><loc>https://x.example/termos</loc>
    <xhtml:link rel="alternate" hreflang="en" href="https://x.example/terms"/>
  </url>
</urlset>
`;
  const out = filterSitemap(xml, new Set(["termos", "terms"]));
  assert.deepEqual([...out.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]), ["https://x.example/termos"]);
  assert.match(out, /<\/urlset>/);
});

/** A small exported site, with the files the real export has. */
function fakeRepository({ ligada = true, config = { marca: { nome: "Specialist Agent" }, responsavel: { email: "hello@x.example" } } } = {}) {
  const root = mkdtempSync(join(tmpdir(), "sa-maintenance-"));
  const write = (p, text) => {
    mkdirSync(dirname(join(root, p)), { recursive: true });
    writeFileSync(join(root, p), text);
  };
  write("data/manutencao.json", JSON.stringify({ ligada, texto: "Volta logo." }));
  if (config) write("data/config.json", JSON.stringify(config));
  for (const p of ["(legal-pt)/termos/page.tsx", "(legal-en)/terms/page.tsx", "(legal-en)/security/page.tsx", "(site)/explorar/page.tsx"]) write(`apps/web/src/app/${p}`, "");
  const files = {
    "index.html": "<!DOCTYPE html>real", "index.txt": "rsc", "404.html": "real", "_not-found.html": "real", "_not-found.txt": "rsc",
    "explorar.html": "real", "explorar.txt": "rsc", "explorar/index.html": "real", "explorar/__next._tree.txt": "rsc", "explorar/__next.!KHNpdGUp/explorar/__PAGE__.txt": "rsc",
    "__next._full.txt": "rsc", "__next.!KHNpdGUp/__PAGE__.txt": "rsc",
    "termos.html": "legal", "termos.txt": "legal-rsc", "termos/index.html": "legal", "termos/__next._tree.txt": "legal-rsc",
    "terms.html": "legal", "security.html": "legal", "security.txt": "legal-rsc",
    "robots.txt": "User-agent: *\nAllow: /\n", ".well-known/security.txt": "Contact: mailto:hello@x.example\n",
    "catalog.json": "{}", "app.json": "{}", "cursos.json": "{}", "instalar.sh": "sh", "instalar.ps1": "ps", "selo/instalar.svg": "<svg/>", "_next/static/a.js": "js",
    "sitemap.xml": '<urlset>\n  <url><loc>https://x.example/</loc></url>\n  <url><loc>https://x.example/termos</loc></url>\n</urlset>\n',
  };
  for (const [p, text] of Object.entries(files)) write(`apps/web/out/${p}`, text);
  const read = (p) => (existsSync(join(root, "apps/web/out", p)) ? readFileSync(join(root, "apps/web/out", p), "utf8") : null);
  return { root, read, files, done: () => rmSync(root, { recursive: true, force: true }) };
}

test("with MANUTENCAO=1: pages become the notice, the legal pages and the public files stay, the navigation data of the notice pages goes", () => {
  const repo = fakeRepository();
  try {
    const logs = [];
    assert.equal(run({ root: repo.root, env: { MANUTENCAO: "1" }, log: (l) => logs.push(l), warn: (l) => logs.push(l) }), 0);
    for (const p of ["index.html", "404.html", "_not-found.html", "explorar.html", "explorar/index.html"]) {
      assert.match(repo.read(p), /Under maintenance/, p);
      assert.match(repo.read(p), /mailto:hello@x.example/, p);
    }
    for (const p of ["index.txt", "_not-found.txt", "explorar.txt", "explorar/__next._tree.txt", "explorar/__next.!KHNpdGUp/explorar/__PAGE__.txt", "__next._full.txt", "__next.!KHNpdGUp/__PAGE__.txt"]) assert.equal(repo.read(p), null, p);
    for (const p of ["termos.html", "termos.txt", "termos/index.html", "termos/__next._tree.txt", "terms.html", "security.html", "security.txt", "robots.txt", ".well-known/security.txt", "catalog.json", "app.json", "cursos.json", "instalar.sh", "instalar.ps1", "selo/instalar.svg", "_next/static/a.js"]) {
      assert.equal(repo.read(p), repo.files[p], p);
    }
    assert.doesNotMatch(repo.read("sitemap.xml"), /<loc>https:\/\/x.example\/<\/loc>/);
    assert.match(repo.read("sitemap.xml"), /<loc>https:\/\/x.example\/termos<\/loc>/);
    assert.match(logs.join("\n"), /5 pages replaced/);
  } finally {
    repo.done();
  }
});

test("without MANUTENCAO=1, or with ligada not the boolean true, nothing changes", () => {
  for (const [ligada, env] of [[true, { GITHUB_ACTIONS: "true", GITHUB_WORKFLOW: "Lançar versão" }], ["false", { MANUTENCAO: "1" }], [false, { MANUTENCAO: "1" }]]) {
    const repo = fakeRepository({ ligada });
    try {
      const warnings = [];
      assert.equal(run({ root: repo.root, env, log: () => {}, warn: (l) => warnings.push(l) }), 0);
      for (const [p, text] of Object.entries(repo.files)) assert.equal(repo.read(p), text, `${JSON.stringify(ligada)} ${p}`);
      assert.equal(warnings.length, typeof ligada === "boolean" ? 0 : 1, "a ligada that is not a boolean is reported");
    } finally {
      repo.done();
    }
  }
});

test("without data/config.json the notice goes out with no contact line; without the export it fails", () => {
  const repo = fakeRepository({ config: null });
  try {
    assert.equal(run({ root: repo.root, env: { MANUTENCAO: "1" }, log: () => {}, warn: () => {} }), 0);
    assert.doesNotMatch(repo.read("index.html"), /mailto:/);
    rmSync(join(repo.root, "apps/web/out"), { recursive: true, force: true });
    assert.equal(run({ root: repo.root, env: { MANUTENCAO: "1" }, log: () => {}, warn: () => {} }), 1);
  } finally {
    repo.done();
  }
});

test("applyMaintenance without kept pages replaces every page", () => {
  const repo = fakeRepository();
  try {
    const { replaced } = applyMaintenance(join(repo.root, "apps/web/out"), "notice", []);
    assert.equal(replaced, 9);
    assert.equal(repo.read("termos.html"), "notice");
    assert.equal(repo.read("robots.txt"), repo.files["robots.txt"]);
    assert.equal(repo.read(".well-known/security.txt"), repo.files[".well-known/security.txt"]);
  } finally {
    repo.done();
  }
});
