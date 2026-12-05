"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { DEPARTMENT_LABELS, type Department } from "@/lib/department";
import { sameName, type Item } from "./types";

interface Suggestion {
  department: Department;
  name: string;
  category: string;
  character: string;
  sceneNumbers: string[];
  sceneIds: number[];
  evidence: string;
  description: string;
  mentions: { sceneNumber: string; text: string }[];
}

/** Every script line that mentions the item, as the item's starting notes. */
function notesFor(s: Suggestion): string {
  if (s.mentions.length === 0) return `From script: ${s.evidence}`;
  return ["From the script:", ...s.mentions.map((m) => `Sc. ${m.sceneNumber} — “${m.text}”`)]
    .join("\n")
    .slice(0, 4000);
}

interface Props {
  projectId: number;
  department: Department;
  existing: Item[];
  onClose: () => void;
  /** Saves the picked suggestions; resolves true when they were added. */
  onAdd: (items: Record<string, unknown>[]) => Promise<boolean>;
}

export function ScanDialog({ projectId, department, existing, onClose, onAdd }: Props) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [unlinkedScenes, setUnlinkedScenes] = useState(0);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/projects/${projectId}/department/scan`, { method: "POST" });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setError(data.error || "Couldn't scan the script.");
        } else {
          setSuggestions(data.suggestions ?? []);
          setUnlinkedScenes((data.scenesInScript ?? 0) - (data.scenesLinked ?? 0));
        }
      } catch {
        if (!cancelled) setError("Network error. Please try again.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  // Only this department, minus anything already on the list.
  const rows = useMemo(
    () =>
      suggestions
        .map((s, index) => ({ s, index }))
        .filter(({ s }) => s.department === department)
        .filter(
          ({ s }) =>
            !existing.some((e) => e.department === s.department && sameName(e.name, s.name))
        ),
    [suggestions, department, existing]
  );

  function toggle(index: number) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  async function add() {
    const chosen = rows.filter(({ index }) => picked.has(index)).map(({ s }) => s);
    if (chosen.length === 0) return;
    setSaving(true);
    const ok = await onAdd(
      chosen.map((s) => ({
        department: s.department,
        name: s.name,
        category: s.category,
        character: s.character || null,
        sceneIds: s.sceneIds,
        description: s.description
          ? s.description.charAt(0).toUpperCase() + s.description.slice(1)
          : null,
        notes: notesFor(s),
      }))
    );
    setSaving(false);
    if (ok) onClose();
  }

  const allPicked = rows.length > 0 && rows.every(({ index }) => picked.has(index));

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Scan script for {DEPARTMENT_LABELS[department].toLowerCase()}</DialogTitle>
          <DialogDescription>
            A head start, not a full breakdown: it spots common items named in action lines and
            pulls out how the script describes them. Tick what is real, then read the script
            yourself for the rest.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Reading the script…
          </div>
        ) : error ? (
          <p className="text-sm text-red-600 py-4" role="alert">{error}</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            Nothing new found — everything the scan can spot is already on your list.
          </p>
        ) : (
          <>
            {unlinkedScenes > 0 && (
              <p className="rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                {unlinkedScenes} scene{unlinkedScenes !== 1 ? "s" : ""} in the script{" "}
                {unlinkedScenes !== 1 ? "aren't" : "isn't"} on the Shot List yet, so items from{" "}
                {unlinkedScenes !== 1 ? "them" : "it"} will be added without a scene link. Use
                “Generate from script” on the Shot List tab first to link everything.
              </p>
            )}
            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                className="text-red-600 hover:underline"
                onClick={() =>
                  setPicked(allPicked ? new Set() : new Set(rows.map(({ index }) => index)))
                }
              >
                {allPicked ? "Clear all" : "Select all"}
              </button>
              <span className="text-slate-400">
                {rows.filter(({ index }) => picked.has(index)).length} of {rows.length} selected
              </span>
            </div>
            <ul className="rounded-md border border-slate-200 divide-y divide-slate-100 max-h-[50vh] overflow-y-auto">
              {rows.map(({ s, index }) => (
                <li key={index}>
                  <label className="flex items-start gap-3 px-3 py-2.5 cursor-pointer hover:bg-slate-50">
                    <input
                      type="checkbox"
                      className="mt-1 h-4 w-4 accent-red-600 shrink-0"
                      checked={picked.has(index)}
                      onChange={() => toggle(index)}
                    />
                    <span className="min-w-0">
                      <span className="text-sm font-medium text-slate-900">{s.name}</span>
                      <span className="ml-2 text-xs text-slate-400">
                        {s.category}
                        {s.sceneNumbers.length > 0 && ` · Sc. ${s.sceneNumbers.join(", ")}`}
                      </span>
                      {s.description && (
                        <span className="block text-xs font-medium text-emerald-700">
                          Script says: {s.description}
                        </span>
                      )}
                      <span className="block text-xs text-slate-500 italic line-clamp-2">
                        {s.evidence}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Close
          </Button>
          {rows.length > 0 && !error && (
            <Button type="button" onClick={add} disabled={saving || picked.size === 0}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Add selected
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
