import { inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { departmentItems, type DepartmentItem } from "@/lib/db/schema";

/** The name wardrobe is filed under for a cast member: their character, else the actor. */
export function castWardrobeName(member: {
  character: string | null;
  displayName: string;
}): string {
  return member.character?.trim() || member.displayName.trim();
}

const same = (a: string | null | undefined, b: string) =>
  (a ?? "").trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Every actor has to be dressed, so every cast member always has at least one
 * wardrobe item. Any cast member with none gets a starter "wardrobe" entry the
 * lead then fills in. Returns the rows that were created.
 *
 * Each insert re-checks in SQL that the actor still has nothing, so two people
 * opening the page at the same moment don't both create the placeholder.
 */
export async function ensureCastWardrobe(
  projectId: number,
  cast: { character: string | null; displayName: string }[],
  items: Pick<DepartmentItem, "department" | "character">[]
): Promise<DepartmentItem[]> {
  const missing: string[] = [];
  for (const member of cast) {
    const who = castWardrobeName(member);
    if (!who || missing.some((m) => same(m, who))) continue;
    if (items.some((i) => i.department === "wardrobe" && same(i.character, who))) continue;
    missing.push(who);
  }

  if (missing.length === 0) return [];

  const note =
    "Added automatically — every actor needs wardrobe. Fill in the look, then add more pieces as needed.";
  const ids: number[] = [];
  for (const who of missing) {
    const result = await db.execute(sql`
      INSERT INTO department_items (project_id, department, name, category, character, notes)
      SELECT ${projectId}::integer, 'wardrobe', ${`${who} — wardrobe`}::text, 'Full look',
             ${who}::text, ${note}::text
      WHERE NOT EXISTS (
        SELECT 1 FROM department_items
        WHERE project_id = ${projectId}::integer
          AND department = 'wardrobe'
          AND lower(trim(character)) = lower(${who}::text)
      )
      RETURNING id
    `);
    for (const row of result.rows as { id: number }[]) ids.push(Number(row.id));
  }
  if (ids.length === 0) return [];
  return db.select().from(departmentItems).where(inArray(departmentItems.id, ids));
}
