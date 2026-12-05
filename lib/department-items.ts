import {
  CATEGORIES,
  ITEM_SOURCES,
  ITEM_STATUSES,
  type Department,
} from "@/lib/department";

// Validates and normalises the editable fields of a wardrobe / prop item coming
// from a request body. Only known fields are copied, so a client can never set
// projectId, department (after creation), or timestamps.

const TEXT_LIMITS = {
  name: 120,
  category: 60,
  description: 2000,
  character: 120,
  sourceDetail: 500,
  size: 60,
  continuityNotes: 4000,
  notes: 4000,
  referenceUrl: 1000,
  returnTo: 200,
} as const;

type TextField = keyof typeof TEXT_LIMITS;

export interface ItemFields {
  name?: string;
  category?: string | null;
  description?: string | null;
  character?: string | null;
  sceneIds?: number[];
  /** Per-scene continuity notes to set, keyed by scene id. */
  sceneContinuity?: Record<string, string>;
  status?: string;
  source?: string | null;
  sourceDetail?: string | null;
  quantity?: number;
  backups?: number;
  size?: string | null;
  estimatedCostCents?: number | null;
  actualCostCents?: number | null;
  isHero?: boolean;
  needsCare?: boolean;
  continuityNotes?: string | null;
  notes?: string | null;
  referenceUrl?: string | null;
  returnBy?: string | null;
  returnTo?: string | null;
  sortOrder?: number;
}

type Result =
  | { ok: true; fields: ItemFields; clearedScenes: string[] }
  | { ok: false; error: string };

export const MAX_SCENE_CONTINUITY = 1000;

const MAX_CENTS = 100_000_000; // $1M — far past any real line item

function intInRange(v: unknown, min: number, max: number): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  if (!Number.isInteger(n) || n < min || n > max) return null;
  return n;
}

export function sanitizeItemInput(
  body: Record<string, unknown>,
  department: Department,
  validSceneIds: Set<number>
): Result {
  const out: ItemFields = {};
  // Scenes whose continuity note was blanked — removed rather than stored empty.
  const clearedScenes: string[] = [];

  for (const field of Object.keys(TEXT_LIMITS) as TextField[]) {
    if (!(field in body)) continue;
    const raw = body[field];
    if (raw !== null && typeof raw !== "string") {
      return { ok: false, error: `${field} must be text` };
    }
    const value = (raw ?? "").trim().slice(0, TEXT_LIMITS[field]);
    if (field === "name") {
      if (!value) return { ok: false, error: "Give the item a name" };
      out.name = value;
    } else {
      out[field] = value || null;
    }
  }

  if (out.referenceUrl && !/^https?:\/\//i.test(out.referenceUrl)) {
    return { ok: false, error: "Reference link must start with http:// or https://" };
  }
  if (out.category && !CATEGORIES[department].includes(out.category)) {
    return { ok: false, error: "Unknown category" };
  }

  if ("status" in body) {
    if (!(ITEM_STATUSES as readonly unknown[]).includes(body.status)) {
      return { ok: false, error: "Unknown status" };
    }
    out.status = body.status as string;
  }
  if ("source" in body) {
    if (body.source === null || body.source === "") out.source = null;
    else if ((ITEM_SOURCES as readonly unknown[]).includes(body.source)) {
      out.source = body.source as string;
    } else return { ok: false, error: "Unknown source" };
  }

  if ("sceneIds" in body) {
    if (!Array.isArray(body.sceneIds)) return { ok: false, error: "sceneIds must be a list" };
    // Silently drop ids that are not scenes of this project (e.g. deleted since).
    out.sceneIds = [...new Set(body.sceneIds)].filter(
      (id): id is number => typeof id === "number" && validSceneIds.has(id)
    );
  }

  if ("sceneContinuity" in body) {
    const raw = body.sceneContinuity;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return { ok: false, error: "sceneContinuity must be notes keyed by scene" };
    }
    const notes: Record<string, string> = {};
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof value !== "string") return { ok: false, error: "Continuity notes must be text" };
      // Ignore scenes that are not part of this project (e.g. deleted since).
      if (!/^\d+$/.test(key) || !validSceneIds.has(Number(key))) continue;
      const text = value.trim().slice(0, MAX_SCENE_CONTINUITY);
      if (text) notes[key] = text;
      else clearedScenes.push(key);
    }
    out.sceneContinuity = notes;
  }

  if ("quantity" in body) {
    const n = intInRange(body.quantity, 1, 9999);
    if (n === null) return { ok: false, error: "Quantity must be a whole number, 1 or more" };
    out.quantity = n;
  }
  if ("backups" in body) {
    const n = intInRange(body.backups, 0, 9999);
    if (n === null) return { ok: false, error: "Backups must be a whole number, 0 or more" };
    out.backups = n;
  }
  for (const field of ["estimatedCostCents", "actualCostCents"] as const) {
    if (!(field in body)) continue;
    if (body[field] === null || body[field] === "") {
      out[field] = null;
      continue;
    }
    const n = intInRange(body[field], 0, MAX_CENTS);
    if (n === null) return { ok: false, error: "Cost must be a positive amount" };
    out[field] = n;
  }
  if ("sortOrder" in body) {
    const n = intInRange(body.sortOrder, 0, 1_000_000);
    if (n === null) return { ok: false, error: "Invalid sort order" };
    out.sortOrder = n;
  }

  for (const field of ["isHero", "needsCare"] as const) {
    if (!(field in body)) continue;
    if (typeof body[field] !== "boolean") return { ok: false, error: `${field} must be true or false` };
    out[field] = body[field] as boolean;
  }

  if ("returnBy" in body) {
    const v = body.returnBy;
    if (v === null || v === "") out.returnBy = null;
    else if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v))) {
      out.returnBy = v;
    } else return { ok: false, error: "Return date must be a valid date" };
  }

  return { ok: true, fields: out, clearedScenes };
}
