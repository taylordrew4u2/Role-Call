import { db } from "@/lib/db";
import { projectMembers, scenes, scripts } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { getDepartmentAccess } from "@/lib/department-access";
import { DEPARTMENT_LABELS, scanScriptForItems } from "@/lib/department";
import { parseScenesFromScript } from "@/lib/parse-scenes";
import { parseCharactersFromScript } from "@/lib/parse-characters";

type Params = Promise<{ projectId: string }>;

// POST /api/projects/[projectId]/department/scan — reads the script and
// proposes wardrobe looks and props. Nothing is saved: the lead picks which
// suggestions to keep and adds them through the items route.
export async function POST(_request: Request, { params }: { params: Params }) {
  const { projectId } = await params;
  const access = await getDepartmentAccess(projectId);
  if (!access.ok) return access.response;
  const { canEdit } = access.context;
  if (!canEdit.wardrobe && !canEdit.props) {
    return Response.json(
      { error: "Only whoever is in charge of wardrobe or props can scan the script." },
      { status: 403 }
    );
  }

  const [[script], sceneRows, members] = await Promise.all([
    db.select().from(scripts).where(eq(scripts.projectId, access.id)),
    db.select().from(scenes).where(eq(scenes.projectId, access.id)).orderBy(scenes.sortOrder),
    db.select().from(projectMembers).where(eq(projectMembers.projectId, access.id)),
  ]);

  // Prefer the published final script; fall back to the working draft.
  const content = script?.finalContent?.trim() || script?.content?.trim() || "";
  if (!content) {
    return Response.json(
      { error: "No script text found. Add a script on the Script tab first." },
      { status: 400 }
    );
  }

  const parsed = parseScenesFromScript(content);
  if (parsed.length === 0) {
    return Response.json(
      {
        error:
          "Couldn't find any scene headings (like INT. KITCHEN - DAY) in the script, so there is nothing to scan.",
      },
      { status: 400 }
    );
  }

  const names = new Set<string>();
  for (const c of parseCharactersFromScript(content)) names.add(c.name.toUpperCase());
  for (const m of members) {
    if (m.kind === "cast" && m.character?.trim()) names.add(m.character.trim().toUpperCase());
  }

  // Map the script's scenes onto the project's saved scenes so accepted
  // suggestions arrive already linked: by scene number, then by heading.
  const byNumber = new Map<string, number>();
  const byHeading = new Map<string, number>();
  for (const s of sceneRows) {
    if (s.sceneNumber && !byNumber.has(s.sceneNumber)) byNumber.set(s.sceneNumber, s.id);
    const h = s.heading.trim().toLowerCase();
    if (h && !byHeading.has(h)) byHeading.set(h, s.id);
  }
  const sceneIdForNumber = new Map<string, number>();
  for (const p of parsed) {
    const id = byHeading.get(p.heading.trim().toLowerCase()) ?? byNumber.get(p.sceneNumber);
    if (id !== undefined) sceneIdForNumber.set(p.sceneNumber, id);
  }

  const suggestions = scanScriptForItems(parsed, [...names])
    .filter((s) => canEdit[s.department])
    .map((s) => ({
      ...s,
      departmentLabel: DEPARTMENT_LABELS[s.department],
      sceneIds: [
        ...new Set(
          s.sceneNumbers
            .map((n) => sceneIdForNumber.get(n))
            .filter((id): id is number => id !== undefined)
        ),
      ],
    }));

  return Response.json({
    suggestions,
    scenesInScript: parsed.length,
    scenesLinked: sceneIdForNumber.size,
  });
}
