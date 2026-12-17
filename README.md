# Data Kita Admin

Panel admin untuk mencari, menambahkan, mengubah, dan menghapus data nama, email, serta catatan. Data disimpan di Cloud Firestore melalui API server. Login menggunakan Firebase Authentication dengan cookie sesi HTTP-only.

## Menyiapkan Firebase

1. Buat project di Firebase Console.
2. Pada Authentication, aktifkan provider **Email/Password** dan buat akun admin dengan email serta password yang kuat.
3. Buat database Cloud Firestore dan terapkan aturan dari `firestore.rules`.
4. Di pengaturan project, daftarkan aplikasi web dan salin konfigurasi Firebase ke `.env.local` berdasarkan `.env.example`.
5. Buat service account untuk Firebase Admin SDK. Simpan `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, dan `FIREBASE_PRIVATE_KEY` di `.env.local`; jangan commit atau bagikan private key.
6. Isi `FIREBASE_ADMIN_EMAIL` dengan email akun admin yang dibuat, lalu jalankan `npm run firebase:grant-admin` untuk memberikan custom claim `admin`.
7. Setelah claim diberikan, login ulang agar token Firebase memuat hak admin.

Firebase Admin SDK mengakses Firestore dari server dan melewati Firestore Security Rules. Aplikasi tidak membaca/menulis Firestore langsung dari browser; aturan di `firestore.rules` menolak akses klien langsung.

## Menjalankan lokal

1. Pasang dependensi dengan `npm install`.
2. Salin `.env.example` menjadi `.env.local` dan isi konfigurasi Firebase. Jangan commit `.env.local`.
3. Jalankan `npm run dev`, kemudian buka `http://localhost:3000`.

Variabel `NEXT_PUBLIC_FIREBASE_*` adalah konfigurasi aplikasi web Firebase dan memang digunakan di browser. `FIREBASE_PRIVATE_KEY` adalah rahasia server dan tidak boleh diberi prefix `NEXT_PUBLIC_`.

## Memindahkan data MariaDB lama

Jika sudah memiliki data di MariaDB, isi variabel `MARIADB_*` sementara di `.env.local` dan pastikan akun Firebase Admin dapat menulis ke Firestore. Jalankan `npm run db:migrate-to-firebase` dari komputer yang dapat mengakses MariaDB lama. Skrip mempertahankan ID dan waktu pembuatan data, melewati ID yang sudah ada di Firestore, dan aman dijalankan ulang. Pastikan koneksi serta backup database lama tersedia sebelum migrasi.

Akun admin dari tabel MariaDB tidak dipindahkan. Buat akun baru di Firebase Authentication, lalu jalankan `npm run firebase:grant-admin`.

## Deployment Vercel

Tambahkan variabel berikut di **Vercel → Project → Settings → Environment Variables** untuk environment yang digunakan:

- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
- `NEXT_PUBLIC_FIREBASE_APP_ID`
- `FIREBASE_PROJECT_ID`
- `FIREBASE_CLIENT_EMAIL`
- `FIREBASE_PRIVATE_KEY`

Gunakan runtime Node.js 22 atau lebih baru. Pastikan domain Vercel ditambahkan ke daftar **Authorized domains** Firebase Authentication, lalu deploy ulang setelah mengubah environment variables. Jangan menaruh service-account private key di variabel `NEXT_PUBLIC_*`.

## Alur keamanan

- Firebase Authentication mengautentikasi email dan password.
- Server memverifikasi Firebase ID token, memastikan custom claim `admin`, lalu membuat cookie sesi HTTP-only selama 8 jam.
- API memvalidasi cookie sesi dan hak admin sebelum membaca atau mengubah Firestore.
- Proxy hanya melakukan pemeriksaan cookie optimistis untuk redirect; otorisasi sebenarnya dilakukan di API.
- Logout menghapus cookie sesi. Session cookie yang kedaluwarsa atau dicabut memerlukan login ulang.

## Pemeriksaan

- `npm run lint`
- `npm run build`
