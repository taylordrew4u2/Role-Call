// Colour palettes for the Wardrobe & Props section: the stored shape, and a
// forgiving parser that pulls colours out of whatever the user pastes or
// uploads (hex lists, Coolors links, CSS / JSON exports, GIMP .gpl files).

export interface PaletteColor {
  /** Lower-case 6-digit hex with leading "#". */
  hex: string;
  name: string;
}

export const MAX_PALETTE_COLORS = 12;
export const MAX_COLOR_NAME = 40;

const HEX6 = /^#[0-9a-f]{6}$/;

/** Normalise "#ABC", "abc123", "#AaBbCc" to "#aabbcc"; null when not a colour. */
export function normalizeHex(input: string): string | null {
  let h = input.trim().toLowerCase().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/.test(h)) h = h.replace(/./g, (c) => c + c);
  return /^[0-9a-f]{6}$/.test(h) ? `#${h}` : null;
}

function rgbToHex(r: number, g: number, b: number): string | null {
  if ([r, g, b].some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return "#" + [r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("");
}

/** Leftover text on a line once the colour is removed, tidied into a name. */
function cleanName(raw: string): string {
  return raw
    .replace(/https?:\/\/\S*/gi, " ")
    .replace(/^[\s\-–—:;,=|"'`{}()[\]$@]+|[\s\-–—:;,=|"'`{}()[\]]+$/g, "")
    .replace(/^--/, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_COLOR_NAME);
}

/**
 * Pull colours out of free text. Understands, per line:
 *   #1a2b3c / #abc                 (anywhere, with an optional name beside it)
 *   264653-2a9d8f-e9c46a           (Coolors-style runs, incl. inside a URL)
 *   rgb(38, 70, 83)
 *   38 70 83  Deep teal            (GIMP .gpl rows)
 *   a bare 6-digit hex on its own line
 * Duplicates are dropped and the result is capped at MAX_PALETTE_COLORS.
 */
export function parsePalette(text: string): PaletteColor[] {
  const out: PaletteColor[] = [];
  const push = (hex: string | null, name = "") => {
    if (!hex || out.length >= MAX_PALETTE_COLORS) return;
    if (out.some((c) => c.hex === hex)) return;
    out.push({ hex, name: cleanName(name) });
  };

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    // Coolors-style run of bare hex codes joined by dashes (often in a URL).
    const run = line.match(/(?<![0-9a-z])[0-9a-f]{6}(?:-[0-9a-f]{6})+(?![0-9a-z])/i);
    if (run) {
      for (const h of run[0].split("-")) push(normalizeHex(h));
      continue;
    }

    const hashes = [...line.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-z])/gi)];
    if (hashes.length > 0) {
      // A name only makes sense when the line carries a single colour.
      const name = hashes.length === 1 ? line.replace(hashes[0][0], " ") : "";
      for (const m of hashes) push(normalizeHex(m[1]), name);
      continue;
    }

    const rgbs = [...line.matchAll(/rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})[^)]*\)/gi)];
    if (rgbs.length > 0) {
      const name = rgbs.length === 1 ? line.replace(rgbs[0][0], " ") : "";
      for (const m of rgbs) push(rgbToHex(+m[1], +m[2], +m[3]), name);
      continue;
    }

    const gpl = line.match(/^(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})(?:\s+(.*))?$/);
    if (gpl) {
      push(rgbToHex(+gpl[1], +gpl[2], +gpl[3]), gpl[4] ?? "");
      continue;
    }

    if (/^[0-9a-f]{6}$/i.test(line)) push(normalizeHex(line));
  }
  return out;
}

/** Validate a palette coming from a request body. Null when malformed. */
export function sanitizePalette(input: unknown): PaletteColor[] | null {
  if (!Array.isArray(input) || input.length > MAX_PALETTE_COLORS) return null;
  const out: PaletteColor[] = [];
  for (const entry of input) {
    if (!entry || typeof entry !== "object") return null;
    const { hex, name } = entry as Record<string, unknown>;
    if (typeof hex !== "string" || !HEX6.test(hex.toLowerCase())) return null;
    if (name !== undefined && typeof name !== "string") return null;
    out.push({ hex: hex.toLowerCase(), name: (name ?? "").trim().slice(0, MAX_COLOR_NAME) });
  }
  return out;
}

/** Black or white, whichever reads better on top of `hex`. */
export function readableOn(hex: string): "#000000" | "#ffffff" {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? "#000000" : "#ffffff";
}

/**
 * Pick up to `count` distinct dominant colours from RGBA pixel data (as
 * returned by canvas getImageData). Pixels are grouped into coarse buckets,
 * the fullest buckets win, and near-duplicates of an already chosen colour are
 * skipped so the result spans the image rather than five shades of one wall.
 */
export function dominantColors(data: Uint8ClampedArray, count = 6): string[] {
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue; // transparent
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.n++; bucket.r += r; bucket.g += g; bucket.b += b;
    } else buckets.set(key, { n: 1, r, g, b });
  }
  const ranked = [...buckets.values()]
    .sort((a, b) => b.n - a.n)
    .map((k) => [Math.round(k.r / k.n), Math.round(k.g / k.n), Math.round(k.b / k.n)]);

  const picked: number[][] = [];
  for (const minDistance of [80, 48, 24]) {
    for (const c of ranked) {
      if (picked.length >= count) break;
      const far = picked.every(
        (p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) >= minDistance
      );
      if (far) picked.push(c);
    }
    if (picked.length >= count) break;
  }
  return picked.map(([r, g, b]) => rgbToHex(r, g, b)!).filter(Boolean);
}
