# Persyaratan Produk — Fourteen Badminton Club Portal

## Tujuan
Membangun portal operasional Fourteen Badminton Club yang konsisten, responsif, aman, dan selaras dengan identitas visual logo. Fokus pada alur klub yang benar-benar berguna; permintaan “1.000 fitur” ditafsirkan sebagai keinginan akan portal kaya fungsi, bukan penambahan kontrol duplikat yang tidak relevan.

## Pengguna dan izin
- **Pengguna belum login:** dapat membuka antarmuka portal, tetapi tidak dapat membaca atau mengubah data operasional klub.
- **Akun login tanpa klaim admin:** identitas akun dapat ditampilkan, tetapi tidak mendapat akses ke koleksi data operasional.
- **Admin klub:** dapat membaca, membuat, mengubah, dan menghapus seluruh rekaman operasional melalui Firebase Auth email/password dan custom claim `admin: true`.
- Peran untuk mengelola koleksi gabungan memakai satu otoritas admin; role yang dikirim atau disimpan di browser tidak memberikan hak akses. Firebase Security Rules menjadi otoritas sebenarnya.
- Pemberian klaim admin dilakukan di luar browser melalui Admin SDK dan kredensial server-side/ADC yang dikelola pemilik. Tidak ada pendaftaran terbuka yang dapat memberi akses admin.
- Data kas, identitas anggota, presensi, evaluasi, jadwal internal, serta catatan terkait bersifat privat. Tidak ada koleksi publik yang disinkronkan dari koleksi operasional ini.

## Ruang lingkup fungsi
1. **Dashboard:** KPI kas/anggota, arus kas, sesi berikutnya, aktivitas terakhir, dan akses cepat; data hanya dimuat untuk admin.
2. **Buku kas:** transaksi pemasukan/pengeluaran, validasi, edit/hapus dengan konfirmasi, pencarian/filter, dan ekspor CSV.
3. **Anggota:** tambah/ubah/hapus anggota, pencarian/filter, impor CSV tervalidasi, dan ekspor CSV.
4. **Presensi:** sesi latihan, status hadir/izin/sakit/alpa, aksi semua hadir, materi/catatan, ringkasan, filter tanggal, dan ekspor CSV.
5. **Penilaian:** nilai dan catatan perkembangan per anggota/periode serta ekspor CSV; akses hanya untuk admin sesuai model klaim tunggal saat ini.
6. **Program/jadwal:** tambah/ubah/hapus latihan dan status rencana/selesai/batal.
7. **Asisten FBC lokal:** klasifikasi pertanyaan dan agregasi lokal; tidak mengirim prompt, data siswa, atau data keuangan ke layanan AI eksternal.
8. **Pengaturan:** preferensi tema, status akun Firebase, masuk/keluar email/password, status klaim admin, dan panduan privasi/provisioning.

## Pengalaman dan kualitas
- Antarmuka berbahasa Indonesia dengan logo pengguna dan palet navy, biru, kuning, putih/abu-abu.
- Sidebar desktop, navigasi ringkas mobile, dan URL stabil untuk tiap halaman utama.
- Tombol, formulir, dialog, toast, tabel, loading/error/empty state, serta konfirmasi tindakan destruktif konsisten dan aksesibel.
- Semua payload rekaman divalidasi terhadap schema domain sebelum disimpan; ekspor CSV menetralkan formula spreadsheet.
- Format mata uang IDR dan tanggal Indonesia.
- Firebase config web bersifat konfigurasi publik; keamanan data wajib ditegakkan oleh rules, bukan dengan menyembunyikan API key.
- Dilarang meletakkan kredensial Admin SDK/service-account di bundle, repository, atau chat. Tidak ada bypass autentikasi khusus Preview.
- Tidak ada auto-sign-up terbuka. Akun pengguna dibuat/diundang oleh pemilik melalui Firebase Console; role admin diberikan terpisah dengan custom claim.
- Situs publik memakai GitHub Pages project site pada repo `vius3204/Fourteen-badminton-school-dashboard`; asset build memakai base path repo dan routing hash agar halaman tetap dapat dibuka tanpa server fallback.
- Workflow GitHub Actions hanya membangun frontend statis dan memublikasikan hasil Pages setelah pemilik mengatur Pages ke GitHub Actions dan melakukan push ke `main` (atau menjalankan workflow manual).
- Asisten tidak menghubungkan repo, melakukan commit/push, atau memicu publikasi langsung; pengguna sendiri menyalin source package ke clone lokal dan mengirim perubahan.

## Persistensi dan migrasi
- Firebase Authentication email/password menjadi penyedia login aplikasi.
- Cloud Firestore menjadi sumber data aktif untuk rekaman FBC. Koleksi gabungan `fbcRecords` hanya dapat dibaca/ditulis oleh akun dengan `request.auth.token.admin == true`.
- Realtime Database tidak dipakai sebagai penyimpanan paralel; `database.rules.json` membatasi akses ke admin saja sebagai default aman.
- Jangan melakukan dual-write ke MySQL dan Firebase.
- Tabel/skema MySQL lama tetap utuh. Tidak ada penghapusan atau migrasi produksi otomatis. Pemindahan historis MySQL ke Firestore memerlukan konfigurasi kredensial aman dan langkah backfill terpisah yang ditinjau pemilik.
- Login admin belum dianggap siap sampai provider email/password diaktifkan, akun dibuat, dan custom claim admin ditetapkan.
- Firebase Auth harus mengizinkan domain `vius3204.github.io`; workflow Pages tidak mengubah atau menerbitkan Firebase Security Rules.

## Verifikasi
- Jalankan `pnpm check`, `pnpm test`, dan `pnpm build`.
- Validasi Firestore Rules dan Realtime Database Rules secara lokal/emulator jika toolchain tersedia; jangan menguji dengan mutasi ke proyek Firebase produksi.
- Verifikasi Preview/health dan manifest rute. Laporkan dengan jelas bagian Firebase Auth/Firestore yang belum dapat diuji tanpa provisioning pemilik.
