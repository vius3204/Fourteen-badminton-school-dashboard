# Arsitektur & Arah Desain — Portal FBC

## Arah visual

**Gerakan desain:** court-side editorial / premium sports operations — ruang kontrol klub yang bersih, tajam, dan aktif tanpa terasa seperti template admin generik.

**Prinsip inti:** ringkasan penting terlihat sebelum tindakan; tiap layar memiliki aksi primer yang jelas; status dan dampak data mudah dipahami; aksesibilitas dan keterbacaan menang atas dekorasi.

**Palet dan layout:** navy sebagai jangkar identitas, biru lapangan sebagai aksen, kuning shuttlecock sebagai highlight, serta putih/abu-abu untuk kanvas netral. Sidebar kontekstual untuk desktop dan navigasi ringkas untuk ponsel. Logo resmi klub digunakan lokal sebagai mark.

**Interaksi:** hover/focus terukur, transisi singkat, loading skeleton, empty/error states yang jelas, dan menghormati `prefers-reduced-motion`. Suara UI singkat, sportif, teratur, dan membantu.

## Struktur teknis

- React 19 + TypeScript + Vite untuk SPA, Wouter untuk halaman stabil, Tailwind 4 untuk styling, lucide-react untuk ikon, Recharts untuk grafik.
- Firebase Web SDK menginisialisasi Firebase Auth email/password dan Cloud Firestore di sisi browser.
- `FirebaseAuthContext.tsx` memantau ID token serta klaim bertanda tangan `admin` dan `pembina`. Admin dipetakan ke role UI `pengurus`; pembina memiliki hak tulis khusus penilaian.
- `fbcFirestore.ts` mengisolasi listener, validasi payload, upsert, dan delete untuk `fbcRecords`. `useFbcRecords.ts` membaca tanpa login.
- Kontrak rekaman tervalidasi bersama dari `shared/fbc.ts`; timestamp Firestore dinormalisasi ke ISO string.
- UI menyembunyikan kontrol mutasi berdasarkan role untuk kenyamanan, tetapi Firestore Security Rules tetap menjadi otoritas. Pembina hanya dapat create/update `assessment`; hanya admin dapat menghapus.
- Halaman utama: `/`, `/kas`, `/anggota`, `/presensi`, `/nilai`, `/latihan`, `/laporan`, `/pengaturan`.
- Login tidak menyediakan sign-up terbuka. Akun dibuat oleh pemilik; provisioning role memakai Admin SDK/ADC di lingkungan tepercaya.
- Cloud Firestore adalah satu-satunya sumber data aktif portal. Realtime Database tidak dipakai aplikasi.
- Alur presensi memakai `client/src/lib/attendance.ts` untuk inisialisasi status (default sesi baru `alpa`), filter/pencarian roster, pengurutan, serta aksi status massal yang dibatasi ke anggota terlihat. Status sesi lama tetap dipertahankan saat diedit; perubahan hanya tersimpan setelah admin memilih simpan. Perilaku inti diuji lewat `client/src/lib/attendance.test.ts`.
- Kerangka server/ORM yang tidak dipakai portal boleh tetap ada, tetapi tidak menjadi sumber data FBC dan tidak boleh melakukan dual-write. MySQL berada di luar cakupan.
- Logo klub disimpan lokal di `client/public/fourteen-badminton-club.jpg`; tidak ada gambar stok eksternal.

## Hosting GitHub Pages

- Target project site: `https://vius3204.github.io/Fourteen-badminton-school-dashboard/`.
- Build Pages memakai base `/<repo>/` dan router hash sehingga tidak memerlukan rewrite server. Workflow `.github/workflows/deploy-pages.yml` membangun frontend statis ke `dist/public` dan deploy melalui GitHub Actions.
- Workflow tidak menggunakan secret Firebase, menjalankan server Express, atau deploy Firebase Rules.
- Pengguna mengizinkan push ke repo publik dan branch `main`. GitHub Pages Source perlu disetel ke **GitHub Actions**; status terakhir yang diketahui masih `legacy`, jadi workflow sukses belum menjamin portal baru tampil.

## Keamanan dan privasi

- Kebijakan yang diminta: pembacaan publik tanpa login, tanpa hak tulis publik. Rules memberi read pada dokumen Firestore; mutasi `fbcRecords` hanya untuk admin, dengan pengecualian create/update `assessment` untuk pembina. Semua write lain ditolak.
- `database.rules.json` tetap membatasi RTDB ke admin; RTDB tidak digunakan portal.
- Perubahan aturan publik dapat memperlihatkan seluruh dokumen Firestore, termasuk dokumen lama. Sebelum menerbitkan Rules, inventaris `settings` dan pindahkan/keluarkan rahasia dari cakupan publik. Jangan menaruh kredensial, token, atau kata sandi di Firestore publik.
- Firebase config Web adalah identifier publik. Jangan memasukkan service-account/Admin SDK credential ke frontend, repo, atau chat.
- Schema Zod membatasi payload; ekspor CSV menetralkan formula spreadsheet. Simpan hanya informasi pribadi yang memang layak dipublikasikan dan diperlukan klub.

## Migrasi Firestore lama

- Koleksi sumber yang diketahui: `anggota`, `kas`, `presensi`, dan `settings`. Koleksi sumber harus tetap utuh.
- Sebelum migrasi, inventaris hanya menghitung dokumen dan membaca nama field/struktur (tanpa mencetak nilai). Berdasarkan inventaris, petakan anggota→`member`, kas→`transaction`, presensi→`session`; tinjau `settings` secara khusus dan abaikan rahasia.
- Gunakan ID stabil yang diturunkan dari nama koleksi dan ID dokumen agar migrasi dapat dijalankan ulang. Tulis ke `fbcRecords` dengan metadata migrasi yang jelas, jalankan dry-run, dan verifikasi jumlah sebelum write produksi.
- Jangan hapus, rename, atau mengubah koleksi sumber. Jangan memigrasikan MySQL.

## Setup Firebase dan verifikasi

- Pastikan Email/Password aktif dan `vius3204.github.io` terdaftar sebagai Authorized Domain. Buat akun admin/pembina melalui Firebase Console, lalu set claim melalui skrip dengan ADC atau service-account yang disimpan di luar repo.
- Publikasikan `firestore.rules` dan `database.rules.json` secara eksplisit setelah review; build portal tidak menerbitkan Rules.
- Jalankan `pnpm check`, `pnpm test`, `pnpm build`, dan tes Rules emulator dengan CLI 15.16/Java 21. Jangan menjalankan uji mutasi ke Firebase produksi.
- Provisioning akun, Rules produksi, dry-run/migrasi, dan GitHub Pages Source perlu diverifikasi secara terpisah; push frontend tidak mengerjakan langkah tersebut.
