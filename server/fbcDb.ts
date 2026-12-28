import { desc, eq } from "drizzle-orm";
import { fbcRecords, fbcRoleAssignments, users } from "../drizzle/schema";
import type { AppRole, FbcRecordData, FbcUser } from "@shared/fbc";
import { getDb } from "./db";

function requireDb(db: Awaited<ReturnType<typeof getDb>>) {
  if (!db) throw new Error("Database is not available");
  return db;
}

export type FbcRecordRow = typeof fbcRecords.$inferSelect;

export async function listFbcRecords(): Promise<FbcRecordRow[]> {
  const db = requireDb(await getDb());
  return db.select().from(fbcRecords).orderBy(desc(fbcRecords.createdAt));
}

export async function getFbcRecord(id: string): Promise<FbcRecordRow | undefined> {
  const db = requireDb(await getDb());
  const rows = await db.select().from(fbcRecords).where(eq(fbcRecords.id, id)).limit(1);
  return rows[0];
}

export async function upsertFbcRecord(id: string, data: FbcRecordData): Promise<FbcRecordRow> {
  const db = requireDb(await getDb());
  await db.insert(fbcRecords).values({ id, kind: data.kind, data }).onDuplicateKeyUpdate({
    set: { kind: data.kind, data },
  });
  const saved = await getFbcRecord(id);
  if (!saved) throw new Error("FBC record could not be read after save");
  return saved;
}

export async function deleteFbcRecord(id: string): Promise<void> {
  const db = requireDb(await getDb());
  await db.delete(fbcRecords).where(eq(fbcRecords.id, id));
}

/** Role authority is the app users table's admin flag, then the explicit FBC assignment. */
export async function getFbcRole(openId: string): Promise<AppRole> {
  const db = requireDb(await getDb());
  const rows = await db
    .select({ accountRole: users.role, assignedRole: fbcRoleAssignments.appRole })
    .from(users)
    .leftJoin(fbcRoleAssignments, eq(users.openId, fbcRoleAssignments.openId))
    .where(eq(users.openId, openId))
    .limit(1);
  const account = rows[0];
  if (!account) return "public";
  if (account.accountRole === "admin") return "pengurus";
  return account.assignedRole ?? "public";
}

/** Return only the explicitly approved identity fields and effective app role. */
export async function listFbcUsers(): Promise<FbcUser[]> {
  const db = requireDb(await getDb());
  const rows = await db
    .select({
      openId: users.openId,
      name: users.name,
      email: users.email,
      accountRole: users.role,
      assignedRole: fbcRoleAssignments.appRole,
    })
    .from(users)
    .leftJoin(fbcRoleAssignments, eq(users.openId, fbcRoleAssignments.openId))
    .orderBy(users.name, users.openId);
  return rows.map(row => ({
    openId: row.openId,
    name: row.name,
    email: row.email,
    role: row.accountRole === "admin" ? "pengurus" : row.assignedRole ?? "public",
  }));
}

/** Verifies the target account and creates, replaces, or removes its assignment. */
export async function setFbcRoleAssignment(
  openId: string,
  role: "pengurus" | "pembina" | null,
  grantedByOpenId: string,
): Promise<boolean> {
  const db = requireDb(await getDb());
  const target = await db.select({ id: users.id }).from(users).where(eq(users.openId, openId)).limit(1);
  if (!target.length) return false;

  if (role === null) {
    await db.delete(fbcRoleAssignments).where(eq(fbcRoleAssignments.openId, openId));
    return true;
  }

  await db.insert(fbcRoleAssignments)
    .values({ openId, appRole: role, grantedByOpenId })
    .onDuplicateKeyUpdate({ set: { appRole: role, grantedByOpenId } });
  return true;
}
