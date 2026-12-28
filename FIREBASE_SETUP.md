# Setup Firebase — Fourteen Badminton Club

Portal memakai Firebase Authentication email/password dan Cloud Firestore. Konfigurasi Web SDK yang diberikan sudah disediakan sebagai nilai publik di aplikasi dan di `.env.example`; API key Firebase Web bukan kredensial Admin SDK. Data operasional berada di `fbcRecords` dan hanya dapat dibaca/diubah oleh akun dengan custom claim `admin: true`. Tidak ada pendaftaran terbuka. Realtime Database tidak digunakan untuk data portal.

## 1. Aktifkan layanan

Di Firebase Console untuk proyek `fourteen-badminton-club`, aktifkan Authentication → Sign-in method → Email/Password dan buat akun admin awal di Authentication → Users. Buat Cloud Firestore Database bila belum tersedia. Pada Authentication → Settings → Authorized domains, pastikan domain `vius3204.github.io` terdaftar (domain saja, tanpa protokol atau path repo). Pengaturan domain ini tidak memberi akses ke data Firestore; akses tetap diputuskan oleh Security Rules. Jangan menyalin password akun ke source code atau chat.

## 2. Tetapkan klaim admin

Salin UID akun dari Firebase Console. Jalankan skrip berikut dari lingkungan tepercaya yang memiliki Firebase Admin SDK credentials dengan izin mengelola Firebase Authentication:

```bash
# Pilihan A: gunakan Application Default Credentials yang sudah login
 gcloud auth application-default login
pnpm firebase:claim <UID> grant

# Pilihan B: gunakan service-account JSON yang disimpan di luar repository
GOOGLE_APPLICATION_CREDENTIALS=/path/aman/service-account.json pnpm firebase:claim <UID> grant
```

Untuk mencabut klaim, jalankan `pnpm firebase:claim <UID> revoke`. Skrip mempertahankan custom claims lain yang sudah ada. Jangan letakkan service-account JSON di repository, di variabel `VITE_*`, atau di browser. Setelah klaim berubah, admin perlu keluar/masuk kembali atau menekan “Perbarui status akses” di Pengaturan agar ID token diperbarui.

## 3. Publikasikan Security Rules

Rules lokal ada di `firestore.rules` dan `database.rules.json`. Firestore menolak akses seluruh koleksi selain admin-only `fbcRecords`; RTDB juga dibatasi admin-only dan saat ini tidak dipakai aplikasi. Tinjau Rules, pilih proyek yang benar, kemudian deploy secara eksplisit dari komputer pemilik proyek:

```bash
pnpm exec firebase login
pnpm exec firebase use --add
pnpm exec firebase deploy --only firestore:rules,database
```

Jangan deploy ke proyek lain. Menjalankan build/Preview tidak menerbitkan rules secara otomatis. Tanpa Rules yang sesuai di Firebase Console, keamanan data belum dianggap aktif.

## 4. Data historis dan status migrasi

Portal aktif membaca dan menulis Firestore saja—tidak ada dual-write ke MySQL. Tabel dan data MySQL lama tidak dihapus, tetapi tidak otomatis disalin ke Firestore. Sampai backfill historis dilakukan, catatan lama yang hanya ada di MySQL tidak akan muncul pada portal baru. Backfill harus menjadi operasi terpisah yang ditinjau pemilik, memakai kredensial database/Admin SDK yang aman dan prosedur idempoten; jangan menghapus tabel MySQL sebagai bagian dari migrasi ini.

## 5. Uji aturan tanpa produksi

Suite emulator lokal tidak menulis ke proyek Firebase produksi. Perintah `pnpm test:rules` saat ini memakai Firebase CLI 16 dari dependency proyek dan dapat memerlukan JDK 25; tes emulator ini opsional dan tidak diperlukan untuk build atau push GitHub Pages.

```bash
pnpm test:rules
```

Rules proyek ini sebelumnya sudah lulus 3/3 dengan Firebase CLI 15.16.0 dan Java 21. Jika ingin mengulang tes di mesin yang sudah memiliki Java 21 tanpa memakai CLI 16, jalankan dari root repo:

```bash
pnpm dlx firebase-tools@15.16.0 emulators:exec --project demo-fourteen-badminton-club --only firestore,database "pnpm vitest run tests/firebase-rules.emulator.test.ts"
```

Tes biasa `pnpm test` melewati suite emulator bila emulator tidak berjalan. Login aktual belum dapat dinyatakan teruji sampai Email/Password diaktifkan dan akun admin beserta klaimnya diprovisikan.
