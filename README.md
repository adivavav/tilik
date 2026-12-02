# Tilik

Tilik adalah portal helpdesk internal untuk mengelola permintaan karyawan dan memantau target layanan (SLA). Demo mencakup IT Support, Fasilitas, dan Administrasi.

## Alur kerja

| Peran | Tanggung jawab |
| --- | --- |
| Karyawan | Mengajukan tiket, membalas pertanyaan, dan mengonfirmasi solusi atau membuka kembali tiket. |
| Petugas | Menangani tiket di timnya, mengirim balasan, dan mengajukan solusi. |
| Supervisor | Menugaskan atau mengalihkan tiket kepada petugas aktif di timnya. |
| Admin | Mengelola akun, tim, target SLA, dan riwayat perubahan. |

SLA respons pertama dan penyelesaian dihitung terpisah dalam jam kerja. Saat tiket menunggu informasi dari pemohon, SLA dijeda dan dilanjutkan ketika pemohon membalas. Antrean mendukung pencarian, filter, dan paginasi dari server.

## Teknologi

- Next.js, React, dan TypeScript untuk antarmuka.
- Laravel dan Sanctum untuk API serta autentikasi sesi.
- MySQL untuk data aplikasi. SQLite dalam memori untuk tes backend.

## Menjalankan secara lokal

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

## Demo portofolio

Setel `APP_ENV=local` dan isi `HELPDESK_DEMO_PASSWORD` dengan kata sandi khusus demo sepanjang 12–72 byte. Dari folder `backend`, jalankan `php artisan db:seed --class=PortfolioSeeder`.

1. Masuk sebagai `rani@helpdesk.test` dan buat tiket IT Support.
2. Masuk sebagai `supervisor.it@helpdesk.test` dan tugaskan tiket kepada Dimas.
3. Masuk sebagai `dimas@helpdesk.test`, kirim balasan publik, lalu minta informasi tambahan. Balas sebagai Rani untuk melihat SLA berjalan kembali.
4. Ajukan solusi sebagai Dimas, lalu konfirmasi atau buka kembali tiket sebagai Rani.
5. Masuk sebagai `admin@helpdesk.test` untuk melihat Pengaturan dan riwayat perubahan.

Semua akun demo memakai kata sandi yang ditetapkan di lingkungan lokal.

## Pemeriksaan pengembangan

| Pemeriksaan | Perintah |
| --- | --- |
| Lint frontend | `npm run lint` |
| Build frontend | `npm run build` |
| Tes backend | `php artisan test` dari folder `backend` dengan ekstensi `pdo_sqlite` |

Publikasi repositori di GitHub menyimpan kode sumber. Menjalankan portal di internet juga memerlukan hosting untuk Next.js, Laravel, dan MySQL.
