import {
  lazy,
  Suspense,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link, useLocation } from "wouter";
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Clock3,
  Download,
  FileUp,
  Filter,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  UserRoundPlus,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useFirebaseAuth } from "@/contexts/FirebaseAuthContext";
import { firebaseAuthErrorMessage } from "@/lib/firebaseAuthErrors";
import {
  attendanceStatusOptions,
  filterAttendanceMembers,
  initializeAttendanceStatuses,
  setAttendanceStatusForMembers,
  type AttendanceStatus,
  type AttendanceStatusFilter,
} from "@/lib/attendance";
import { deleteFbcRecord, upsertFbcRecord } from "@/lib/fbcFirestore";
import type { AppRole, FbcRecordData, StoredFbcRecord } from "@shared/fbc";
import {
  attendanceForMember,
  buildLocalAssistantReply,
  canManageKind,
  safeCsvCell,
  summarizeAttendance,
  summarizeCash,
} from "@shared/fbc";

const CashTrendChart = lazy(() => import("./CashTrendChart"));

const money = (amount: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
const dateLabel = (value: string) => {
  if (!value) return "—";
  const d = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(+d)
    ? value
    : new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(d);
};
const today = () => new Date().toLocaleDateString("en-CA");
const transactionRows = (rows: StoredFbcRecord[]) =>
  rows.filter(
    (
      r
    ): r is StoredFbcRecord & {
      data: Extract<FbcRecordData, { kind: "transaction" }>;
    } => r.data.kind === "transaction"
  );
const membersRows = (rows: StoredFbcRecord[]) =>
  rows.filter(
    (
      r
    ): r is StoredFbcRecord & {
      data: Extract<FbcRecordData, { kind: "member" }>;
    } => r.data.kind === "member"
  );
const sessionsRows = (rows: StoredFbcRecord[]) =>
  rows.filter(
    (
      r
    ): r is StoredFbcRecord & {
      data: Extract<FbcRecordData, { kind: "session" }>;
    } => r.data.kind === "session"
  );
const plansRows = (rows: StoredFbcRecord[]) =>
  rows.filter(
    (
      r
    ): r is StoredFbcRecord & {
      data: Extract<FbcRecordData, { kind: "plan" }>;
    } => r.data.kind === "plan"
  );
const assessmentsRows = (rows: StoredFbcRecord[]) =>
  rows.filter(
    (
      r
    ): r is StoredFbcRecord & {
      data: Extract<FbcRecordData, { kind: "assessment" }>;
    } => r.data.kind === "assessment"
  );
const byDateDesc = (a: StoredFbcRecord, b: StoredFbcRecord) =>
  ("date" in a.data ? a.data.date : a.createdAt).localeCompare(
    "date" in b.data ? b.data.date : b.createdAt
  );

function exportCsv(filename: string, headers: string[], rows: unknown[][]) {
  const csv = [headers, ...rows]
    .map(row => row.map(safeCsvCell).join(","))
    .join("\r\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell.length === 0) quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some(v => v.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (quoted)
    throw new Error("Format CSV tidak valid: tanda kutip belum ditutup.");
  if (cell.length || row.length) {
    row.push(cell);
    if (row.some(v => v.trim())) rows.push(row);
  }
  return rows;
}
function downloadRows(kind: string, rows: StoredFbcRecord[]) {
  const header = [
    "tanggal",
    "nama/judul",
    "kategori/status",
    "nilai",
    "catatan",
  ];
  const data = rows
    .filter(r => r.data.kind === kind)
    .map(r => {
      const d = r.data;
      if (d.kind === "transaction")
        return [
          d.date,
          d.description,
          `${d.direction} · ${d.category}`,
          d.amount,
          d.paymentMethod,
        ];
      if (d.kind === "member")
        return [
          d.joinedAt,
          d.name,
          `${d.className} · ${d.status}`,
          "",
          d.notes,
        ];
      if (d.kind === "session")
        return [d.date, d.title, "presensi", d.attendees.length, d.focus];
      if (d.kind === "assessment")
        return [d.period, d.memberName, d.className, d.score, d.note];
      if (d.kind === "plan")
        return [
          `${d.date} ${d.startTime}`,
          d.title,
          d.status,
          d.durationMinutes,
          d.focus,
        ];
      return [];
    });
  exportCsv(`fbc-${kind}-${today()}.csv`, header, data);
}

function ActionButton({
  children,
  onClick,
  variant = "primary",
  disabled = false,
  type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "secondary" | "quiet" | "danger";
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  const colors = {
    primary: "bg-primary text-primary-foreground hover:opacity-90",
    secondary: "border border-border bg-card hover:bg-muted",
    quiet: "text-muted-foreground hover:bg-muted",
    danger: "bg-red-600 text-white hover:bg-red-700",
  };
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${colors[variant]}`}
    >
      {children}
    </button>
  );
}
function Modal({
  title,
  description,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="presentation"
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className={`max-h-[92vh] w-full overflow-y-auto rounded-t-3xl border border-border bg-card p-5 shadow-2xl sm:rounded-3xl sm:p-7 ${wide ? "max-w-3xl" : "max-w-xl"}`}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 id="modal-title" className="text-xl font-bold tracking-tight">
              {title}
            </h2>
            {description && (
              <p className="mt-1 text-sm text-muted-foreground">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="rounded-xl p-2 text-muted-foreground hover:bg-muted"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold">{label}</span>
      {children}
      {hint && (
        <span className="block text-[11px] text-muted-foreground">{hint}</span>
      )}
    </label>
  );
}
const inputClass = "field";
function Empty({
  title,
  copy,
  action,
}: {
  title: string;
  copy: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center rounded-2xl border border-dashed border-border px-5 py-10 text-center">
      <div className="mb-3 grid h-11 w-11 place-items-center rounded-2xl bg-secondary text-secondary-foreground">
        <CircleHelp size={20} />
      </div>
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{copy}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
function LoadingRows() {
  return (
    <div role="status" className="space-y-3 py-3">
      <span className="sr-only">Memuat data…</span>
      {[1, 2, 3].map(n => (
        <div key={n} className="h-12 animate-pulse rounded-xl bg-muted" />
      ))}
    </div>
  );
}
function PageIntro({
  tag,
  title,
  copy,
  actions,
}: {
  tag: string;
  title: string;
  copy: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <div className="eyebrow">{tag}</div>
        <h2 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-[28px]">
          {title}
        </h2>
        <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">{copy}</p>
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
}
function StatCard({
  label,
  value,
  detail,
  icon: Icon,
  tone = "green",
}: {
  label: string;
  value: string;
  detail: string;
  icon: typeof Wallet;
  tone?: "green" | "lime" | "sand" | "blue";
}) {
  const tones = {
    green: "bg-[#e6f0f8] text-[#1b2f56] dark:bg-[#172643] dark:text-[#73bce5]",
    lime: "bg-[#e7f2fb] text-[#277fb7] dark:bg-[#2b4363] dark:text-[#ffc928]",
    sand: "bg-[#fff2d0] text-[#94701d] dark:bg-[#463916] dark:text-[#ffc928]",
    blue: "bg-[#e7f0f8] text-[#377eaa] dark:bg-[#26383a] dark:text-[#aab3c0]",
  };
  return (
    <div className="surface p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs font-semibold text-muted-foreground">
            {label}
          </div>
          <div className="mt-2 text-xl font-extrabold tracking-tight sm:text-2xl">
            {value}
          </div>
        </div>
        <div
          className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tones[tone]}`}
        >
          <Icon size={18} />
        </div>
      </div>
      <div className="mt-3 text-[11px] text-muted-foreground">{detail}</div>
    </div>
  );
}

function Dashboard({
  records,
  loading,
}: {
  records: StoredFbcRecord[];
  loading: boolean;
}) {
  const [, setLocation] = useLocation();
  const cash = summarizeCash(records);
  const attendance = summarizeAttendance(records);
  const activeMembers = membersRows(records).filter(
    r => r.data.status === "active"
  );
  const upcoming = plansRows(records)
    .filter(r => r.data.status === "planned" && r.data.date >= today())
    .sort(byDateDesc)
    .slice(0, 4);
  const recent = transactionRows(records).sort(byDateDesc).slice(0, 5);
  const chart = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 6 }, (_, idx) => {
      const m = new Date(now.getFullYear(), now.getMonth() - (5 - idx), 1);
      const key = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}`;
      const tx = transactionRows(records).filter(r =>
        r.data.date.startsWith(key)
      );
      return {
        month: new Intl.DateTimeFormat("id-ID", { month: "short" }).format(m),
        pemasukan: tx
          .filter(r => r.data.direction === "income")
          .reduce((s, r) => s + r.data.amount, 0),
        pengeluaran: tx
          .filter(r => r.data.direction === "expense")
          .reduce((s, r) => s + r.data.amount, 0),
      };
    });
  }, [records]);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const ask = (q = question) => {
    if (!q.trim()) return;
    setAnswer(buildLocalAssistantReply(q, records));
    setQuestion(q);
  };
  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-[28px] bg-[#0c1532] p-6 text-white sm:p-8">
        <div className="absolute -right-16 -top-24 h-72 w-72 rounded-full border border-[#ffc928]/15" />
        <div className="absolute -right-4 -top-12 h-48 w-48 rounded-full border border-[#ffc928]/20" />
        <div className="relative max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.15em] text-[#ffc928]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#ffc928]" /> FBC ·
            club operations
          </div>
          <h2 className="mt-5 text-3xl font-extrabold leading-tight tracking-tight sm:text-[42px]">
            Ruang klub yang
            <br className="hidden sm:block" /> selalu siap bergerak.
          </h2>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-white/65">
            Kas, pemain, dan ritme latihan—tertata di satu tempat, supaya energi
            tim tetap fokus ke lapangan.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <ActionButton onClick={() => setLocation("/kas")}>
              <Plus size={16} /> Catat transaksi
            </ActionButton>
            <button
              type="button"
              onClick={() => setLocation("/presensi")}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/20 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10"
            >
              <ClipboardTextIcon /> Buat presensi
            </button>
          </div>
        </div>
        <div className="absolute bottom-7 right-8 hidden text-right lg:block">
          <div className="text-[10px] font-bold uppercase tracking-[.16em] text-white/40">
            Kondisi kas saat ini
          </div>
          <div className="mt-2 text-3xl font-extrabold tracking-tight text-[#ffc928]">
            {loading ? "—" : money(cash.balance)}
          </div>
        </div>
      </section>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Saldo bersih"
          value={loading ? "—" : money(cash.balance)}
          detail={`${cash.transactions} transaksi tercatat`}
          icon={Wallet}
        />
        <StatCard
          label="Total pemasukan"
          value={loading ? "—" : money(cash.income)}
          detail="Akumulasi transaksi masuk"
          icon={ArrowDownLeft}
          tone="lime"
        />
        <StatCard
          label="Total pengeluaran"
          value={loading ? "—" : money(cash.expense)}
          detail="Akumulasi transaksi keluar"
          icon={ArrowUpRight}
          tone="sand"
        />
        <StatCard
          label="Anggota aktif"
          value={loading ? "—" : String(activeMembers.length)}
          detail={`${attendance.rate}% kehadiran keseluruhan`}
          icon={Activity}
          tone="blue"
        />
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.45fr_1fr]">
        <section className="surface p-5 sm:p-6">
          <div className="flex items-start justify-between">
            <div>
              <div className="eyebrow">Arus kas</div>
              <h3 className="mt-1 text-lg font-bold">Tren enam bulan</h3>
            </div>
            <button
              type="button"
              onClick={() => setLocation("/laporan")}
              className="inline-flex items-center gap-1 text-xs font-bold text-primary"
            >
              Lihat laporan <ChevronRight size={15} />
            </button>
          </div>
          {loading ? (
            <LoadingRows />
          ) : cash.transactions === 0 ? (
            <div className="mt-5">
              <Empty
                title="Belum ada transaksi"
                copy="Grafik akan terbentuk setelah pemasukan atau pengeluaran pertama dicatat."
                action={
                  <ActionButton onClick={() => setLocation("/kas")}>
                    <Plus size={15} /> Catat transaksi
                  </ActionButton>
                }
              />
            </div>
          ) : (
            <div
              className="mt-4 h-[260px] w-full"
              role="img"
              aria-label="Grafik pemasukan dan pengeluaran enam bulan"
            >
              <Suspense
                fallback={
                  <div className="grid h-full place-items-center text-xs text-muted-foreground">
                    Memuat grafik…
                  </div>
                }
              >
                <CashTrendChart data={chart} />
              </Suspense>
              <div className="mt-1 flex justify-center gap-5 text-[11px] text-muted-foreground">
                <span>
                  <i className="mr-1 inline-block h-2 w-2 rounded-full bg-[#258fc4]" />
                  Pemasukan
                </span>
                <span>
                  <i className="mr-1 inline-block h-2 w-2 rounded-full bg-[#d6a023]" />
                  Pengeluaran
                </span>
              </div>
            </div>
          )}
        </section>
        <section className="surface p-5 sm:p-6">
          <div className="flex items-start justify-between">
            <div>
              <div className="eyebrow">Agenda lapangan</div>
              <h3 className="mt-1 text-lg font-bold">Latihan terdekat</h3>
            </div>
            <button
              type="button"
              onClick={() => setLocation("/latihan")}
              aria-label="Semua jadwal"
              className="rounded-lg p-2 text-muted-foreground hover:bg-muted"
            >
              <ChevronRight size={18} />
            </button>
          </div>
          {loading ? (
            <LoadingRows />
          ) : upcoming.length === 0 ? (
            <div className="mt-4">
              <Empty
                title="Belum ada agenda"
                copy="Rencanakan sesi berikutnya agar semua anggota tahu kapan bertemu."
                action={
                  <ActionButton onClick={() => setLocation("/latihan")}>
                    <CalendarDays size={15} /> Rencanakan latihan
                  </ActionButton>
                }
              />
            </div>
          ) : (
            <div className="mt-4 divide-y divide-border">
              {upcoming.map(row => (
                <div key={row.id} className="flex items-center gap-3 py-3">
                  <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
                    <span className="text-[9px] font-bold uppercase">
                      {new Intl.DateTimeFormat("id-ID", {
                        month: "short",
                      }).format(new Date(`${row.data.date}T00:00:00`))}
                    </span>
                    <span className="text-lg font-extrabold leading-none">
                      {row.data.date.slice(8)}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold">
                      {row.data.title}
                    </div>
                    <div className="mt-1 flex gap-2 text-[11px] text-muted-foreground">
                      <span>{row.data.startTime}</span>
                      <span>·</span>
                      <span>{row.data.venue}</span>
                    </div>
                  </div>
                  <ChevronRight size={16} className="text-muted-foreground" />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <section className="surface p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <div className="eyebrow">Aktivitas terbaru</div>
              <h3 className="mt-1 text-lg font-bold">Transaksi kas</h3>
            </div>
            <button
              type="button"
              onClick={() => setLocation("/kas")}
              className="text-xs font-bold text-primary"
            >
              Buka kas <ChevronRight className="inline" size={14} />
            </button>
          </div>
          {loading ? (
            <LoadingRows />
          ) : recent.length === 0 ? (
            <div className="mt-4">
              <Empty
                title="Belum ada aktivitas"
                copy="Transaksi terbaru akan muncul di sini setelah dicatat."
              />
            </div>
          ) : (
            <div className="mt-3 divide-y divide-border">
              {recent.map(row => (
                <div key={row.id} className="flex items-center gap-3 py-3">
                  <div
                    className={`grid h-9 w-9 place-items-center rounded-xl ${row.data.direction === "income" ? "bg-[#e6f0f8] text-[#1b2f56] dark:bg-[#172643] dark:text-[#73bce5]" : "bg-[#fff1cf] text-[#946e1e] dark:bg-[#40341c] dark:text-[#ffd56a]"}`}
                  >
                    {row.data.direction === "income" ? (
                      <ArrowDownLeft size={17} />
                    ) : (
                      <ArrowUpRight size={17} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">
                      {row.data.description}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {dateLabel(row.data.date)} · {row.data.category}
                    </div>
                  </div>
                  <div
                    className={`text-sm font-bold ${row.data.direction === "income" ? "text-[#267eaf] dark:text-[#73bce5]" : "text-foreground"}`}
                  >
                    {row.data.direction === "income" ? "+" : "−"}
                    {money(row.data.amount)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
        <section className="surface overflow-hidden">
          <div className="bg-[#e9eff7] p-5 dark:bg-[#172643] sm:p-6">
            <div className="flex items-center gap-2">
              <div className="grid h-9 w-9 place-items-center rounded-xl bg-[#ffc928] text-[#0b1531]">
                <Sparkles size={18} />
              </div>
              <div>
                <div className="eyebrow">Bantuan lokal</div>
                <h3 className="font-bold">Asisten klub</h3>
              </div>
              <span className="ml-auto rounded-full bg-card px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-muted-foreground">
                Tanpa AI eksternal
              </span>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              Tanya ringkasan kas, kehadiran, atau ide sesi latihan. Jawaban
              diproses di perangkat ini.
            </p>
          </div>
          <div className="p-5 sm:p-6">
            <div className="flex flex-wrap gap-2">
              {[
                "Berapa saldo kas?",
                "Ringkas presensi",
                "Ide latihan footwork",
              ].map(q => (
                <button
                  key={q}
                  type="button"
                  onClick={() => ask(q)}
                  className="rounded-full border border-border px-3 py-1.5 text-[10px] font-semibold text-muted-foreground hover:bg-muted"
                >
                  {q}
                </button>
              ))}
            </div>
            {answer && (
              <div className="mt-4 whitespace-pre-wrap rounded-xl bg-muted p-3 text-xs leading-relaxed">
                {answer}
              </div>
            )}
            <form
              className="mt-4 flex gap-2"
              onSubmit={e => {
                e.preventDefault();
                ask();
              }}
            >
              <input
                aria-label="Tanya asisten klub"
                value={question}
                onChange={e => setQuestion(e.target.value)}
                placeholder="Tulis pertanyaan…"
                className="field min-w-0"
              />
              <button
                type="submit"
                aria-label="Kirim pertanyaan"
                disabled={!question.trim()}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground disabled:opacity-40"
              >
                <Send size={16} />
              </button>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}
function ClipboardTextIcon() {
  return <CheckCircle2 size={16} />;
}

function CashPage({ records, loading, role, refresh }: PageProps) {
  const canEdit = canManageKind(role, "transaction");
  const { remove } = useRecordActions();
  const rows = transactionRows(records).sort(byDateDesc);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [modal, setModal] = useState<StoredFbcRecord | null | "new">(null);
  const visible = rows.filter(
    r =>
      (kind === "all" || r.data.direction === kind) &&
      `${r.data.description} ${r.data.category}`
        .toLowerCase()
        .includes(query.toLowerCase())
  );
  return (
    <>
      <PageIntro
        tag="Keuangan klub"
        title="Kas, tanpa titik buta."
        copy="Simpan pemasukan dan pengeluaran dengan rincian yang mudah ditelusuri."
        actions={
          <>
            {canEdit && (
              <ActionButton onClick={() => setModal("new")}>
                <Plus size={16} /> Catat transaksi
              </ActionButton>
            )}
            <ActionButton
              variant="secondary"
              onClick={() => downloadRows("transaction", visible)}
            >
              <Download size={16} /> Ekspor CSV
            </ActionButton>
          </>
        }
      />
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Saldo bersih"
          value={money(summarizeCash(records).balance)}
          detail="Pemasukan dikurangi pengeluaran"
          icon={Wallet}
        />
        <StatCard
          label="Pemasukan"
          value={money(summarizeCash(records).income)}
          detail="Dari seluruh transaksi masuk"
          icon={ArrowDownLeft}
          tone="lime"
        />
        <StatCard
          label="Pengeluaran"
          value={money(summarizeCash(records).expense)}
          detail="Dari seluruh transaksi keluar"
          icon={ArrowUpRight}
          tone="sand"
        />
      </div>
      <div className="surface p-4 sm:p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <input
              aria-label="Cari transaksi"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Cari keterangan atau kategori…"
              className="field pl-9"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold">
            <Filter size={15} />
            <select
              aria-label="Filter jenis transaksi"
              className="field min-w-[150px]"
              value={kind}
              onChange={e => setKind(e.target.value)}
            >
              <option value="all">Semua transaksi</option>
              <option value="income">Pemasukan</option>
              <option value="expense">Pengeluaran</option>
            </select>
          </label>
        </div>
        {loading ? (
          <LoadingRows />
        ) : visible.length === 0 ? (
          <Empty
            title={rows.length ? "Tidak ada hasil" : "Belum ada transaksi kas"}
            copy={
              rows.length
                ? "Coba ubah pencarian atau filter."
                : canEdit
                  ? "Catat transaksi pertama untuk mulai melihat arus kas klub."
                  : "Transaksi kas akan tampil di sini ketika tersedia."
            }
            action={
              !rows.length && canEdit ? (
                <ActionButton onClick={() => setModal("new")}>
                  <Plus size={15} /> Catat transaksi
                </ActionButton>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-[10px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-3 py-3">Tanggal</th>
                  <th className="px-3 py-3">Keterangan</th>
                  <th className="px-3 py-3">Kategori</th>
                  <th className="px-3 py-3">Metode</th>
                  <th className="px-3 py-3 text-right">Nominal</th>
                  <th className="px-3 py-3">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {visible.map(r => (
                  <tr
                    key={r.id}
                    className="border-b border-border/70 last:border-0"
                  >
                    <td className="px-3 py-3 text-xs text-muted-foreground">
                      {dateLabel(r.data.date)}
                    </td>
                    <td className="px-3 py-3 font-semibold">
                      {r.data.description}
                    </td>
                    <td className="px-3 py-3 text-xs">{r.data.category}</td>
                    <td className="px-3 py-3 text-xs capitalize text-muted-foreground">
                      {r.data.paymentMethod}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-bold ${r.data.direction === "income" ? "text-[#267eaf] dark:text-[#73bce5]" : ""}`}
                    >
                      {r.data.direction === "income" ? "+" : "−"}
                      {money(r.data.amount)}
                    </td>
                    <td className="px-3 py-3">
                      {canEdit && (
                        <RowActions
                          onEdit={() => setModal(r)}
                          onDelete={() =>
                            void deleteViaFirestore(
                              r,
                              remove.mutateAsync,
                              refresh
                            )
                          }
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {modal && (
        <TransactionForm
          record={modal === "new" ? undefined : modal}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null);
            void refresh();
          }}
        />
      )}
    </>
  );
}
function RowActions({
  onEdit,
  onDelete,
}: {
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex gap-1">
      <button
        onClick={onEdit}
        type="button"
        className="rounded-lg px-2 py-1 text-xs font-semibold text-primary hover:bg-muted"
      >
        Ubah
      </button>
      <button
        onClick={onDelete}
        type="button"
        aria-label="Hapus"
        className="rounded-lg p-1.5 text-red-600 hover:bg-red-500/10"
      >
        <Trash2 size={15} />
      </button>
    </div>
  );
}
function useRecordActions() {
  const [upsertPending, setUpsertPending] = useState(false);
  const [removePending, setRemovePending] = useState(false);
  const mutateUpsert = async (input: { id?: string; data: FbcRecordData }) => {
    setUpsertPending(true);
    try {
      return await upsertFbcRecord(input);
    } finally {
      setUpsertPending(false);
    }
  };
  const mutateRemove = async (input: { id: string }) => {
    setRemovePending(true);
    try {
      await deleteFbcRecord(input.id);
    } finally {
      setRemovePending(false);
    }
  };
  return {
    upsert: { mutateAsync: mutateUpsert, isPending: upsertPending },
    remove: { mutateAsync: mutateRemove, isPending: removePending },
  };
}

function TransactionForm({
  record,
  onClose,
  onSaved,
}: {
  record?: StoredFbcRecord;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { upsert } = useRecordActions();
  const initial = record?.data.kind === "transaction" ? record.data : null;
  const [direction, setDirection] = useState<"income" | "expense">(
    initial?.direction ?? "income"
  );
  const [date, setDate] = useState(initial?.date ?? today());
  const [amount, setAmount] = useState(
    initial?.amount ? String(initial.amount) : ""
  );
  const [category, setCategory] = useState(initial?.category ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [payment, setPayment] = useState<"cash" | "transfer" | "other">(
    initial?.paymentMethod ?? "cash"
  );
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const data: FbcRecordData = {
      kind: "transaction",
      date,
      direction,
      amount: Number(amount),
      category,
      description,
      paymentMethod: payment,
    };
    try {
      await upsert.mutateAsync({ ...(record ? { id: record.id } : {}), data });
      toast.success("Transaksi tersimpan.");
      onSaved();
    } catch {
      toast.error("Transaksi belum tersimpan. Periksa data dan akses akun.");
    }
  };
  return (
    <Modal
      title={record ? "Ubah transaksi" : "Transaksi baru"}
      description="Isi rincian sesuai bukti transaksi klub."
      onClose={onClose}
    >
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Jenis">
          <select
            value={direction}
            onChange={e => setDirection(e.target.value as "income" | "expense")}
            className={inputClass}
          >
            <option value="income">Pemasukan</option>
            <option value="expense">Pengeluaran</option>
          </select>
        </Field>
        <Field label="Tanggal">
          <input
            required
            type="date"
            value={date}
            onChange={e => setDate(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Nominal (Rp)">
          <input
            required
            min="1"
            max="1000000000"
            step="1"
            type="number"
            value={amount}
            onChange={e => setAmount(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Kategori">
          <input
            required
            maxLength={60}
            value={category}
            onChange={e => setCategory(e.target.value)}
            placeholder="Iuran, shuttlecock…"
            className={inputClass}
          />
        </Field>
        <Field label="Keterangan">
          <input
            required
            maxLength={180}
            value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder="Rincian singkat transaksi"
            className={inputClass}
          />
        </Field>
        <Field label="Metode">
          <select
            value={payment}
            onChange={e => setPayment(e.target.value as typeof payment)}
            className={inputClass}
          >
            <option value="cash">Tunai</option>
            <option value="transfer">Transfer</option>
            <option value="other">Lainnya</option>
          </select>
        </Field>
        <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
          <ActionButton variant="secondary" onClick={onClose}>
            Batal
          </ActionButton>
          <ActionButton type="submit" disabled={upsert.isPending}>
            {upsert.isPending ? "Menyimpan…" : "Simpan transaksi"}
          </ActionButton>
        </div>
      </form>
    </Modal>
  );
}

function MembersPage({ records, loading, role, refresh }: PageProps) {
  const canEdit = canManageKind(role, "member");
  const { upsert, remove } = useRecordActions();
  const rows = membersRows(records).sort((a, b) =>
    a.data.name.localeCompare(b.data.name)
  );
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [modal, setModal] = useState<StoredFbcRecord | null | "new">(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const filtered = rows.filter(
    r =>
      (!query ||
        `${r.data.name} ${r.data.className}`
          .toLowerCase()
          .includes(query.toLowerCase())) &&
      (status === "all" || r.data.status === status)
  );
  const importCsv = async (file?: File) => {
    if (!file) return;
    try {
      const parsed = parseCsv(await file.text());
      if (parsed.length < 2) throw new Error("CSV tidak berisi baris anggota.");
      const heads = parsed.shift()!.map(s => s.trim().toLowerCase());
      const idx = (name: string) => heads.indexOf(name);
      const needed = ["name", "classname", "joinedat", "status"];
      if (needed.some(n => idx(n) < 0))
        throw new Error(
          "Header wajib: name,className,joinedAt,status. notes opsional."
        );
      let saved = 0;
      for (const row of parsed) {
        const get = (name: string) => row[idx(name)]?.trim() ?? "";
        const memberStatus = get("status");
        if (
          !get("name") ||
          !get("classname") ||
          !/^\d{4}-\d{2}-\d{2}$/.test(get("joinedat")) ||
          !["active", "inactive"].includes(memberStatus)
        )
          throw new Error(
            `Baris ${saved + 2}: nama, kelas, joinedAt YYYY-MM-DD, atau status tidak valid.`
          );
        await upsert.mutateAsync({
          data: {
            kind: "member",
            name: get("name"),
            className: get("classname"),
            joinedAt: get("joinedat"),
            status: memberStatus as "active" | "inactive",
            notes: get("notes"),
          },
        });
        saved++;
      }
      toast.success(`${saved} anggota berhasil diimpor.`);
      void refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "CSV gagal diimpor.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };
  return (
    <>
      <PageIntro
        tag="Roster klub"
        title="Setiap pemain, dalam formasi."
        copy="Kelola status keanggotaan dan informasi yang membantu tim tetap terhubung."
        actions={
          <>
            {canEdit && (
              <>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="sr-only"
                  aria-label="Pilih berkas CSV anggota"
                  onChange={e => void importCsv(e.target.files?.[0])}
                />
                <ActionButton
                  variant="secondary"
                  onClick={() => fileRef.current?.click()}
                  disabled={upsert.isPending}
                >
                  <FileUp size={16} /> Impor CSV
                </ActionButton>
                <ActionButton onClick={() => setModal("new")}>
                  <UserRoundPlus size={16} /> Tambah anggota
                </ActionButton>
              </>
            )}
            {
              <ActionButton
                variant="secondary"
                onClick={() => downloadRows("member", filtered)}
              >
                <Download size={16} /> Ekspor CSV
              </ActionButton>
            }
          </>
        }
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <input
            aria-label="Cari anggota"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Cari nama atau kelas…"
            className="field pl-9"
          />
        </div>
        <select
          aria-label="Filter status anggota"
          value={status}
          onChange={e => setStatus(e.target.value)}
          className="field sm:w-48"
        >
          <option value="all">Semua status</option>
          <option value="active">Aktif</option>
          <option value="inactive">Nonaktif</option>
        </select>
      </div>
      <div className="surface p-4 sm:p-5">
        {loading ? (
          <LoadingRows />
        ) : filtered.length === 0 ? (
          <Empty
            title={rows.length ? "Tidak ada hasil" : "Roster masih kosong"}
            copy={
              rows.length
                ? "Coba ubah pencarian atau status filter."
                : canEdit
                  ? "Tambahkan anggota atau impor roster melalui CSV."
                  : "Data anggota akan tampil di sini ketika tersedia."
            }
            action={
              !rows.length && canEdit ? (
                <ActionButton onClick={() => setModal("new")}>
                  <Plus size={15} /> Tambah anggota
                </ActionButton>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-[10px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-3 py-3">Nama</th>
                  <th className="px-3 py-3">Kelas</th>
                  <th className="px-3 py-3">Bergabung</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Catatan</th>
                  <th className="px-3 py-3">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(r => (
                  <tr
                    key={r.id}
                    className="border-b border-border/70 last:border-0"
                  >
                    <td className="px-3 py-3 font-bold">{r.data.name}</td>
                    <td className="px-3 py-3 text-xs">{r.data.className}</td>
                    <td className="px-3 py-3 text-xs text-muted-foreground">
                      {dateLabel(r.data.joinedAt)}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${r.data.status === "active" ? "bg-[#e6f0f8] text-[#1b2f56] dark:bg-[#172643] dark:text-[#73bce5]" : "bg-muted text-muted-foreground"}`}
                      >
                        {r.data.status === "active" ? "Aktif" : "Nonaktif"}
                      </span>
                    </td>
                    <td className="max-w-48 truncate px-3 py-3 text-xs text-muted-foreground">
                      {r.data.notes || "—"}
                    </td>
                    <td className="px-3 py-3">
                      {canEdit && (
                        <RowActions
                          onEdit={() => setModal(r)}
                          onDelete={() =>
                            void deleteViaFirestore(
                              r,
                              remove.mutateAsync,
                              refresh
                            )
                          }
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {modal && (
        <MemberForm
          record={modal === "new" ? undefined : modal}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null);
            void refresh();
          }}
        />
      )}
    </>
  );
}

function MemberForm({
  record,
  onClose,
  onSaved,
}: {
  record?: StoredFbcRecord;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { upsert } = useRecordActions();
  const d = record?.data.kind === "member" ? record.data : null;
  const [name, setName] = useState(d?.name ?? "");
  const [className, setClassName] = useState(d?.className ?? "");
  const [joinedAt, setJoinedAt] = useState(d?.joinedAt ?? today());
  const [status, setStatus] = useState<"active" | "inactive">(
    d?.status ?? "active"
  );
  const [notes, setNotes] = useState(d?.notes ?? "");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await upsert.mutateAsync({
        ...(record ? { id: record.id } : {}),
        data: { kind: "member", name, className, joinedAt, status, notes },
      });
      toast.success("Data anggota tersimpan.");
      onSaved();
    } catch {
      toast.error("Data anggota belum tersimpan. Periksa akses akun.");
    }
  };
  return (
    <Modal
      title={record ? "Ubah anggota" : "Anggota baru"}
      description="Informasi ini digunakan untuk roster dan presensi."
      onClose={onClose}
    >
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Nama lengkap">
          <input
            required
            maxLength={100}
            value={name}
            onChange={e => setName(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Kelas">
          <input
            required
            maxLength={30}
            value={className}
            onChange={e => setClassName(e.target.value)}
            placeholder="Contoh: U-17"
            className={inputClass}
          />
        </Field>
        <Field label="Tanggal bergabung">
          <input
            required
            type="date"
            value={joinedAt}
            onChange={e => setJoinedAt(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Status">
          <select
            value={status}
            onChange={e => setStatus(e.target.value as typeof status)}
            className={inputClass}
          >
            <option value="active">Aktif</option>
            <option value="inactive">Nonaktif</option>
          </select>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Catatan">
            <textarea
              maxLength={240}
              rows={3}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
        <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
          <ActionButton variant="secondary" onClick={onClose}>
            Batal
          </ActionButton>
          <ActionButton type="submit" disabled={upsert.isPending}>
            {upsert.isPending ? "Menyimpan…" : "Simpan anggota"}
          </ActionButton>
        </div>
      </form>
    </Modal>
  );
}

function AttendancePage({ records, loading, role, refresh }: PageProps) {
  const canEdit = canManageKind(role, "session");
  const { remove } = useRecordActions();
  const sessions = sessionsRows(records).sort(byDateDesc);
  const active = membersRows(records).filter(r => r.data.status === "active");
  const summary = summarizeAttendance(records);
  const [modal, setModal] = useState<StoredFbcRecord | null | "new">(null);
  const [query, setQuery] = useState("");
  const visible = sessions.filter(r =>
    `${r.data.title} ${r.data.focus}`
      .toLowerCase()
      .includes(query.toLowerCase())
  );
  return (
    <>
      <PageIntro
        tag="Kehadiran"
        title="Hadir di setiap momen."
        copy="Catat kehadiran dan izin dengan konsisten agar ritme latihan mudah dipahami."
        actions={
          <>
            {canEdit && (
              <ActionButton onClick={() => setModal("new")}>
                <Plus size={16} /> Buat sesi
              </ActionButton>
            )}
            <ActionButton
              variant="secondary"
              onClick={() => downloadRows("session", visible)}
            >
              <Download size={16} /> Ekspor CSV
            </ActionButton>
          </>
        }
      />
      <div className="mb-5 grid gap-3 grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Kehadiran"
          value={`${summary.rate}%`}
          detail="Proporsi hadir dari semua catatan"
          icon={Activity}
        />
        <StatCard
          label="Sesi tercatat"
          value={String(summary.sessions)}
          detail="Jumlah latihan dengan presensi"
          icon={CalendarDays}
          tone="blue"
        />
        <StatCard
          label="Izin / sakit"
          value={`${summary.izin} / ${summary.sakit}`}
          detail="Status izin dan sakit tercatat"
          icon={Clock3}
          tone="sand"
        />
        <StatCard
          label="Alpa"
          value={String(summary.alpa)}
          detail="Ketidakhadiran tanpa keterangan"
          icon={CircleHelp}
          tone="lime"
        />
      </div>
      <div className="mb-4 relative">
        <Search
          size={16}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
        />
        <input
          aria-label="Cari sesi"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Cari sesi latihan…"
          className="field pl-9"
        />
      </div>
      <div className="surface p-4 sm:p-5">
        {loading ? (
          <LoadingRows />
        ) : visible.length === 0 ? (
          <Empty
            title={
              sessions.length ? "Tidak ada hasil" : "Belum ada sesi presensi"
            }
            copy={
              sessions.length
                ? "Coba istilah pencarian lain."
                : canEdit
                  ? "Buat sesi baru untuk merekam status hadir, izin, sakit, dan alpa."
                  : "Sesi presensi akan tampil di sini ketika tersedia."
            }
            action={
              !sessions.length && canEdit ? (
                <ActionButton onClick={() => setModal("new")}>
                  <Plus size={15} /> Buat sesi
                </ActionButton>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-3">
            {visible.map(r => {
              const count = { hadir: 0, izin: 0, sakit: 0, alpa: 0 };
              r.data.attendees.forEach(a => count[a.status]++);
              return (
                <article
                  key={r.id}
                  className="rounded-2xl border border-border p-4"
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div className="flex gap-3">
                      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground">
                        <CalendarDays size={19} />
                      </div>
                      <div>
                        <h3 className="font-bold">{r.data.title}</h3>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {dateLabel(r.data.date)} · {r.data.focus} ·{" "}
                          {r.data.durationMinutes} menit
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CountPill label="Hadir" value={count.hadir} />
                      <CountPill label="Izin" value={count.izin} />
                      <CountPill label="Sakit" value={count.sakit} />
                      <CountPill label="Alpa" value={count.alpa} />
                      {canEdit && (
                        <RowActions
                          onEdit={() => setModal(r)}
                          onDelete={() =>
                            void deleteViaFirestore(
                              r,
                              remove.mutateAsync,
                              refresh
                            )
                          }
                        />
                      )}
                    </div>
                  </div>
                  {r.data.notes && (
                    <p className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">
                      {r.data.notes}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
      {modal && (
        <SessionForm
          key={modal === "new" ? "new" : modal.id}
          record={modal === "new" ? undefined : modal}
          active={active}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null);
            void refresh();
          }}
        />
      )}
    </>
  );
}
function CountPill({ label, value }: { label: string; value: number }) {
  return (
    <span className="rounded-full bg-muted px-2.5 py-1 text-[10px] font-semibold text-muted-foreground">
      {label} {value}
    </span>
  );
}

function SessionForm({
  record,
  active,
  onClose,
  onSaved,
}: {
  record?: StoredFbcRecord;
  active: ReturnType<typeof membersRows>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { upsert } = useRecordActions();
  const d = record?.data.kind === "session" ? record.data : null;
  const [date, setDate] = useState(d?.date ?? today());
  const [title, setTitle] = useState(d?.title ?? "");
  const [focus, setFocus] = useState(d?.focus ?? "");
  const [duration, setDuration] = useState(String(d?.durationMinutes ?? 90));
  const [coach, setCoach] = useState(d?.coach ?? "");
  const [notes, setNotes] = useState(d?.notes ?? "");
  const [memberQuery, setMemberQuery] = useState("");
  const [statusFilter, setStatusFilter] =
    useState<AttendanceStatusFilter>("semua");
  const [attendees, setAttendees] = useState<Record<string, AttendanceStatus>>(
    () => initializeAttendanceStatuses(active, d?.attendees ?? [])
  );
  const filteredMembers = filterAttendanceMembers(
    active,
    attendees,
    memberQuery,
    statusFilter
  );
  const statusCounts = attendanceStatusOptions.reduce(
    (counts, { value }) => {
      counts[value] = active.filter(
        member => (attendees[member.id] ?? "alpa") === value
      ).length;
      return counts;
    },
    {} as Record<AttendanceStatus, number>
  );
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const roster = active.map(m => ({
      memberId: m.id,
      name: m.data.name,
      className: m.data.className,
      status: attendees[m.id] ?? "alpa",
    }));
    try {
      await upsert.mutateAsync({
        ...(record ? { id: record.id } : {}),
        data: {
          kind: "session",
          date,
          title,
          focus,
          durationMinutes: Number(duration),
          coach,
          notes,
          attendees: roster,
        },
      });
      toast.success("Presensi sesi tersimpan.");
      onSaved();
    } catch {
      toast.error("Presensi belum tersimpan. Periksa data dan akses akun.");
    }
  };
  return (
    <Modal
      title={record ? "Ubah sesi" : "Presensi sesi baru"}
      description="Sesi baru diawali dengan status tidak hadir (alpa). Cari anggota, lalu tandai yang hadir, izin, atau sakit."
      onClose={onClose}
      wide
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama sesi">
            <input
              required
              maxLength={100}
              value={title}
              onChange={e => setTitle(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Tanggal">
            <input
              required
              type="date"
              value={date}
              onChange={e => setDate(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Fokus latihan">
            <input
              required
              maxLength={100}
              value={focus}
              onChange={e => setFocus(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Durasi (menit)">
            <input
              required
              type="number"
              min="15"
              max="300"
              value={duration}
              onChange={e => setDuration(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Pembina">
            <input
              maxLength={80}
              value={coach}
              onChange={e => setCoach(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Catatan sesi">
            <input
              maxLength={600}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
        <div>
          <h3 className="text-sm font-bold">
            Daftar anggota{" "}
            <span className="font-normal text-muted-foreground">
              · {active.length} aktif
            </span>
          </h3>
          {active.length > 0 && (
            <div className="mt-3 space-y-3">
              <div
                className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                aria-label="Ringkasan status sementara"
              >
                {attendanceStatusOptions.map(({ value, label }) => (
                  <div
                    key={value}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2"
                  >
                    <span className="text-xs text-muted-foreground">
                      {label}
                    </span>
                    <strong className="text-sm tabular-nums">
                      {statusCounts[value]}
                    </strong>
                  </div>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
                <div className="relative">
                  <Search
                    size={16}
                    aria-hidden="true"
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                  />
                  <input
                    aria-label="Cari anggota berdasarkan nama atau kelas"
                    value={memberQuery}
                    onChange={event => setMemberQuery(event.target.value)}
                    placeholder="Cari nama atau kelas…"
                    className="field pl-9"
                  />
                  {memberQuery && (
                    <button
                      type="button"
                      aria-label="Hapus pencarian anggota"
                      onClick={() => setMemberQuery("")}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-muted-foreground hover:bg-muted"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold">Filter status</span>
                  <select
                    aria-label="Filter anggota berdasarkan status presensi"
                    value={statusFilter}
                    onChange={event =>
                      setStatusFilter(
                        event.target.value as AttendanceStatusFilter
                      )
                    }
                    className={inputClass}
                  >
                    <option value="semua">Semua status</option>
                    {attendanceStatusOptions.map(({ value, label }) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="rounded-xl bg-muted/50 p-3">
                <p
                  className="mb-2 text-xs text-muted-foreground"
                  aria-live="polite"
                >
                  Menampilkan{" "}
                  <strong className="text-foreground">
                    {filteredMembers.length}
                  </strong>{" "}
                  dari {active.length} anggota. Aksi cepat hanya berlaku untuk
                  hasil yang tampil dan belum disimpan.
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {attendanceStatusOptions.map(({ value, label }) => (
                    <ActionButton
                      key={value}
                      variant="secondary"
                      disabled={filteredMembers.length === 0}
                      onClick={() =>
                        setAttendees(current =>
                          setAttendanceStatusForMembers(
                            current,
                            filteredMembers.map(member => member.id),
                            value
                          )
                        )
                      }
                    >
                      <CheckCircle2 size={14} />
                      <span className="text-left text-xs">
                        Tandai hasil: {label}
                      </span>
                    </ActionButton>
                  ))}
                </div>
              </div>
            </div>
          )}
          {active.length === 0 ? (
            <p className="mt-2 rounded-xl bg-muted p-3 text-sm text-muted-foreground">
              Belum ada anggota aktif. Tambahkan anggota di halaman roster
              terlebih dahulu.
            </p>
          ) : (
            <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">
              {filteredMembers.length === 0 && (
                <p className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                  Tidak ada anggota yang cocok. Ubah pencarian atau filter
                  status.
                </p>
              )}
              {filteredMembers.map(m => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-3 py-2"
                >
                  <div className="text-sm font-semibold">
                    {m.data.name}
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      {m.data.className}
                    </span>
                  </div>
                  <select
                    aria-label={`Status ${m.data.name}`}
                    value={attendees[m.id] ?? "alpa"}
                    onChange={e =>
                      setAttendees(prev => ({
                        ...prev,
                        [m.id]: e.target.value as AttendanceStatus,
                      }))
                    }
                    className="field w-44 py-2"
                  >
                    {attendanceStatusOptions.map(({ value, label }) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <ActionButton variant="secondary" onClick={onClose}>
            Batal
          </ActionButton>
          <ActionButton type="submit" disabled={upsert.isPending}>
            {upsert.isPending ? "Menyimpan…" : "Simpan presensi"}
          </ActionButton>
        </div>
      </form>
    </Modal>
  );
}

function AssessmentPage({ records, loading, role, refresh }: PageProps) {
  const canEdit = canManageKind(role, "assessment");
  const active = membersRows(records).filter(r => r.data.status === "active");
  const rows = assessmentsRows(records).sort((a, b) =>
    b.data.period.localeCompare(a.data.period)
  );
  const [member, setMember] = useState("");
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState<StoredFbcRecord | null | undefined>(
    undefined
  );
  const filtered = rows.filter(r =>
    `${r.data.memberName} ${r.data.className} ${r.data.period}`
      .toLowerCase()
      .includes(query.toLowerCase())
  );
  return (
    <>
      <PageIntro
        tag="Perkembangan pemain"
        title="Kemajuan, lewat angka dan perhatian."
        copy="Penilaian mencatat performa sekaligus konteks pembina untuk setiap periode."
        actions={
          <ActionButton
            variant="secondary"
            onClick={() => downloadRows("assessment", filtered)}
          >
            <Download size={16} /> Ekspor CSV
          </ActionButton>
        }
      />
      <div className="surface mb-5 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field label="Pilih anggota">
            <select
              aria-label="Pilih anggota untuk penilaian"
              disabled={!active.length}
              value={member}
              onChange={e => {
                setMember(e.target.value);
                setModal(null);
              }}
              className="field sm:min-w-[280px]"
            >
              <option value="">
                {active.length
                  ? "Pilih anggota aktif…"
                  : "Belum ada anggota aktif"}
              </option>
              {active.map(m => (
                <option key={m.id} value={m.id}>
                  {m.data.name} · {m.data.className}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex flex-wrap gap-2">
            {canEdit && (
              <ActionButton disabled={!member} onClick={() => setModal(null)}>
                <Plus size={16} /> Nilai baru
              </ActionButton>
            )}
            <span className="self-center text-xs text-muted-foreground">
              Pengurus dan pembina dapat mengisi penilaian.
            </span>
          </div>
        </div>
      </div>
      <div className="mb-4 relative">
        <Search
          size={16}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
        />
        <input
          aria-label="Cari penilaian"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Cari anggota atau periode…"
          className="field pl-9"
        />
      </div>
      <div className="surface p-4 sm:p-5">
        {loading ? (
          <LoadingRows />
        ) : filtered.length === 0 ? (
          <Empty
            title={rows.length ? "Tidak ada hasil" : "Belum ada penilaian"}
            copy={
              rows.length
                ? "Coba kata kunci lain."
                : active.length
                  ? "Pilih anggota aktif untuk mulai mencatat perkembangannya."
                  : "Daftar anggota aktif diperlukan sebelum penilaian dibuat."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-[10px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-3 py-3">Pemain</th>
                  <th className="px-3 py-3">Periode</th>
                  <th className="px-3 py-3">Skor</th>
                  <th className="px-3 py-3">Rincian teknik</th>
                  <th className="px-3 py-3">Catatan</th>
                  <th className="px-3 py-3">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(r => (
                  <tr
                    key={r.id}
                    className="border-b border-border/70 last:border-0"
                  >
                    <td className="px-3 py-3 font-semibold">
                      {r.data.memberName}
                      <div className="text-[10px] font-normal text-muted-foreground">
                        {r.data.className}
                      </div>
                    </td>
                    <td className="px-3 py-3">{r.data.period}</td>
                    <td className="px-3 py-3">
                      <span className="rounded-lg bg-secondary px-2.5 py-1 font-extrabold text-secondary-foreground">
                        {r.data.score}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-xs text-muted-foreground">
                      Footwork {r.data.footwork} · Teknik {r.data.technique} ·
                      Stamina {r.data.stamina} · Tim {r.data.teamwork}
                    </td>
                    <td className="max-w-40 truncate px-3 py-3 text-xs text-muted-foreground">
                      {r.data.note || "—"}
                    </td>
                    <td className="px-3 py-3">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            setMember(r.data.memberId);
                            setModal(r);
                          }}
                          className="text-xs font-semibold text-primary"
                        >
                          Ubah nilai
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {canEdit && member && modal !== undefined && (
        <AssessmentForm
          key={modal?.id ?? member}
          member={active.find(m => m.id === member)}
          record={modal ?? undefined}
          records={records}
          onClose={() => setModal(undefined)}
          onSaved={() => {
            setModal(undefined);
            void refresh();
          }}
        />
      )}
    </>
  );
}
function AssessmentForm({
  member,
  record,
  records,
  onClose,
  onSaved,
}: {
  member: ReturnType<typeof membersRows>[number] | undefined;
  record?: StoredFbcRecord;
  records: StoredFbcRecord[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { upsert } = useRecordActions();
  const d = record?.data.kind === "assessment" ? record.data : null;
  const [period, setPeriod] = useState(d?.period ?? "");
  const [score, setScore] = useState(String(d?.score ?? ""));
  const [footwork, setFootwork] = useState(String(d?.footwork ?? 3));
  const [technique, setTechnique] = useState(String(d?.technique ?? 3));
  const [stamina, setStamina] = useState(String(d?.stamina ?? 3));
  const [teamwork, setTeamwork] = useState(String(d?.teamwork ?? 3));
  const [note, setNote] = useState(d?.note ?? "");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!member && !d) {
      toast.error("Anggota tidak ditemukan.");
      return;
    }
    const m = member?.data;
    try {
      const targetMemberId = d?.memberId ?? member!.id;
      const matchingExisting = assessmentsRows(records).find(
        row =>
          row.data.memberId === targetMemberId &&
          row.data.period.trim().toLowerCase() === period.trim().toLowerCase()
      );
      await upsert.mutateAsync({
        ...(record?.id || matchingExisting?.id
          ? { id: record?.id ?? matchingExisting?.id }
          : {}),
        data: {
          kind: "assessment",
          memberId: d?.memberId ?? member!.id,
          memberName: d?.memberName ?? m!.name,
          className: d?.className ?? m!.className,
          period,
          score: Number(score),
          footwork: Number(footwork),
          technique: Number(technique),
          stamina: Number(stamina),
          teamwork: Number(teamwork),
          note,
        },
      });
      toast.success("Penilaian tersimpan.");
      onSaved();
    } catch {
      toast.error("Penilaian belum tersimpan. Periksa data dan akses akun.");
    }
  };
  return (
    <Modal
      title={record ? "Perbarui penilaian" : "Penilaian pemain"}
      description={d?.memberName ?? member?.data.name ?? "Anggota"}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Periode">
          <input
            required
            maxLength={40}
            value={period}
            onChange={e => setPeriod(e.target.value)}
            placeholder="Contoh: Semester 1 2026"
            className={inputClass}
          />
        </Field>
        <Field label="Skor keseluruhan (0–100)">
          <input
            required
            type="number"
            min="0"
            max="100"
            value={score}
            onChange={e => setScore(e.target.value)}
            className={inputClass}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          {(
            [
              ["Footwork", footwork, setFootwork],
              ["Teknik", technique, setTechnique],
              ["Stamina", stamina, setStamina],
              ["Kerja sama", teamwork, setTeamwork],
            ] as const
          ).map(([label, value, setter]) => (
            <Field key={label} label={`${label} (1–5)`}>
              <select
                value={value}
                onChange={e => setter(e.target.value)}
                className={inputClass}
              >
                {[1, 2, 3, 4, 5].map(n => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </Field>
          ))}
        </div>
        <Field label="Catatan pembina">
          <textarea
            maxLength={500}
            rows={3}
            value={note}
            onChange={e => setNote(e.target.value)}
            className={inputClass}
          />
        </Field>
        <div className="flex justify-end gap-2">
          <ActionButton variant="secondary" onClick={onClose}>
            Batal
          </ActionButton>
          <ActionButton type="submit" disabled={upsert.isPending}>
            {upsert.isPending ? "Menyimpan…" : "Simpan penilaian"}
          </ActionButton>
        </div>
      </form>
    </Modal>
  );
}

function PlansPage({ records, loading, role, refresh }: PageProps) {
  const canEdit = canManageKind(role, "plan");
  const { upsert, remove } = useRecordActions();
  const rows = plansRows(records).sort(byDateDesc);
  const todayKey = today();
  const upcoming = rows.filter(
    r => r.data.status === "planned" && r.data.date >= todayKey
  );
  const past = rows.filter(
    r => r.data.status !== "planned" || r.data.date < todayKey
  );
  const [modal, setModal] = useState<StoredFbcRecord | null | "new">(null);
  return (
    <>
      <PageIntro
        tag="Program klub"
        title="Latihan dengan tujuan yang jelas."
        copy="Susun jadwal, fokus, dan level sesi untuk semua pemain."
        actions={
          <>
            {canEdit && (
              <ActionButton onClick={() => setModal("new")}>
                <Plus size={16} /> Rencanakan sesi
              </ActionButton>
            )}
            <ActionButton
              variant="secondary"
              onClick={() => downloadRows("plan", rows)}
            >
              <Download size={16} /> Ekspor CSV
            </ActionButton>
          </>
        }
      />
      {loading ? (
        <LoadingRows />
      ) : rows.length === 0 ? (
        <Empty
          title="Belum ada jadwal"
          copy={
            canEdit
              ? "Tambahkan rencana sesi agar agenda latihan klub tercatat."
              : "Rencana latihan akan tampil di sini ketika tersedia."
          }
          action={
            canEdit ? (
              <ActionButton onClick={() => setModal("new")}>
                <Plus size={15} /> Rencanakan sesi
              </ActionButton>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-7">
          {[
            ["Akan datang", upcoming],
            ["Selesai & sebelumnya", past],
          ].map(([group, list]) => (
            <section key={group as string}>
              <div className="mb-3 flex items-center gap-2">
                <h3 className="font-bold">{group as string}</h3>
                <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                  {(list as typeof rows).length}
                </span>
              </div>
              {(list as typeof rows).length === 0 ? (
                <p className="rounded-xl border border-dashed border-border p-4 text-xs text-muted-foreground">
                  Tidak ada sesi pada kelompok ini.
                </p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {(list as typeof rows).map(r => (
                    <article key={r.id} className="surface p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex gap-3">
                          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground">
                            <CalendarDays size={18} />
                          </div>
                          <div>
                            <div className="font-bold">{r.data.title}</div>
                            <div className="mt-1 text-xs text-muted-foreground">
                              {dateLabel(r.data.date)} · {r.data.startTime} ·{" "}
                              {r.data.durationMinutes} menit
                            </div>
                          </div>
                        </div>
                        <span
                          className={`rounded-full px-2 py-1 text-[9px] font-bold uppercase ${r.data.status === "planned" ? "bg-[#e6f0f8] text-[#1b2f56] dark:bg-[#172643] dark:text-[#73bce5]" : r.data.status === "completed" ? "bg-secondary text-secondary-foreground" : "bg-red-500/10 text-red-700 dark:text-red-300"}`}
                        >
                          {r.data.status === "planned"
                            ? "Terjadwal"
                            : r.data.status === "completed"
                              ? "Selesai"
                              : "Dibatalkan"}
                        </span>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2 text-[10px] font-semibold text-muted-foreground">
                        <span className="rounded-full bg-muted px-2.5 py-1">
                          {r.data.level}
                        </span>
                        <span className="rounded-full bg-muted px-2.5 py-1">
                          {r.data.focus}
                        </span>
                        <span className="rounded-full bg-muted px-2.5 py-1">
                          {r.data.venue}
                        </span>
                      </div>
                      {r.data.notes && (
                        <p className="mt-3 text-xs text-muted-foreground">
                          {r.data.notes}
                        </p>
                      )}
                      {canEdit && (
                        <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
                          {r.data.status === "planned" && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  void changePlanStatus(
                                    r,
                                    "completed",
                                    upsert.mutateAsync,
                                    refresh
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-secondary px-3 py-2 text-xs font-semibold"
                              >
                                <Check size={14} /> Tandai selesai
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void changePlanStatus(
                                    r,
                                    "cancelled",
                                    upsert.mutateAsync,
                                    refresh
                                  )
                                }
                                className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-muted-foreground"
                              >
                                Batalkan
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setModal(r)}
                            className="ml-auto rounded-lg px-3 py-2 text-xs font-semibold text-primary"
                          >
                            Ubah
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void deleteViaFirestore(
                                r,
                                remove.mutateAsync,
                                refresh
                              )
                            }
                            aria-label="Hapus jadwal"
                            className="rounded-lg p-2 text-red-600 hover:bg-red-500/10"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
      {modal && (
        <PlanForm
          record={modal === "new" ? undefined : modal}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null);
            void refresh();
          }}
        />
      )}
    </>
  );
}
async function changePlanStatus(
  row: StoredFbcRecord,
  status: "completed" | "cancelled",
  mutate: (input: { id: string; data: FbcRecordData }) => Promise<unknown>,
  refresh: () => unknown
) {
  if (row.data.kind !== "plan") return;
  const data = { ...row.data, status };
  try {
    await mutate({ id: row.id, data });
    toast.success(
      status === "completed" ? "Sesi ditandai selesai." : "Sesi dibatalkan."
    );
    void refresh();
  } catch {
    toast.error("Status jadwal belum berubah.");
  }
}
function PlanForm({
  record,
  onClose,
  onSaved,
}: {
  record?: StoredFbcRecord;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { upsert } = useRecordActions();
  const d = record?.data.kind === "plan" ? record.data : null;
  const [date, setDate] = useState(d?.date ?? today());
  const [startTime, setStartTime] = useState(d?.startTime ?? "16:00");
  const [title, setTitle] = useState(d?.title ?? "");
  const [focus, setFocus] = useState(d?.focus ?? "");
  const [level, setLevel] = useState<
    "Pemula" | "Menengah" | "Lanjutan" | "Semua level"
  >(d?.level ?? "Semua level");
  const [duration, setDuration] = useState(String(d?.durationMinutes ?? 90));
  const [venue, setVenue] = useState(d?.venue ?? "");
  const [notes, setNotes] = useState(d?.notes ?? "");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await upsert.mutateAsync({
        ...(record ? { id: record.id } : {}),
        data: {
          kind: "plan",
          date,
          startTime,
          title,
          focus,
          level,
          durationMinutes: Number(duration),
          venue,
          status: d?.status ?? "planned",
          notes,
        },
      });
      toast.success("Rencana latihan tersimpan.");
      onSaved();
    } catch {
      toast.error("Rencana belum tersimpan. Periksa data dan akses akun.");
    }
  };
  return (
    <Modal
      title={record ? "Ubah rencana" : "Rencana latihan baru"}
      onClose={onClose}
    >
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Tanggal">
          <input
            required
            type="date"
            value={date}
            onChange={e => setDate(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Jam mulai">
          <input
            required
            type="time"
            value={startTime}
            onChange={e => setStartTime(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Nama sesi">
          <input
            required
            maxLength={100}
            value={title}
            onChange={e => setTitle(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Fokus">
          <input
            required
            maxLength={100}
            value={focus}
            onChange={e => setFocus(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Level">
          <select
            value={level}
            onChange={e => setLevel(e.target.value as typeof level)}
            className={inputClass}
          >
            {["Pemula", "Menengah", "Lanjutan", "Semua level"].map(x => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </Field>
        <Field label="Durasi (menit)">
          <input
            required
            type="number"
            min="15"
            max="300"
            value={duration}
            onChange={e => setDuration(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Tempat">
          <input
            required
            maxLength={120}
            value={venue}
            onChange={e => setVenue(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Catatan">
          <input
            maxLength={500}
            value={notes}
            onChange={e => setNotes(e.target.value)}
            className={inputClass}
          />
        </Field>
        <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
          <ActionButton variant="secondary" onClick={onClose}>
            Batal
          </ActionButton>
          <ActionButton type="submit" disabled={upsert.isPending}>
            {upsert.isPending ? "Menyimpan…" : "Simpan jadwal"}
          </ActionButton>
        </div>
      </form>
    </Modal>
  );
}

function ReportsPage({ records, loading }: PageProps) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const cash = summarizeCash(records, from || undefined, to || undefined);
  const sessions = sessionsRows(records).filter(
    r => (!from || r.data.date >= from) && (!to || r.data.date <= to)
  );
  const scopedRecords = records.filter(
    r =>
      r.data.kind !== "transaction" ||
      ((!from || r.data.date >= from) && (!to || r.data.date <= to))
  );
  const attendance = summarizeAttendance(sessions);
  const exportCategory = (kind: string) => downloadRows(kind, scopedRecords);
  return (
    <>
      <PageIntro
        tag="Analitik klub"
        title="Lihat perjalanan, bukan hanya angka."
        copy="Tentukan rentang waktu untuk menyaring ringkasan kas dan presensi."
        actions={
          <ActionButton
            variant="secondary"
            onClick={() =>
              exportCsv(
                `fbc-laporan-${today()}.csv`,
                ["kategori", "tanggal", "jenis", "nama", "nilai", "catatan"],
                [
                  ...transactionRows(scopedRecords).map(r => [
                    "kas",
                    r.data.date,
                    r.data.direction,
                    r.data.description,
                    r.data.amount,
                    r.data.category,
                  ]),
                  ...sessions.map(r => [
                    "presensi",
                    r.data.date,
                    "sesi",
                    r.data.title,
                    r.data.attendees.length,
                    r.data.focus,
                  ]),
                ]
              )
            }
          >
            <Download size={16} /> Ekspor laporan
          </ActionButton>
        }
      />
      <div className="surface mb-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
        <Field label="Dari tanggal">
          <input
            type="date"
            value={from}
            max={to || undefined}
            onChange={e => setFrom(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Sampai tanggal">
          <input
            type="date"
            value={to}
            min={from || undefined}
            onChange={e => setTo(e.target.value)}
            className={inputClass}
          />
        </Field>
        <ActionButton
          variant="quiet"
          onClick={() => {
            setFrom("");
            setTo("");
          }}
        >
          Bersihkan filter
        </ActionButton>
        <span className="text-xs text-muted-foreground">
          {loading
            ? "Memuat…"
            : `${cash.transactions} transaksi · ${sessions.length} sesi`}
        </span>
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <section className="surface p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <div className="eyebrow">Laporan kas</div>
              <h3 className="mt-1 text-lg font-bold">Ringkasan periode</h3>
            </div>
            <button
              type="button"
              onClick={() => exportCategory("transaction")}
              className="rounded-lg p-2 text-muted-foreground hover:bg-muted"
              aria-label="Ekspor transaksi"
            >
              <Download size={16} />
            </button>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-muted p-4">
              <div className="text-xs text-muted-foreground">Pemasukan</div>
              <div className="mt-2 text-lg font-extrabold">
                {money(cash.income)}
              </div>
            </div>
            <div className="rounded-2xl bg-muted p-4">
              <div className="text-xs text-muted-foreground">Pengeluaran</div>
              <div className="mt-2 text-lg font-extrabold">
                {money(cash.expense)}
              </div>
            </div>
            <div className="col-span-2 rounded-2xl bg-[#0c1532] p-4 text-white">
              <div className="text-xs text-white/60">Saldo bersih periode</div>
              <div className="mt-1 text-2xl font-extrabold text-[#ffc928]">
                {money(cash.balance)}
              </div>
            </div>
          </div>
          <div className="mt-4 text-xs text-muted-foreground">
            Data kategori diekspor sebagai CSV dengan mitigasi formula
            spreadsheet.
          </div>
        </section>
        <section className="surface p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <div className="eyebrow">Laporan presensi</div>
              <h3 className="mt-1 text-lg font-bold">Partisipasi sesi</h3>
            </div>
            <button
              type="button"
              onClick={() => exportCategory("session")}
              className="rounded-lg p-2 text-muted-foreground hover:bg-muted"
              aria-label="Ekspor presensi"
            >
              <Download size={16} />
            </button>
          </div>
          <div className="mt-5 flex items-end gap-3">
            <div className="text-5xl font-extrabold tracking-tight">
              {attendance.rate}
              <span className="text-2xl">%</span>
            </div>
            <div className="pb-1 text-xs text-muted-foreground">
              tingkat kehadiran
              <br />
              {attendance.sessions} sesi tercatat
            </div>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2">
            {(
              [
                ["Hadir", attendance.hadir],
                ["Izin", attendance.izin],
                ["Sakit", attendance.sakit],
                ["Alpa", attendance.alpa],
              ] as const
            ).map(([label, n]) => (
              <div
                key={label}
                className="flex items-center justify-between rounded-xl bg-muted px-3 py-2.5 text-xs"
              >
                <span className="text-muted-foreground">{label}</span>
                <strong>{n}</strong>
              </div>
            ))}
          </div>
        </section>
      </div>
      <div className="mt-5 rounded-2xl border border-border bg-muted/50 p-4 text-xs leading-relaxed text-muted-foreground">
        <strong className="text-foreground">Catatan cakupan:</strong> Filter
        tanggal membatasi transaksi serta sesi presensi. Ringkasan kehadiran
        menghitung seluruh status anggota yang tercatat pada sesi dalam rentang
        pilihan.
      </div>
    </>
  );
}

function SettingsPage() {
  const auth = useFirebaseAuth();
  const [refreshing, setRefreshing] = useState(false);
  const accountLabel = auth.isAdmin
    ? "Admin klub"
    : auth.isPembina
      ? "Pembina klub"
      : auth.user
        ? "Akun lihat-saja"
        : "Pengunjung publik";

  const refreshAccess = async () => {
    setRefreshing(true);
    try {
      const role = await auth.refreshClaims();
      toast.success(
        role === "pengurus"
          ? "Klaim admin terdeteksi."
          : role === "pembina"
            ? "Klaim pembina terdeteksi."
            : "Tidak ada klaim pengelola; akses baca publik tetap tersedia."
      );
    } catch (error) {
      toast.error(firebaseAuthErrorMessage(error));
    } finally {
      setRefreshing(false);
    }
  };

  const logout = async () => {
    try {
      await auth.signOut();
      toast.success("Anda telah keluar.");
    } catch {
      toast.error("Gagal keluar. Coba lagi.");
    }
  };

  return (
    <>
      <PageIntro
        tag="Akses & preferensi"
        title="Pengaturan portal."
        copy="Identitas Firebase dan status akses publik, admin, atau pembina."
      />
      <div className="grid gap-5 xl:grid-cols-[1fr_1.2fr]">
        <section className="surface p-5 sm:p-6">
          <div className="eyebrow">Firebase Authentication</div>
          <h3 className="mt-1 text-lg font-bold">Akun Anda</h3>
          <div className="mt-5 flex items-center gap-3 rounded-2xl bg-muted p-4">
            <div className="grid h-11 w-11 place-items-center rounded-full bg-secondary text-secondary-foreground">
              <CircleHelp size={19} />
            </div>
            <div className="min-w-0">
              <div className="truncate font-bold">
                {auth.user?.displayName || auth.user?.email || "Belum masuk"}
              </div>
              <div className="truncate text-xs text-muted-foreground">
                {auth.user?.email ||
                  "Masuk memakai email dan kata sandi Firebase"}
              </div>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between border-b border-border py-3 text-sm">
            <span className="text-muted-foreground">Status akses</span>
            <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-bold">
              {auth.loading ? "Memeriksa…" : accountLabel}
            </span>
          </div>
          {auth.user && (
            <div className="mt-3 break-all text-[11px] text-muted-foreground">
              UID: <code>{auth.user.uid}</code>
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {auth.user ? (
              <>
                <button
                  type="button"
                  onClick={() => void refreshAccess()}
                  disabled={refreshing}
                  className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                >
                  {refreshing ? "Memeriksa…" : "Perbarui status akses"}
                </button>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="rounded-xl border border-border px-4 py-2.5 text-sm font-semibold hover:bg-muted"
                >
                  Keluar dari akun
                </button>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">
                Gunakan tombol Masuk di bagian atas portal. Pendaftaran akun
                tidak dibuka untuk umum.
              </p>
            )}
          </div>
        </section>
        <section className="surface p-5 sm:p-6">
          <div className="eyebrow">Privasi & provisioning</div>
          <h3 className="mt-1 text-lg font-bold">Akses data klub</h3>
          <div className="mt-4 space-y-3 text-sm leading-relaxed text-muted-foreground">
            <p>
              Semua pengunjung dapat membaca data portal tanpa login. Akun
              dengan custom claim <code>admin: true</code> dapat mengelola semua
              rekaman; <code>pembina: true</code> dapat membuat dan mengubah
              penilaian saja. Penghapusan tetap khusus admin.
            </p>
            <p>
              Hak akses ditegakkan oleh <code>firestore.rules</code>; status
              tombol di browser bukan pengaman. Read publik berlaku untuk
              dokumen Firestore, sedangkan write selain assessment oleh pembina
              hanya diberikan kepada admin. Akun email/password dibuat melalui
              Firebase Console, lalu klaim role ditetapkan lewat Admin SDK pada
              lingkungan tepercaya.
            </p>
            <p>
              Realtime Database tidak dipakai aplikasi dan Rules-nya tetap
              admin-only. Migrasi yang disiapkan hanya untuk koleksi Firestore
              lama, bersifat non-destruktif, dan tidak menghapus dokumen sumber.
              Jangan menyimpan rahasia di koleksi publik.
            </p>
          </div>
          <div className="mt-4 rounded-xl border border-border bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
            Panduan langkah demi langkah tersedia di{" "}
            <code>FIREBASE_SETUP.md</code>. Jangan menaruh service-account key
            di browser, repository, atau chat.
          </div>
        </section>
      </div>
    </>
  );
}

async function deleteViaFirestore(
  row: StoredFbcRecord,
  mutate: (input: { id: string }) => Promise<unknown>,
  refresh: () => unknown
) {
  if (
    !window.confirm("Hapus catatan ini? Tindakan ini tidak dapat dibatalkan.")
  )
    return;
  try {
    await mutate({ id: row.id });
    toast.success("Catatan dihapus.");
    void refresh();
  } catch {
    toast.error("Catatan tidak dapat dihapus. Periksa akses akun.");
  }
}
type PageProps = {
  records: StoredFbcRecord[];
  role: AppRole;
  loading: boolean;
  refresh: () => unknown;
};
export default function PortalPages({
  records,
  role,
  loading,
  refresh,
}: {
  records: StoredFbcRecord[];
  role: AppRole;
  loading: boolean;
  refresh: () => unknown;
}) {
  const [location] = useLocation();
  const props = { records, role, loading, refresh };
  switch (location) {
    case "/":
      return <Dashboard records={records} loading={loading} />;
    case "/kas":
      return <CashPage {...props} />;
    case "/anggota":
      return <MembersPage {...props} />;
    case "/presensi":
      return <AttendancePage {...props} />;
    case "/nilai":
      return <AssessmentPage {...props} />;
    case "/latihan":
      return <PlansPage {...props} />;
    case "/laporan":
      return <ReportsPage {...props} />;
    case "/pengaturan":
      return <SettingsPage />;
    default:
      return <Dashboard records={records} loading={loading} />;
  }
}
