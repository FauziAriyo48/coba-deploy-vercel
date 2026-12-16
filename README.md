# Data Kita Admin

Panel admin untuk mencari, menambahkan, mengubah, dan menghapus data nama, email, serta catatan. Data disimpan di MariaDB melalui API aplikasi yang memerlukan sesi administrator.

## Menjalankan aplikasi

1. Pasang dependensi dengan `npm install`.
2. Jalankan `database/schema.sql` pada MariaDB.
3. Salin `.env.example` menjadi `.env.local`, lalu ganti semua nilai contoh database. Jangan commit `.env.local`.
4. Isi `BOOTSTRAP_ADMIN_USERNAME` dan `BOOTSTRAP_ADMIN_PASSWORD` untuk akun awal. Password harus minimal 12 karakter dan maksimal 72 byte UTF-8.
5. Isi `AUTH_SECRET` dengan rahasia acak minimal 32 byte. Contoh pembuatannya: `openssl rand -base64 32`.
6. Jalankan `npm run db:create-admin` untuk menyimpan akun ke tabel `users`. Setelah berhasil, hapus `BOOTSTRAP_ADMIN_USERNAME` dan `BOOTSTRAP_ADMIN_PASSWORD` dari `.env.local`.
7. Jalankan server dengan `npm run dev`, kemudian buka `http://localhost:3000`.

Untuk menambahkan data uji, jalankan `database/seed.sql` secara manual pada database `pendataan_umum`.

Jika database sudah dibuat dengan kolom `contact`, jalankan `database/migrate-contact-to-email.sql` satu kali untuk mengganti nama kolom tanpa menghapus datanya. Periksa dan perbarui nilai lama yang bukan alamat email.

## Alur login

1. Pengunjung yang membuka panel tanpa sesi diarahkan ke `/login`.
2. Username digunakan untuk mencari akun aktif di tabel `users`; bcrypt memverifikasi password terhadap hash yang tersimpan.
3. Jika cocok, server membuat token sesi bertanda tangan yang berlaku 8 jam dan mengirimkannya melalui cookie `HttpOnly`, `SameSite=Strict`, serta `Secure` saat production.
4. Proxy melindungi halaman panel. Setiap endpoint data memeriksa sesi dan status akun di database; request yang mengubah data juga harus berasal dari origin yang sama.
5. Tombol **Keluar** menghapus cookie sesi. Sesi yang kedaluwarsa memerlukan login ulang.

Akun awal dibuat melalui `npm run db:create-admin`; menjalankannya lagi untuk username yang sama akan mengganti password dan membatalkan sesi aktif akun itu. Tidak ada pendaftaran publik. Password bootstrap hanya dipakai saat menjalankan perintah itu dan disimpan di database sebagai hash. Sebelum hosting publik, gunakan HTTPS dan aktifkan rate limit pada platform atau reverse proxy untuk endpoint login.

## Pemeriksaan

- `npm run lint`
- `npm run build`

## Deployment Cloudflare

Proyek ini sudah dikonfigurasi untuk OpenNext Cloudflare Workers.

1. Jalankan `npm run preview` untuk membangun dan mencoba aplikasi dengan runtime Cloudflare lokal.
2. Jalankan `npm run deploy` untuk upload ke Cloudflare Workers.
3. Tambahkan variabel berikut sebagai Worker secrets pada dashboard Cloudflare atau melalui `npx wrangler secret put <NAMA>`:

   - `MARIADB_HOST`
   - `MARIADB_PORT`
   - `MARIADB_USER`
   - `MARIADB_PASSWORD`
   - `MARIADB_DATABASE`
   - `AUTH_SECRET`

Untuk `MARIADB_HOST`, gunakan konfigurasi koneksi yang dapat dijangkau Worker. MariaDB publik yang hanya dapat diakses dari localhost atau LAN tidak dapat digunakan langsung; gunakan koneksi yang aman melalui jaringan/platform penyedia database atau Cloudflare Hyperdrive lalu sesuaikan binding aplikasi.
