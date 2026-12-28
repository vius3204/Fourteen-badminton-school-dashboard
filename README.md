# Fourteen Badminton Club Portal

Portal operasional FBC dengan React, TypeScript, Vite, Firebase Authentication, dan Cloud Firestore. Pengunjung dapat membaca portal tanpa login. Firestore Rules mengizinkan read publik; pengunjung tidak dapat menulis. Admin dengan claim `admin: true` dapat mengelola semua rekaman portal, sedangkan pembina dengan claim `pembina: true` hanya dapat membuat/mengubah penilaian. Penghapusan tetap khusus admin.

## Menjalankan lokal

Persyaratan: Node.js 22 dan pnpm 10.18.0. Dari folder proyek, jalankan `pnpm install --frozen-lockfile`, lalu `pnpm dev:static` untuk membuka frontend di port 3000. Untuk memeriksa hasil produksi lokal, jalankan `pnpm build:static`; output-nya ada di `dist/public`.

## GitHub Pages

Workflow `.github/workflows/deploy-pages.yml` membangun frontend statis dan men-deploy hasilnya saat ada push ke `main` atau workflow manual dijalankan. Sebelum penerbitan pertama, pilih **Repository → Settings → Pages → Build and deployment → Source → GitHub Actions**. Baca [`GITHUB_PAGES_SETUP.md`](GITHUB_PAGES_SETUP.md) untuk langkah Windows/GitHub Desktop.

Workflow hanya membangun frontend; ia tidak memakai credential Firebase dan tidak menerbitkan Firestore/Realtime Database Rules. Rules harus ditinjau dan dipublikasikan secara terpisah.

## Firebase dan data

Ikuti [`FIREBASE_SETUP.md`](FIREBASE_SETUP.md) untuk mengatur Email/Password, authorized domain, claim admin/pembina, dan Rules. Read publik mencakup seluruh dokumen Firestore, bukan hanya `fbcRecords`; pastikan tidak ada password, token, atau rahasia pada koleksi publik. Firebase Web config adalah konfigurasi publik. Jangan masukkan service-account JSON, private key, password, atau nilai data anggota ke GitHub.

Koleksi Firestore lama yang diketahui adalah `anggota`, `kas`, `presensi`, dan `settings`. Migrasi ke format portal harus non-destruktif, idempoten, dan melalui dry-run; dokumen sumber tidak dihapus. MySQL tidak termasuk cakupan.

## Pemeriksaan

- `pnpm check` — pemeriksaan TypeScript.
- `pnpm test` — tes unit aplikasi.
- `pnpm build:static` — build frontend yang digunakan GitHub Pages.
- `pnpm test:rules` — tes Firestore/RTDB Rules melalui emulator lokal dengan Firebase CLI 15.16.0 dan Java 21; tidak menggunakan Firebase produksi.
