"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ImageUp, Loader2, Plus, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { DEPARTMENT_LABELS, type Department } from "@/lib/department";
import {
  MAX_COLOR_NAME,
  MAX_PALETTE_COLORS,
  dominantColors,
  parsePalette,
  readableOn,
  type PaletteColor,
} from "@/lib/palette";
import { textareaClass } from "./types";

/** The palette as a row of colour blocks. Used on the board and in the editor. */
export function PaletteStrip({
  colors,
  size = "md",
}: {
  colors: PaletteColor[];
  size?: "sm" | "md";
}) {
  if (colors.length === 0) return null;
  return (
    <ul
      className={cn(
        "flex w-full overflow-hidden rounded-md border border-slate-200",
        size === "sm" ? "h-7" : "h-20"
      )}
      aria-label="Colour palette"
    >
      {colors.map((c) => (
        <li
          key={c.hex}
          className="flex-1 basis-0 min-w-0 overflow-hidden flex flex-col justify-end px-1.5 py-1"
          style={{ backgroundColor: c.hex, color: readableOn(c.hex) }}
          title={c.name ? `${c.name} · ${c.hex}` : c.hex}
        >
          {size === "md" && (
            <>
              {c.name && <span className="text-[11px] font-medium leading-tight truncate">{c.name}</span>}
              <span className="text-[10px] uppercase leading-tight opacity-80 truncate">{c.hex}</span>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Dominant colours of an image file, worked out in the browser (nothing is uploaded). */
async function colorsFromImage(file: File): Promise<string[]> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 96 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return dominantColors(ctx.getImageData(0, 0, canvas.width, canvas.height).data, 6);
}

const MAX_TEXT_FILE = 200_000;

export function PaletteEditor({
  dept,
  canEdit,
  palette,
  onSave,
}: {
  dept: Department;
  canEdit: boolean;
  palette: PaletteColor[];
  onSave: (palette: PaletteColor[]) => Promise<boolean>;
}) {
  const [colors, setColors] = useState(palette);
  const [saved, setSaved] = useState(palette);
  const [status, setStatus] = useState<"idle" | "saving" | "failed">("idle");
  const [pasted, setPasted] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const dirty = JSON.stringify(colors) !== JSON.stringify(saved);

  // Autosave: every change is saved shortly after it is made, so an imported
  // palette can never be lost by leaving the page without pressing a button.
  const onSaveRef = useRef(onSave);
  useEffect(() => {
    onSaveRef.current = onSave;
  });
  useEffect(() => {
    if (!canEdit || !dirty) return;
    const snapshot = colors;
    const timer = setTimeout(async () => {
      setStatus("saving");
      const ok = await onSaveRef.current(snapshot);
      if (ok) setSaved(snapshot);
      setStatus(ok ? "idle" : "failed");
    }, 600);
    return () => clearTimeout(timer);
    // `saved` is deliberately left out: a failed save must not retry in a loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colors, canEdit]);
  const full = colors.length >= MAX_PALETTE_COLORS;

  /** Append new colours, skipping duplicates; reports what happened. */
  function merge(incoming: PaletteColor[], from: string) {
    if (incoming.length === 0) {
      setMessage(`No colours found in ${from}. Try hex codes like #264653, or a Coolors link.`);
      return false;
    }
    const fresh = incoming.filter((c) => !colors.some((x) => x.hex === c.hex));
    const room = MAX_PALETTE_COLORS - colors.length;
    const added = fresh.slice(0, room);
    setColors([...colors, ...added]);
    const skipped = incoming.length - added.length;
    setMessage(
      `Added ${added.length} colour${added.length !== 1 ? "s" : ""} from ${from}` +
        (skipped > 0
          ? ` (${skipped} skipped — already there or over the ${MAX_PALETTE_COLORS}-colour limit).`
          : ".") +
        (added.length > 0 ? " Saved automatically." : "")
    );
    return added.length > 0;
  }

  function importPasted() {
    if (merge(parsePalette(pasted), "the pasted text")) setPasted("");
  }

  async function importFile(file: File) {
    setBusy(true);
    setMessage("");
    try {
      if (file.type.startsWith("image/")) {
        const hexes = await colorsFromImage(file);
        merge(hexes.map((hex) => ({ hex, name: "" })), `“${file.name}”`);
      } else if (file.size > MAX_TEXT_FILE) {
        setMessage("That file is too big to be a palette. Use a text, CSS, JSON or .gpl export, or an image.");
      } else {
        merge(parsePalette(await file.text()), `“${file.name}”`);
      }
    } catch {
      setMessage("Couldn't read that file. Use an image, or a text / CSS / JSON / .gpl palette export.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const update = (index: number, patch: Partial<PaletteColor>) =>
    setColors((prev) => prev.map((c, i) => (i === index ? { ...c, ...patch } : c)));

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 min-w-0">
      <h3 className="text-sm font-semibold text-slate-900">{DEPARTMENT_LABELS[dept]} colour palette</h3>
      <p className="text-xs text-slate-500 mb-3">
        The colours agreed for this department — everyone on the project can see them.
      </p>

      {colors.length > 0 ? (
        <PaletteStrip colors={colors} />
      ) : (
        <p className="rounded-md border border-dashed border-slate-300 px-3 py-5 text-center text-sm text-slate-400">
          {canEdit ? "No palette yet. Import one below or add colours one at a time." : "No palette set yet."}
        </p>
      )}

      {canEdit && (
        <>
          {colors.length > 0 && (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {colors.map((c, i) => (
                <li key={i} className="flex items-center gap-2">
                  <input
                    type="color"
                    value={c.hex}
                    onChange={(e) => update(i, { hex: e.target.value.toLowerCase() })}
                    className="h-9 w-10 shrink-0 cursor-pointer rounded border border-slate-200 bg-white p-0.5"
                    aria-label={`Colour ${i + 1}`}
                  />
                  <Input
                    className="h-9 px-2"
                    value={c.name}
                    onChange={(e) => update(i, { name: e.target.value })}
                    maxLength={MAX_COLOR_NAME}
                    placeholder={c.hex}
                    aria-label={`Name for colour ${i + 1}`}
                  />
                  <button
                    type="button"
                    onClick={() => setColors((prev) => prev.filter((_, x) => x !== i))}
                    className="h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-red-600"
                    aria-label={`Remove colour ${i + 1}`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 rounded-md bg-slate-50 border border-slate-200 p-3">
            <p className="text-xs font-medium text-slate-700">Import a palette</p>
            <p className="text-xs text-slate-500 mb-2">
              Paste hex codes, a Coolors link, or CSS — or upload a palette file or a reference
              image and the main colours are picked out for you. Images stay on your device.
            </p>
            <textarea
              className={textareaClass}
              rows={3}
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              placeholder={"https://coolors.co/264653-2a9d8f-e9c46a\nor\n#264653 Deep teal\n#E9C46A Sand"}
              aria-label="Paste a palette"
              disabled={full}
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" onClick={importPasted} disabled={!pasted.trim() || full}>
                <Upload className="h-3.5 w-3.5" />
                Import pasted
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => fileRef.current?.click()}
                disabled={busy || full}
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImageUp className="h-3.5 w-3.5" />}
                Upload file or image
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setColors((prev) => [...prev, { hex: "#888888", name: "" }])}
                disabled={full}
              >
                <Plus className="h-3.5 w-3.5" />
                Add colour
              </Button>
              <input
                ref={fileRef}
                type="file"
                className="hidden"
                accept="image/*,.txt,.css,.scss,.json,.gpl,.csv,.hex"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void importFile(file);
                }}
              />
            </div>
            {full && (
              <p className="mt-2 text-xs text-slate-500">
                Palette is full ({MAX_PALETTE_COLORS} colours). Remove one to add another.
              </p>
            )}
            {message && (
              <p className="mt-2 text-xs text-slate-600" role="status">
                {message}
              </p>
            )}
          </div>

          <div className="mt-3 flex items-center gap-3">
            <span className="text-xs flex items-center gap-1" aria-live="polite">
              {status === "failed" ? (
                <>
                  <span className="text-red-600">Couldn&apos;t save.</span>
                  <button
                    type="button"
                    className="text-red-600 underline"
                    onClick={() => setColors((prev) => [...prev])}
                  >
                    Try again
                  </button>
                </>
              ) : dirty || status === "saving" ? (
                <span className="text-slate-500 flex items-center gap-1">
                  <Loader2 className="h-3 w-3 animate-spin" /> Saving…
                </span>
              ) : (
                saved.length > 0 && (
                  <span className="text-slate-500 flex items-center gap-1">
                    <Check className="h-3 w-3 text-emerald-600" /> Saved
                  </span>
                )
              )}
            </span>
            {colors.length > 0 && (
              <button
                type="button"
                className="text-xs text-slate-500 hover:text-red-600 hover:underline"
                onClick={() => setColors([])}
              >
                Clear all
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
