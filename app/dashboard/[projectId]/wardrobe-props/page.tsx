import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import {
  castSizes,
  departmentItems,
  departmentState,
  projectMembers,
  projects,
  scenes,
  shootDays,
  shots,
} from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { ensureAllSchema } from "@/lib/db/ensure-all-schema";
import { getDepartmentContext } from "@/lib/department-access";
import { castWardrobeName, ensureCastWardrobe } from "@/lib/department-cast";
import { DepartmentBoard } from "@/components/department/DepartmentBoard";
import type { Item, SizesByMember } from "@/components/department/types";

type Params = Promise<{ projectId: string }>;

export default async function WardrobePropsPage({ params }: { params: Params }) {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  const { projectId } = await params;
  const id = parseInt(projectId, 10);
  if (isNaN(id)) redirect("/dashboard");

  await ensureAllSchema();

  const [project] = await db.select().from(projects).where(eq(projects.id, id));
  if (!project) redirect("/dashboard");

  const [context, items, sceneRows, shotRows, days, members, [state], sizeRows] = await Promise.all([
    getDepartmentContext(project, userId),
    db
      .select()
      .from(departmentItems)
      .where(eq(departmentItems.projectId, id))
      .orderBy(departmentItems.sortOrder, departmentItems.id),
    db
      .select({ id: scenes.id, sceneNumber: scenes.sceneNumber, heading: scenes.heading })
      .from(scenes)
      .where(eq(scenes.projectId, id))
      .orderBy(scenes.sortOrder),
    db
      .select({ sceneId: shots.sceneId, shootDayId: shots.shootDayId, status: shots.status })
      .from(shots)
      .where(eq(shots.projectId, id)),
    db
      .select({
        id: shootDays.id,
        dayNumber: shootDays.dayNumber,
        shootDate: shootDays.shootDate,
        location: shootDays.location,
        callTime: shootDays.callTime,
      })
      .from(shootDays)
      .where(eq(shootDays.projectId, id))
      .orderBy(shootDays.sortOrder),
    db.select().from(projectMembers).where(eq(projectMembers.projectId, id)),
    db.select().from(departmentState).where(eq(departmentState.projectId, id)),
    db.select().from(castSizes).where(eq(castSizes.projectId, id)),
  ]);

  // A scene is "on" a shoot day when any of its (non-omitted) shots is scheduled there.
  const sceneDays: Record<number, number[]> = {};
  for (const shot of shotRows) {
    if (shot.sceneId === null || shot.shootDayId === null || shot.status === "omitted") continue;
    const list = (sceneDays[shot.sceneId] ??= []);
    if (!list.includes(shot.shootDayId)) list.push(shot.shootDayId);
  }

  const castMembers = members.filter((m) => m.kind === "cast");
  // Every actor has to be dressed: give anyone with no wardrobe a starter entry.
  items.push(...(await ensureCastWardrobe(id, castMembers, items)));

  const cast = castMembers.map((m) => ({
    memberId: m.id,
    displayName: m.displayName,
    character: m.character,
    wardrobeName: castWardrobeName(m),
  }));

  // Everyone on the project can see the whole section; only editing is gated.
  const sizes: SizesByMember = {};
  for (const row of sizeRows) sizes[row.memberId] = row.sizes;

  return (
    <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6">
      <DepartmentBoard
        data={{
          projectId: id,
          today: new Date().toISOString().slice(0, 10),
          leads: context.leads,
          youLead: context.youLead,
          canEdit: context.canEdit,
          scenes: sceneRows,
          sceneDays,
          days,
          cast,
        }}
        initialItems={items.map((row) => {
          // Drop server-only columns before handing rows to the client board.
          const item: Partial<typeof row> = { ...row };
          delete item.createdAt;
          delete item.updatedAt;
          delete item.projectId;
          return item as Item;
        })}
        initialChecklist={state?.checklist ?? {}}
        initialBriefs={state?.briefs ?? {}}
        initialPalettes={state?.palettes ?? {}}
        initialSizes={sizes}
      />
    </main>
  );
}
