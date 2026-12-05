import { db } from "@/lib/db";
import { assignments, projectMembers } from "@/lib/db/schema";
import type { Project } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { getProjectRoles } from "@/lib/db/project-roles";
import { getProjectAccess, isProjectEditor } from "@/lib/project-access";
import {
  DEPARTMENTS,
  DEPARTMENT_LABELS,
  departmentsForRoleName,
  type Department,
} from "@/lib/department";

export interface DepartmentPerson {
  memberId: number;
  displayName: string;
  isYou: boolean;
}

/** One role that leads a department, and who is marked in charge of it. */
export interface DepartmentLeadRole {
  roleId: number;
  roleName: string;
  duties: string[];
  lead: DepartmentPerson | null;
  backup: DepartmentPerson | null;
}

export interface DepartmentContext {
  /** Owner / director / writer — can edit both departments. */
  isManager: boolean;
  leads: Record<Department, DepartmentLeadRole[]>;
  /** Departments the current user is the lead or backup for. */
  youLead: Record<Department, boolean>;
  canEdit: Record<Department, boolean>;
}

/**
 * Works out who is marked in charge of wardrobe and of props — the members
 * assigned (or set as backup) to the matching roles on the Team tab — and
 * what the current user may edit. Leads and backups can edit their own
 * department; project managers can edit both.
 */
export async function getDepartmentContext(
  project: Project,
  userId: string
): Promise<DepartmentContext> {
  const [isManager, roles, asg, members] = await Promise.all([
    isProjectEditor(project, userId),
    getProjectRoles(project.id, project.rolesTemplateLoaded),
    db.select().from(assignments).where(eq(assignments.projectId, project.id)),
    db.select().from(projectMembers).where(eq(projectMembers.projectId, project.id)),
  ]);

  const memberById = new Map(members.map((m) => [m.id, m]));
  const person = (memberId: number | null): DepartmentPerson | null => {
    const m = memberId === null ? undefined : memberById.get(memberId);
    if (!m) return null;
    return {
      memberId: m.id,
      displayName: m.displayName,
      isYou: !!m.clerkUserId && m.clerkUserId === userId,
    };
  };

  const leads: Record<Department, DepartmentLeadRole[]> = { wardrobe: [], props: [] };
  const youLead: Record<Department, boolean> = { wardrobe: false, props: false };

  for (const role of roles) {
    const depts = departmentsForRoleName(role.name);
    if (depts.length === 0) continue;
    const a = asg.find((x) => x.roleId === role.id);
    const entry: DepartmentLeadRole = {
      roleId: role.id,
      roleName: role.name,
      duties: (role.duties as string[]) ?? [],
      lead: person(a?.assignedMemberId ?? null),
      backup: person(a?.backupMemberId ?? null),
    };
    for (const d of depts) {
      leads[d].push(entry);
      if (entry.lead?.isYou || entry.backup?.isYou) youLead[d] = true;
    }
  }

  const canEdit = { wardrobe: false, props: false } as Record<Department, boolean>;
  for (const d of DEPARTMENTS) canEdit[d] = isManager || youLead[d];

  return { isManager, leads, youLead, canEdit };
}

type Ok = {
  ok: true;
  userId: string;
  id: number;
  project: Project;
  context: DepartmentContext;
};
type Err = { ok: false; response: Response };

/** API guard: signed in, project exists, department context resolved. */
export async function getDepartmentAccess(projectIdStr: string): Promise<Ok | Err> {
  const access = await getProjectAccess(projectIdStr);
  if (!access.ok) return access;
  const context = await getDepartmentContext(access.project, access.userId);
  return { ...access, context };
}

/** 403 response for someone who is not in charge of `department`. */
export function departmentForbidden(department: Department): Response {
  return Response.json(
    {
      error: `Only whoever is in charge of ${DEPARTMENT_LABELS[department].toLowerCase()} (or a director, writer, or owner) can change this.`,
    },
    { status: 403 }
  );
}
