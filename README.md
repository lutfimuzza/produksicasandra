# Produksi Casandra — Manajemen Produksi Baju & Multi-Plant Konveksi

Aplikasi web fullstack **Manajemen Produksi Baju & Multi-Plant Konveksi** dengan arsitektur monorepo (`/backend` Express.js + Prisma + MySQL 8, `/frontend` Next.js App Router + Tailwind CSS v4 + Auth.js v5).

## Struktur Monorepo

```text
produksicasandra/
├── backend/                  # Express.js + TypeScript + Prisma + MySQL 8
│   ├── prisma/
│   │   ├── schema.prisma     # Skema lengkap Multi-Plant, RBAC, Menu, Master, Resep, Produksi, Stok, Keuangan, AuditLog
│   │   └── seed.ts           # Seed data awal realistis
│   └── src/
│       ├── lib/              # Prisma, Zod validator, Unit conversion graph, CRUD helper
│       ├── middleware/       # JWT Auth, RBAC/Plant access, Multer+Sharp WebP upload, AuditLog interceptor
│       ├── routes/           # auth, masters, inventory, recipes, production, stock, finance, admin
│       └── server.ts
├── frontend/                 # Next.js App Router + TypeScript + Tailwind v4 + Auth.js v5 + PWA
│   ├── public/               # sw.js & icon.svg
│   └── src/
│       ├── app/              # Login, Dashboard, Data Master, Resep, Produksi, Stok, Keuangan, Manajemen Aplikasi
│       ├── components/       # AppShell (Sidebar dinamis, Plant Switcher, Dark/Light mode), UI primitives
│       ├── lib/              # apiFetch, formatters
│       └── auth.ts           # Auth.js v5 CredentialsProvider
└── package.json
```

## Prasyarat

- Node.js 20+ & npm 10+
- MySQL 8.0+

## Panduan Setup & Menjalankan Aplikasi

### 1. Konfigurasi Environment

Salin file contoh environment di `backend` dan `frontend`:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

Sesuaikan `DATABASE_URL` dan `JWT_SECRET` di `backend/.env`, serta `AUTH_SECRET` di `frontend/.env.local`.
`HOST` mengatur alamat bind API; untuk deployment di belakang reverse proxy, gunakan `HOST=127.0.0.1` agar port API hanya dapat diakses lokal.

### 2. Instalasi Dependensi

```bash
npm --prefix backend install
npm --prefix frontend install
```

### 3. Migrasi Database & Seed Data Awal

```bash
cd backend
npx prisma migrate dev --name init
npm run db:seed
```

### 4. Menjalankan Development Server

Buka 2 terminal (atau jalankan masing-masing):

```bash
# Terminal 1 — Backend API (http://localhost:4000)
npm run dev:backend

# Terminal 2 — Frontend Next.js (http://localhost:3000)
npm run dev:frontend
```

### 5. Akun Demo Hasil Seed

| Role | Username | Password | Akses Plant |
| --- | --- | --- | --- |
| Super Admin | `superadmin` | `password123` | Semua Plant |
| Plant Manager | `manager1` | `password123` | PLT-01, PLT-02 |
| Purchasing | `purchasing1` | `password123` | PLT-01 |
| Produksi | `produksi1` | `password123` | PLT-01 |
| Keuangan | `keuangan1` | `password123` | PLT-01, PLT-02 |

### Import User dari ERP

Menu Manajemen User menyediakan import username dan bcrypt password hash dari tabel `erp.users`. User baru dibuat nonaktif dengan role tanpa izin; lengkapi profil, role, dan akses plant melalui Edit sebelum mengaktifkannya. Username yang sudah terdaftar tidak ditimpa.

### 6. Push ke Repository GitHub

```bash
git add .
git commit -m "feat: initial fullstack Produksi Casandra multi-plant ERP"
git push -u origin main
```
