import { useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import {
  Activity,
  ArrowRight,
  BarChart3,
  CalendarDays,
  ChevronDown,
  CircleHelp,
  ClipboardCheck,
  Dumbbell,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings2,
  Sun,
  Users,
  Wallet,
  X,
  ShieldCheck,
  CircleUserRound,
} from "lucide-react";
import { toast } from "sonner";
import { useTheme } from "@/contexts/ThemeContext";
import { useFirebaseAuth } from "@/contexts/FirebaseAuthContext";
import { firebaseAuthErrorMessage } from "@/lib/firebaseAuthErrors";
import { useFbcRecords } from "@/hooks/useFbcRecords";
import type { AppRole } from "@shared/fbc";
import PortalPages from "./PortalPages";

const navigation = [
  { href: "/", label: "Ikhtisar", icon: LayoutDashboard },
  { href: "/kas", label: "Kas klub", icon: Wallet },
  { href: "/anggota", label: "Anggota", icon: Users },
  { href: "/presensi", label: "Presensi", icon: ClipboardCheck },
  { href: "/nilai", label: "Penilaian", icon: Activity },
  { href: "/latihan", label: "Jadwal latihan", icon: Dumbbell },
  { href: "/laporan", label: "Laporan", icon: BarChart3 },
  { href: "/pengaturan", label: "Pengaturan", icon: Settings2 },
];
const titles: Record<
  string,
  { title: string; eyebrow: string; description: string }
> = {
  "/": {
    title: "Ikhtisar klub",
    eyebrow: "Court-side overview",
    description: "Satu pandangan jernih untuk menjaga klub tetap bergerak.",
  },
  "/kas": {
    title: "Kas klub",
    eyebrow: "Keuangan",
    description: "Catat setiap arus kas dengan rapi dan transparan.",
  },
  "/anggota": {
    title: "Anggota",
    eyebrow: "Roster klub",
    description: "Kelola keanggotaan dan informasi pemain.",
  },
  "/presensi": {
    title: "Presensi latihan",
    eyebrow: "Kehadiran",
    description: "Rekam sesi dan pantau kehadiran anggota.",
  },
  "/nilai": {
    title: "Perkembangan pemain",
    eyebrow: "Penilaian",
    description: "Catat perkembangan teknik dan kesiapan pemain.",
  },
  "/latihan": {
    title: "Jadwal latihan",
    eyebrow: "Program klub",
    description: "Rencanakan sesi berikutnya dan tinjau yang telah berlalu.",
  },
  "/laporan": {
    title: "Laporan klub",
    eyebrow: "Analitik",
    description: "Ringkasan kas dan kehadiran dalam rentang pilihan.",
  },
  "/pengaturan": {
    title: "Pengaturan",
    eyebrow: "Akses & preferensi",
    description: "Kelola sesi akun, peran, dan tampilan portal.",
  },
};

export default function PortalShell() {
  const [location, setLocation] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const auth = useFirebaseAuth();
  const { records, loading, error, refresh } = useFbcRecords();
  const role: AppRole = auth.isAdmin
    ? "pengurus"
    : auth.isPembina
      ? "pembina"
      : "public";
  const current = titles[location] ?? titles["/"];
  const logout = async () => {
    try {
      await auth.signOut();
      toast.success("Anda telah keluar.");
    } catch {
      toast.error("Gagal keluar. Coba lagi.");
    }
  };
  const submitLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoginBusy(true);
    try {
      await auth.signIn(email, password);
      setPassword("");
      setLoginOpen(false);
      toast.success("Berhasil masuk ke Firebase Auth.");
    } catch (loginError) {
      toast.error(firebaseAuthErrorMessage(loginError));
    } finally {
      setLoginBusy(false);
    }
  };

  const SidebarNav = ({ mobile = false }: { mobile?: boolean }) => (
    <nav aria-label="Navigasi utama" className="space-y-1">
      {navigation.map(({ href, label, icon: Icon }) => {
        const active = location === href;
        return (
          <Link
            key={href}
            href={href}
            onClick={() => mobile && setMobileOpen(false)}
            className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${active ? "bg-[#ffc928] text-[#0c1532]" : "text-white/70 hover:bg-white/8 hover:text-white"}`}
            aria-current={active ? "page" : undefined}
          >
            <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>{label}</span>
            {active && (
              <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#0c1532]" />
            )}
          </Link>
        );
      })}
    </nav>
  );
  const brand = (
    <div className="flex items-center gap-3 px-2 py-1">
      <img
        src={`${import.meta.env.BASE_URL}fourteen-badminton-club.jpg`}
        alt="Logo Fourteen Badminton Club"
        className="h-11 w-11 shrink-0 rounded-xl object-cover ring-1 ring-white/20"
      />
      <div>
        <div className="text-sm font-extrabold tracking-[.13em] text-white">
          FBC PORTAL
        </div>
        <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-[.16em] text-white/45">
          Club operations
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[258px] flex-col bg-[#0c1532] px-4 py-5 lg:flex">
        {brand}
        <div className="mt-10 px-3 text-[10px] font-bold uppercase tracking-[.18em] text-white/35">
          Workspace
        </div>
        <div className="mt-3">
          <SidebarNav />
        </div>
        <div className="mt-auto rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <ShieldCheck size={15} className="text-[#ffc928]" /> Data klub
            terbuka
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-white/50">
            Data dapat dilihat publik; perubahan dibatasi sesuai peran akun.
          </p>
          <button
            type="button"
            onClick={() => {
              setLocation("/pengaturan");
            }}
            className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#ffc928] hover:text-white"
          >
            Info akses <ArrowRight size={13} />
          </button>
        </div>
        <div className="mt-4 flex items-center gap-3 border-t border-white/10 px-2 pt-4">
          <div className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white">
            <CircleUserRound size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-semibold text-white">
              {auth.user?.displayName || auth.user?.email || "Pengunjung"}
            </div>
            <div className="mt-0.5 text-[10px] text-white/45">
              {auth.isAdmin
                ? "Admin klub"
                : auth.isPembina
                  ? "Pembina"
                  : auth.user
                    ? "Akun lihat-saja"
                    : "Pengunjung"}
            </div>
          </div>
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Tutup menu"
            className="absolute inset-0 bg-black/55"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative flex h-full w-[min(84vw,320px)] flex-col bg-[#0c1532] px-4 py-5 shadow-2xl">
            <div className="flex items-center justify-between">
              {brand}
              <button
                type="button"
                aria-label="Tutup menu"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-2 text-white/70 hover:bg-white/10"
              >
                <X size={19} />
              </button>
            </div>
            <div className="mt-8">
              <SidebarNav mobile />
            </div>
            <div className="mt-auto border-t border-white/10 pt-4 text-xs text-white/50">
              FBC · Court-side club operations
            </div>
          </div>
        </div>
      )}

      <div className="min-h-screen lg:pl-[258px]">
        <header className="sticky top-0 z-20 border-b border-border/80 bg-background/90 backdrop-blur-xl">
          <div className="flex min-h-[76px] items-center justify-between gap-4 px-4 sm:px-7 xl:px-10">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                aria-label="Buka menu"
                onClick={() => setMobileOpen(true)}
                className="rounded-xl border border-border p-2.5 text-foreground lg:hidden"
              >
                <Menu size={19} />
              </button>
              <div className="min-w-0">
                <div className="eyebrow">{current.eyebrow}</div>
                <h1 className="truncate text-lg font-bold tracking-tight sm:text-xl">
                  {current.title}
                </h1>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => toggleTheme?.()}
                aria-label={
                  theme === "dark"
                    ? "Gunakan tema terang"
                    : "Gunakan tema gelap"
                }
                title="Ganti tema"
                className="grid h-10 w-10 place-items-center rounded-xl border border-border text-muted-foreground transition hover:bg-muted"
              >
                {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
              </button>
              {auth.user ? (
                <button
                  type="button"
                  onClick={logout}
                  className="hidden items-center gap-2 rounded-xl border border-border px-3 py-2.5 text-xs font-semibold sm:flex"
                >
                  <LogOut size={15} /> Keluar
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setLoginOpen(true)}
                  disabled={auth.loading}
                  className="rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground transition hover:opacity-90"
                >
                  Masuk
                </button>
              )}
              <Link
                href="/pengaturan"
                className="grid h-10 w-10 place-items-center rounded-xl bg-secondary text-secondary-foreground"
                aria-label="Buka pengaturan"
              >
                <CircleUserRound size={18} />
              </Link>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-[1500px] px-4 py-6 sm:px-7 sm:py-8 xl:px-10">
          <div className="mb-6 hidden items-center justify-between md:flex">
            <p className="max-w-2xl text-sm text-muted-foreground">
              {current.description}
            </p>
            <div className="flex items-center gap-2 text-[11px] font-medium text-muted-foreground">
              <span
                className={`h-2 w-2 rounded-full ${error ? "bg-red-500" : auth.loading || loading ? "animate-pulse bg-amber-400" : "bg-[#258fc4]"}`}
              />
              {auth.loading
                ? "Memeriksa sesi"
                : error
                  ? "Koneksi bermasalah"
                  : loading
                    ? "Memuat data"
                    : "Data publik tersinkron"}
              <ChevronDown size={13} />
            </div>
          </div>
          {error && (
            <div
              role="alert"
              className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-red-500/25 bg-red-500/5 px-4 py-3 text-sm"
            >
              <span>
                Data Firestore belum dapat dimuat. Periksa koneksi dan Security
                Rules.
              </span>
              <button
                type="button"
                className="font-semibold underline"
                onClick={() => refresh()}
              >
                Coba lagi
              </button>
            </div>
          )}
          {!auth.loading && !auth.isAdmin && !auth.isPembina && (
            <div
              role="status"
              className="mb-5 flex flex-col gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/5 px-4 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between"
            >
              <span>
                {auth.user
                  ? "Akun ini hanya dapat melihat data. Admin dapat mengelola seluruh portal; pembina dapat mengisi penilaian."
                  : "Mode publik aktif: data dapat dilihat tanpa login. Login diperlukan untuk perubahan; pembina khusus mengelola penilaian, admin mengelola seluruh portal."}
              </span>
              {!auth.user && (
                <button
                  type="button"
                  onClick={() => setLoginOpen(true)}
                  className="font-bold text-primary"
                >
                  Masuk pengelola
                </button>
              )}
            </div>
          )}
          <PortalPages
            records={records}
            role={role}
            loading={loading || auth.loading}
            refresh={refresh}
          />
        </main>
        {loginOpen && (
          <div
            className="fixed inset-0 z-[80] grid place-items-center bg-black/55 p-4"
            role="presentation"
            onMouseDown={event => {
              if (event.target === event.currentTarget) setLoginOpen(false);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="firebase-login-title"
              className="w-full max-w-md rounded-3xl border border-border bg-card p-6 shadow-2xl"
            >
              <div className="mb-5 flex items-start justify-between gap-3">
                <div>
                  <div className="eyebrow">Firebase Authentication</div>
                  <h2
                    id="firebase-login-title"
                    className="mt-1 text-xl font-bold"
                  >
                    Masuk ke portal FBC
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Gunakan email dan kata sandi akun yang sudah dibuat admin.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Tutup dialog"
                  onClick={() => setLoginOpen(false)}
                  className="rounded-lg p-2 text-muted-foreground hover:bg-muted"
                >
                  <X size={18} />
                </button>
              </div>
              <form onSubmit={submitLogin} className="space-y-4">
                <label className="block space-y-1.5 text-xs font-semibold">
                  Email
                  <input
                    required
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={event => setEmail(event.target.value)}
                    className="field"
                  />
                </label>
                <label className="block space-y-1.5 text-xs font-semibold">
                  Kata sandi
                  <input
                    required
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={event => setPassword(event.target.value)}
                    className="field"
                  />
                </label>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Portal tidak menyediakan pendaftaran umum. Akun admin/pembina
                  dibuat melalui Firebase Console dan klaim perannya ditetapkan
                  terpisah.
                </p>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setLoginOpen(false)}
                    className="rounded-xl border border-border px-4 py-2.5 text-sm font-semibold"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={loginBusy || auth.loading}
                    className="rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-50"
                  >
                    {loginBusy ? "Memeriksa…" : "Masuk"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
        <footer className="px-4 pb-8 text-center text-[10px] font-medium uppercase tracking-[.14em] text-muted-foreground/70 lg:pl-0">
          FBC Portal <span className="mx-1.5">·</span> Club operations, made
          clear
        </footer>
      </div>
    </div>
  );
}
