import { db } from "@/lib/db";
import { departmentItems, scenes } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { departmentForbidden, getDepartmentAccess } from "@/lib/department-access";
import { isDepartment } from "@/lib/department";
import { sanitizeItemInput } from "@/lib/department-items";

type Params = Promise<{ projectId: string }>;

// Upper bounds that keep one project's list (and the free-tier database) sane.
const MAX_ITEMS_PER_PROJECT = 1500;
const MAX_BATCH = 200;

// GET /api/projects/[projectId]/department/items — every wardrobe & prop item
export async function GET(_request: Request, { params }: { params: Params }) {
  const { projectId } = await params;
  const access = await getDepartmentAccess(projectId);
  if (!access.ok) return access.response;

  const rows = await db
    .select()
    .from(departmentItems)
    .where(eq(departmentItems.projectId, access.id))
    .orderBy(departmentItems.sortOrder, departmentItems.id);
  return Response.json(rows);
}

// POST /api/projects/[projectId]/department/items
// Body: one item ({ department, name, ... }) or { items: [...] } to add several
// at once (used when accepting suggestions from the script scan).
export async function POST(request: Request, { params }: { params: Params }) {
  const { projectId } = await params;
  const access = await getDepartmentAccess(projectId);
  if (!access.ok) return access.response;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }
  const isBatch = Array.isArray((body as { items?: unknown }).items);
  const inputs: unknown[] = isBatch ? (body as { items: unknown[] }).items : [body];
  if (inputs.length === 0 || inputs.length > MAX_BATCH) {
    return Response.json(
      { error: `Add between 1 and ${MAX_BATCH} items at a time` },
      { status: 400 }
    );
  }

  const [sceneRows, existing] = await Promise.all([
    db.select({ id: scenes.id }).from(scenes).where(eq(scenes.projectId, access.id)),
    db
      .select({ id: departmentItems.id })
      .from(departmentItems)
      .where(eq(departmentItems.projectId, access.id)),
  ]);
  if (existing.length + inputs.length > MAX_ITEMS_PER_PROJECT) {
    return Response.json(
      { error: `A project can hold up to ${MAX_ITEMS_PER_PROJECT} wardrobe and prop items` },
      { status: 400 }
    );
  }
  const validSceneIds = new Set(sceneRows.map((s) => s.id));

  let sortOrder = existing.length;
  const values = [];
  for (const input of inputs) {
    if (!input || typeof input !== "object") {
      return Response.json({ error: "Invalid item" }, { status: 400 });
    }
    const raw = input as Record<string, unknown>;
    if (!isDepartment(raw.department)) {
      return Response.json({ error: "department must be wardrobe or props" }, { status: 400 });
    }
    if (!access.context.canEdit[raw.department]) return departmentForbidden(raw.department);

    const parsed = sanitizeItemInput(raw, raw.department, validSceneIds);
    if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });
    if (!parsed.fields.name) {
      return Response.json({ error: "Give the item a name" }, { status: 400 });
    }
    values.push({
      ...parsed.fields,
      name: parsed.fields.name,
      projectId: access.id,
      department: raw.department,
      sortOrder: sortOrder++,
    });
  }

  const created = await db.insert(departmentItems).values(values).returning();
  return Response.json(isBatch ? created : created[0], { status: 201 });
}
