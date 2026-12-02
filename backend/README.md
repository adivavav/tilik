# Helpdesk Laravel API

API Laravel 12 untuk portal Next.js. Sanctum menggunakan sesi cookie untuk SPA internal. Semua endpoint tiket memerlukan autentikasi, dan akses tiket diperiksa di policy Laravel.

Lihat [README proyek](../README.md) untuk setup lokal, pembuatan akun, dan integrasi frontend.

Endpoint utama:

- `POST /api/login`, `POST /api/logout`, `GET /api/user`
- `GET /api/service-categories`
- `GET|POST /api/tickets`, `GET /api/tickets/{ticket}`
- `PATCH /api/tickets/{ticket}/status`, `PATCH /api/tickets/{ticket}/assignee`
- `POST /api/tickets/{ticket}/comments`

Daftar tiket karyawan otomatis dibatasi ke tiket miliknya. Komentar internal hanya dapat dibaca atau dibuat oleh staf. Target SLA memakai kalender kerja backend dan disimpan dalam UTC.
