// What git keeps in a tree in place of a file's real text (docs/specs/operations/scan-links.md): the target of a
// symbolic link, the pointer of a Git LFS file and the commit of a submodule. A clone puts the real text on the computer,
// so the scan reads what a link leads to and counts the rest as not read. Nothing here clones, writes or runs anything.
import { posix } from "node:path";

/** Links followed at most in one tree, links followed for one path, and files behind links. Past them, a link is not read. */
const MAX_LINKS = 2000;
const MAX_HOPS = 40;
const MAX_LINKED_FILES = 20000;
/** No system opens a longer path. */
const MAX_TARGET = 4096;

/** The files and links of `git ls-tree -r -z`; `size` is NaN without `-l`, which downloads the blobs the clone left out. */
export function parseTree(out) {
  const tree = [];
  for (const line of out.split("\0")) {
    const m = /^(\d+) blob ([0-9a-f]+)(?:\s+(\d+|-))?\t(.+)$/s.exec(line);
    if (m) tree.push({ blob: m[2], size: Number(m[3]), caminho: m[4], link: m[1] === "120000" });
  }
  return tree;
}

/** The paths of the submodules of `git ls-tree -r -z`, with or without `-l`. */
export const submodulesOf = (out) => out.split("\0").map((line) => /^160000 commit [0-9a-f]+(?:\s+-)?\t(.+)$/s.exec(line)?.[1]).filter(Boolean);

const LFS_MAX = 1024;
const LFS_POINTER = /^\s*version\s+https?:\/\/\S*(?:git-lfs|hawser|git-media)/;
/** Whether the text is a Git LFS pointer: up to 1,024 bytes, as Git LFS itself decides. The real file is stored elsewhere. */
export const isLfsPointer = (text) => Buffer.byteLength(text) <= LFS_MAX && LFS_POINTER.test(text);

const parentOf = (p) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
const joined = (dir, name) => (dir ? `${dir}/${name}` : name);

/** Finds a path by its exact name or, as on Windows and macOS, by its name in another case. */
function byName(entries) {
  const exact = new Map(entries);
  const lower = new Map();
  for (const [p, v] of entries) if (!lower.has(p.toLowerCase())) lower.set(p.toLowerCase(), v);
  return (p) => exact.get(p) ?? lower.get(p.toLowerCase());
}

/**
 * Follows every symbolic link of a tree (`parseTree`), as the disk of a clone does. `read` gives the text of a blob or null.
 * Returns `files`, one `{ caminho, blob, size, to }` per file a link puts at another path (the link itself, or each file
 * behind a linked folder; `to` is the file's own path), and `unread`, one `{ caminho, link }` per path that leads out of the
 * repository, into a submodule, in circles or past the limits: `link` is the link's own path, `caminho` the one it is seen
 * at. A link to a file that does not exist brings nothing: there is no text to read.
 * `first` says which links go first, so the limits do not leave them out.
 */
export async function followLinks(tree, { submodules = [], read, first = () => false }) {
  const links = tree.filter((a) => a.link).sort((a, b) => Number(first(b.caminho)) - Number(first(a.caminho)));
  const files = [];
  const unread = [];
  if (!links.length) return { files, unread };
  const targets = [];
  for (const [n, a] of links.entries()) targets.push([a.caminho, n < MAX_LINKS && !(a.size > MAX_TARGET) ? await read(a) : null]);
  const targetOf = byName(targets);
  const fileAt = byName(tree.filter((a) => !a.link).map((a) => [a.caminho, a]));
  // The content of each folder, submodules included.
  const folders = new Map([["", []]]);
  const folder = (dir) => {
    if (!folders.has(dir)) {
      folders.set(dir, []);
      folder(parentOf(dir)).push({ caminho: dir, folder: true });
    }
    return folders.get(dir);
  };
  for (const a of tree) folder(parentOf(a.caminho)).push(a);
  for (const p of submodules) folder(parentOf(p)).push({ caminho: p, submodule: true });
  const folderAt = byName([...folders.keys()].map((d) => [d, { dir: d }]));
  const subs = submodules.map((p) => p.toLowerCase());

  // The path once every link on the way is followed, folder by folder; null when it leaves the repository or never ends.
  const walk = (path, clean) => {
    const todo = path.split("/");
    const at = [];
    for (let hops = 0; todo.length; ) {
      const name = todo.shift();
      if (!name || name === ".") continue;
      if (name === "..") {
        if (!at.length) return null;
        at.pop();
        continue;
      }
      at.push(name);
      const target = targetOf(at.join("/"));
      if (target === undefined) continue;
      if (target === null || ++hops > MAX_HOPS || /^([\\/]|[a-z]:)/i.test(target)) return null;
      at.pop();
      todo.unshift(...clean(target).replace(/\\/g, "/").split("/"));
    }
    return at.join("/");
  };
  // `{ file }`, `{ dir }`, `{ out: true }`, or `{}` when nothing is there.
  const locate = (path) => {
    let last = {};
    // Some tools write the target with a line break at the end, which is not part of the name.
    for (const clean of [(t) => t, (t) => t.replace(/[\r\n]+$/, "")]) {
      const p = walk(path, clean);
      if (p === null) return { out: true };
      const file = fileAt(p);
      if (file) return { file };
      const dir = folderAt(p);
      if (dir) return dir;
      if (subs.some((s) => p.toLowerCase() === s || p.toLowerCase().startsWith(`${s}/`))) last = { out: true };
    }
    return last;
  };

  // Puts at `seen` what is in `path`. `chain` has the linked folders open on the way: one inside itself ends there.
  const put = (seen, path, link, chain) => {
    const here = locate(path);
    if (here.out || (here.file && files.length >= MAX_LINKED_FILES)) unread.push({ caminho: seen, link });
    else if (here.file) files.push({ caminho: seen, blob: here.file.blob, size: here.file.size, to: here.file.caminho });
    else if (here.dir !== undefined && !chain.includes(here.dir)) open(seen, here.dir, link, [...chain, here.dir]);
  };
  const open = (seen, dir, link, chain) => {
    for (const a of folders.get(dir)) {
      if (files.length >= MAX_LINKED_FILES) return void unread.push({ caminho: seen, link });
      const name = joined(seen, a.caminho.slice(dir ? dir.length + 1 : 0));
      if (a.folder) open(name, a.caminho, link, chain);
      else if (a.submodule) unread.push({ caminho: name, link: a.caminho });
      else put(name, a.caminho, a.link ? a.caminho : link, chain);
    }
  };
  for (const a of links) put(a.caminho, a.caminho, a.caminho, []);
  return { files, unread };
}

/**
 * The paths named in the plugin manifests read (`{ caminho, texto }`, a marketplace.json or a plugin.json), relative to the
 * repository: a plugin's folder and the folders and files it declares.
 */
export function namedPaths(manifests) {
  const out = new Set();
  for (const { caminho, texto } of manifests) {
    let data;
    try {
      data = JSON.parse(texto.replace(/^\uFEFF/, ""));
    } catch {
      continue;
    }
    const root = parentOf(parentOf(caminho));
    const base = data?.metadata?.pluginRoot;
    const roots = [root, ...(typeof base === "string" ? [posix.join(root || ".", base)] : [])];
    const visit = (v) => {
      if (typeof v === "string" && v.length <= MAX_TARGET && !/^\w+:/.test(v)) for (const r of roots) out.add(posix.join(r || ".", v).replace(/\/$/, ""));
      else if (v && typeof v === "object") for (const x of Object.values(v)) visit(x);
    };
    visit(data);
  }
  return out;
}
