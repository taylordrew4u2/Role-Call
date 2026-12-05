"use client";

import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  CATEGORIES,
  DEPARTMENT_LABELS,
  ITEM_SOURCES,
  ITEM_STATUSES,
  SOURCE_LABELS,
  STATUS_HINTS,
  STATUS_LABELS,
  parseDollarsToCents,
  type Department,
  type ItemStatus,
} from "@/lib/department";
import { selectClass, textareaClass, type Item, type SceneLite } from "./types";

export type ItemDraft = Partial<Item> & { department: Department };

interface Props {
  /** The item being edited, or a draft (no id) when adding. */
  item: ItemDraft;
  scenes: SceneLite[];
  characterOptions: string[];
  /** Viewer can look but not change anything. */
  readOnly?: boolean;
  onClose: () => void;
  onSave: (fields: Record<string, unknown>, id?: number) => Promise<boolean>;
  onDelete: (id: number) => Promise<boolean>;
}

const centsToInput = (c: number | null | undefined) =>
  c === null || c === undefined ? "" : (c / 100).toFixed(c % 100 === 0 ? 0 : 2);

export function ItemDialog({ item, scenes, characterOptions, readOnly, onClose, onSave, onDelete }: Props) {
  const dept = item.department;
  const isNew = item.id === undefined;

  const [name, setName] = useState(item.name ?? "");
  const [category, setCategory] = useState(item.category ?? "");
  const [character, setCharacter] = useState(item.character ?? "");
  const [description, setDescription] = useState(item.description ?? "");
  const [sceneIds, setSceneIds] = useState<number[]>(item.sceneIds ?? []);
  const [status, setStatus] = useState<ItemStatus>((item.status as ItemStatus) ?? "needed");
  const [source, setSource] = useState(item.source ?? "");
  const [sourceDetail, setSourceDetail] = useState(item.sourceDetail ?? "");
  const [quantity, setQuantity] = useState(String(item.quantity ?? 1));
  const [backups, setBackups] = useState(String(item.backups ?? 0));
  const [size, setSize] = useState(item.size ?? "");
  const [estimated, setEstimated] = useState(centsToInput(item.estimatedCostCents));
  const [actual, setActual] = useState(centsToInput(item.actualCostCents));
  const [isHero, setIsHero] = useState(item.isHero ?? false);
  const [needsCare, setNeedsCare] = useState(item.needsCare ?? false);
  const [continuityNotes, setContinuityNotes] = useState(item.continuityNotes ?? "");
  const [notes, setNotes] = useState(item.notes ?? "");
  const [referenceUrl, setReferenceUrl] = useState(item.referenceUrl ?? "");
  const [returnBy, setReturnBy] = useState(item.returnBy ?? "");
  const [returnTo, setReturnTo] = useState(item.returnTo ?? "");

  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  const needsReturn = source === "rent" || source === "borrow" || source === "actor";

  function toggleScene(id: number) {
    setSceneIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (readOnly) return;
    setError("");
    if (!name.trim()) return setError("Give the item a name.");
    const qty = parseInt(quantity, 10);
    const bkp = parseInt(backups || "0", 10);
    if (!Number.isInteger(qty) || qty < 1) return setError("Quantity must be 1 or more.");
    if (!Number.isInteger(bkp) || bkp < 0) return setError("Backups must be 0 or more.");
    const est = parseDollarsToCents(estimated);
    const act = parseDollarsToCents(actual);
    if (estimated.trim() && est === null) return setError("Estimated cost isn't a valid amount.");
    if (actual.trim() && act === null) return setError("Actual cost isn't a valid amount.");
    if (referenceUrl.trim() && !/^https?:\/\//i.test(referenceUrl.trim())) {
      return setError("Reference link must start with http:// or https://");
    }

    setSaving(true);
    const ok = await onSave(
      {
        ...(isNew ? { department: dept } : {}),
        name,
        category: category || null,
        character: character || null,
        description: description || null,
        sceneIds,
        status,
        source: source || null,
        sourceDetail: sourceDetail || null,
        quantity: qty,
        backups: bkp,
        size: size || null,
        estimatedCostCents: est,
        actualCostCents: act,
        isHero,
        needsCare,
        continuityNotes: continuityNotes || null,
        notes: notes || null,
        referenceUrl: referenceUrl.trim() || null,
        returnBy: returnBy || null,
        returnTo: returnTo || null,
      },
      item.id
    );
    setSaving(false);
    if (ok) onClose();
  }

  async function remove() {
    if (item.id === undefined) return;
    setSaving(true);
    const ok = await onDelete(item.id);
    setSaving(false);
    if (ok) onClose();
  }

  const wardrobe = dept === "wardrobe";

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isNew
              ? `Add ${wardrobe ? "wardrobe piece" : "prop"}`
              : readOnly
                ? name
                : `Edit ${name || "item"}`}
          </DialogTitle>
          <DialogDescription>
            {DEPARTMENT_LABELS[dept]} ·{" "}
            {readOnly
              ? "view only"
              : "only the name is required — fill in the rest as you learn it."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit}>
          {/* A disabled fieldset locks every control inside it for view-only visitors. */}
          <fieldset disabled={readOnly} className="space-y-5 min-w-0">
          {/* What it is */}
          <fieldset className="space-y-3">
            <legend className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-1">
              What it is
            </legend>
            <div className="space-y-1.5">
              <Label htmlFor="di-name">Name</Label>
              <Input
                id="di-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={wardrobe ? "e.g. Maya — interview suit" : "e.g. Cracked phone"}
                maxLength={120}
                autoFocus={isNew}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="di-category">Type</Label>
                <select
                  id="di-category"
                  className={selectClass}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  <option value="">—</option>
                  {CATEGORIES[dept].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="di-character">{wardrobe ? "Worn by" : "Handled by"}</Label>
                <Input
                  id="di-character"
                  list="di-characters"
                  value={character}
                  onChange={(e) => setCharacter(e.target.value)}
                  placeholder="Character name"
                  maxLength={120}
                />
                <datalist id="di-characters">
                  {characterOptions.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="di-description">Look / description</Label>
              <textarea
                id="di-description"
                className={textareaClass}
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  wardrobe
                    ? "Colour, fit, fabric, era, how worn-in it should look"
                    : "Colour, size, brand to avoid, how it should look on camera"
                }
                maxLength={2000}
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-x-6 gap-y-2">
              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 accent-red-600"
                  checked={isHero}
                  onChange={(e) => setIsHero(e.target.checked)}
                />
                <span>
                  Hero — seen close up
                  <span className="block text-xs text-slate-400">Needs director sign-off and a backup</span>
                </span>
              </label>
              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 accent-red-600"
                  checked={needsCare}
                  onChange={(e) => setNeedsCare(e.target.checked)}
                />
                <span>
                  {wardrobe ? "Gets damaged / special handling" : "Safety-sensitive"}
                  <span className="block text-xs text-slate-400">
                    {wardrobe
                      ? "Wet, dirty, torn, stunt, or delicate"
                      : "Weapon look-alike, glass, fire, liquid, or food"}
                  </span>
                </span>
              </label>
            </div>
          </fieldset>

          {/* Scenes */}
          <fieldset>
            <legend className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-2">
              Scenes it appears in
            </legend>
            {scenes.length === 0 ? (
              <p className="text-sm text-slate-500">
                No scenes yet. Break the script into scenes on the Shot List tab to link items to
                them and get per-day pack lists.
              </p>
            ) : (
              <>
                <div className="flex gap-3 mb-2 text-xs">
                  <button
                    type="button"
                    className="text-red-600 hover:underline"
                    onClick={() => setSceneIds(scenes.map((s) => s.id))}
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    className="text-slate-500 hover:underline"
                    onClick={() => setSceneIds([])}
                  >
                    Clear
                  </button>
                  <span className="text-slate-400">{sceneIds.length} selected</span>
                </div>
                <div className="max-h-40 overflow-y-auto rounded-md border border-slate-200 divide-y divide-slate-100">
                  {scenes.map((s) => (
                    <label
                      key={s.id}
                      className="flex items-center gap-2.5 px-3 py-2 text-sm text-slate-700 cursor-pointer hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-red-600 shrink-0"
                        checked={sceneIds.includes(s.id)}
                        onChange={() => toggleScene(s.id)}
                      />
                      <span className="font-mono text-xs text-slate-400 w-8 shrink-0">
                        {s.sceneNumber || "—"}
                      </span>
                      <span className="truncate">{s.heading}</span>
                    </label>
                  ))}
                </div>
              </>
            )}
          </fieldset>

          {/* Sourcing */}
          <fieldset className="space-y-3">
            <legend className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-1">
              Sourcing & status
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="di-status">Status</Label>
                <select
                  id="di-status"
                  className={selectClass}
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ItemStatus)}
                >
                  {ITEM_STATUSES.map((s) => (
                    <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                  ))}
                </select>
                <p className="text-xs text-slate-400">{STATUS_HINTS[dept][status]}</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="di-source">Where it comes from</Label>
                <select
                  id="di-source"
                  className={selectClass}
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                >
                  <option value="">Not decided</option>
                  {ITEM_SOURCES.map((s) => (
                    <option key={s} value={s}>{SOURCE_LABELS[s]}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="di-source-detail">Store, person, or pickup details</Label>
              <Input
                id="di-source-detail"
                value={sourceDetail}
                onChange={(e) => setSourceDetail(e.target.value)}
                placeholder="e.g. Thrift store on 5th · Sam's garage · order #1234"
                maxLength={500}
              />
            </div>
            <div className={`grid grid-cols-2 ${wardrobe ? "sm:grid-cols-5" : "sm:grid-cols-4"} gap-3`}>
              <div className="space-y-1.5">
                <Label htmlFor="di-qty">Quantity</Label>
                <Input id="di-qty" type="number" min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="di-backups">Backups</Label>
                <Input id="di-backups" type="number" min={0} value={backups} onChange={(e) => setBackups(e.target.value)} />
              </div>
              {wardrobe && (
                <div className="space-y-1.5">
                  <Label htmlFor="di-size">Size</Label>
                  <Input id="di-size" value={size} onChange={(e) => setSize(e.target.value)} placeholder="M / 32x30" maxLength={60} />
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="di-est">Est. cost $</Label>
                <Input id="di-est" inputMode="decimal" value={estimated} onChange={(e) => setEstimated(e.target.value)} placeholder="0" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="di-act">Actual $</Label>
                <Input id="di-act" inputMode="decimal" value={actual} onChange={(e) => setActual(e.target.value)} placeholder="0" />
              </div>
            </div>
            <p className="text-xs text-slate-400 -mt-1">
              Costs are the total for this line, backups included.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="di-return-by">
                  Return by{needsReturn && !returnBy ? " (recommended)" : ""}
                </Label>
                <Input id="di-return-by" type="date" value={returnBy} onChange={(e) => setReturnBy(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="di-return-to">Return to</Label>
                <Input
                  id="di-return-to"
                  value={returnTo}
                  onChange={(e) => setReturnTo(e.target.value)}
                  placeholder="Who or where it goes back to"
                  maxLength={200}
                />
              </div>
            </div>
          </fieldset>

          {/* Continuity */}
          <fieldset className="space-y-3">
            <legend className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-1">
              Continuity & notes
            </legend>
            <div className="space-y-1.5">
              <Label htmlFor="di-continuity">Continuity notes</Label>
              <textarea
                id="di-continuity"
                className={textareaClass}
                rows={3}
                value={continuityNotes}
                onChange={(e) => setContinuityNotes(e.target.value)}
                placeholder={
                  wardrobe
                    ? "Sc. 3: sleeves rolled, top button open. Sc. 5 onward: coffee stain on left cuff."
                    : "Sc. 2: glass half full, in right hand. Sc. 4: screen already cracked."
                }
                maxLength={4000}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="di-notes">Other notes</Label>
              <textarea
                id="di-notes"
                className={textareaClass}
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Care instructions, who approved it, what still has to happen"
                maxLength={4000}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="di-ref">Reference link</Label>
              <Input
                id="di-ref"
                type="url"
                value={referenceUrl}
                onChange={(e) => setReferenceUrl(e.target.value)}
                placeholder="https://… photo, product page, or shared album"
                maxLength={1000}
              />
            </div>
          </fieldset>

          {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
          </fieldset>

          <DialogFooter className="gap-2 sm:justify-between mt-5">
            {readOnly ? (
              <span />
            ) : !isNew ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <Button type="button" variant="destructive" size="sm" onClick={remove} disabled={saving}>
                    Delete for good
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
                    Keep
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-red-600 hover:bg-red-50 hover:text-red-700"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </Button>
              )
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                {readOnly ? "Close" : "Cancel"}
              </Button>
              {!readOnly && (
                <Button type="submit" disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {isNew ? "Add item" : "Save"}
                </Button>
              )}
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
