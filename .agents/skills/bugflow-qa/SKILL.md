---
name: bugflow-qa
description: >-
  Runbook and engineering guide for developing, debugging, testing, and deploying
  BugFlow QA (Next.js 15 App Router + Supabase/IndexedDB hybrid bug tracker with
  encrypted Developer links, inline media lightbox, Gemini Vision auto-fill, and
  realtime notifications). Use this skill whenever modifying BugFlow QA features,
  API routes, database schema, UI components, or Vercel deployment configuration.
---

# BugFlow QA Engineering Skill

This skill guides safe, consistent changes across the **BugFlow QA** codebase
while preserving role isolation (`/p/[token]` vs `/d/[devToken]`), hybrid
cloud/local parity, and secret safety.

## Key Invariants (Never Break These)

1. **QA vs Developer Role Isolation:**
   - QA accesses projects via `/p/[token]` (`share_token`).
   - Developers access projects via `/d/[devToken]` (`dev_token`, AES-256-GCM encrypted `projectId` via `src/lib/dev-token.ts`).
   - `/api/dev/projects/[devToken]` MUST never return `share_token`.
   - `/api/dev/bugs/[id]` MUST only expose `PATCH` and reject any payload key outside `['dev_status', 'dev_note', 'note']` with HTTP `403`.
   - `/api/projects/[token]` `DELETE` MUST match strictly by `share_token` so a `dev_token` can never delete a project.

2. **Hybrid Storage Parity (Supabase + IndexedDB):**
   - Every data operation in `src/lib/repository.ts` must support both Supabase (`isSupabaseConfigured() === true`) and IndexedDB (`src/lib/local-db.ts`) when env vars are absent.
   - Server-only secrets (`SUPABASE_SECRET_KEY`, `GEMINI_API_KEY`) must only be imported/read in `src/app/api/**` or `src/lib/supabase-server.ts` — never in `'use client'` files.

3. **Note Splitting Compatibility:**
   - Keep `dev_note` and `qa_note` serialized via `serializeBugNotes` / `extractBugNotes` in `src/lib/utils.ts` so the PostgreSQL `bugs.note` column stays backward-compatible without schema migrations.

4. **Dark & Light Mode Parity:**
   - Tailwind uses `darkMode: "class"`. Every new badge, button, table cell, or modal must include tested `dark:` contrast classes.

---

## Standard Workflow for Code Changes

1. **Check Architecture & Contracts First:**
   Read [Architecture & API Reference](./references/architecture-and-api.md) when touching API routes, storage, realtime events, or token cryptography.
2. **Edit & Keep Parity:**
   - If adding a new field or mutation, update `src/types/bugflow.ts`, the relevant `src/app/api/**` route, `src/lib/local-db.ts`, and `src/lib/repository.ts` together.
   - Ensure interactive controls inside clickable cards (e.g., `src/app/page.tsx`) call `e.stopPropagation()`.
3. **Verify Static & Build Health:**
   ```powershell
   npm run typecheck
   ```
   Before major releases or API route additions, also run:
   ```powershell
   $env:NEXT_TELEMETRY_DISABLED = '1'; npm run build
   ```
   *(On Windows, if `.next` has stale locks from an abrupt stop, remove `.next` before `npm run build`.)*
4. **Secret Check Before Committing:**
   Confirm `.env.local` is untracked and never commit actual Supabase or Gemini API keys into tracked files (`.env.example` must remain empty placeholders).
5. **Deploy to Vercel:**
   - `vercel.json` pins `"framework": "nextjs"`.
   - Push to `origin/main` (`git push origin main`). If GitHub webhook fails or repo visibility changed, reconnect Git in Vercel Project Settings (`bugreport` → **Settings → Git**) or trigger deployment via Vercel MCP `create_deployment`.
