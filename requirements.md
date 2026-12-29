# Persyaratan Produk — Fourteen Badminton Club Portal

## Tujuan

Membangun portal operasional Fourteen Badminton Club yang konsisten, responsif, aman, dan selaras dengan identitas visual klub. Prioritasnya adalah alur klub yang berguna dan mudah dipahami, bukan menambah fitur duplikat hanya demi jumlah.

## Pengguna dan izin

- **Publik (tanpa login):** dapat membaca data portal dan dokumen Firestore yang dicakup oleh Rules publik; tidak dapat membuat, mengubah, atau menghapus data.
- **Pengurus/admin:** akun Firebase dengan custom claim `admin: true`; dapat membuat, membaca, mengubah, dan menghapus semua rekaman portal.
- **Pembina:** akun Firebase dengan custom claim `pembina: true`; dapat membaca semua data dan membuat/mengubah rekaman `assessment`. Penghapusan dan perubahan jenis rekaman lain hanya untuk admin.
- Admin selalu memiliki prioritas jika satu akun memiliki kedua klaim. Hak akses ditegakkan oleh Firestore Security Rules; role client hanya mengatur tampilan tombol.
- Tidak ada pendaftaran terbuka. Akun dibuat oleh pemilik; klaim diberikan/dicabut melalui Admin SDK pada lingkungan tepercaya. Jangan meminta atau menyimpan kata sandi pengguna.
- Karena data dapat dibaca publik, jangan menyimpan rahasia, kredensial, atau dokumen internal yang tidak pantas dipublikasikan dalam Firestore. Review koleksi `settings` sebelum menerapkan Rules publik.

## Ruang lingkup fungsi

1. **Dashboard:** KPI kas/anggota, arus kas, sesi berikutnya, aktivitas terakhir, dan akses cepat; data dibaca untuk semua pengunjung.
2. **Buku kas:** transaksi pemasukan/pengeluaran, validasi, edit/hapus admin, pencarian/filter, dan ekspor CSV.
3. **Anggota:** roster, tambah/ubah/hapus dan impor CSV oleh admin; pencarian/filter dan ekspor CSV untuk pembaca.
4. **Presensi:** untuk sesi baru, semua anggota aktif dimulai sebagai tidak hadir (`alpa`); saat mengedit, status yang sudah tersimpan dipertahankan. Sediakan pencarian berdasarkan nama/kelas, filter status, ringkasan hitungan langsung, perubahan status per anggota, serta aksi massal yang hanya menerapkan status ke hasil pencarian/filter yang terlihat. Tampilkan jumlah hasil dan keadaan tanpa hasil yang jelas. Data hanya disimpan saat admin menekan simpan; sesi lama tidak diubah otomatis.
5. **Penilaian:** nilai dan catatan perkembangan per anggota/periode; pembina dan admin dapat membuat/mengubah, hanya admin dapat menghapus; ekspor CSV tersedia bagi pembaca.
6. **Program/jadwal:** tambah/ubah/hapus oleh admin, baca oleh semua.
7. **Asisten FBC lokal:** klasifikasi pertanyaan dan agregasi lokal; tidak mengirim prompt, data siswa, atau data keuangan ke layanan AI eksternal.
8. **Pengaturan:** tema, status Firebase Auth/role, masuk/keluar, refresh klaim, dan panduan provisioning.

## Pengalaman dan kualitas

- Antarmuka Bahasa Indonesia dengan logo klub serta palet navy, biru, kuning, putih/abu-abu.
- Sidebar desktop, navigasi mobile, dan URL stabil untuk halaman utama.
- Tombol, formulir, dialog, toast, tabel, loading/error/empty state, konfirmasi tindakan destruktif, dan aksesibilitas konsisten.
- Payload rekaman divalidasi terhadap schema domain sebelum disimpan; ekspor CSV menetralkan formula spreadsheet.
- Format mata uang IDR dan tanggal Indonesia.
- Firebase Web config adalah konfigurasi publik; otorisasi wajib ditegakkan oleh Rules, bukan dengan menyembunyikan API key.
- Dilarang menaruh kredensial Admin SDK/service-account di bundle, repository, atau chat. Tidak ada bypass autentikasi untuk Preview.
- Situs memakai GitHub Pages project site pada repo `vius3204/Fourteen-badminton-school-dashboard`; build menggunakan base path repo dan routing hash.
- Workflow GitHub Actions membangun frontend statis dan menerbitkan Pages. Pengguna telah mengizinkan push ke repo dan branch `main` untuk menggantikan situs lama. GitHub Pages Source masih perlu disetel ke GitHub Actions agar build baru tampil.

## Persistensi dan migrasi

- Firebase Authentication email/password digunakan untuk akun admin/pembina; publik tidak perlu login untuk membaca.
- Cloud Firestore adalah satu-satunya sumber data aktif portal. Format baru berada di `fbcRecords/{id}` dengan `kind`, `data`, `createdAt`, dan `updatedAt`.
- Migrasi mencakup Firestore lama saja: `anggota`, `kas`, `presensi`, dan `settings`. Migrasi harus idempoten, memakai ID sumber yang stabil, diverifikasi melalui dry-run, dan tidak menghapus atau mengubah dokumen sumber.
- Mapping dilakukan setelah inventaris nama field dan tipe data. `anggota`, `kas`, dan `presensi` dipetakan ke jenis rekaman baru yang sesuai; `settings` ditinjau satu per satu dan hanya data non-rahasia yang boleh menjadi publik. Jangan salin kredensial atau rahasia.
- Realtime Database tidak dipakai oleh aplikasi; `database.rules.json` tetap admin-only sebagai default aman.
- MySQL tidak termasuk cakupan; jangan meminta, membaca, atau memigrasikan data MySQL.
- Firebase Auth harus mengizinkan domain `vius3204.github.io`; workflow Pages tidak menerbitkan Firebase Security Rules.

## Verifikasi

- Jalankan `pnpm check`, `pnpm test`, `pnpm build`, serta tes Firebase Rules melalui emulator bila tersedia.
- Jangan menguji mutasi pada proyek Firebase produksi. Untuk migrasi produksi, lakukan dry-run terlebih dahulu dan minta persetujuan setelah ringkasan field/count tersedia.
- Verifikasi Preview/manifest rute. Laporkan jelas bila Auth, Rules produksi, provisioning role, migrasi, atau penerbitan Pages masih menunggu langkah pengguna.
