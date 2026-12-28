# Fourteen Badminton Club Portal

Portal operasional FBC dengan React, TypeScript, Vite, Firebase Authentication, dan Cloud Firestore. Situs dipublikasikan sebagai GitHub Pages project site; halaman portal dapat dilihat publik, tetapi data klub tetap privat dan hanya admin dengan custom claim `admin: true` yang dapat membaca atau mengubahnya.

## Menjalankan lokal

Persyaratan: Node.js 22 dan pnpm 10.18.0. Dari folder proyek, jalankan `pnpm install --frozen-lockfile`, lalu `pnpm dev:static` untuk membuka frontend di port 3000. Untuk memeriksa hasil produksi lokal, jalankan `pnpm build:static`; output-nya ada di `dist/public`.

## GitHub Pages

Workflow `.github/workflows/deploy-pages.yml` membangun frontend statis dan men-deploy hasilnya saat pemilik push ke `main` atau menjalankan workflow manual. Sebelum pertama kali, pilih **Repository → Settings → Pages → Build and deployment → Source → GitHub Actions**. Baca [`GITHUB_PAGES_SETUP.md`](GITHUB_PAGES_SETUP.md) untuk langkah Windows/GitHub Desktop.

Workflow ini hanya membangun frontend; ia tidak memakai credential Firebase, tidak menerbitkan Firestore/Realtime Database Rules, dan tidak mengakses data operasional. Tidak ada proses commit atau push oleh asisten.

## Firebase dan data

Ikuti [`FIREBASE_SETUP.md`](FIREBASE_SETUP.md) untuk mengaktifkan Email/Password, mengatur authorized domain, membuat akun admin, menetapkan custom claim, dan memublikasikan Rules secara terpisah. Firebase Web config di client adalah konfigurasi publik; jangan masukkan service-account JSON, private key, password, atau data anggota ke GitHub. Koleksi `fbcRecords` dilindungi oleh Rules admin-only.

Tabel dan rekaman MySQL lama tetap dipertahankan dan tidak disalin otomatis. Tidak ada backfill atau penghapusan data lama.

## Pemeriksaan

- `pnpm check` — pemeriksaan TypeScript.
- `pnpm test` — tes unit aplikasi.
- `pnpm build:static` — build frontend yang digunakan GitHub Pages.
- `pnpm test:rules` — opsional, tes Firebase Rules melalui emulator lokal; tidak menggunakan Firebase produksi. Perintah default dapat memerlukan JDK 25, tetapi JDK tidak dibutuhkan untuk build/push Pages; opsi Java 21 tercatat di `FIREBASE_SETUP.md`.
