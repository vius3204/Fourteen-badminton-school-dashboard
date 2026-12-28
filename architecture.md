# Arsitektur & Arah Desain — Portal FBC

## Arah visual
**Gerakan desain:** court-side editorial / premium sports operations — suasana ruang kontrol klub yang bersih, tajam, dan aktif tanpa terasa seperti template admin generik.

**Prinsip inti:** (1) ringkasan penting terlihat sebelum tindakan; (2) setiap layar memiliki satu aksi primer yang jelas; (3) status dan dampak data mudah dipahami; (4) aksesibilitas serta keterbacaan menang atas dekorasi.

**Palet:** diselaraskan dengan logo resmi FBC: navy untuk identitas dan struktur, biru langit/biru lapangan sebagai aksen gerak, kuning shuttlecock sebagai highlight, serta putih dan abu-abu untuk kanvas/status netral. Mode terang/gelap memakai token semantik yang sama.

**Layout:** sidebar kontekstual di desktop dan drawer/nav ringkas di layar kecil; header halaman dengan judul, konteks dan CTA; konten operasional menggunakan kolom adaptif, daftar dan tabel yang bisa discan.

**Motif tanda tangan:** logo klub pada sidebar, bidang navy sebagai jangkar identitas, aksen biru pada navigasi/grafik, serta chip kuning untuk highlight dan aksi utama.

**Interaksi dan animasi:** perpindahan halaman singkat, hover/focus terukur, loading skeleton dan empty/error states yang jelas; tidak memakai animasi dekoratif berulang dan menghormati `prefers-reduced-motion`.

**Tipografi:** sistem sans yang jelas untuk UI dan angka; skala tegas untuk heading, label kecil uppercase seperlunya, isi setidaknya 14px pada layar kecil.

**Esensi merek:** “ruang kendali latihan yang membuat klub tetap rapi di luar dan di dalam lapangan.” Kepribadian: sportif, teratur, optimistis. Suara: singkat dan membantu. Contoh: “Latihan berikutnya siap disiapkan.” / “Perubahan tersimpan—rekap anggota ikut diperbarui.”

**Wordmark/mark:** logo resmi Fourteen Badminton Club dari pengguna digunakan sebagai mark pada portal. Warna merek khas: navy FBC dengan aksen biru dan kuning.

## Struktur teknis
- React 19 + TypeScript + Vite untuk SPA, Wouter untuk halaman dengan URL stabil, Tailwind 4/shadcn untuk komponen, lucide-react untuk ikon, Recharts untuk grafik.
- Firebase Web SDK menginisialisasi Firebase Auth email/password dan Cloud Firestore di sisi browser.
- `client/src/contexts/FirebaseAuthContext.tsx` memantau perubahan ID token, status login, dan custom claim `admin` yang ditandatangani Firebase.
- `client/src/lib/fbcFirestore.ts` mengisolasi listener Firestore, validasi payload, upsert, dan delete untuk koleksi `fbcRecords`.
- Semua jenis record portal tetap memakai kontrak validasi bersama dari `shared/fbc.ts`. Timestamp Firestore dinormalisasi ke ISO string di UI.
- Satu hook subscription hanya membaca `fbcRecords` ketika klaim admin ada; Security Rules tetap menolak akses yang tidak sah meskipun UI dimanipulasi.
- Halaman utama: `/`, `/kas`, `/anggota`, `/presensi`, `/nilai`, `/latihan`, `/laporan`, `/pengaturan`.
- React state dipakai untuk status sesi/loading/error; listener Firestore real-time menggantikan invalidasi query tRPC.
- Login email/password tidak menyediakan sign-up terbuka. Pengguna dibuat melalui Console; pemberian/pencabutan klaim admin memakai skrip Admin SDK yang memerlukan Application Default Credentials di lingkungan tepercaya.
- Realtime Database tidak digunakan oleh aplikasi. Firestore adalah satu-satunya sumber data aktif, tanpa dual-write.
- Express/tRPC/MySQL starter tetap ada untuk fungsi kerangka yang belum dipensiunkan, tetapi router FBC lama dilepas dari appRouter. Skema, tabel dan rekaman MySQL lama tidak dihapus. Tidak ada query aplikasi aktif ke tabel FBC lama.
- Logo pengguna disalin lokal ke aset publik proyek; tidak ada aset gambar eksternal.

## Hosting GitHub Pages
- Target adalah project site `https://vius3204.github.io/Fourteen-badminton-school-dashboard/`; pada build Pages, Vite memakai base `/<repo>/` yang diturunkan dari `GITHUB_REPOSITORY`, sedangkan preview/dev tetap memakai `/`.
- Build Pages ditandai `VITE_GITHUB_PAGES=true`; router Wouter memakai `useHashLocation` hanya pada build ini sehingga navigasi berbentuk `/#/anggota` dan tidak membutuhkan rewrite/fallback server.
- `client/index.html` memuat konfigurasi publik dengan `%BASE_URL%`; aset hasil build mengarah ke subfolder repo. Output workflow adalah `dist/public`.
- `.github/workflows/deploy-pages.yml` membangun static frontend saat push `main` dan saat `workflow_dispatch`, kemudian deploy melalui GitHub Pages Actions. Workflow tidak memakai secrets Firebase, tidak menjalankan server Express, dan tidak deploy Firebase Rules.
- Pemilik harus memilih Settings → Pages → Source: GitHub Actions. Source archive disiapkan untuk disalin ke clone pengguna; asisten tidak mengubah remote, commit, push, atau memublikasikan langsung.

## Keamanan dan privasi
- `firestore.rules` menolak akses secara default; hanya `fbcRecords/{recordId}` yang dapat dibaca/ditulis jika `request.auth != null && request.auth.token.admin == true`.
- `database.rules.json` memakai custom claim admin untuk akses RTDB; karena aplikasi tidak menggunakan RTDB, tidak ada aturan publik atau hak akses untuk akun login biasa.
- Tidak ada data operasional yang bersifat publik pada koleksi gabungan; anggota terautentikasi non-admin tidak otomatis dapat membaca data keuangan atau pribadi.
- UI menyembunyikan aksi bagi non-admin untuk kenyamanan saja. Otorisasi dijalankan ulang oleh Firebase Security Rules, bukan klaim client.
- Firebase config pada client merupakan identifier publik; jangan memasukkan service-account/Admin SDK credential ke frontend.
- Schema Zod, batas panjang/string/angka, dan ekspor CSV yang menetralkan formula spreadsheet.
- Hindari mengumpulkan data pribadi sensitif siswa; simpan hanya informasi operasional yang dibutuhkan.
- Tidak ada migrasi otomatis atau penghapusan tabel MySQL. Backfill historis harus menjadi operasi terpisah, disetujui pemilik, dan memakai kredensial yang dikelola di luar repo.
- Workflow publikasi hanya berjalan setelah pemilik melakukan push atau memulai `workflow_dispatch`; tidak ada koneksi repo, commit, push, atau deploy langsung oleh asisten.

## Setup Firebase
- Aktifkan Email/Password di Firebase Console → Authentication → Sign-in method.
- Buat akun admin awal di Authentication → Users; ambil UID dari Console.
- Set `admin: true` pada custom claims melalui skrip Admin SDK menggunakan ADC/service-account credential yang aman. Akun harus refresh token setelah klaim dipasang.
- Aktifkan Cloud Firestore, lalu deploy `firestore.rules`; Realtime Database tidak wajib dibuat/dipakai. Jika kelak digunakan, deploy `database.rules.json` terlebih dahulu.
- Rules perlu dipublikasikan ke proyek secara eksplisit oleh pemilik; build portal tidak men-deploy rules.

## Verifikasi
- Jalankan `pnpm check`, tes unit/domain, dan build produksi.
- Uji aturan Firebase hanya melalui emulator atau static review; jangan menulis/menghapus data pada Firebase produksi untuk tes.
- Schema/migration MySQL lama tidak disentuh oleh verifikasi Firebase.
- Setelah perubahan, verifikasi Preview/health dan `manus-routes.json`; laporkan bila klaim admin/akun belum dapat diuji tanpa provisioning pemilik.

## Aset visual
Logo resmi FBC dari pengguna tersimpan lokal sebagai `client/public/fourteen-badminton-club.jpg`; gambar stok tidak digunakan.
