export const attendanceStatusOptions = [
  { value: "hadir", label: "Hadir" },
  { value: "izin", label: "Izin" },
  { value: "sakit", label: "Sakit" },
  { value: "alpa", label: "Tidak hadir (alpa)" },
] as const;

export type AttendanceStatus =
  (typeof attendanceStatusOptions)[number]["value"];
export type AttendanceStatusFilter = AttendanceStatus | "semua";

export type AttendanceMember = {
  id: string;
  data: { name: string; className: string };
};

export type SavedAttendance = {
  memberId: string;
  status: AttendanceStatus;
};

export function initializeAttendanceStatuses(
  members: AttendanceMember[],
  saved: SavedAttendance[] = []
): Record<string, AttendanceStatus> {
  const savedByMember = new Map(
    saved.map(attendee => [attendee.memberId, attendee.status])
  );
  return Object.fromEntries(
    members.map(member => [member.id, savedByMember.get(member.id) ?? "alpa"])
  );
}

export function filterAttendanceMembers(
  members: AttendanceMember[],
  statuses: Record<string, AttendanceStatus>,
  query: string,
  statusFilter: AttendanceStatusFilter
): AttendanceMember[] {
  const normalizedQuery = query.trim().toLocaleLowerCase("id-ID");
  return members
    .filter(member => {
      const matchesQuery =
        !normalizedQuery ||
        `${member.data.name} ${member.data.className}`
          .toLocaleLowerCase("id-ID")
          .includes(normalizedQuery);
      const matchesStatus =
        statusFilter === "semua" ||
        (statuses[member.id] ?? "alpa") === statusFilter;
      return matchesQuery && matchesStatus;
    })
    .sort(
      (a, b) =>
        a.data.name.localeCompare(b.data.name, "id-ID") ||
        a.data.className.localeCompare(b.data.className, "id-ID")
    );
}

export function setAttendanceStatusForMembers(
  statuses: Record<string, AttendanceStatus>,
  memberIds: string[],
  status: AttendanceStatus
): Record<string, AttendanceStatus> {
  return Object.fromEntries([
    ...Object.entries(statuses),
    ...memberIds.map(memberId => [memberId, status] as const),
  ]);
}
