// Pack covers (docs/specs/site/pack-cover.md): the files in apps/web/public/covers, their check and the cover of each pack.
// The data build reads the folder once (readCovers) and hands the list to the catalog check and to the public catalog;
// nothing here reads the network, and only the first bytes of each file are read.
import { closeSync, existsSync, openSync, readSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const COVERS_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "apps", "web", "public", "covers");
export const COVER_WIDTH = 1200;
export const COVER_HEIGHT = 630;
/** 200 KB, as a file manager counts it. */
export const COVER_MAX_BYTES = 200 * 1024;
/** The site address of the covers folder. */
const COVERS_ROUTE = "/covers";
const THEME_PREFIX = "theme-";
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** The signature (8 bytes), then the first chunk: its length (4), its name "IHDR" (4), the width (4) and the height (4). */
const PNG_HEAD = 24;

/** The width and the height a PNG declares in its first bytes, or null when the bytes are not the start of a PNG. */
export function pngSize(head) {
  if (!Buffer.isBuffer(head) || head.length < PNG_HEAD || !head.subarray(0, 8).equals(PNG_SIGNATURE) || head.toString("latin1", 12, 16) !== "IHDR") return null;
  return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
}

function firstBytes(path, bytes) {
  const head = Buffer.alloc(PNG_HEAD);
  if (!bytes) return head.subarray(0, 0);
  const fd = openSync(path, "r");
  try {
    return head.subarray(0, readSync(fd, head, 0, PNG_HEAD, 0));
  } finally {
    closeSync(fd);
  }
}

/**
 * What is in the covers folder, in name order: the name, the weight in bytes, the first bytes and whether it is a file.
 * A name that starts with a dot is not a cover (the system writes those by itself) and a missing folder has no cover.
 */
export function readCovers(dir = COVERS_DIR) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => !name.startsWith("."))
    .sort()
    .map((name) => {
      const stat = statSync(join(dir, name));
      const file = stat.isFile();
      return { name, bytes: file ? stat.size : 0, head: file ? firstBytes(join(dir, name), stat.size) : Buffer.alloc(0), file };
    });
}

const themesOf = (catalogo) => (catalogo?.temas && typeof catalogo.temas === "object" ? Object.keys(catalogo.temas) : []);
const packIdsOf = (catalogo) => (Array.isArray(catalogo?.pacotes) ? catalogo.pacotes.map((p) => p?.id).filter((id) => typeof id === "string") : []);

/**
 * The problems of the covers (pack-cover R2): a name that is not `<pack id>.png` nor `theme-<theme>.png`, an image that is
 * not 1200 by 630, a file over 200 KB or one that is not a PNG. A pack whose id is a theme cover name is refused too:
 * its cover and the theme's would be the same file.
 */
export function coverProblems(covers, catalogo) {
  const themes = themesOf(catalogo);
  const packs = new Set(packIdsOf(catalogo));
  const errors = [];
  for (const id of packs) {
    const theme = id.startsWith(THEME_PREFIX) ? id.slice(THEME_PREFIX.length) : "";
    if (theme && themes.includes(theme)) errors.push(`pack ${id}: the id is the cover name of the theme "${theme}" (covers/${id}.png); pick another id`);
  }
  for (const cover of covers) {
    const where = `covers/${cover.name}`;
    if (!cover.file) {
      errors.push(`${where}: a cover is a file, not a folder`);
      continue;
    }
    if (!cover.name.endsWith(".png")) {
      errors.push(`${where}: a cover is a .png file, with the extension in lowercase`);
      continue;
    }
    const base = cover.name.slice(0, -4);
    const isTheme = base.startsWith(THEME_PREFIX) && themes.includes(base.slice(THEME_PREFIX.length));
    if (!packs.has(base) && !isTheme) errors.push(`${where}: the name is neither a pack id nor theme-<theme> (themes: ${themes.join(", ")})`);
    const size = pngSize(cover.head);
    if (!size) errors.push(`${where}: not a PNG image`);
    else if (size.width !== COVER_WIDTH || size.height !== COVER_HEIGHT) errors.push(`${where}: ${size.width} by ${size.height} pixels; a cover is ${COVER_WIDTH} by ${COVER_HEIGHT}`);
    if (cover.bytes > COVER_MAX_BYTES) errors.push(`${where}: ${Math.ceil(cover.bytes / 1024)} KB; the limit is ${COVER_MAX_BYTES / 1024} KB`);
  }
  return errors;
}

/**
 * The cover of a pack, as a site address (pack-cover R3): its own file, otherwise its theme's, otherwise none (the screens
 * then show the default image). `names` is the set of file names in the covers folder.
 */
export function coverOf(pack, names) {
  for (const name of [`${pack.id}.png`, `${THEME_PREFIX}${pack.tema}.png`]) if (names.has(name)) return `${COVERS_ROUTE}/${name}`;
  return undefined;
}

/** The names of the files that can be a cover, for coverOf. */
export const coverNames = (covers) => new Set((covers || []).filter((c) => c.file && c.name.endsWith(".png")).map((c) => c.name));
