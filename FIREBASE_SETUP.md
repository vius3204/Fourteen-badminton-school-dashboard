# Setup Firebase — Fourteen Badminton Club

Portal memakai Firebase Authentication email/password untuk akun pengelola dan Cloud Firestore sebagai sumber data. Pengunjung dapat membaca data portal tanpa login; perubahan memerlukan role. Jangan pernah menyimpan kredensial Admin SDK/service-account di repo, browser, atau chat.

## 1. Pastikan layanan dan domain siap

Di Firebase Console proyek `fourteen-badminton-club`, aktifkan Authentication → Sign-in method → Email/Password. Buat akun admin/pembina melalui Authentication → Users. Pastikan `vius3204.github.io` terdaftar di Authentication → Settings → Authorized domains. Buat Cloud Firestore bila belum tersedia. Tidak ada pendaftaran publik.

## 2. Berikan role admin atau pembina

Gunakan UID atau email akun dan jalankan helper pada lingkungan tepercaya yang memiliki Firebase Admin SDK dengan Application Default Credentials (ADC):

```bash
pnpm firebase:claim <UID-ATAU-EMAIL> admin grant
pnpm firebase:claim <UID-ATAU-EMAIL> pembina grant

# Cabut role
pnpm firebase:claim <UID-ATAU-EMAIL> admin revoke
pnpm firebase:claim <UID-ATAU-EMAIL> pembina revoke
```

Alternatifnya, atur `GOOGLE_APPLICATION_CREDENTIALS` ke service-account JSON yang disimpan di luar repository. Skrip mempertahankan custom claims lain yang sudah ada. Admin dapat mengelola semua rekaman portal; pembina hanya dapat membuat/mengubah `assessment` dan tidak dapat menghapus. Jika satu akun memiliki kedua claim, admin memiliki akses penuh. Setelah perubahan klaim, pengguna harus keluar/masuk kembali atau menekan “Perbarui status akses”. Jangan mengirim password atau service-account ke pihak lain.

## 3. Tinjau dan publikasikan Security Rules

Rules ada di `firestore.rules` dan `database.rules.json`. Kebijakan Firestore: read publik, tidak ada write publik; admin mengelola semua `fbcRecords`; pembina hanya create/update `assessment`; delete hanya admin. Rules RTDB tetap admin-only karena RTDB tidak digunakan aplikasi.

Read publik mencakup seluruh dokumen Firestore, bukan hanya `fbcRecords`. Sebelum publikasi, pastikan koleksi lama `settings` dan koleksi lain tidak mengandung password, token, kredensial, atau data yang seharusnya privat. Jangan menganggap API key Web sebagai rahasia.

```bash
pnpm exec firebase login
pnpm exec firebase use --add
pnpm exec firebase deploy --only firestore:rules,database
```

Pastikan project yang dipilih adalah `fourteen-badminton-club`. Build/Preview/GitHub Pages tidak menerbitkan Rules secara otomatis. Jangan menerbitkan Rules baru sebelum meninjau inventaris data dan menyetujuinya.

## 4. Migrasi Firestore lama secara non-destruktif

Koleksi lama yang telah diketahui adalah `anggota`, `kas`, `presensi`, dan `settings`. Cakupan migrasi adalah Firestore saja—tidak ada MySQL. Dokumen sumber harus tetap utuh.

Sebelum menyalin data, inventaris jumlah dokumen dan nama field tanpa menampilkan nilai sensitif. Setelah mapping ditinjau, gunakan ID target stabil berdasarkan koleksi dan ID sumber agar proses dapat diulang tanpa duplikasi. Mapping konseptual: `anggota` → `member`, `kas` → `transaction`, `presensi` → `session`; `settings` perlu review khusus dan hanya data non-rahasia yang boleh disalin ke portal publik. Jalankan dry-run terlebih dahulu, verifikasi count, lalu lakukan backfill dengan Admin SDK. Jangan menghapus atau mengubah koleksi sumber.

## 5. Tes Rules lokal tanpa produksi

Perintah `pnpm test:rules` memakai Firebase CLI 15.16.0 yang telah diuji dengan Java 21, tanpa memerlukan JDK 25. Tes hanya menjalankan emulator demo dan tidak menulis ke project produksi:

```bash
pnpm test:rules
```

Suite biasa `pnpm test` melewati tes emulator jika emulator tidak berjalan. Jangan menguji mutasi menggunakan data produksi.
