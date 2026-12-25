// The small WebP copies of the pack covers (docs/specs/site/pack-cover.md R9): the screens use them, and the 1200 by 630
// PNG stays for the share images and the manager. Made before dev and build, never versioned.
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

/** The widths of the copies, in pixels. COVER_WIDTHS of src/lib/seo.ts is the same list (a test keeps them equal). */
export const WIDTHS = [400, 800, 1200];

/** The file name of one copy: `agencia-400.webp`. */
export const copyName = (id, width) => `${id}-${width}.webp`;

/** Writes the copies that are missing or older than their PNG, and removes the ones of a cover that left. */
export async function makeCoverSizes(from, to) {
  mkdirSync(to, { recursive: true });
  const ids = readdirSync(from).filter((f) => /^[^.].*\.png$/.test(f)).map((f) => f.slice(0, -4));
  const wanted = new Set(ids.flatMap((id) => WIDTHS.map((w) => copyName(id, w))));
  for (const f of readdirSync(to)) if (!wanted.has(f)) rmSync(join(to, f), { recursive: true, force: true });
  let made = 0;
  for (const id of ids) {
    const source = join(from, `${id}.png`);
    for (const width of WIDTHS) {
      const file = join(to, copyName(id, width));
      if (existsSync(file) && statSync(file).mtimeMs >= statSync(source).mtimeMs) continue;
      await sharp(source).resize({ width }).webp({ quality: 80 }).toFile(file);
      made++;
    }
  }
  return made;
}
