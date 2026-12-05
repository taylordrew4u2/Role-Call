import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

// Tables behind the Wardrobe & Props section. Created lazily with idempotent
// DDL (same approach as the other ensure-* modules) so existing databases pick
// them up without a manual `drizzle-kit push`.
let ensured: Promise<void> | undefined;

export function ensureDepartmentSchema(): Promise<void> {
  if (!ensured) {
    ensured = (async () => {
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS department_items (
          id serial PRIMARY KEY,
          project_id integer NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
          department text NOT NULL,
          name text NOT NULL,
          category text,
          description text,
          character text,
          scene_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
          status text NOT NULL DEFAULT 'needed',
          source text,
          source_detail text,
          quantity integer NOT NULL DEFAULT 1,
          backups integer NOT NULL DEFAULT 0,
          size text,
          estimated_cost_cents integer,
          actual_cost_cents integer,
          is_hero boolean NOT NULL DEFAULT false,
          needs_care boolean NOT NULL DEFAULT false,
          continuity_notes text,
          notes text,
          reference_url text,
          return_by date,
          return_to text,
          sort_order integer NOT NULL DEFAULT 0,
          created_at timestamp DEFAULT now() NOT NULL,
          updated_at timestamp DEFAULT now() NOT NULL
        )
      `);
      await db.execute(sql`
        ALTER TABLE department_items
          ADD COLUMN IF NOT EXISTS scene_continuity jsonb NOT NULL DEFAULT '{}'::jsonb
      `);
      await db.execute(sql`
        CREATE INDEX IF NOT EXISTS department_items_project_idx
          ON department_items (project_id)
      `);
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS department_state (
          project_id integer PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
          checklist jsonb NOT NULL DEFAULT '{}'::jsonb,
          briefs jsonb NOT NULL DEFAULT '{}'::jsonb
        )
      `);
      await db.execute(sql`
        ALTER TABLE department_state
          ADD COLUMN IF NOT EXISTS palettes jsonb NOT NULL DEFAULT '{}'::jsonb
      `);
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS cast_sizes (
          member_id integer PRIMARY KEY REFERENCES project_members(id) ON DELETE CASCADE,
          project_id integer NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
          sizes jsonb NOT NULL DEFAULT '{}'::jsonb
        )
      `);
    })().catch((err) => {
      ensured = undefined;
      throw err;
    });
  }
  return ensured;
}
