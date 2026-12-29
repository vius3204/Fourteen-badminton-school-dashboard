import { describe, expect, it } from "vitest";
import {
  filterAttendanceMembers,
  initializeAttendanceStatuses,
  setAttendanceStatusForMembers,
  type AttendanceMember,
} from "../client/src/lib/attendance";

const roster: AttendanceMember[] = [
  { id: "m2", data: { name: "Budi Santoso", className: "VII A" } },
  { id: "m1", data: { name: "Alya Putri", className: "VIII B" } },
  { id: "m3", data: { name: "Citra Dewi", className: "VII A" } },
];

describe("attendance helpers", () => {
  it("defaults every new member to absent/alpa", () => {
    expect(initializeAttendanceStatuses(roster)).toEqual({
      m2: "alpa",
      m1: "alpa",
      m3: "alpa",
    });
  });

  it("preserves saved statuses and defaults a newly added member to alpa", () => {
    expect(
      initializeAttendanceStatuses(roster, [
        { memberId: "m1", status: "hadir" },
        { memberId: "m2", status: "izin" },
      ])
    ).toEqual({ m2: "izin", m1: "hadir", m3: "alpa" });
  });

  it("searches names and classes case-insensitively and sorts alphabetically", () => {
    const statuses = initializeAttendanceStatuses(roster);
    expect(
      filterAttendanceMembers(roster, statuses, "  VII a ", "semua").map(
        member => member.id
      )
    ).toEqual(["m2", "m3"]);
    expect(
      filterAttendanceMembers(roster, statuses, "alya", "semua").map(
        member => member.id
      )
    ).toEqual(["m1"]);
  });

  it("filters the roster by current attendance status", () => {
    const statuses = {
      ...initializeAttendanceStatuses(roster),
      m2: "izin" as const,
    };
    expect(
      filterAttendanceMembers(roster, statuses, "", "izin").map(
        member => member.id
      )
    ).toEqual(["m2"]);
  });

  it("applies a bulk status only to the visible member IDs", () => {
    const initial = initializeAttendanceStatuses(roster);
    expect(
      setAttendanceStatusForMembers(initial, ["m1", "m3"], "hadir")
    ).toEqual({ m2: "alpa", m1: "hadir", m3: "hadir" });
    expect(initial).toEqual({ m2: "alpa", m1: "alpa", m3: "alpa" });
  });
});
