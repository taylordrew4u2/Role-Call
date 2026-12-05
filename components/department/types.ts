import type { DepartmentItem } from "@/lib/db/schema";
import type { CastSizes, Department, ItemStatus } from "@/lib/department";

/** A wardrobe / prop item as the board holds it (timestamps dropped). */
export type Item = Omit<DepartmentItem, "createdAt" | "updatedAt" | "projectId">;

export interface SceneLite {
  id: number;
  sceneNumber: string;
  heading: string;
}

export interface DayLite {
  id: number;
  dayNumber: number;
  shootDate: string | null;
  location: string | null;
  callTime: string | null;
}

export interface CastLite {
  memberId: number;
  displayName: string;
  character: string | null;
  /** Name their wardrobe is filed under: the character, else the actor. */
  wardrobeName: string;
}

export interface PersonLite {
  memberId: number;
  displayName: string;
  isYou: boolean;
}

export interface LeadRole {
  roleId: number;
  roleName: string;
  duties: string[];
  lead: PersonLite | null;
  backup: PersonLite | null;
}

export interface BoardData {
  projectId: number;
  /** Today's date (YYYY-MM-DD) from the server, so render output is stable. */
  today: string;
  leads: Record<Department, LeadRole[]>;
  youLead: Record<Department, boolean>;
  canEdit: Record<Department, boolean>;
  scenes: SceneLite[];
  /** Shoot day ids each scene is scheduled on (via its shots). */
  sceneDays: Record<number, number[]>;
  days: DayLite[];
  cast: CastLite[];
}

export type SizesByMember = Record<number, CastSizes>;

export const STATUS_STYLES: Record<ItemStatus, string> = {
  needed: "bg-red-50 text-red-700 border-red-200",
  sourcing: "bg-amber-50 text-amber-800 border-amber-200",
  acquired: "bg-sky-50 text-sky-700 border-sky-200",
  ready: "bg-emerald-50 text-emerald-700 border-emerald-200",
  returned: "bg-slate-100 text-slate-600 border-slate-200",
};

export const selectClass =
  "flex h-11 sm:h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 disabled:opacity-50";

export const textareaClass =
  "flex w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 disabled:opacity-50";

export function sceneLabel(s: SceneLite): string {
  return s.sceneNumber ? `Sc. ${s.sceneNumber}` : s.heading;
}

export function sameName(a: string | null | undefined, b: string | null | undefined): boolean {
  return (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();
}

/** Short date like "Sat, Dec 5" from YYYY-MM-DD. */
export function shortDate(iso: string | null): string {
  if (!iso) return "Date TBD";
  const d = new Date(iso + "T12:00:00");
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

/** Whole days from `from` to `to` (both YYYY-MM-DD); negative when `to` is past. */
export function daysBetween(from: string, to: string): number {
  const a = Date.parse(from + "T12:00:00");
  const b = Date.parse(to + "T12:00:00");
  return Math.round((b - a) / 86_400_000);
}
