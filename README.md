# Tilik

**Portal helpdesk internal untuk pengelolaan tiket dan pemantauan SLA.**

Tilik memberi karyawan satu tempat untuk mengajukan bantuan IT, melaporkan masalah fasilitas, atau mengurus kebutuhan administrasi. Tim layanan mendapat antrean kerja yang menunjukkan siapa yang menangani setiap tiket, tindakan yang masih ditunggu, dan kapan target layanan akan terlewati.

## Kemampuan produk

| Fitur | Cara kerjanya |
| --- | --- |
| Antrean layanan | Pencarian, filter, dan paginasi dari server memudahkan pengguna menemukan tiket yang boleh mereka akses. |
| Penugasan | Supervisor menugaskan atau mengalihkan tiket ke petugas aktif di timnya. Jika petugas pindah tim atau dinonaktifkan, tiket terbukanya kembali ke antrean tim. |
| SLA | Target respons pertama dan penyelesaian dihitung terpisah berdasarkan jam kerja dan hari libur. Waktu dijeda saat tim menunggu informasi, lalu berjalan kembali ketika pemohon membalas. |
| Konfirmasi solusi | Pemohon bisa menutup tiket setelah masalah selesai atau mengembalikannya ke tim jika masih perlu ditangani. |
| Pengaturan | Admin mengelola akun, tim, katalog layanan, dan target SLA. Riwayat mencatat pelaku, waktu, serta nilai sebelum dan sesudah perubahan. |

## Peran pengguna

- **Karyawan** mengajukan permintaan dan mengikuti perkembangan tiketnya.
- **Petugas** menangani tiket, berkomunikasi dengan pemohon, dan mengajukan solusi.
- **Supervisor** mengoordinasikan penugasan dan memantau tenggat di timnya.
- **Admin** mengatur akun, layanan, dan kebijakan SLA.

## Arsitektur

**Next.js, React, dan TypeScript** menyediakan antarmuka. **Laravel** mengelola API, aturan penugasan, dan perhitungan SLA. **Laravel Sanctum** menangani autentikasi sesi. **MySQL** menyimpan tiket, komentar, dan riwayat perubahan.

## Instalasi lokal

Siapkan Node.js 20.9+, PHP 8.2+ dengan `pdo_mysql`, Composer, dan MySQL. Dari folder proyek, jalankan:

```powershell
npm ci
Copy-Item backend/.env.example backend/.env
```

Buat database MySQL dan isi pengaturan `DB_*` di `backend/.env`. Jika memakai Docker Compose, setel `HELPDESK_MYSQL_PASSWORD` di terminal, jalankan `docker compose up -d mysql`, lalu gunakan database dan pengguna `helpdesk` pada port `3307` dengan kata sandi yang sama.

Untuk instalasi baru, jalankan:

```powershell
cd backend
composer install
php artisan key:generate
php artisan migrate
```

Jalankan Laravel dengan `php artisan serve --host=127.0.0.1 --port=8000` dari folder `backend`. Di Windows, alternatifnya adalah `.\start-backend.ps1` dari folder proyek. Skrip menerima `-PhpPath` jika PHP belum ada di PATH.

Dari folder proyek, buka terminal kedua dan jalankan `npm run dev -- --hostname 127.0.0.1`. Buka [portal lokal](http://127.0.0.1:3000). Next.js meneruskan permintaan API ke Laravel melalui proxy lokal. Gunakan `127.0.0.1` secara konsisten agar konfigurasi sesi cocok.

Untuk mengisi database dengan data fiktif, setel `APP_ENV=local` dan `HELPDESK_DEMO_PASSWORD` di `backend/.env`, lalu jalankan `php artisan db:seed --class=PortfolioSeeder` dari folder `backend`.
