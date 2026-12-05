"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  Check,
  ExternalLink,
  Loader2,
  Plus,
  Search,
  Star,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  CHECKLISTS,
  DEPARTMENT_LABELS,
  ITEM_STATUSES,
  SIZE_FIELDS,
  SOURCE_LABELS,
  STATUS_HINTS,
  STATUS_LABELS,
  checklistKey,
  formatCents,
  type CastSizes,
  type Department,
  type ItemSource,
  type ItemStatus,
} from "@/lib/department";
import type { PaletteColor } from "@/lib/palette";
import type { ItemDraft } from "./ItemDialog";
import { PaletteEditor } from "./Palette";
import {
  STATUS_STYLES,
  daysBetween,
  sameName,
  sceneLabel,
  shortDate,
  textareaClass,
  type BoardData,
  type Item,
  type LeadRole,
  type SizesByMember,
} from "./types";

export interface ViewProps {
  dept: Department;
  items: Item[];
  data: BoardData;
  canEdit: boolean;
  onOpen: (item: Item) => void;
  onAdd: (prefill?: Partial<ItemDraft>) => void;
  onStatus: (item: Item, status: ItemStatus) => void;
}

// ---------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------

function StatusControl({
  item,
  canEdit,
  onStatus,
}: {
  item: Item;
  canEdit: boolean;
  onStatus: (item: Item, status: ItemStatus) => void;
}) {
  const status = item.status as ItemStatus;
  const pill = cn(
    "rounded-full border px-2 py-1 text-xs font-medium w-[5.75rem] text-center shrink-0",
    STATUS_STYLES[status] ?? STATUS_STYLES.needed
  );
  if (!canEdit) return <span className={pill}>{STATUS_LABELS[status] ?? status}</span>;
  return (
    <select
      aria-label={`Status of ${item.name}`}
      className={cn(pill, "cursor-pointer appearance-none print:appearance-none")}
      value={status}
      onChange={(e) => onStatus(item, e.target.value as ItemStatus)}
    >
      {ITEM_STATUSES.map((s) => (
        <option key={s} value={s}>
          {STATUS_LABELS[s]}
        </option>
      ))}
    </select>
  );
}

function ItemRow({
  item,
  data,
  canEdit,
  onOpen,
  onStatus,
  hideScenes,
  hideCharacter,
  sceneId,
}: {
  item: Item;
  data: BoardData;
  canEdit: boolean;
  onOpen: (item: Item) => void;
  onStatus: (item: Item, status: ItemStatus) => void;
  hideScenes?: boolean;
  hideCharacter?: boolean;
  /** Show the continuity note for this scene on the row. */
  sceneId?: number;
}) {
  const sceneNote = sceneId !== undefined ? item.sceneContinuity?.[sceneId] : undefined;
  const sceneChips = data.scenes.filter((s) => item.sceneIds.includes(s.id));
  const meta = [
    item.category,
    !hideCharacter && item.character,
    item.size && `Size ${item.size}`,
    item.source && SOURCE_LABELS[item.source as ItemSource],
  ].filter(Boolean);
  const cost = item.actualCostCents ?? item.estimatedCostCents;

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 flex items-start gap-3 break-inside-avoid">
      <StatusControl item={item} canEdit={canEdit} onStatus={onStatus} />
      <button
        type="button"
        onClick={() => onOpen(item)}
        className="flex-1 min-w-0 text-left rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
      >
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="text-sm font-medium text-slate-900">{item.name}</span>
          {item.isHero && (
            <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-amber-700">
              <Star className="h-3 w-3 fill-amber-400 text-amber-500" /> Hero
            </span>
          )}
          {item.needsCare && (
            <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-red-700">
              <AlertTriangle className="h-3 w-3" /> {item.department === "props" ? "Safety" : "Care"}
            </span>
          )}
          {(item.quantity > 1 || item.backups > 0) && (
            <span className="text-[11px] text-slate-500">
              ×{item.quantity}
              {item.backups > 0 && ` + ${item.backups} backup${item.backups !== 1 ? "s" : ""}`}
            </span>
          )}
        </span>
        {meta.length > 0 && (
          <span className="block text-xs text-slate-500 mt-0.5">{meta.join(" · ")}</span>
        )}
        {!hideScenes && sceneChips.length > 0 && (
          <span className="flex flex-wrap gap-1 mt-1.5">
            {sceneChips.map((s) => (
              <span
                key={s.id}
                title={s.heading}
                className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600"
              >
                {sceneLabel(s)}
              </span>
            ))}
          </span>
        )}
        {sceneNote && (
          <span className="block text-xs text-amber-900 mt-1.5 whitespace-pre-line border-l-2 border-amber-400 bg-amber-50 px-2 py-0.5">
            <span className="font-medium">Continuity:</span> {sceneNote}
          </span>
        )}
        {item.continuityNotes && (
          <span className="block text-xs text-slate-600 mt-1.5 whitespace-pre-line border-l-2 border-slate-200 pl-2">
            {item.continuityNotes}
          </span>
        )}
      </button>
      <div className="shrink-0 text-right">
        {cost !== null && cost !== undefined && (
          <p className="text-xs tabular-nums text-slate-600">
            {formatCents(cost)}
            {item.actualCostCents === null && <span className="text-slate-400"> est.</span>}
          </p>
        )}
        {item.referenceUrl && (
          <a
            href={item.referenceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] text-red-600 hover:underline print:hidden"
          >
            Ref <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm text-slate-500">
      {children}
    </p>
  );
}

function SectionHeading({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-3 mb-2">
      <h3 className="text-sm font-semibold text-slate-900">{children}</h3>
      {right}
    </div>
  );
}

function AddLink({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline print:hidden"
    >
      <Plus className="h-3 w-3" />
      {children}
    </button>
  );
}

const noun = (dept: Department, n = 2) =>
  dept === "wardrobe" ? (n === 1 ? "piece" : "pieces") : n === 1 ? "prop" : "props";

// ---------------------------------------------------------------------------
// Items — the full list with search and status filter
// ---------------------------------------------------------------------------

export function ItemsView({ dept, items, data, canEdit, onOpen, onAdd, onStatus }: ViewProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ItemStatus | "all">("all");

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const i of items) c[i.status] = (c[i.status] ?? 0) + 1;
    return c;
  }, [items]);

  const q = query.trim().toLowerCase();
  const shown = items.filter(
    (i) =>
      (filter === "all" || i.status === filter) &&
      (!q ||
        [i.name, i.character, i.category, i.description, i.notes, i.sourceDetail]
          .filter(Boolean)
          .some((t) => t!.toLowerCase().includes(q)))
  );

  if (items.length === 0) {
    return (
      <Empty>
        No {DEPARTMENT_LABELS[dept].toLowerCase()} logged yet.
        {canEdit
          ? " Use “Scan script” for a head start, or “Add” to log the first one."
          : ` Whoever is in charge of ${DEPARTMENT_LABELS[dept].toLowerCase()} will list everything here.`}
      </Empty>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row gap-2 print:hidden">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${noun(dept)}, characters, notes`}
            className="pl-8"
            aria-label="Search items"
          />
        </div>
        <div className="flex gap-1 overflow-x-auto">
          {(["all", ...ITEM_STATUSES] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setFilter(s)}
              aria-pressed={filter === s}
              className={cn(
                "whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                filter === s
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
              )}
            >
              {s === "all" ? "All" : STATUS_LABELS[s]}{" "}
              <span className="opacity-70">{s === "all" ? items.length : (counts[s] ?? 0)}</span>
            </button>
          ))}
        </div>
      </div>
      {shown.length === 0 ? (
        <Empty>Nothing matches that filter.</Empty>
      ) : (
        <div className="space-y-2">
          {shown.map((i) => (
            <ItemRow key={i.id} item={i} data={data} canEdit={canEdit} onOpen={onOpen} onStatus={onStatus} />
          ))}
        </div>
      )}
      {canEdit && <AddLink onClick={() => onAdd()}>Add another {noun(dept, 1)}</AddLink>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// By scene
// ---------------------------------------------------------------------------

export function ScenesView({ dept, items, data, canEdit, onOpen, onAdd, onStatus }: ViewProps) {
  const dayById = new Map(data.days.map((d) => [d.id, d]));
  const unlinked = items.filter(
    (i) => !i.sceneIds.some((id) => data.scenes.some((s) => s.id === id))
  );

  if (data.scenes.length === 0) {
    return (
      <Empty>
        No scenes yet. Break the script into scenes on the Shot List tab, then link each{" "}
        {noun(dept, 1)} to the scenes it appears in.
      </Empty>
    );
  }

  return (
    <div className="space-y-5">
      {data.scenes.map((scene) => {
        const sceneItems = items.filter((i) => i.sceneIds.includes(scene.id));
        const ready = sceneItems.filter((i) => i.status === "ready" || i.status === "returned").length;
        const days = (data.sceneDays[scene.id] ?? [])
          .map((id) => dayById.get(id))
          .filter((d): d is NonNullable<typeof d> => !!d);
        return (
          <section key={scene.id} className="break-inside-avoid">
            <SectionHeading
              right={
                canEdit && (
                  <AddLink onClick={() => onAdd({ sceneIds: [scene.id] })}>Add to scene</AddLink>
                )
              }
            >
              <span className="font-mono text-slate-400 mr-2">{scene.sceneNumber || "—"}</span>
              {scene.heading}
              <span className="ml-2 text-xs font-normal text-slate-500">
                {days.length > 0
                  ? days.map((d) => `Day ${d.dayNumber} · ${shortDate(d.shootDate)}`).join(", ")
                  : "not scheduled"}
                {sceneItems.length > 0 && ` · ${ready}/${sceneItems.length} set-ready`}
              </span>
            </SectionHeading>
            {sceneItems.length === 0 ? (
              <p className="text-xs text-slate-400 italic pl-1">
                Nothing logged for this scene.
              </p>
            ) : (
              <div className="space-y-2">
                {sceneItems.map((i) => (
                  <ItemRow key={i.id} item={i} data={data} canEdit={canEdit} onOpen={onOpen} onStatus={onStatus} hideScenes sceneId={scene.id} />
                ))}
              </div>
            )}
          </section>
        );
      })}
      {unlinked.length > 0 && (
        <section>
          <SectionHeading>
            Not linked to a scene
            <span className="ml-2 text-xs font-normal text-slate-500">
              open each one and tick its scenes
            </span>
          </SectionHeading>
          <div className="space-y-2">
            {unlinked.map((i) => (
              <ItemRow key={i.id} item={i} data={data} canEdit={canEdit} onOpen={onOpen} onStatus={onStatus} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// By character
// ---------------------------------------------------------------------------

export function CharactersView({
  dept,
  items,
  data,
  canEdit,
  onOpen,
  onAdd,
  onStatus,
  sizes,
}: ViewProps & { sizes: SizesByMember }) {
  // Cast characters first (even with nothing logged, so gaps are obvious),
  // then any other character named on an item.
  const groups: { name: string; actor: string | null; memberId: number | null }[] = [];
  for (const c of data.cast) {
    // Wardrobe covers every actor, named character or not; props only follow characters.
    const name = dept === "wardrobe" ? c.wardrobeName : c.character?.trim();
    if (!name || groups.some((g) => sameName(g.name, name))) continue;
    groups.push({
      name,
      actor: sameName(name, c.displayName) ? null : c.displayName,
      memberId: c.memberId,
    });
  }
  for (const i of items) {
    const name = i.character?.trim();
    if (!name || groups.some((g) => sameName(g.name, name))) continue;
    groups.push({ name, actor: null, memberId: null });
  }
  const shared = items.filter((i) => !i.character?.trim());
  const sceneOrder = new Map(data.scenes.map((s, idx) => [s.id, idx]));
  const firstScene = (i: Item) =>
    Math.min(...i.sceneIds.map((id) => sceneOrder.get(id) ?? Infinity), Infinity);

  if (groups.length === 0 && shared.length === 0) {
    return (
      <Empty>
        No characters yet. Add cast on the Team tab, or set “{dept === "wardrobe" ? "Worn by" : "Handled by"}”
        on an item.
      </Empty>
    );
  }

  return (
    <div className="space-y-6">
      {dept === "wardrobe" && data.cast.length > 0 && (
        <p className="text-xs text-slate-500">
          Every actor needs wardrobe, so each one starts with an entry here automatically. Fill it
          in and add more pieces as the looks take shape.
        </p>
      )}
      {groups.map((g) => {
        const mine = items
          .filter((i) => sameName(i.character, g.name))
          .sort((a, b) => firstScene(a) - firstScene(b));
        const memberSizes = g.memberId !== null ? sizes[g.memberId] : undefined;
        const sizeLine = memberSizes
          ? SIZE_FIELDS.filter((f) => memberSizes[f.key])
              .map((f) => `${f.label} ${memberSizes[f.key]}`)
              .join(" · ")
          : "";
        // Scene-by-scene run of what this character wears / handles.
        const run = data.scenes
          .map((s) => ({ s, list: mine.filter((i) => i.sceneIds.includes(s.id)) }))
          .filter((r) => r.list.length > 0);

        return (
          <section key={g.name} className="break-inside-avoid">
            <SectionHeading
              right={
                canEdit && (
                  <AddLink onClick={() => onAdd({ character: g.name })}>Add for {g.name}</AddLink>
                )
              }
            >
              {g.name}
              <span className="ml-2 text-xs font-normal text-slate-500">
                {g.actor ? `played by ${g.actor}` : g.memberId !== null ? "actor" : "not cast yet"}
                {` · ${mine.length} ${noun(dept, mine.length)}`}
              </span>
            </SectionHeading>
            {dept === "wardrobe" && g.memberId !== null && (
              <p className="text-xs text-slate-500 mb-2">
                {sizeLine || "No sizes recorded — add them on the Sizes tab."}
                {memberSizes?.notes && <span className="text-slate-600"> · {memberSizes.notes}</span>}
              </p>
            )}
            {mine.length === 0 ? (
              <p className="text-xs text-amber-700 italic pl-1">
                Nothing logged for {g.name} yet.
              </p>
            ) : (
              <>
                {run.length > 0 && (
                  <div className="mb-2 overflow-x-auto rounded-md border border-slate-200 bg-slate-50">
                    <table className="w-full text-xs">
                      <tbody>
                        {run.map(({ s, list }) => (
                          <tr key={s.id} className="border-b border-slate-200 last:border-0">
                            <th
                              scope="row"
                              className="px-2 py-1.5 text-left font-medium text-slate-500 whitespace-nowrap align-top w-px"
                              title={s.heading}
                            >
                              {sceneLabel(s)}
                            </th>
                            <td className="px-2 py-1.5 text-slate-700">
                              {list.map((i) => i.name).join(", ")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="space-y-2">
                  {mine.map((i) => (
                    <ItemRow key={i.id} item={i} data={data} canEdit={canEdit} onOpen={onOpen} onStatus={onStatus} hideCharacter />
                  ))}
                </div>
              </>
            )}
          </section>
        );
      })}
      {shared.length > 0 && (
        <section>
          <SectionHeading>
            {dept === "wardrobe" ? "No character set" : "Shared / set props"}
          </SectionHeading>
          <div className="space-y-2">
            {shared.map((i) => (
              <ItemRow key={i.id} item={i} data={data} canEdit={canEdit} onOpen={onOpen} onStatus={onStatus} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shoot days — what has to be on set each day
// ---------------------------------------------------------------------------

export function DaysView({ dept, items, data, canEdit, onOpen, onStatus }: ViewProps) {
  const days = [...data.days].sort((a, b) => a.dayNumber - b.dayNumber);
  const dayIdsOf = (i: Item) => new Set(i.sceneIds.flatMap((id) => data.sceneDays[id] ?? []));
  const unscheduled = items.filter((i) => dayIdsOf(i).size === 0);

  if (days.length === 0) {
    return (
      <Empty>
        No shoot days yet. Once days are added on the Schedule tab and shots are assigned to them,
        this becomes your pack list for each day.
      </Empty>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 print:hidden">
        <p className="text-xs text-slate-500">
          An item lands on a day when one of its scenes has a shot scheduled that day.
        </p>
        <Button size="sm" variant="outline" onClick={() => window.print()}>
          Print pack lists
        </Button>
      </div>
      {days.map((day) => {
        const dayItems = items.filter((i) => dayIdsOf(i).has(day.id));
        const ready = dayItems.filter((i) => i.status === "ready" || i.status === "returned").length;
        const dayScenes = data.scenes.filter((s) => (data.sceneDays[s.id] ?? []).includes(day.id));
        const away = day.shootDate ? daysBetween(data.today, day.shootDate) : null;
        const notReady = dayItems.length - ready;
        const urgent = away !== null && away >= 0 && away <= 3 && notReady > 0;
        // Group by character so each actor's rail / each handler's props sit together.
        const byCharacter = new Map<string, Item[]>();
        for (const i of dayItems) {
          const key = i.character?.trim() || (dept === "wardrobe" ? "No character set" : "Shared / set props");
          byCharacter.set(key, [...(byCharacter.get(key) ?? []), i]);
        }

        return (
          <section key={day.id} className="break-inside-avoid">
            <div
              className={cn(
                "rounded-t-lg border border-b-0 px-3 py-2",
                urgent ? "border-red-200 bg-red-50" : "border-slate-200 bg-slate-100"
              )}
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                  <CalendarDays className="h-4 w-4 text-slate-400" />
                  Day {day.dayNumber} · {shortDate(day.shootDate)}
                </h3>
                {away !== null && (
                  <span className={cn("text-xs", urgent ? "text-red-700 font-medium" : "text-slate-500")}>
                    {away === 0 ? "today" : away === 1 ? "tomorrow" : away > 0 ? `in ${away} days` : "done"}
                  </span>
                )}
                <span className="text-xs text-slate-600 sm:ml-auto">
                  {dayItems.length === 0
                    ? "nothing needed"
                    : `${ready}/${dayItems.length} set-ready${notReady > 0 ? ` · ${notReady} to go` : ""}`}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {[day.location, day.callTime && `Call ${day.callTime}`].filter(Boolean).join(" · ") ||
                  "Location and call time not set"}
                {dayScenes.length > 0 && ` · Scenes ${dayScenes.map((s) => s.sceneNumber || s.heading).join(", ")}`}
              </p>
            </div>
            <div className="rounded-b-lg border border-slate-200 bg-slate-50 p-2 space-y-3">
              {dayItems.length === 0 ? (
                <p className="text-xs text-slate-400 italic px-1 py-2">
                  {dayScenes.length === 0
                    ? "No shots are scheduled on this day yet."
                    : `No ${DEPARTMENT_LABELS[dept].toLowerCase()} linked to this day's scenes.`}
                </p>
              ) : (
                [...byCharacter.entries()].map(([who, list]) => (
                  <div key={who}>
                    <p className="px-1 mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      {who}
                    </p>
                    <div className="space-y-2">
                      {list.map((i) => (
                        <ItemRow key={i.id} item={i} data={data} canEdit={canEdit} onOpen={onOpen} onStatus={onStatus} hideCharacter />
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        );
      })}
      {unscheduled.length > 0 && (
        <section>
          <SectionHeading>
            Not on any shoot day yet
            <span className="ml-2 text-xs font-normal text-slate-500">
              no scene linked, or its scenes have no scheduled shots
            </span>
          </SectionHeading>
          <div className="space-y-2">
            {unscheduled.map((i) => (
              <ItemRow key={i.id} item={i} data={data} canEdit={canEdit} onOpen={onOpen} onStatus={onStatus} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Checklist
// ---------------------------------------------------------------------------

export function ChecklistView({
  dept,
  canEdit,
  checked,
  onToggle,
}: {
  dept: Department;
  canEdit: boolean;
  checked: Record<string, boolean>;
  onToggle: (taskKey: string, done: boolean) => void;
}) {
  return (
    <div className="space-y-5">
      {CHECKLISTS[dept].map((phase) => {
        const done = phase.tasks.filter((t) => checked[checklistKey(dept, t.key)]).length;
        return (
          <section key={phase.id} className="rounded-lg border border-slate-200 bg-white break-inside-avoid">
            <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-2.5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">{phase.title}</h3>
                <p className="text-xs text-slate-500">{phase.when}</p>
              </div>
              <span
                className={cn(
                  "text-xs font-medium tabular-nums rounded-full px-2 py-0.5",
                  done === phase.tasks.length
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-slate-100 text-slate-600"
                )}
              >
                {done}/{phase.tasks.length}
              </span>
            </header>
            <ul className="divide-y divide-slate-100">
              {phase.tasks.map((task) => {
                const isDone = !!checked[checklistKey(dept, task.key)];
                return (
                  <li key={task.key}>
                    <label
                      className={cn(
                        "flex items-start gap-3 px-4 py-2.5 text-sm",
                        canEdit && "cursor-pointer hover:bg-slate-50"
                      )}
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 accent-emerald-600 shrink-0"
                        checked={isDone}
                        disabled={!canEdit}
                        onChange={(e) => onToggle(task.key, e.target.checked)}
                      />
                      <span className={isDone ? "text-slate-400 line-through" : "text-slate-700"}>
                        {task.text}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sizes (wardrobe)
// ---------------------------------------------------------------------------

function SizeCard({
  member,
  initial,
  canEdit,
  onSave,
}: {
  member: BoardData["cast"][number];
  initial: CastSizes;
  canEdit: boolean;
  onSave: (memberId: number, sizes: CastSizes) => Promise<boolean>;
}) {
  const [values, setValues] = useState<CastSizes>(initial);
  const [saved, setSaved] = useState<CastSizes>(initial);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");

  const dirty = JSON.stringify(values) !== JSON.stringify(saved);

  async function save() {
    if (!dirty) return;
    setState("saving");
    const ok = await onSave(member.memberId, values);
    if (ok) setSaved(values);
    setState(ok ? "saved" : "idle");
  }

  const set = (key: keyof CastSizes, v: string) => {
    setState("idle");
    setValues((prev) => ({ ...prev, [key]: v }));
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <div className="flex items-center justify-between gap-2 mb-2">
        <p className="text-sm font-medium text-slate-900">
          {member.displayName}
          {member.character && (
            <span className="ml-2 text-xs font-normal text-slate-500">as {member.character}</span>
          )}
        </p>
        <span className="text-xs text-slate-400 h-4 flex items-center gap-1">
          {state === "saving" && <Loader2 className="h-3 w-3 animate-spin" />}
          {state === "saved" && !dirty && (
            <>
              <Check className="h-3 w-3 text-emerald-600" /> Saved
            </>
          )}
        </span>
      </div>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {SIZE_FIELDS.map((f) => (
          <label key={f.key} className="text-[11px] text-slate-500">
            {f.label}
            <Input
              className="mt-0.5 h-9 px-2"
              value={values[f.key] ?? ""}
              onChange={(e) => set(f.key, e.target.value)}
              onBlur={save}
              maxLength={40}
              readOnly={!canEdit}
              placeholder={canEdit ? undefined : "—"}
            />
          </label>
        ))}
      </div>
      <label className="block text-[11px] text-slate-500 mt-2">
        Notes — allergies, tattoos to cover, what they can bring
        <Input
          className="mt-0.5 h-9 px-2"
          value={values.notes ?? ""}
          onChange={(e) => set("notes", e.target.value)}
          onBlur={save}
          maxLength={500}
          readOnly={!canEdit}
          placeholder={canEdit ? undefined : "—"}
        />
      </label>
    </div>
  );
}

export function SizesView({
  data,
  sizes,
  canEdit,
  onSave,
}: {
  data: BoardData;
  sizes: SizesByMember;
  canEdit: boolean;
  onSave: (memberId: number, sizes: CastSizes) => Promise<boolean>;
}) {
  if (data.cast.length === 0) {
    return <Empty>No cast yet. Add actors on the Team tab, then record their sizes here.</Empty>;
  }
  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">
        {canEdit
          ? "Saves as you leave each field. Everyone on the project can see these."
          : "View only — the wardrobe lead, their backup, and the project's director, writer, and owner keep these up to date."}
      </p>
      {data.cast.map((m) => (
        <SizeCard
          key={m.memberId}
          member={m}
          initial={sizes[m.memberId] ?? {}}
          canEdit={canEdit}
          onSave={onSave}
        />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Brief & duties
// ---------------------------------------------------------------------------

export function BriefView({
  dept,
  canEdit,
  brief,
  palette,
  roles,
  onSave,
  onSavePalette,
}: {
  dept: Department;
  canEdit: boolean;
  brief: string;
  palette: PaletteColor[];
  roles: LeadRole[];
  onSave: (brief: string) => Promise<boolean>;
  onSavePalette: (palette: PaletteColor[]) => Promise<boolean>;
}) {
  const [text, setText] = useState(brief);
  const [saved, setSaved] = useState(brief);
  const [saving, setSaving] = useState(false);
  const dirty = text !== saved;

  async function save() {
    setSaving(true);
    if (await onSave(text)) setSaved(text);
    setSaving(false);
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="space-y-5 min-w-0">
      <PaletteEditor dept={dept} canEdit={canEdit} palette={palette} onSave={onSavePalette} />
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-semibold text-slate-900">
          {DEPARTMENT_LABELS[dept]} brief
        </h3>
        <p className="text-xs text-slate-500 mb-2">
          {dept === "wardrobe"
            ? "The look agreed with the director: palette, era, tone, what each character's clothes say about them, colours to avoid."
            : "The look agreed with the director: era, style, brands to avoid, what the key props must do on camera."}
        </p>
        {canEdit ? (
          <>
            <textarea
              className={textareaClass}
              rows={9}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onBlur={() => {
                if (dirty && !saving) void save();
              }}
              maxLength={6000}
              aria-label={`${DEPARTMENT_LABELS[dept]} brief`}
              placeholder="Write it down once so nobody has to ask twice."
            />
            <div className="mt-2 flex items-center gap-3">
              <Button size="sm" onClick={save} disabled={!dirty || saving}>
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save brief
              </Button>
              {dirty ? (
                <span className="text-xs text-amber-700">Saves when you click out of the box</span>
              ) : (
                saved && <span className="text-xs text-slate-400">Saved</span>
              )}
            </div>
          </>
        ) : (
          <p className="text-sm text-slate-700 whitespace-pre-line">
            {brief || <span className="italic text-slate-400">No brief written yet.</span>}
          </p>
        )}
      </section>
      </div>

      <div className="space-y-5 min-w-0">
        {roles.map((role) => (
          <section key={role.roleId} className="rounded-lg border border-slate-200 bg-white p-4">
            <h3 className="text-sm font-semibold text-slate-900">{role.roleName} — the job</h3>
            {role.duties.length === 0 ? (
              <p className="text-sm text-slate-400 italic mt-1">No duties defined for this role.</p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {role.duties.map((d, i) => (
                  <li key={i} className="flex gap-2 text-sm text-slate-700">
                    <Check className="h-4 w-4 mt-0.5 shrink-0 text-emerald-500" />
                    {d}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-semibold text-slate-900">What each status means</h3>
          <dl className="mt-2 space-y-1.5">
            {ITEM_STATUSES.map((s) => (
              <div key={s} className="flex items-baseline gap-2 text-sm">
                <dt
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-xs font-medium w-[5.75rem] text-center shrink-0",
                    STATUS_STYLES[s]
                  )}
                >
                  {STATUS_LABELS[s]}
                </dt>
                <dd className="text-slate-600">{STATUS_HINTS[dept][s]}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
