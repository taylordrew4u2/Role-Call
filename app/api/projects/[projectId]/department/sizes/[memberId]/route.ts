import { db } from "@/lib/db";
import { castSizes, projectMembers } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { departmentForbidden, getDepartmentAccess } from "@/lib/department-access";
import { SIZE_FIELDS } from "@/lib/department";

type Params = Promise<{ projectId: string; memberId: string }>;

const SIZE_KEYS = [...SIZE_FIELDS.map((f) => f.key), "notes"] as const;

// PUT /api/projects/[projectId]/department/sizes/[memberId] — save a cast
// member's clothing sizes. Anyone on the project can read them (on the page);
// only the wardrobe lead (or a project manager) can change them.
export async function PUT(request: Request, { params }: { params: Params }) {
  const { projectId, memberId } = await params;
  const access = await getDepartmentAccess(projectId);
  if (!access.ok) return access.response;
  if (!access.context.canEdit.wardrobe) return departmentForbidden("wardrobe");

  const mid = parseInt(memberId, 10);
  if (isNaN(mid)) return Response.json({ error: "Invalid member ID" }, { status: 400 });
  const [member] = await db
    .select({ id: projectMembers.id })
    .from(projectMembers)
    .where(and(eq(projectMembers.id, mid), eq(projectMembers.projectId, access.id)));
  if (!member) return Response.json({ error: "Cast member not found" }, { status: 404 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ error: "Invalid request body" }, { status: 400 });

  const sizes: Record<string, string> = {};
  for (const key of SIZE_KEYS) {
    const v = body[key];
    if (typeof v !== "string") continue;
    const trimmed = v.trim().slice(0, key === "notes" ? 500 : 40);
    if (trimmed) sizes[key] = trimmed;
  }

  await db
    .insert(castSizes)
    .values({ memberId: mid, projectId: access.id, sizes })
    .onConflictDoUpdate({ target: castSizes.memberId, set: { sizes } });
  return Response.json({ memberId: mid, sizes });
}
