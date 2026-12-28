import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  canManageKind,
  fbcRecordDataSchema,
  type AppRole,
  type FbcKind,
  type FbcRecordData,
} from "@shared/fbc";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import {
  deleteFbcRecord,
  getFbcRecord,
  getFbcRole,
  listFbcRecords,
  listFbcUsers,
  setFbcRoleAssignment,
  upsertFbcRecord,
} from "./fbcDb";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuidRecordId(id: string): boolean {
  return UUID_PATTERN.test(id);
}

export function canManageFbcRecord(role: AppRole, kind: FbcKind): boolean {
  return canManageKind(role, kind);
}

export function isFbcAccessAdmin(accountRole: string): boolean {
  return accountRole === "admin";
}

export function isSelfRoleDowngrade(
  actorOpenId: string,
  targetOpenId: string,
  targetRole: "pengurus" | "pembina" | null,
): boolean {
  return actorOpenId === targetOpenId && targetRole !== "pengurus";
}

/** Public state omits evaluations and redacts personal coaching/attendance notes. */
export function stateDataForRole(data: FbcRecordData, role: AppRole): FbcRecordData | null {
  if (role !== "public") return data;
  if (data.kind === "assessment") return null;
  if (data.kind === "member") return { ...data, notes: "" };
  if (data.kind === "session") return { ...data, notes: "" };
  return data;
}

function assertRecordPermission(role: AppRole, kind: FbcKind) {
  if (!canManageFbcRecord(role, kind)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Peran Anda tidak dapat mengelola jenis data ini." });
  }
}

function assertAccessAdmin(accountRole: string) {
  if (!isFbcAccessAdmin(accountRole)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Hanya admin/pemilik yang dapat mengelola akses." });
  }
}

// Parse the shared domain schema, while explicitly rejecting role claims rather
// than trusting or persisting any role field supplied alongside record data.
const recordDataInputSchema = z.unknown().transform((raw, ctx): FbcRecordData => {
  if (raw !== null && typeof raw === "object" && !Array.isArray(raw) && "role" in raw) {
    ctx.addIssue({ code: "custom", message: "Peran tidak boleh dikirim bersama data rekaman." });
    return z.NEVER;
  }
  const parsed = fbcRecordDataSchema.safeParse(raw);
  if (!parsed.success) {
    ctx.addIssue({
      code: "custom",
      message: parsed.error.issues.map(issue => `${issue.path.join(".")}: ${issue.message}`).join("; "),
    });
    return z.NEVER;
  }
  return parsed.data;
});

export const fbcUpsertInputSchema = z.object({
  id: z.string().min(1).max(64).optional(),
  data: recordDataInputSchema,
}).strict();

const setRoleInputSchema = z.object({
  openId: z.string().min(1).max(64),
  role: z.enum(["pengurus", "pembina"]).nullable(),
}).strict();

function isoTimestamp(value: unknown): string | null {
  const date = value instanceof Date ? value : new Date(value as string);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export const fbcRouter = router({
  state: publicProcedure.query(async ({ ctx }) => {
    const role: AppRole = ctx.user ? await getFbcRole(ctx.user.openId) : "public";
    const rows = await listFbcRecords();
    const records: Array<{ id: string; data: FbcRecordData; createdAt: string; updatedAt: string }> = [];
    for (const row of rows) {
      const parsed = fbcRecordDataSchema.safeParse(row.data);
      if (!parsed.success || parsed.data.kind !== row.kind) continue;
      const visibleData = stateDataForRole(parsed.data, role);
      if (!visibleData) continue;
      const createdAt = isoTimestamp(row.createdAt);
      const updatedAt = isoTimestamp(row.updatedAt);
      if (!createdAt || !updatedAt) continue;
      records.push({ id: row.id, data: visibleData, createdAt, updatedAt });
    }
    return records;
  }),

  me: publicProcedure.query(async ({ ctx }) => {
    if (!ctx.user) return { role: "public" as const, user: null };
    return {
      role: await getFbcRole(ctx.user.openId),
      user: { name: ctx.user.name ?? null },
    };
  }),

  upsert: protectedProcedure
    .input(fbcUpsertInputSchema)
    .mutation(async ({ ctx, input }) => {
      const existing = input.id ? await getFbcRecord(input.id) : undefined;
      if (existing && existing.kind !== input.data.kind) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Jenis rekaman tidak dapat diubah." });
      }
      const role = await getFbcRole(ctx.user.openId);
      assertRecordPermission(role, existing?.kind ?? input.data.kind);

      let id = input.id;
      if (existing) {
        id = existing.id;
      } else if (id) {
        if (!isUuidRecordId(id)) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "ID rekaman baru harus berupa UUID." });
        }
      } else {
        id = randomUUID();
      }

      const saved = await upsertFbcRecord(id, input.data);
      const parsed = fbcRecordDataSchema.safeParse(saved.data);
      if (!parsed.success || parsed.data.kind !== saved.kind) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Rekaman tersimpan tidak valid." });
      }
      const createdAt = isoTimestamp(saved.createdAt);
      const updatedAt = isoTimestamp(saved.updatedAt);
      if (!createdAt || !updatedAt) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Waktu rekaman tidak valid." });
      }
      return { id: saved.id, data: parsed.data, createdAt, updatedAt };
    }),

  remove: protectedProcedure
    .input(z.object({ id: z.string().min(1).max(64) }).strict())
    .mutation(async ({ ctx, input }) => {
      const record = await getFbcRecord(input.id);
      if (!record) throw new TRPCError({ code: "NOT_FOUND", message: "Rekaman tidak ditemukan." });
      const role = await getFbcRole(ctx.user.openId);
      assertRecordPermission(role, record.kind);
      await deleteFbcRecord(record.id);
      return { success: true as const };
    }),

  users: protectedProcedure.query(async ({ ctx }) => {
    assertAccessAdmin(ctx.user.role);
    return listFbcUsers();
  }),

  setRole: protectedProcedure
    .input(setRoleInputSchema)
    .mutation(async ({ ctx, input }) => {
      assertAccessAdmin(ctx.user.role);
      if (isSelfRoleDowngrade(ctx.user.openId, input.openId, input.role)) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Anda tidak dapat menurunkan peran sendiri." });
      }
      const updated = await setFbcRoleAssignment(input.openId, input.role, ctx.user.openId);
      if (!updated) throw new TRPCError({ code: "NOT_FOUND", message: "Akun target tidak ditemukan." });
      return { success: true as const };
    }),
});
