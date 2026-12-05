import { db } from "@/lib/db";
import { departmentItems, scenes } from "@/lib/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { departmentForbidden, getDepartmentAccess } from "@/lib/department-access";
import { isDepartment } from "@/lib/department";
import { sanitizeItemInput } from "@/lib/department-items";

type Params = Promise<{ projectId: string; itemId: string }>;

async function loadItem(projectId: number, itemIdStr: string) {
  const itemId = parseInt(itemIdStr, 10);
  if (isNaN(itemId)) return null;
  const [item] = await db
    .select()
    .from(departmentItems)
    .where(and(eq(departmentItems.id, itemId), eq(departmentItems.projectId, projectId)));
  return item ?? null;
}

// PATCH /api/projects/[projectId]/department/items/[itemId]
export async function PATCH(request: Request, { params }: { params: Params }) {
  const { projectId, itemId } = await params;
  const access = await getDepartmentAccess(projectId);
  if (!access.ok) return access.response;

  const item = await loadItem(access.id, itemId);
  if (!item || !isDepartment(item.department)) {
    return Response.json({ error: "Item not found" }, { status: 404 });
  }
  if (!access.context.canEdit[item.department]) return departmentForbidden(item.department);

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  const sceneRows = await db
    .select({ id: scenes.id })
    .from(scenes)
    .where(eq(scenes.projectId, access.id));
  const parsed = sanitizeItemInput(
    body as Record<string, unknown>,
    item.department,
    new Set(sceneRows.map((s) => s.id))
  );
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });
  if (Object.keys(parsed.fields).length === 0) {
    return Response.json({ error: "No fields to update" }, { status: 400 });
  }

  // Per-scene continuity is merged key by key in SQL, so two people noting
  // different scenes of the same item at once never overwrite each other.
  const { sceneContinuity, ...fields } = parsed.fields;
  const continuity =
    sceneContinuity === undefined
      ? {}
      : {
          // Cleared scene ids travel as one JSON parameter: drizzle would expand
          // a JS array into a parameter list, which breaks when it is empty.
          sceneContinuity: sql`(${departmentItems.sceneContinuity} || ${JSON.stringify(sceneContinuity)}::jsonb) - ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(parsed.clearedScenes)}::jsonb))`,
        };

  const [updated] = await db
    .update(departmentItems)
    .set({ ...fields, ...continuity, updatedAt: new Date() })
    .where(and(eq(departmentItems.id, item.id), eq(departmentItems.projectId, access.id)))
    .returning();
  if (!updated) return Response.json({ error: "Item not found" }, { status: 404 });
  return Response.json(updated);
}

// DELETE /api/projects/[projectId]/department/items/[itemId]
export async function DELETE(_request: Request, { params }: { params: Params }) {
  const { projectId, itemId } = await params;
  const access = await getDepartmentAccess(projectId);
  if (!access.ok) return access.response;

  const item = await loadItem(access.id, itemId);
  if (!item || !isDepartment(item.department)) {
    return Response.json({ error: "Item not found" }, { status: 404 });
  }
  if (!access.context.canEdit[item.department]) return departmentForbidden(item.department);

  await db
    .delete(departmentItems)
    .where(and(eq(departmentItems.id, item.id), eq(departmentItems.projectId, access.id)));
  return Response.json({ ok: true });
}
