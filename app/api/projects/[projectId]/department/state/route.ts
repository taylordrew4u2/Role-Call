import { db } from "@/lib/db";
import { departmentState } from "@/lib/db/schema";
import { sql } from "drizzle-orm";
import { departmentForbidden, getDepartmentAccess } from "@/lib/department-access";
import { checklistKey, CHECKLISTS, isDepartment } from "@/lib/department";

type Params = Promise<{ projectId: string }>;

const MAX_BRIEF = 6000;

// PATCH /api/projects/[projectId]/department/state
// Body: { department, taskKey, done }  — tick / untick a checklist task
//    or { department, brief }          — save the department brief
// Each write touches a single JSON key, so two leads ticking different tasks
// at the same moment never overwrite each other.
export async function PATCH(request: Request, { params }: { params: Params }) {
  const { projectId } = await params;
  const access = await getDepartmentAccess(projectId);
  if (!access.ok) return access.response;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || !isDepartment(body.department)) {
    return Response.json({ error: "department must be wardrobe or props" }, { status: 400 });
  }
  const department = body.department;
  if (!access.context.canEdit[department]) return departmentForbidden(department);

  if (typeof body.brief === "string") {
    const brief = body.brief.slice(0, MAX_BRIEF);
    const patch = JSON.stringify({ [department]: brief });
    await db
      .insert(departmentState)
      .values({ projectId: access.id, briefs: { [department]: brief } })
      .onConflictDoUpdate({
        target: departmentState.projectId,
        set: { briefs: sql`${departmentState.briefs} || ${patch}::jsonb` },
      });
    return Response.json({ ok: true });
  }

  if (typeof body.taskKey === "string" && typeof body.done === "boolean") {
    const known = CHECKLISTS[department].some((p) =>
      p.tasks.some((t) => t.key === body.taskKey)
    );
    if (!known) return Response.json({ error: "Unknown checklist task" }, { status: 400 });

    const key = checklistKey(department, body.taskKey);
    if (body.done) {
      const patch = JSON.stringify({ [key]: true });
      await db
        .insert(departmentState)
        .values({ projectId: access.id, checklist: { [key]: true } })
        .onConflictDoUpdate({
          target: departmentState.projectId,
          set: { checklist: sql`${departmentState.checklist} || ${patch}::jsonb` },
        });
    } else {
      await db
        .insert(departmentState)
        .values({ projectId: access.id })
        .onConflictDoUpdate({
          target: departmentState.projectId,
          set: { checklist: sql`${departmentState.checklist} - ${key}::text` },
        });
    }
    return Response.json({ ok: true });
  }

  return Response.json({ error: "Nothing to update" }, { status: 400 });
}
