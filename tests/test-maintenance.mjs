// Maintenance mode tests: when it acts, the bilingual notice and what changes in the exported site.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, webcrypto } from "node:crypto";
import vm from "node:vm";
import { NOTICE_FILE, applyMaintenance, filterSitemap, gateSnippet, isPreviewHash, livePages, noticePage, run, shouldApply, withGate } from "../scripts/maintenance.mjs";

test("it acts only with enabled as the boolean true and MANUTENCAO=1", () => {
  assert.equal(shouldApply({ enabled: true }, { MANUTENCAO: "1" }), true);
  // The tests of "Release" and "Validate" run the build in an Action without the variable: the real site is tested.
  assert.equal(shouldApply({ enabled: true }, { GITHUB_ACTIONS: "true", GITHUB_WORKFLOW: "Release · Lançar versão" }), false);
  assert.equal(shouldApply({ enabled: true }, { GITHUB_ACTIONS: "true", GITHUB_WORKFLOW: "Validate · Validar" }), false);
  assert.equal(shouldApply({ enabled: true }, {}), false);
  assert.equal(shouldApply({ enabled: false }, { MANUTENCAO: "1" }), false);
  for (const enabled of ["false", "true", 1, "sim"]) assert.equal(shouldApply({ enabled }, { MANUTENCAO: "1" }), false, JSON.stringify(enabled));
  assert.equal(shouldApply({}, { MANUTENCAO: "1" }), false);
});

test("the notice is in Portuguese and English, with the brand and the e-mail of the config, escaped", () => {
  const page = noticePage({ text: "Volta <logo> & já", brand: "Marca \"X\"", email: "a@b.example" });
  assert.match(page, /<html lang="pt-BR">/);
  assert.match(page, /<meta name="robots" content="noindex">/);
  assert.match(page, /<title>Em manutenção · Under maintenance · Marca &quot;X&quot;<\/title>/);
  assert.match(page, /Estamos preparando uma versão nova/);
  assert.match(page, /<span class="en" lang="en">We are preparing a new version<\/span>/);
  assert.match(page, /<p>Volta &lt;logo&gt; &amp; já<\/p>/);
  assert.match(page, /<p lang="en">The site will be back soon.<\/p>/);
  assert.match(page, /href="mailto:a@b.example"/);
  assert.match(noticePage({ textEn: "Back <soon>" }), /<p lang="en">Back &lt;soon&gt;<\/p>/);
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
  <url><loc>https://x.example/explore</loc></url>
  <url><loc>https://x.example/pt/terms</loc>
    <xhtml:link rel="alternate" hreflang="en" href="https://x.example/terms"/>
  </url>
</urlset>
`;
  const out = filterSitemap(xml, new Set(["pt/terms", "terms"]));
  assert.deepEqual([...out.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]), ["https://x.example/pt/terms"]);
  assert.match(out, /<\/urlset>/);
});

test("the live pages are every page.tsx of the legal and redirect groups, nested ones included", () => {
  const repo = fakeRepository();
  try {
    assert.deepEqual(livePages(join(repo.root, "apps/web/src/app")).sort(), ["pt/terms", "security", "termos", "terms"]);
  } finally {
    repo.done();
  }
});

/** A small exported site, with the files the real export has. */
function fakeRepository({ enabled = true, config = { brand: { name: "Specialist Agent" }, owner: { email: "hello@x.example" } } } = {}) {
  const root = mkdtempSync(join(tmpdir(), "sa-maintenance-"));
  const write = (p, text) => {
    mkdirSync(dirname(join(root, p)), { recursive: true });
    writeFileSync(join(root, p), text);
  };
  write("data/maintenance.json", JSON.stringify({ enabled, text: "Volta logo." }));
  if (config) write("data/config.json", JSON.stringify(config));
  for (const p of ["(legal-pt)/pt/terms/page.tsx", "(legal-en)/terms/page.tsx", "(legal-en)/security/page.tsx", "(redirects)/termos/page.tsx", "(site)/explore/page.tsx"]) write(`apps/web/src/app/${p}`, "");
  const files = {
    "index.html": "<!DOCTYPE html>real", "index.txt": "rsc", "404.html": "real", "_not-found.html": "real", "_not-found.txt": "rsc",
    "explore.html": "real", "explore.txt": "rsc", "explore/index.html": "real", "explore/__next._tree.txt": "rsc", "explore/__next.!KHNpdGUp/explore/__PAGE__.txt": "rsc",
    "__next._full.txt": "rsc", "__next.!KHNpdGUp/__PAGE__.txt": "rsc",
    "pt/terms.html": "legal", "pt/terms.txt": "legal-rsc", "pt/terms/index.html": "legal", "pt/terms/__next._tree.txt": "legal-rsc",
    "terms.html": "legal", "security.html": "legal", "security.txt": "legal-rsc",
    "termos.html": "redirect", "termos.txt": "redirect-rsc", "termos/index.html": "redirect",
    "robots.txt": "User-agent: *\nAllow: /\n", ".well-known/security.txt": "Contact: mailto:hello@x.example\n",
    "catalog.json": "{}", "app.json": "{}", "courses.json": "{}", "install.sh": "sh", "install.ps1": "ps", "instalar.sh": "sh", "instalar.ps1": "ps",
    "badge/install.svg": "<svg/>", "selo/instalar.svg": "<svg/>", "_next/static/a.js": "js",
    "sitemap.xml": '<urlset>\n  <url><loc>https://x.example/</loc></url>\n  <url><loc>https://x.example/pt/terms</loc></url>\n</urlset>\n',
  };
  for (const [p, text] of Object.entries(files)) write(`apps/web/out/${p}`, text);
  const read = (p) => (existsSync(join(root, "apps/web/out", p)) ? readFileSync(join(root, "apps/web/out", p), "utf8") : null);
  return { root, read, files, done: () => rmSync(root, { recursive: true, force: true }) };
}

test("with MANUTENCAO=1: pages become the notice, the legal pages, the redirects and the public files stay, the navigation data of the notice pages goes", () => {
  const repo = fakeRepository();
  try {
    const logs = [];
    assert.equal(run({ root: repo.root, env: { MANUTENCAO: "1" }, log: (l) => logs.push(l), warn: (l) => logs.push(l) }), 0);
    for (const p of ["index.html", "404.html", "_not-found.html", "explore.html", "explore/index.html"]) {
      assert.match(repo.read(p), /Under maintenance/, p);
      assert.match(repo.read(p), /mailto:hello@x.example/, p);
    }
    for (const p of ["index.txt", "_not-found.txt", "explore.txt", "explore/__next._tree.txt", "explore/__next.!KHNpdGUp/explore/__PAGE__.txt", "__next._full.txt", "__next.!KHNpdGUp/__PAGE__.txt"]) assert.equal(repo.read(p), null, p);
    const kept = ["pt/terms.html", "pt/terms.txt", "pt/terms/index.html", "pt/terms/__next._tree.txt", "terms.html", "security.html", "security.txt", "termos.html", "termos.txt", "termos/index.html"];
    const publicFiles = ["robots.txt", ".well-known/security.txt", "catalog.json", "app.json", "courses.json", "install.sh", "install.ps1", "instalar.sh", "instalar.ps1", "badge/install.svg", "selo/instalar.svg", "_next/static/a.js"];
    for (const p of [...kept, ...publicFiles]) assert.equal(repo.read(p), repo.files[p], p);
    assert.doesNotMatch(repo.read("sitemap.xml"), /<loc>https:\/\/x.example\/<\/loc>/);
    assert.match(repo.read("sitemap.xml"), /<loc>https:\/\/x.example\/pt\/terms<\/loc>/);
    assert.match(logs.join("\n"), /5 pages replaced/);
  } finally {
    repo.done();
  }
});

test("without MANUTENCAO=1, or with enabled not the boolean true, nothing changes", () => {
  for (const [enabled, env] of [[true, { GITHUB_ACTIONS: "true", GITHUB_WORKFLOW: "Release · Lançar versão" }], ["false", { MANUTENCAO: "1" }], [false, { MANUTENCAO: "1" }]]) {
    const repo = fakeRepository({ enabled });
    try {
      const warnings = [];
      assert.equal(run({ root: repo.root, env, log: () => {}, warn: (l) => warnings.push(l) }), 0);
      for (const [p, text] of Object.entries(repo.files)) assert.equal(repo.read(p), text, `${JSON.stringify(enabled)} ${p}`);
      assert.equal(warnings.length, typeof enabled === "boolean" ? 0 : 1, "an enabled that is not a boolean is reported");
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
    assert.equal(replaced, 11);
    assert.equal(repo.read("pt/terms.html"), "notice");
    assert.equal(repo.read("termos.html"), "notice");
    assert.equal(repo.read("robots.txt"), repo.files["robots.txt"]);
    assert.equal(repo.read(".well-known/security.txt"), repo.files[".well-known/security.txt"]);
  } finally {
    repo.done();
  }
});

const KEY = "test-preview-key-not-real";
const HASH = createHash("sha256").update(KEY).digest("hex");

/** Runs the gate's script in a fake browser at `url`; resolves to what happened. */
async function runGate(url, stored = null) {
  const snippet = gateSnippet(HASH);
  const open = "<script>";
  const script = snippet.slice(snippet.indexOf(open) + open.length, snippet.lastIndexOf("</" + "script>"));
  const store = new Map(stored === null ? [] : [["sa-preview", stored]]);
  const out = { covered: null, shown: false, address: url, replacedTo: null };
  const ctx = {
    URL,
    TextEncoder,
    Uint8Array,
    crypto: webcrypto,
    location: { href: url, replace: (to) => (out.replacedTo = to) },
    history: { state: null, replaceState: (_s, _t, to) => (out.address = to) },
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) },
    document: {
      getElementById: (id) => (id === "sa-gate" ? { remove: () => (out.shown = true) } : null),
      createElement: () => ({ setAttribute() {} }),
      documentElement: { style: {}, appendChild: (f) => (out.covered = f.src) },
    },
  };
  vm.runInNewContext(script, ctx);
  await new Promise((r) => setTimeout(r, 50));
  out.stored = store.get("sa-preview") ?? null;
  return out;
}

test("preview hash: only 64 lowercase hex (R14)", () => {
  assert.equal(isPreviewHash(HASH), true);
  for (const bad of [HASH.toUpperCase(), HASH.slice(1), HASH + "0", "", null, 1, "g".repeat(64)]) assert.equal(isPreviewHash(bad), false);
  assert.throws(() => gateSnippet("x"));
});

test("the gate goes right after <head>, keeps the page indexable (no noindex, no redirect, no no-script exit) and never carries the key (R15, R16)", () => {
  const html = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>X</title></head><body>real</body></html>';
  const gated = withGate(html, HASH);
  assert.ok(gated.startsWith('<!DOCTYPE html><html lang="en"><head><style id="sa-gate">html{visibility:hidden}</style><script>'));
  for (const gone of ["noindex", "<noscript", "http-equiv", "location.replace"]) assert.equal(gated.includes(gone), false, gone);
  assert.ok(gated.endsWith("<body>real</body></html>"));
  assert.equal(gated.includes(KEY), false);
  assert.ok(withGate("<p>no head</p>", HASH).endsWith("<p>no head</p>"));
});

test("the gate: no key covers the page with the notice; the right key leaves it uncovered, is remembered and leaves the address; a wrong key and off forget it (R17)", async () => {
  const notice = `/${NOTICE_FILE}`;
  let r = await runGate("https://example.org/explore");
  assert.deepEqual([r.covered, r.shown, r.replacedTo], [notice, true, null]);
  r = await runGate(`https://example.org/explore?preview=${encodeURIComponent(KEY)}&q=a#top`);
  assert.deepEqual([r.covered, r.shown, r.stored, r.address], [null, true, HASH, "/explore?q=a#top"]);
  r = await runGate("https://example.org/packs", HASH);
  assert.deepEqual([r.covered, r.shown], [null, true]);
  r = await runGate("https://example.org/packs?preview=wrong", HASH);
  assert.deepEqual([r.covered, r.stored, r.address], [notice, null, "/packs"]);
  r = await runGate("https://example.org/?preview=off", HASH);
  assert.deepEqual([r.covered, r.stored], [notice, null]);
  // An old remembered hash (the key changed) does not open the site.
  r = await runGate("https://example.org/", "0".repeat(64));
  assert.equal(r.covered, notice);
});

test("with previewHash: pages keep their content behind the gate, navigation data stays, the notice is at /maintenance.html, the legal pages as before and the sitemap whole (R15, R18)", () => {
  const root = mkdtempSync(join(tmpdir(), "sa-gate-"));
  try {
    const out = join(root, "apps", "web", "out");
    const app = join(root, "apps", "web", "src", "app");
    mkdirSync(join(app, "(legal-en)", "terms"), { recursive: true });
    writeFileSync(join(app, "(legal-en)", "terms", "page.tsx"), "");
    mkdirSync(join(out, "terms"), { recursive: true });
    mkdirSync(join(root, "data"), { recursive: true });
    writeFileSync(join(out, "index.html"), "<html><head></head><body>home</body></html>");
    writeFileSync(join(out, "explore.html"), "<html><head></head><body>explore</body></html>");
    writeFileSync(join(out, "explore.txt"), "rsc");
    writeFileSync(join(out, "terms.html"), "<html><head></head><body>terms</body></html>");
    writeFileSync(join(out, "sitemap.xml"), "<urlset>\n<url><loc>https://example.org/terms</loc></url>\n<url><loc>https://example.org/explore</loc></url>\n</urlset>");
    writeFileSync(join(root, "data", "maintenance.json"), JSON.stringify({ enabled: true, previewHash: HASH }));
    const logs = [];
    assert.equal(run({ root, env: { MANUTENCAO: "1" }, log: (m) => logs.push(m), warn: () => {} }), 0);
    const explore = readFileSync(join(out, "explore.html"), "utf8");
    assert.ok(explore.includes('<style id="sa-gate">') && explore.includes("<body>explore</body>"));
    assert.ok(existsSync(join(out, "explore.txt")));
    assert.equal(readFileSync(join(out, "terms.html"), "utf8"), "<html><head></head><body>terms</body></html>");
    assert.ok(readFileSync(join(out, NOTICE_FILE), "utf8").includes("Em manutenção"));
    assert.equal(readFileSync(join(out, NOTICE_FILE), "utf8").includes("sa-gate"), false);
    assert.equal(readFileSync(join(out, "sitemap.xml"), "utf8").includes("/explore"), true);
    assert.match(logs.join("\n"), /behind the gate/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a previewHash that is not 64 lowercase hex warns and falls back to the notice (R19)", () => {
  const root = mkdtempSync(join(tmpdir(), "sa-gate-"));
  try {
    const out = join(root, "apps", "web", "out");
    mkdirSync(out, { recursive: true });
    mkdirSync(join(root, "data"), { recursive: true });
    writeFileSync(join(out, "index.html"), "<html><head></head><body>home</body></html>");
    writeFileSync(join(root, "data", "maintenance.json"), JSON.stringify({ enabled: true, previewHash: "ABC" }));
    const warns = [];
    assert.equal(run({ root, env: { MANUTENCAO: "1" }, log: () => {}, warn: (m) => warns.push(m) }), 0);
    assert.ok(readFileSync(join(out, "index.html"), "utf8").includes("Em manutenção"));
    assert.equal(existsSync(join(out, NOTICE_FILE)), false);
    assert.match(warns.join("\n"), /previewHash/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("run reads data/maintenance.json, the repository's file: its preview hash is the gate's, and with no file nothing changes (english-names R17)", () => {
  // The repository's own config is at data/maintenance.json and reads as the mode expects.
  const real = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "data", "maintenance.json"), "utf8"));
  assert.equal(typeof real, "object");
  if ("enabled" in real) assert.equal(typeof real.enabled, "boolean");
  if (real.previewHash !== undefined) assert.ok(isPreviewHash(real.previewHash), "previewHash is 64 lowercase hex");
  const root = mkdtempSync(join(tmpdir(), "sa-gate-"));
  try {
    const out = join(root, "apps", "web", "out");
    mkdirSync(out, { recursive: true });
    mkdirSync(join(root, "data"), { recursive: true });
    const page = "<html><head></head><body>home</body></html>";
    writeFileSync(join(out, "index.html"), page);
    // No data/maintenance.json: maintenance stays off, even with MANUTENCAO=1.
    assert.equal(run({ root, env: { MANUTENCAO: "1" }, log: () => {}, warn: () => {} }), 0);
    assert.equal(readFileSync(join(out, "index.html"), "utf8"), page);
    // The repository's file, turned on: the gate carries its preview hash (or the test's when it has none).
    const hash = isPreviewHash(real.previewHash) ? real.previewHash : HASH;
    writeFileSync(join(root, "data", "maintenance.json"), JSON.stringify({ ...real, enabled: true, previewHash: hash }));
    const logs = [];
    assert.equal(run({ root, env: { MANUTENCAO: "1" }, log: (m) => logs.push(m), warn: (m) => logs.push(m) }), 0);
    assert.ok(readFileSync(join(out, "index.html"), "utf8").includes(`var H="${hash}"`));
    assert.match(logs.join("\n"), /behind the gate/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});