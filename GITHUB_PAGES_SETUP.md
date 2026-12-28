# Mengganti situs GitHub Pages lama dengan Portal FBC

Paket ini menyiapkan kode dan workflow saja. Asisten tidak terhubung ke GitHub, tidak membuat commit, dan tidak melakukan push. Setelah Anda sendiri melakukan push ke `main`, GitHub Actions akan membangun portal lalu mengganti konten situs Pages dari hasil build.

## Langkah di Windows

1. Unduh ZIP source lengkap dan ekstrak isinya.
2. Buka clone lokal repo `Fourteen-badminton-school-dashboard` yang biasa Anda pakai dengan GitHub Desktop. Salin **isi** folder hasil ekstrak ke root repo tersebut; jangan hapus folder `.git`.
3. Jika masih ada `index.html` lama di root repo, hapus file lama itu supaya source repo tidak membingungkan. Workflow Pages memakai `dist/public`, bukan `index.html` root.
4. Di GitHub Desktop, tinjau daftar perubahan. Pastikan tidak ada `.env`, file log, password, service-account JSON, atau data anggota. Isi commit message yang Anda inginkan, lalu commit dan push ke branch `main` sendiri.
5. Sebelum push pertama, di GitHub buka **Settings → Pages → Build and deployment → Source → GitHub Actions**. Push ke `main` akan menjalankan workflow; statusnya dapat dilihat di tab **Actions**. Situs baru aktif setelah workflow berhasil.

URL project site yang disiapkan: <https://vius3204.github.io/Fourteen-badminton-school-dashboard/>.

## Firebase yang harus disiapkan terpisah

- Tambahkan `vius3204.github.io` ke **Firebase Console → Authentication → Settings → Authorized domains**.
- Aktifkan Email/Password, buat akun admin, beri custom claim `admin: true` melalui prosedur Admin SDK tepercaya, lalu pastikan `firestore.rules` sudah diterbitkan ke proyek Firebase yang benar.
- Deployment GitHub Pages tidak menjalankan `firebase deploy` dan tidak mengubah Firestore/Realtime Database Rules. Panduan rinci ada di `FIREBASE_SETUP.md`.
- Jangan pernah menyalin password atau service-account/private key ke repo. Firebase Web config yang ada pada frontend adalah konfigurasi publik; Firestore Rules tetap menjadi pengaman data.

GitHub Actions hanya meng-host bundle frontend publik dan tidak melakukan backfill ataupun penghapusan data MySQL lama.
