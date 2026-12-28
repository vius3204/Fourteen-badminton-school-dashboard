import { z } from "zod";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal harus YYYY-MM-DD");
const shortText = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) => z.string().trim().max(max).optional().default("");

export const transactionDataSchema = z.object({
  kind: z.literal("transaction"),
  date,
  direction: z.enum(["income", "expense"]),
  amount: z.number().int().min(1).max(1_000_000_000),
  category: shortText(60),
  description: shortText(180),
  paymentMethod: z.enum(["cash", "transfer", "other"]).default("cash"),
});
export const memberDataSchema = z.object({
  kind: z.literal("member"),
  name: shortText(100),
  className: shortText(30),
  joinedAt: date,
  status: z.enum(["active", "inactive"]).default("active"),
  notes: optionalText(240),
});
const attendeeSchema = z.object({
  memberId: z.string().min(1).max(64),
  name: shortText(100),
  className: shortText(30),
  status: z.enum(["hadir", "izin", "sakit", "alpa"]),
});
export const sessionDataSchema = z.object({
  kind: z.literal("session"),
  date,
  title: shortText(100),
  focus: shortText(100),
  durationMinutes: z.number().int().min(15).max(300),
  coach: optionalText(80),
  notes: optionalText(600),
  attendees: z.array(attendeeSchema).max(250),
});
export const assessmentDataSchema = z.object({
  kind: z.literal("assessment"),
  memberId: z.string().min(1).max(64),
  memberName: shortText(100),
  className: shortText(30),
  period: shortText(40),
  score: z.number().int().min(0).max(100),
  footwork: z.number().int().min(1).max(5),
  technique: z.number().int().min(1).max(5),
  stamina: z.number().int().min(1).max(5),
  teamwork: z.number().int().min(1).max(5),
  note: optionalText(500),
});
export const planDataSchema = z.object({
  kind: z.literal("plan"),
  date,
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  title: shortText(100),
  focus: shortText(100),
  level: z.enum(["Pemula", "Menengah", "Lanjutan", "Semua level"]),
  durationMinutes: z.number().int().min(15).max(300),
  venue: shortText(120),
  status: z.enum(["planned", "completed", "cancelled"]),
  notes: optionalText(500),
});
export const announcementDataSchema = z.object({
  kind: z.literal("announcement"),
  title: shortText(100),
  content: shortText(1200),
  pinned: z.boolean().default(false),
  updatedAt: z.string().datetime().optional(),
});

export const fbcRecordDataSchema = z.discriminatedUnion("kind", [
  transactionDataSchema,
  memberDataSchema,
  sessionDataSchema,
  assessmentDataSchema,
  planDataSchema,
  announcementDataSchema,
]);
export type FbcRecordData = z.infer<typeof fbcRecordDataSchema>;
export type FbcKind = FbcRecordData["kind"];
export type AppRole = "public" | "pengurus" | "pembina";
export type StoredFbcRecord = {
  id: string;
  data: FbcRecordData;
  createdAt: string;
  updatedAt: string;
};
export type FbcUser = { openId: string; name: string | null; email: string | null; role: AppRole };
export type CashSummary = { income: number; expense: number; balance: number; transactions: number };
export type AttendanceSummary = { hadir: number; izin: number; sakit: number; alpa: number; rate: number; sessions: number };

export const canManageKind = (role: AppRole, kind: FbcKind): boolean =>
  role === "pengurus" || (role === "pembina" && kind === "assessment");

export function summarizeCash(records: StoredFbcRecord[], from?: string, to?: string): CashSummary {
  const transactions = records.filter((row): row is StoredFbcRecord & { data: z.infer<typeof transactionDataSchema> } =>
    row.data.kind === "transaction" && (!from || row.data.date >= from) && (!to || row.data.date <= to));
  const income = transactions.reduce((sum, row) => sum + (row.data.direction === "income" ? row.data.amount : 0), 0);
  const expense = transactions.reduce((sum, row) => sum + (row.data.direction === "expense" ? row.data.amount : 0), 0);
  return { income, expense, balance: income - expense, transactions: transactions.length };
}

export function summarizeAttendance(records: StoredFbcRecord[]): AttendanceSummary {
  const sessions = records.filter((row): row is StoredFbcRecord & { data: z.infer<typeof sessionDataSchema> } => row.data.kind === "session");
  const counts = { hadir: 0, izin: 0, sakit: 0, alpa: 0 };
  for (const session of sessions) for (const attendee of session.data.attendees) counts[attendee.status]++;
  const total = counts.hadir + counts.izin + counts.sakit + counts.alpa;
  return { ...counts, sessions: sessions.length, rate: total ? Math.round(counts.hadir / total * 100) : 0 };
}

export function attendanceForMember(records: StoredFbcRecord[], memberId: string): AttendanceSummary {
  const sessions = records.filter((row): row is StoredFbcRecord & { data: z.infer<typeof sessionDataSchema> } => row.data.kind === "session");
  const counts = { hadir: 0, izin: 0, sakit: 0, alpa: 0 };
  let attendedSessions = 0;
  for (const session of sessions) {
    const attendee = session.data.attendees.find(person => person.memberId === memberId);
    if (attendee) { counts[attendee.status]++; attendedSessions++; }
  }
  const rate = attendedSessions ? Math.round(counts.hadir / attendedSessions * 100) : 0;
  return { ...counts, sessions: attendedSessions, rate };
}

export function safeCsvCell(value: unknown): string {
  let text = String(value ?? "");
  if (/^[\s\u0000-\u001f]*[=+@\-]/.test(text)) text = `\t${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function buildLocalAssistantReply(question: string, records: StoredFbcRecord[]): string {
  const query = question.toLocaleLowerCase("id-ID");
  if (/\b(kas|saldo|uang|keuangan|pemasukan|pengeluaran|transaksi)\b/.test(query)) {
    const cash = summarizeCash(records);
    return `Ringkasan kas FBC\nSaldo bersih: Rp ${cash.balance.toLocaleString("id-ID")}\nPemasukan: Rp ${cash.income.toLocaleString("id-ID")}\nPengeluaran: Rp ${cash.expense.toLocaleString("id-ID")}\nJumlah transaksi: ${cash.transactions}.\n\nRingkasan ini dihitung lokal dari data portal.`;
  }
  if (/\b(presensi|kehadiran|hadir|absen|anggota|siswa|alpa|izin|sakit|siapa)\b/.test(query)) {
    const allSessions = records.filter(row => row.data.kind === "session");
    const members = records.filter(row => row.data.kind === "member" && row.data.status === "active");
    const ranked = members.map(row => {
      const summary = attendanceForMember(records, row.id);
      return { name: row.data.kind === "member" ? row.data.name : "", ...summary };
    }).filter(member => member.sessions > 0).sort((a, b) => b.rate - a.rate).slice(0, 3);
    const leaderText = ranked.length ? `\nKehadiran teratas:\n${ranked.map((item, i) => `${i + 1}. ${item.name} — ${item.rate}% (${item.hadir}/${item.sessions} sesi)`).join("\n")}` : "\nBelum ada data presensi anggota.";
    return `Presensi: ${allSessions.length} sesi dan ${members.length} anggota aktif.${leaderText}\n\nStatistik dihitung lokal dari data portal.`;
  }
  if (/\b(latihan|program|drill|smash|footwork|teknik|pemanasan)\b/.test(query)) {
    return "Saran sesi 90 menit:\n• 10 menit pemanasan dan mobilitas.\n• 15 menit footwork enam titik, kembali ke base setelah setiap gerak.\n• 25 menit drill clear, drop, dan smash secara bertahap.\n• 30 menit pola ganda atau sparring terarah.\n• 10 menit pendinginan dan refleksi.\n\nSesuaikan intensitas dengan usia, kondisi fisik, dan arahan pembina.";
  }
  return "Saya bisa membantu merangkum kas, presensi, dan saran latihan. Coba tanya “Berapa saldo kas?”, “Siapa yang paling rajin hadir?” atau “Buatkan program footwork”.\n\nSaya bekerja dengan aturan lokal sederhana; prompt dan data portal tidak dikirim ke layanan AI eksternal.";
}
