"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Package,
  Plus,
  Shirt,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/Toaster";
import { cn } from "@/lib/utils";
import {
  CHECKLISTS,
  DEPARTMENTS,
  DEPARTMENT_LABELS,
  DEPARTMENT_ROLE_NAMES,
  checklistKey,
  formatCents,
  type CastSizes,
  type Department,
  type ItemStatus,
} from "@/lib/department";
import type { PaletteColor } from "@/lib/palette";
import { ContinuityView } from "./ContinuityView";
import { ItemDialog, type ItemDraft } from "./ItemDialog";
import { PaletteStrip } from "./Palette";
import { ScanDialog } from "./ScanDialog";
import {
  BriefView,
  CharactersView,
  ChecklistView,
  DaysView,
  ItemsView,
  ScenesView,
  SizesView,
} from "./views";
import { daysBetween, sameName, type BoardData, type Item, type SizesByMember } from "./types";

interface Props {
  data: BoardData;
  initialItems: Item[];
  initialChecklist: Record<string, boolean>;
  initialBriefs: Record<string, string>;
  initialPalettes: Record<string, PaletteColor[]>;
  initialSizes: SizesByMember;
}

type ViewId = "items" | "scenes" | "continuity" | "characters" | "days" | "checklist" | "sizes" | "brief";

interface Flag {
  level: "warn" | "info";
  title: string;
  detail?: string;
}

const DEPT_ICONS = { wardrobe: Shirt, props: Package };

/** Attention items shown before "Show more". */
const FLAGS_SHOWN = 3;

/** Up to `max` names, then "+N more". */
function listNames(names: string[], max = 4): string {
  if (names.length <= max) return names.join(", ");
  return `${names.slice(0, max).join(", ")} +${names.length - max} more`;
}

export function DepartmentBoard({
  data,
  initialItems,
  initialChecklist,
  initialBriefs,
  initialPalettes,
  initialSizes,
}: Props) {
  const { projectId } = data;
  const api = `/api/projects/${projectId}/department`;

  // Open on the department the viewer is in charge of.
  const [dept, setDept] = useState<Department>(
    data.youLead.props && !data.youLead.wardrobe ? "props" : "wardrobe"
  );
  const [view, setView] = useState<ViewId>("items");
  const [items, setItems] = useState(initialItems);
  const [checked, setChecked] = useState(initialChecklist);
  const [briefs, setBriefs] = useState(initialBriefs);
  const [palettes, setPalettes] = useState(initialPalettes);
  const [sizes, setSizes] = useState(initialSizes);
  const [editing, setEditing] = useState<ItemDraft | null>(null);
  const [scanning, setScanning] = useState(false);
  const [showAllFlags, setShowAllFlags] = useState(false);

  const canEdit = data.canEdit[dept];
  const leadRoles = data.leads[dept];
  const label = DEPARTMENT_LABELS[dept];
  const deptItems = useMemo(() => items.filter((i) => i.department === dept), [items, dept]);

  // ----- API calls ---------------------------------------------------------

  async function call(path: string, method: string, body?: unknown) {
    try {
      const res = await fetch(`${api}${path}`, {
        method,
        headers: body === undefined ? undefined : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(json.error || "Something went wrong. Please try again.", "error");
        return null;
      }
      return json;
    } catch {
      toast("Network error. Please try again.", "error");
      return null;
    }
  }

  async function saveItem(fields: Record<string, unknown>, id?: number): Promise<boolean> {
    const saved: Item | null =
      id === undefined
        ? await call("/items", "POST", fields)
        : await call(`/items/${id}`, "PATCH", fields);
    if (!saved) return false;
    setItems((prev) =>
      id === undefined ? [...prev, saved] : prev.map((i) => (i.id === id ? saved : i))
    );
    toast(id === undefined ? `Added ${saved.name}.` : "Saved.");
    return true;
  }

  async function deleteItem(id: number): Promise<boolean> {
    const ok = await call(`/items/${id}`, "DELETE");
    if (!ok) return false;
    setItems((prev) => prev.filter((i) => i.id !== id));
    toast("Deleted.");
    return true;
  }

  async function changeStatus(item: Item, status: ItemStatus) {
    const before = item.status;
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, status } : i)));
    const saved = await call(`/items/${item.id}`, "PATCH", { status });
    if (!saved) {
      setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, status: before } : i)));
    }
  }

  /** Save how an item looks in one scene; other scenes' notes are untouched. */
  async function saveSceneNote(item: Item, sceneId: number, text: string): Promise<boolean> {
    const saved: Item | null = await call(`/items/${item.id}`, "PATCH", {
      sceneContinuity: { [sceneId]: text },
    });
    if (!saved) return false;
    setItems((prev) => prev.map((i) => (i.id === saved.id ? saved : i)));
    return true;
  }

  async function addMany(newItems: Record<string, unknown>[]): Promise<boolean> {
    const created: Item[] | null = await call("/items", "POST", { items: newItems });
    if (!created) return false;
    setItems((prev) => [...prev, ...created]);
    toast(`Added ${created.length} item${created.length !== 1 ? "s" : ""} from the script.`);
    return true;
  }

  async function toggleTask(taskKey: string, done: boolean) {
    const key = checklistKey(dept, taskKey);
    setChecked((prev) => ({ ...prev, [key]: done }));
    const ok = await call("/state", "PATCH", { department: dept, taskKey, done });
    if (!ok) setChecked((prev) => ({ ...prev, [key]: !done }));
  }

  async function saveBrief(brief: string): Promise<boolean> {
    const department = dept;
    const ok = await call("/state", "PATCH", { department, brief });
    if (!ok) return false;
    setBriefs((prev) => ({ ...prev, [department]: brief }));
    toast("Brief saved.");
    return true;
  }

  async function savePalette(palette: PaletteColor[]): Promise<boolean> {
    const department = dept;
    const saved = await call("/state", "PATCH", { department, palette });
    if (!saved) return false;
    setPalettes((prev) => ({ ...prev, [department]: palette }));
    return true;
  }

  async function saveSizes(memberId: number, value: CastSizes): Promise<boolean> {
    const saved = await call(`/sizes/${memberId}`, "PUT", value);
    if (!saved) return false;
    setSizes((prev) => ({ ...prev, [memberId]: saved.sizes }));
    return true;
  }

  // ----- Derived numbers ---------------------------------------------------

  const stats = useMemo(() => {
    const total = deptItems.length;
    const ready = deptItems.filter((i) => i.status === "ready" || i.status === "returned").length;
    const open = deptItems.filter((i) => i.status === "needed" || i.status === "sourcing").length;
    const estimated = deptItems.reduce((sum, i) => sum + (i.estimatedCostCents ?? 0), 0);
    const actual = deptItems.reduce((sum, i) => sum + (i.actualCostCents ?? 0), 0);
    const toReturn = deptItems.filter(
      (i) =>
        i.status !== "returned" &&
        (i.returnBy || i.source === "rent" || i.source === "borrow" || i.source === "actor")
    ).length;
    const tasks = CHECKLISTS[dept].flatMap((p) => p.tasks);
    const tasksDone = tasks.filter((t) => checked[checklistKey(dept, t.key)]).length;
    return { total, ready, open, estimated, actual, toReturn, tasks: tasks.length, tasksDone };
  }, [deptItems, checked, dept]);

  const flags = useMemo<Flag[]>(() => {
    const out: Flag[] = [];
    const names = (list: Item[]) => listNames(list.map((i) => i.name));
    const dayById = new Map(data.days.map((d) => [d.id, d]));
    const plural = (n: number, one: string, many = one + "s") => (n === 1 ? one : many);

    // Earliest upcoming shoot date an item is needed on.
    const nextNeeded = (i: Item): number | null => {
      let best: number | null = null;
      for (const sceneId of i.sceneIds) {
        for (const dayId of data.sceneDays[sceneId] ?? []) {
          const date = dayById.get(dayId)?.shootDate;
          if (!date) continue;
          const away = daysBetween(data.today, date);
          if (away >= 0 && (best === null || away < best)) best = away;
        }
      }
      return best;
    };

    const notInHand = deptItems.filter((i) => i.status === "needed" || i.status === "sourcing");
    const soon = notInHand.filter((i) => {
      const away = nextNeeded(i);
      return away !== null && away <= 3;
    });
    if (soon.length > 0) {
      out.push({
        level: "warn",
        title: `${soon.length} ${plural(soon.length, "item")} shooting within 3 days and not in hand`,
        detail: names(soon),
      });
    }

    const unready = deptItems.filter((i) => i.status === "acquired" && (nextNeeded(i) ?? 99) <= 1);
    if (unready.length > 0) {
      out.push({
        level: "warn",
        title: `${unready.length} ${plural(unready.length, "item")} needed by tomorrow but not set-ready`,
        detail: names(unready),
      });
    }

    const overdue = deptItems.filter(
      (i) => i.status !== "returned" && i.returnBy && daysBetween(data.today, i.returnBy) < 0
    );
    if (overdue.length > 0) {
      out.push({
        level: "warn",
        title: `${overdue.length} ${plural(overdue.length, "return")} overdue`,
        detail: names(overdue),
      });
    }
    const dueSoon = deptItems.filter((i) => {
      if (i.status === "returned" || !i.returnBy) return false;
      const away = daysBetween(data.today, i.returnBy);
      return away >= 0 && away <= 3;
    });
    if (dueSoon.length > 0) {
      out.push({
        level: "warn",
        title: `${dueSoon.length} ${plural(dueSoon.length, "return")} due within 3 days`,
        detail: names(dueSoon),
      });
    }

    const heroNoBackup = deptItems.filter((i) => i.isHero && i.backups === 0);
    if (heroNoBackup.length > 0) {
      out.push({
        level: "warn",
        title: `${heroNoBackup.length} hero ${plural(heroNoBackup.length, "item")} with no backup`,
        detail: `${names(heroNoBackup)} — if it breaks or stains, the shoot stops.`,
      });
    }

    const careNoBackup = deptItems.filter((i) => i.needsCare && !i.isHero && i.backups === 0);
    if (dept === "wardrobe" && careNoBackup.length > 0) {
      out.push({
        level: "warn",
        title: `${careNoBackup.length} ${plural(careNoBackup.length, "piece")} that ${plural(careNoBackup.length, "gets", "get")} damaged on camera with no duplicate`,
        detail: names(careNoBackup),
      });
    }
    const hazards = deptItems.filter((i) => i.needsCare && i.status !== "returned");
    if (dept === "props" && hazards.length > 0) {
      out.push({
        level: "warn",
        title: `${hazards.length} safety-sensitive ${plural(hazards.length, "prop")}`,
        detail: `${names(hazards)} — brief the 1st AD and Safety Person before each is used.`,
      });
    }

    const noReturnDate = deptItems.filter(
      (i) =>
        i.status !== "returned" && !i.returnBy && (i.source === "rent" || i.source === "borrow")
    );
    if (noReturnDate.length > 0) {
      out.push({
        level: "info",
        title: `${noReturnDate.length} rented or borrowed ${plural(noReturnDate.length, "item")} with no return date`,
        detail: names(noReturnDate),
      });
    }

    const noScene = deptItems.filter((i) => i.sceneIds.length === 0);
    if (noScene.length > 0 && data.scenes.length > 0) {
      out.push({
        level: "info",
        title: `${noScene.length} ${plural(noScene.length, "item")} not linked to any scene`,
        detail: `${names(noScene)} — link scenes so they show up on the right day's pack list.`,
      });
    }

    const noSource = notInHand.filter((i) => !i.source);
    if (noSource.length > 0) {
      out.push({
        level: "info",
        title: `${noSource.length} ${plural(noSource.length, "item")} with no plan for where ${plural(noSource.length, "it comes", "they come")} from`,
        detail: names(noSource),
      });
    }

    const noEstimate = deptItems.filter(
      (i) =>
        (i.source === "buy" || i.source === "rent" || i.source === "build") &&
        i.estimatedCostCents === null &&
        i.actualCostCents === null
    );
    if (noEstimate.length > 0) {
      out.push({
        level: "info",
        title: `${noEstimate.length} ${plural(noEstimate.length, "item")} to buy, rent, or build with no cost entered`,
        detail: names(noEstimate),
      });
    }

    if (stats.estimated > 0 && stats.actual > stats.estimated) {
      out.push({
        level: "warn",
        title: `Spend is ${formatCents(stats.actual - stats.estimated)} over the estimate`,
        detail: `${formatCents(stats.actual)} spent against ${formatCents(stats.estimated)} estimated.`,
      });
    }

    // Anything seen in more than one scene has to match between them.
    const unmatched = deptItems.filter(
      (i) =>
        i.sceneIds.length > 1 &&
        !i.continuityNotes?.trim() &&
        !i.sceneIds.some((id) => i.sceneContinuity?.[id])
    );
    if (unmatched.length > 0) {
      out.push({
        level: "info",
        title: `${unmatched.length} ${plural(unmatched.length, "item")} in more than one scene with no continuity notes`,
        detail: `${names(unmatched)} — note how each looks scene by scene on the Continuity tab.`,
      });
    }

    if (dept === "wardrobe") {
      const undressed = data.cast.filter(
        (c) => !deptItems.some((i) => sameName(i.character, c.wardrobeName))
      );
      if (undressed.length > 0) {
        out.push({
          level: "warn",
          title: `${undressed.length} ${plural(undressed.length, "actor")} with no wardrobe — every actor needs some`,
          detail: listNames(undressed.map((c) => c.wardrobeName)),
        });
      }
      const unsized = data.cast.filter((c) => Object.keys(sizes[c.memberId] ?? {}).length === 0);
      if (unsized.length > 0) {
        out.push({
          level: "info",
          title: `${unsized.length} cast ${plural(unsized.length, "member")} with no sizes recorded`,
          detail: listNames(unsized.map((c) => c.displayName)),
        });
      }
    }

    const bare = data.scenes.filter((s) => !deptItems.some((i) => i.sceneIds.includes(s.id)));
    if (bare.length > 0 && deptItems.length > 0) {
      out.push({
        level: "info",
        title: `${bare.length} ${plural(bare.length, "scene")} with no ${label.toLowerCase()} logged`,
        detail: `${listNames(bare.map((s) => (s.sceneNumber ? `Sc. ${s.sceneNumber}` : s.heading)), 8)} — confirm nothing is needed.`,
      });
    }

    // Urgent first; the list is truncated until expanded.
    return [...out.filter((f) => f.level === "warn"), ...out.filter((f) => f.level === "info")];
  }, [deptItems, data, dept, label, sizes, stats.actual, stats.estimated]);

  // ----- Render ------------------------------------------------------------

  const characterOptions = useMemo(() => {
    const set = new Map<string, string>();
    for (const c of data.cast) {
      const name = c.character?.trim();
      if (name) set.set(name.toLowerCase(), name);
    }
    for (const i of items) {
      const name = i.character?.trim();
      if (name && !set.has(name.toLowerCase())) set.set(name.toLowerCase(), name);
    }
    return [...set.values()];
  }, [data.cast, items]);

  const views: { id: ViewId; label: string }[] = [
    { id: "items", label: `All ${dept === "wardrobe" ? "pieces" : "props"}` },
    { id: "scenes", label: "By scene" },
    { id: "continuity", label: "Continuity" },
    { id: "characters", label: "By character" },
    { id: "days", label: "Shoot days" },
    { id: "checklist", label: `Checklist ${stats.tasksDone}/${stats.tasks}` },
    ...(dept === "wardrobe" ? [{ id: "sizes" as const, label: "Sizes" }] : []),
    { id: "brief", label: "Brief & duties" },
  ];
  const activeView = views.some((v) => v.id === view) ? view : "items";

  const viewProps = {
    dept,
    items: deptItems,
    data,
    canEdit,
    onOpen: (item: Item) => setEditing({ ...item, department: dept }),
    onAdd: (prefill?: Partial<ItemDraft>) => setEditing({ ...prefill, department: dept }),
    onStatus: changeStatus,
  };

  const assigned = leadRoles.filter((r) => r.lead || r.backup);
  const youLeadThis = data.youLead[dept];
  const expectedRole = leadRoles[0]?.roleName ?? DEPARTMENT_ROLE_NAMES[dept];
  const warnCount = flags.filter((f) => f.level === "warn").length;

  return (
    <div className="space-y-5">
      {/* Heading + department switch */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Wardrobe &amp; Props</h2>
          <p className="text-sm text-slate-500">
            Everything worn and everything handled — what it is, who has it, and when it is needed.
          </p>
        </div>
        <div
          className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 print:hidden"
          role="tablist"
          aria-label="Department"
        >
          {DEPARTMENTS.map((d) => {
            const Icon = DEPT_ICONS[d];
            const count = items.filter((i) => i.department === d).length;
            return (
              <button
                key={d}
                type="button"
                role="tab"
                aria-selected={dept === d}
                onClick={() => setDept(d)}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-3 py-2 sm:py-1.5 text-sm font-medium transition-colors",
                  dept === d ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
                )}
              >
                <Icon className="h-4 w-4" />
                {DEPARTMENT_LABELS[d]}
                <span className={cn("text-xs", dept === d ? "text-slate-300" : "text-slate-400")}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Who is in charge */}
      <div
        className={cn(
          "rounded-lg border px-4 py-3 flex flex-wrap items-center justify-between gap-3",
          youLeadThis
            ? "border-emerald-200 bg-emerald-50"
            : assigned.length === 0
              ? "border-amber-200 bg-amber-50"
              : "border-slate-200 bg-white"
        )}
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <UserCheck
            className={cn(
              "h-5 w-5 mt-0.5 shrink-0",
              youLeadThis ? "text-emerald-600" : assigned.length === 0 ? "text-amber-600" : "text-slate-400"
            )}
          />
          <div className="min-w-0">
            {assigned.length === 0 ? (
              <>
                <p className="text-sm font-medium text-slate-900">
                  Nobody is marked in charge of {label.toLowerCase()} yet
                </p>
                <p className="text-xs text-slate-600">
                  Assign someone to {expectedRole} on the{" "}
                  <Link href={`/dashboard/${projectId}`} className="text-red-600 underline underline-offset-2">
                    Team tab
                  </Link>{" "}
                  and this section becomes theirs to run.
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-medium text-slate-900">
                  {youLeadThis
                    ? `You're in charge of ${label.toLowerCase()}`
                    : `In charge of ${label.toLowerCase()}`}
                </p>
                <ul className="text-xs text-slate-600">
                  {assigned.map((r) => (
                    <li key={r.roleId}>
                      <span className="font-medium text-slate-800">
                        {r.lead ? `${r.lead.displayName}${r.lead.isYou ? " (you)" : ""}` : "Unassigned"}
                      </span>{" "}
                      · {r.roleName}
                      {r.backup &&
                        ` · backup ${r.backup.displayName}${r.backup.isYou ? " (you)" : ""}`}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {!canEdit && (
              <p className="text-xs text-slate-500 mt-0.5">
                {`You can see everything here. Only the ${label.toLowerCase()} lead, their backup, and the project's director, writer, and owner can make changes.`}
              </p>
            )}
          </div>
        </div>
        {canEdit && (
          <div className="flex gap-2 print:hidden">
            <Button size="sm" variant="outline" onClick={() => setScanning(true)}>
              <Sparkles className="h-3.5 w-3.5" />
              Scan script
            </Button>
            <Button size="sm" onClick={() => setEditing({ department: dept })}>
              <Plus className="h-3.5 w-3.5" />
              Add {dept === "wardrobe" ? "piece" : "prop"}
            </Button>
          </div>
        )}
      </div>

      {/* Agreed colours, always in sight; edited under Brief & duties */}
      {(palettes[dept] ?? []).length > 0 && (
        <button
          type="button"
          onClick={() => setView("brief")}
          className="block w-full text-left"
          aria-label={`${label} colour palette — open Brief & duties`}
        >
          <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-slate-400">
            {label} palette
          </span>
          <PaletteStrip colors={palettes[dept] ?? []} size="sm" />
        </button>
      )}

      {/* Numbers */}
      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          {
            label: "Set-ready",
            value: stats.total === 0 ? "—" : `${stats.ready}/${stats.total}`,
            sub:
              stats.total === 0
                ? "nothing logged"
                : `${Math.round((stats.ready / stats.total) * 100)}% ready`,
          },
          {
            label: "Still to get",
            value: String(stats.open),
            sub: "needed or sourcing",
            alert: stats.open > 0,
          },
          {
            label: "Budget",
            value: formatCents(stats.actual),
            sub: stats.estimated > 0 ? `of ${formatCents(stats.estimated)} estimated` : "no estimates yet",
            alert: stats.estimated > 0 && stats.actual > stats.estimated,
          },
          {
            label: "To hand back",
            value: String(stats.toReturn),
            sub: "rented, borrowed, or actor's own",
          },
        ].map((tile) => (
          <div key={tile.label} className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
            <dt className="text-xs text-slate-500">{tile.label}</dt>
            <dd
              className={cn(
                "text-xl font-semibold tabular-nums",
                tile.alert ? "text-red-600" : "text-slate-900"
              )}
            >
              {tile.value}
            </dd>
            <dd className="text-[11px] text-slate-400">{tile.sub}</dd>
          </div>
        ))}
      </dl>

      {/* Needs attention */}
      {deptItems.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white print:hidden">
          <h3 className="px-4 py-2.5 text-sm font-semibold text-slate-900 border-b border-slate-100">
            {flags.length === 0
              ? "Nothing needs attention"
              : warnCount > 0
                ? `Needs attention (${warnCount})`
                : "Worth a look"}
          </h3>
          {flags.length === 0 ? (
            <p className="flex items-center gap-2 px-4 py-3 text-sm text-slate-600">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              Every item is sourced, linked, and on track.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {(showAllFlags ? flags : flags.slice(0, FLAGS_SHOWN)).map((f, i) => (
                <li key={i} className="flex items-start gap-2.5 px-4 py-2.5">
                  {f.level === "warn" ? (
                    <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-red-500" />
                  ) : (
                    <Info className="h-4 w-4 mt-0.5 shrink-0 text-slate-400" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">{f.title}</p>
                    {f.detail && <p className="text-xs text-slate-500">{f.detail}</p>}
                  </div>
                </li>
              ))}
              {flags.length > FLAGS_SHOWN && (
                <li>
                  <button
                    type="button"
                    onClick={() => setShowAllFlags((v) => !v)}
                    aria-expanded={showAllFlags}
                    className="w-full px-4 py-2.5 text-left text-xs font-medium text-red-600 hover:bg-slate-50"
                  >
                    {showAllFlags ? "Show fewer" : `Show ${flags.length - FLAGS_SHOWN} more`}
                  </button>
                </li>
              )}
            </ul>
          )}
        </section>
      )}

      {/* View tabs */}
      <div className="border-b border-slate-200 print:hidden">
        <div className="flex gap-1 overflow-x-auto -mb-px" role="tablist" aria-label="Views">
          {views.map((v) => (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={activeView === v.id}
              onClick={() => setView(v.id)}
              className={cn(
                "whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
                activeView === v.id
                  ? "border-red-600 text-red-600"
                  : "border-transparent text-slate-500 hover:text-slate-900"
              )}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>

      {/* `key` resets per-view local state (search box, drafts) when switching department */}
      <div key={dept}>
        {activeView === "items" && <ItemsView {...viewProps} />}
        {activeView === "scenes" && <ScenesView {...viewProps} />}
        {activeView === "continuity" && (
          <ContinuityView {...viewProps} onSaveNote={saveSceneNote} />
        )}
        {activeView === "characters" && <CharactersView {...viewProps} sizes={sizes} />}
        {activeView === "days" && <DaysView {...viewProps} />}
        {activeView === "checklist" && (
          <ChecklistView dept={dept} canEdit={canEdit} checked={checked} onToggle={toggleTask} />
        )}
        {activeView === "sizes" && (
          <SizesView data={data} sizes={sizes} canEdit={canEdit} onSave={saveSizes} />
        )}
        {activeView === "brief" && (
          <BriefView
            dept={dept}
            canEdit={canEdit}
            brief={briefs[dept] ?? ""}
            palette={palettes[dept] ?? []}
            roles={leadRoles}
            onSave={saveBrief}
            onSavePalette={savePalette}
          />
        )}
      </div>

      {editing && (
        <ItemDialog
          key={editing.id ?? "new"}
          item={editing}
          scenes={data.scenes}
          characterOptions={characterOptions}
          readOnly={!data.canEdit[editing.department]}
          onClose={() => setEditing(null)}
          onSave={saveItem}
          onDelete={deleteItem}
        />
      )}
      {scanning && (
        <ScanDialog
          projectId={projectId}
          department={dept}
          existing={items}
          onClose={() => setScanning(false)}
          onAdd={addMany}
        />
      )}
    </div>
  );
}
