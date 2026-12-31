# Agent notes

## Cursor Cloud specific instructions

This is a single Next.js 15 (pnpm) app (constituency “eOffice”) backed by **Supabase Postgres**. There is no monorepo and no Makefile/devcontainer.

### Required services

| Service | How to start | Notes |
|---------|--------------|-------|
| Docker daemon | `sudo dockerd` (background) | Needed for local Supabase. Use `fuse-overlayfs` storage driver in this VM. |
| Local Supabase | `pnpm exec supabase start` | Ports from `supabase/config.toml`: API `54421`, DB `54422`, Studio `54423`. Migrations apply on start. |
| Next.js dev | `pnpm dev` | http://localhost:3000 — health check: `GET /ping` → `pong` |

### Env file

Create `.env.local` (gitignored) for local Supabase. `NEXT_PUBLIC_SUPABASE_URL` **must** be set explicitly for local (`http://127.0.0.1:54421`) because it cannot be derived from a `127.0.0.1` DB URL. Use the JWT `SERVICE_ROLE_KEY` from `pnpm exec supabase status -o env` (not the newer `sb_secret_…` key). Minimal keys: `AUTH_SECRET`, `SUPABASE_DB_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`. `GOOGLE_GENERATIVE_AI_API_KEY` is only required for real AI chat/translate/letters.

Verify DB: `pnpm db:verify`.

### Lint / test / run

- **Lint:** `npx next lint` (clean warnings). Prefer not to run `pnpm lint` blindly — it chains `biome lint --write --unsafe` and will rewrite files. Biome currently reports many pre-existing issues.
- **Tests:** `pnpm test` (Playwright; auto-starts `pnpm dev` via `playwright.config.ts`, sets `PLAYWRIGHT=True` for mock AI). Needs a working Supabase + `.env.local`.
- **Dev:** `pnpm dev` (see README). Standard scripts live in `package.json`.

### Gotchas

- **Staging vs live data:** `.env.staging` (gitignored) points at the `e-office-staging` Supabase project, which Vercel Preview also uses. Run `pnpm dev:staging`. `pnpm dev`, `pnpm test` and `scripts/supabase-db-push.sh` refuse the live database unless `ALLOW_MAIN_DATABASE=true`. Preview builds do not run migrations; apply them to staging by hand.
- **AI letter text** goes only through `lib/ai/gateway.ts` (masking, no-retention routing, monthly limit, usage log). Never send entries marked `restricted`.
- New users from `/register` have **no role** and land on `/modules/profile` (“No role assigned”). Module access is permission-gated in the DB.
- Redis / Brave Search / WhatsApp worker / VAPID are optional; core auth + most modules work without them.
- **File storage:** always Supabase Storage (`supabase.storage`). Do not use Vercel Blob (`@vercel/blob` / `BLOB_READ_WRITE_TOKEN`) for new or migrated uploads.
- **PDF exports:** every PDF goes through the common engine in `lib/pdf/engine` (`exportPdf`, served at `POST /api/pdf/export`; browser code calls `exportElementToPdf` from `lib/pdf/export-element-to-pdf.ts`). It renders HTML in headless Chromium with the Noto fonts in `public/fonts`, then re-extracts the text and rejects the export (HTTP 422) if it does not match the source. Do not add html2canvas / jsPDF / image-based exports. Locally it uses system Chrome (override with `PDF_CHROME_PATH`); on Vercel it uses `@sparticuz/chromium`. After rendering, `repairTextLayer` rewrites the text layer so the glyphs themselves spell the text (cluster glyphs added to the embedded font; no reliance on `/ActualText`, skewed text matrices or kerning offsets), because Preview/Safari, Chrome and Firefox each read Chromium's own output differently — do not bypass it. Regression checks: `npx tsx scripts/pdf-export-regression.ts` and `npx tsx scripts/pdf-extractor-bench.ts` (both cross-check with Poppler `pdftotext`, PyMuPDF, PDFium via `pypdfium2`, macOS PDFKit and pdf.js when available; all must read every field exactly).
- After a VM reboot: start `dockerd`, then `supabase start`, ensure `.env.local` still matches `supabase status -o env`, then `pnpm dev`.
