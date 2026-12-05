"use client";

import { useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { sceneLabel, textareaClass, type Item, type SceneLite } from "./types";
import type { ViewProps } from "./views";

const MAX_NOTE = 1000;

/** One scene's continuity note for one item. Saves when the field loses focus. */
function NoteField({
  item,
  scene,
  canEdit,
  onSave,
}: {
  item: Item;
  scene: SceneLite;
  canEdit: boolean;
  onSave: (item: Item, sceneId: number, text: string) => Promise<boolean>;
}) {
  const stored = item.sceneContinuity?.[scene.id] ?? "";
  const [text, setText] = useState(stored);
  const [saved, setSaved] = useState(stored);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">("idle");

  async function save() {
    const value = text.trim();
    if (value === saved) return;
    setState("saving");
    const ok = await onSave(item, scene.id, value);
    if (ok) setSaved(value);
    setState(ok ? "saved" : "failed");
  }

  if (!canEdit) {
    return stored ? (
      <p className="text-sm text-slate-800 whitespace-pre-line">{stored}</p>
    ) : (
      <p className="text-xs italic text-slate-400">No continuity note for this scene yet.</p>
    );
  }
  return (
    <div>
      <textarea
        className={cn(textareaClass, "min-h-[2.75rem]")}
        rows={2}
        value={text}
        maxLength={MAX_NOTE}
        onChange={(e) => {
          setText(e.target.value);
          setState("idle");
        }}
        onBlur={save}
        aria-label={`Continuity for ${item.name} in scene ${scene.sceneNumber || scene.heading}`}
        placeholder={
          item.department === "wardrobe"
            ? "How it's worn here — buttons, sleeves, tucked, wet, torn, dirt…"
            : "State here — which hand, how full, open or closed, lit, damaged…"
        }
      />
      <p className="h-4 text-[11px] text-slate-400 flex items-center gap-1" aria-live="polite">
        {state === "saving" && (
          <>
            <Loader2 className="h-3 w-3 animate-spin" /> Saving…
          </>
        )}
        {state === "saved" && (
          <>
            <Check className="h-3 w-3 text-emerald-600" /> Saved
          </>
        )}
        {state === "failed" && <span className="text-red-600">Not saved — click out of the box to retry.</span>}
      </p>
    </div>
  );
}

/**
 * Continuity, scene by scene in script order: how each piece / prop looks in
 * that scene, with the state it was left in the last time it appeared so
 * nothing changes between cuts by accident.
 */
export function ContinuityView({
  dept,
  items,
  data,
  canEdit,
  onOpen,
  onSaveNote,
}: ViewProps & {
  onSaveNote: (item: Item, sceneId: number, text: string) => Promise<boolean>;
}) {
  const scenes = data.scenes
    .map((scene) => ({ scene, list: items.filter((i) => i.sceneIds.includes(scene.id)) }))
    .filter((s) => s.list.length > 0);

  if (data.scenes.length === 0 || scenes.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">
        {data.scenes.length === 0
          ? "No scenes yet. Break the script into scenes on the Shot List tab first."
          : `Link each ${dept === "wardrobe" ? "piece" : "prop"} to the scenes it appears in (open it and tick its scenes) and continuity is tracked here scene by scene.`}
      </div>
    );
  }

  const appearances = scenes.reduce((n, s) => n + s.list.length, 0);
  const noted = scenes.reduce(
    (n, s) => n + s.list.filter((i) => i.sceneContinuity?.[s.scene.id]).length,
    0
  );
  const order = data.scenes.map((s) => s.id);

  /** The last earlier scene (script order) this item was in, and its note there. */
  const previous = (item: Item, sceneId: number) => {
    for (let i = order.indexOf(sceneId) - 1; i >= 0; i--) {
      if (!item.sceneIds.includes(order[i])) continue;
      const scene = data.scenes[i];
      return { scene, note: item.sceneContinuity?.[scene.id] ?? "" };
    }
    return null;
  };

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
        <p className="text-sm font-medium text-slate-900">
          {noted} of {appearances} scene appearances have a continuity note
        </p>
        <p className="text-xs text-slate-500">
          Scenes are rarely shot in order. For every scene, note exactly how each{" "}
          {dept === "wardrobe" ? "piece is worn" : "prop looks"} so it matches the scenes either
          side. {canEdit ? "Notes save when you click out of the box." : ""}
        </p>
      </div>

      {scenes.map(({ scene, list }) => (
        <section key={scene.id} className="break-inside-avoid">
          <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-200 pb-1.5 mb-2">
            <span className="font-mono text-slate-400 mr-2">{scene.sceneNumber || "—"}</span>
            {scene.heading}
          </h3>
          <div className="space-y-2">
            {list.map((item) => {
              const prev = previous(item, scene.id);
              return (
                <div
                  key={item.id}
                  className="rounded-lg border border-slate-200 bg-white p-3 grid gap-2 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]"
                >
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpen(item)}
                      className="text-left text-sm font-medium text-slate-900 hover:underline"
                    >
                      {item.name}
                    </button>
                    {item.character && <p className="text-xs text-slate-500">{item.character}</p>}
                    {item.description && (
                      <p className="text-xs text-slate-500 line-clamp-2">{item.description}</p>
                    )}
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    {prev ? (
                      <p
                        className={cn(
                          "rounded border-l-2 px-2 py-1 text-xs",
                          prev.note
                            ? "border-amber-400 bg-amber-50 text-amber-900"
                            : "border-slate-200 bg-slate-50 text-slate-500"
                        )}
                      >
                        <span className="font-medium">Last seen in {sceneLabel(prev.scene)}:</span>{" "}
                        {prev.note || "no note written there yet"}
                      </p>
                    ) : (
                      <p className="text-[11px] uppercase tracking-wide text-slate-400">
                        First appearance
                      </p>
                    )}
                    <NoteField item={item} scene={scene} canEdit={canEdit} onSave={onSaveNote} />
                    {item.continuityNotes && (
                      <p className="text-xs text-slate-500 whitespace-pre-line">
                        <span className="font-medium text-slate-600">Always:</span> {item.continuityNotes}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
