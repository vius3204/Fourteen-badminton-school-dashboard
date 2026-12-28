import { describe, expect, it } from "vitest";
import {
  canManageFbcRecord,
  fbcUpsertInputSchema,
  isFbcAccessAdmin,
  isSelfRoleDowngrade,
  isUuidRecordId,
  stateDataForRole,
} from "./fbcRouter";
import { summarizeCash, summarizeAttendance, type FbcRecordData, type StoredFbcRecord } from "../shared/fbc";

const validTransaction = {
  kind: "transaction" as const,
  date: "2026-12-28",
  direction: "income" as const,
  amount: 250_000,
  category: "Iuran",
  description: "Iuran bulanan",
  paymentMethod: "transfer" as const,
};

const record = (id: string, data: StoredFbcRecord["data"]): StoredFbcRecord => ({
  id,
  data,
  createdAt: "2026-12-28T00:00:00.000Z",
  updatedAt: "2026-12-28T00:00:00.000Z",
});

describe("FBC server authorization", () => {
  it("grants pengurus all record kinds and pembina assessment-only access", () => {
    const kinds = ["transaction", "member", "session", "assessment", "plan", "announcement"] as const;
    expect(kinds.every(kind => canManageFbcRecord("pengurus", kind))).toBe(true);
    expect(canManageFbcRecord("pembina", "assessment")).toBe(true);
    expect(kinds.filter(kind => canManageFbcRecord("pembina", kind))).toEqual(["assessment"]);
    expect(kinds.every(kind => !canManageFbcRecord("public", kind))).toBe(true);
  });

  it("limits role assignment administration to application admins", () => {
    expect(isFbcAccessAdmin("admin")).toBe(true);
    expect(isFbcAccessAdmin("user")).toBe(false);
    expect(isFbcAccessAdmin("pengurus")).toBe(false);
  });

  it("prevents an actor from lowering their own role", () => {
    expect(isSelfRoleDowngrade("admin-1", "admin-1", null)).toBe(true);
    expect(isSelfRoleDowngrade("admin-1", "admin-1", "pembina")).toBe(true);
    expect(isSelfRoleDowngrade("admin-1", "admin-1", "pengurus")).toBe(false);
    expect(isSelfRoleDowngrade("admin-1", "member-1", null)).toBe(false);
  });
});

describe("FBC record validation and domain calculations", () => {
  it("accepts a valid transaction and rejects malformed payloads and client role claims", () => {
    expect(fbcUpsertInputSchema.safeParse({ data: validTransaction }).success).toBe(true);
    expect(fbcUpsertInputSchema.safeParse({ data: { ...validTransaction, amount: 0 } }).success).toBe(false);
    expect(fbcUpsertInputSchema.safeParse({ data: { ...validTransaction, role: "pengurus" } }).success).toBe(false);
    expect(isUuidRecordId("20bdaf8c-c9c3-4973-af0f-1c0103e064ad")).toBe(true);
    expect(isUuidRecordId("not-a-uuid")).toBe(false);
  });

  it("filters assessments and redacts personal member/session notes for public state", () => {
    const assessment: FbcRecordData = {
      kind: "assessment", memberId: "m-1", memberName: "Nadia", className: "A", period: "2026-12",
      score: 90, footwork: 4, technique: 5, stamina: 4, teamwork: 5, note: "Catatan privat",
    };
    const member: FbcRecordData = {
      kind: "member", name: "Nadia", className: "A", joinedAt: "2026-01-01", status: "active", notes: "Catatan privat",
    };
    const session: FbcRecordData = {
      kind: "session", date: "2026-12-28", title: "Latihan", focus: "Footwork", durationMinutes: 90,
      coach: "Pembina", notes: "Catatan privat", attendees: [],
    };
    expect(stateDataForRole(assessment, "public")).toBeNull();
    expect(stateDataForRole(assessment, "pembina")).toEqual(assessment);
    expect(stateDataForRole(member, "public")).toMatchObject({ notes: "" });
    expect(stateDataForRole(session, "public")).toMatchObject({ notes: "" });
    expect(stateDataForRole(member, "pengurus")).toEqual(member);
  });

  it("calculates cash and attendance from validated domain records", () => {
    const records: StoredFbcRecord[] = [
      record("income", validTransaction),
      record("expense", { ...validTransaction, direction: "expense", amount: 50_000 }),
      record("session", {
        kind: "session",
        date: "2026-12-28",
        title: "Latihan",
        focus: "Footwork",
        durationMinutes: 90,
        coach: "",
        notes: "",
        attendees: [
          { memberId: "m-1", name: "Nadia", className: "A", status: "hadir" },
          { memberId: "m-2", name: "Raka", className: "B", status: "izin" },
        ],
      }),
    ];
    expect(summarizeCash(records)).toEqual({ income: 250_000, expense: 50_000, balance: 200_000, transactions: 2 });
    expect(summarizeAttendance(records)).toEqual({ hadir: 1, izin: 1, sakit: 0, alpa: 0, rate: 50, sessions: 1 });
  });
});
