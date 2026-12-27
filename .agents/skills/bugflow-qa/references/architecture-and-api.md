# BugFlow QA — Architecture & API Reference

## Directory Map

- `src/app/page.tsx`: Home dashboard (project cards with color presets, active bug counts, clickable navigation, create/delete modals).
- `src/app/p/[token]/page.tsx`: QA Workspace entry (`<ProjectTrackerView mode="qa" />`).
- `src/app/d/[devToken]/page.tsx`: Restricted Developer entry (`<ProjectTrackerView mode="dev" />`).
- `src/components/ProjectTrackerView.tsx`: Main tracker orchestrator (filters, `On Hold` tab, ID sorting, `Notify Dev` cooldown, realtime subscriptions, notification history, modals).
- `src/components/BugTable.tsx`: Desktop resizable `<colgroup>` table + mobile card layout, separate `Actual`/`Expected` blocks, split `Note Dev`/`Note QA` inline editors (`Simpan`/`Batal`), loading spinners.
- `src/components/BugFormDrawer.tsx`: Slide-over form with `Ctrl+V` clipboard paste, drag-and-drop upload, and AI Vision auto-fill.
- `src/components/MediaLightboxModal.tsx`: Inline image zoom & HTML5 video player modal.
- `src/components/NotificationHistoryButton.tsx`: Per-project notification popover with unread counter & `Hapus Semua`.
- `src/components/ToastProvider.tsx`: Floating bottom-right notifications (`success`, `error`, `info`, `notify`).
- `src/components/ConfirmDeleteModal.tsx`: Shared confirmation modal for deleting projects and bugs.
- `src/lib/dev-token.ts`: Deterministic AES-256-GCM encryption/decryption for `dev_...` tokens.
- `src/lib/repository.ts`: Unified async data/storage/realtime facade switching between `/api/**` + Supabase and `src/lib/local-db.ts`.
- `src/lib/media.ts`: Canvas WebP image compression (`maxDim = 1920`, quality `0.82`) and SVG-to-PNG rasterization for AI Vision.

---

## API Routes

| Route | Methods | Purpose & Auth Scope |
| :--- | :--- | :--- |
| `/api/projects` | `GET`, `POST` | List/create projects (returns `dev_token`, masks `access_pin` as `has_pin`). |
| `/api/projects/[token]` | `GET`, `DELETE` | Fetch or delete project by QA `share_token`; `DELETE` cleans up `bug-media` Storage files and bugs. |
| `/api/projects/verify-pin` | `POST` | Server-side PIN check for QA `/p/[token]`. |
| `/api/dev/projects/[devToken]` | `GET`, `POST` | Fetch project or verify PIN by encrypted `devToken` (never returns `share_token`). |
| `/api/bugs` | `GET`, `POST` | List bugs for `projectId`, or create bug with auto-derived project prefix (`getProjectBugPrefix`). |
| `/api/bugs/[id]` | `PATCH`, `DELETE` | QA full bug update or delete (cleans up Storage media). |
| `/api/dev/bugs/[id]` | `PATCH` | Restricted Dev update: validates `devToken` and rejects keys outside `dev_status`, `dev_note`, `note` (`403`). |
| `/api/media/signed-upload` | `POST` | Generates short-lived Supabase Storage signed upload URL for `uploadToSignedUrl`. |
| `/api/ai/analyze-screenshot` | `GET`, `POST` | Reports server Gemini key status (`GET`) or analyzes screenshot via Gemini Vision fallback chain (`POST`). |

---

## Realtime & Anti-Spam Protocol

- **Channels:**
  - Supabase: `bugs-project-${projectId}` (`postgres_changes` on `bugs` + `broadcast` events `bug_mutated`, `dev_status_changed`, `qa_ready_notify`).
  - Local Mode: `BroadcastChannel('bugflow_realtime_v1')`.
- **Spam Safeguards in `ProjectTrackerView.tsx`:**
  - `Notify Dev` button enforces a 60s per-project cooldown persisted in `localStorage`.
  - Receiver deduplicates identical alerts for 15s, throttles per-bug updates to 5s, throttles `qa_ready_notify` to 30s, caps bursts at 4 toasts per 30s, and coalesces unread history entries by `groupKey`.
