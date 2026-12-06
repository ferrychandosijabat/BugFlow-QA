# BugFlow QA — Collaborative Web Bug Tracker & Inline Media Reporter

BugFlow QA adalah aplikasi web **Bug Tracker** ringan berbasis *shareable project link* yang menggantikan proses pelaporan bug spreadsheet + Google Drive manual.

## Fitur Utama (MVP v1.0)
- **Project & Shareable Link (F1):** Buat ruang kerja proyek, salin tautan berbagi unik (`/p/[token]`), dan opsional proteksi PIN sederhana.
- **Direct Clipboard Paste & Drag-and-Drop (F2):** Tekan `N` dari mana saja untuk membuka form, lalu tekan `Ctrl+V` untuk menempel screenshot langsung dari clipboard (kompresi WebP otomatis) atau unggah video rekaman layar (`.mp4`, `.webm`, `.mov`).
- **AI Auto-Fill from Screenshot (Opsional):** Tombol *"Auto-fill from Screenshot"* menggunakan **Google Gemini 2.5 Flash Vision** untuk mengisi draf `Actual Result`, `Expected Result`, dan `Priority`.
- **Interactive Table & Inline Media Lightbox (F3):** Thumbnail gambar dan play icon video tampil langsung di tabel, dengan Lightbox modal (zoom gambar, pemutar video HTML5, dan navigasi next/prev). Perubahan `Priority`, `Dev Status`, `QA Status`, dan `Note` bekerja secara *optimistic* langsung dari tabel.
- **Smart Filtering & QA Retest Queue (F4):** Quick filter pills (`All Bugs`, `Need Dev Fix`, `Ready for QA Retest`, `Completed`), multi-filter dropdown, pencarian kata kunci, serta **Export CSV**.
- **Hybrid Storage (Zero-Config Demo + Supabase Realtime):** Berjalan instan secara lokal menggunakan **IndexedDB + BroadcastChannel**, dan siap terhubung ke **Supabase (PostgreSQL + Storage + Realtime)** kapan saja.

---

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000). Tanpa konfigurasi `.env.local`, aplikasi berjalan otomatis dalam **Local Demo Mode** dengan contoh proyek *"Sprint 12 - Web & Apps Checkout"*.

---

## Setup Cloud Gratis (Supabase + Vercel + Gemini)

1. Salin `.env.example` menjadi `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
2. Buat proyek gratis di [Supabase](https://supabase.com), buka **SQL Editor**, lalu jalankan isi file [`supabase/schema.sql`](./supabase/schema.sql). Script ini otomatis membuat tabel `projects`, `bugs`, mengaktifkan Realtime, dan membuat bucket publik `bug-media`.
3. Isi `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY` di `.env.local`.
4. (Opsional) Isi `GEMINI_API_KEY` di `.env.local` (atau masukkan di ikon Pengaturan di UI) untuk mengaktifkan **AI Auto-Fill from Screenshot**.
5. Deploy ke **Vercel** (Free Hobby Plan) dengan environment variables yang sama.
