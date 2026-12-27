# BugFlow QA — Collaborative Web Bug Tracker & Inline Media Reporter

BugFlow QA adalah aplikasi web **Bug Tracker** ringan berbasis *shareable link* yang menggantikan pelaporan bug manual di spreadsheet + Google Drive dengan *paste* media langsung, pembaruan status dua arah secara *real-time*, dan pembatasan akses khusus Developer.

---

## Fitur Utama

### 1. Manajemen Proyek & Pemisahan Akses QA / Developer
- **Workspace Proyek (`/`)**: Buat proyek baru (dengan warna kartu kustom & opsional Access PIN), lihat jumlah bug aktif (*on progress*), klik kartu untuk langsung masuk, atau hapus proyek (otomatis membersihkan seluruh bug & file media di Storage dengan konfirmasi modal kustom).
- **QA Workspace (`/p/[token]`)**: Akses penuh untuk membuat, mengedit, menghapus bug, mengubah `Priority`, `QA Status`, `Dev Status`, `Note QA`, serta mengirim notifikasi ke Developer.
- **Developer Link (`/d/[devToken]`)**: Tautan terenkripsi AES-256-GCM yang terisolasi di UI & API server. Developer dapat melihat semua detail & media bug secara *inline*, mengubah **`Dev Status`**, dan mengisi **`Note Dev`**, tanpa bisa menambah/menghapus bug atau mengubah `Priority` maupun `QA Status`.
- **Penomoran Bug Otomatis Berbasis Proyek**: ID bug dibentuk otomatis dari nama proyek (contoh: *Blog Somethinc* → `BS-001`, *Sprint 12 - Web & Apps Checkout* → `SWAC-001`).

### 2. Fast Bug Entry, Clipboard Paste & AI Auto-Fill
- **Shortcut `N` & `Ctrl+V`**: Tekan `N` dari mana saja di QA Workspace untuk membuka form, lalu tempel *screenshot* langsung dari clipboard (`Ctrl+V`) atau *drag & drop* gambar/video (`.png`, `.jpg`, `.webp`, `.mp4`, `.webm`, `.mov`). Gambar otomatis dikompresi ke WebP di browser.
- **AI Auto-Fill from Screenshot**: Menggunakan **Google Gemini Vision** (`gemini-3.5-flash` → `gemini-3.5-flash-lite` → `gemini-flash-latest`) untuk mengisi draf `Actual Result`, `Expected Result`, dan `Priority` secara otomatis dari *screenshot*.

### 3. Tabel Interaktif, Resizable Columns & Inline Media Lightbox
- **Kolom Terstruktur & Resizable**: Lebar setiap kolom dapat digeser sesuai kebutuhan (klik ganda untuk reset; tersimpan di `localStorage`) dengan *horizontal scroll* otomatis.
- **Tampilan Jelas**: Label `Actual` dan `Expected` tampil di baris terpisah dengan kontras tinggi (Mode Terang & Mode Gelap), `Note Dev` dan `Note QA` terpisah dengan tombol `Simpan` / `Batal`, serta pengurutan ID (`Terbaru`, `ID Kecil → Besar`, `ID Besar → Kecil`).
- **Inline Media Lightbox**: Klik thumbnail gambar atau video untuk membuka preview langsung dengan kontrol zoom (`50%`–`300%`), pemutar video HTML5, dan navigasi *prev/next*.

### 4. Filter Cepat, Notifikasi Real-Time & Riwayat per Proyek
- **Quick Filter Tabs**: `All`, `Need Fix`, `Retest` (*Done Fixing* namun belum *Done*), `On Hold`, dan `Completed`, ditambah filter dropdown (`Platform`, `Priority`, `Dev Status`, `QA Status`), pencarian kata kunci, dan **Export CSV**.
- **Notifikasi Real-Time & Anti-Spam**:
  - Perubahan `Dev Status` dari Dev Link memunculkan notifikasi mengambang di pojok kanan bawah layar QA.
  - Tombol **`Notify Dev`** di header QA memberi sinyal ke Developer bahwa laporan bug siap dikerjakan (dilengkapi *cooldown* 60 detik, *throttling*, *burst cap*, dan *coalescing* untuk mencegah spam).
  - **Riwayat Notifikasi Independen**: Setiap proyek menyimpan riwayat notifikasinya masing-masing dengan badge *unread* dan tombol **`Hapus Semua`**.
- **Tema & Loading State**: Mendukung Mode Gelap & Terang serta indikator loading pada setiap aksi *Refresh*, *Submit*, *Save*, dan *Delete*.

---

## Tech Stack
- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Lucide Icons
- **Backend & Storage:** Supabase (PostgreSQL, Storage bucket `bug-media`, Realtime Broadcast & Postgres Changes) + **Local Fallback** otomatis (IndexedDB + `BroadcastChannel`) bila kredensial Supabase belum diisi
- **AI Vision:** Google Gemini API (`GEMINI_API_KEY`)
- **Hosting:** Vercel (`vercel.json` dengan `"framework": "nextjs"`)

---

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000). Tanpa `.env.local`, aplikasi berjalan otomatis dalam **Local Mode (IndexedDB)**.

---

## Setup Cloud (Supabase + Gemini + Vercel)

1. Salin `.env.example` menjadi `.env.local` dan lengkapi variabel berikut:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<supabase-publishable-or-anon-key>
   NEXT_PUBLIC_SUPABASE_BUCKET=bug-media
   SUPABASE_SECRET_KEY=<supabase-secret-or-service-role-key>
   GEMINI_API_KEY=<google-gemini-api-key>
   ```
2. Di **Supabase SQL Editor**, jalankan isi [`supabase/schema.sql`](./supabase/schema.sql) untuk membuat tabel `projects`, `bugs`, trigger `updated_at`, publikasi Realtime, dan bucket `bug-media`.
3. Push ke GitHub (`git push origin main`) lalu hubungkan repository ke **Vercel** (Framework Preset: `Next.js`) dengan kelima *Environment Variables* di atas.
   - *Catatan akses Developer:* Pastikan Developer membuka tautan dari domain produksi utama (misal `https://<app>.vercel.app/d/...`) agar dapat langsung mengakses proyek tanpa perlu akun GitHub atau Vercel.

---

## Skrip Pengembangan

```bash
npm run typecheck   # Validasi TypeScript (tsc --noEmit)
npm run build       # Build produksi Next.js
npm run dev         # Jalankan dev server lokal
```
