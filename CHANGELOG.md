# Changelog

All notable changes to **FinTrack** are documented in this file.

## [0.1.1] - 2026-12-03

### Improved
- **Resilient Apple Pay Webhook Parsing**:
  - Added support for negative Apple Wallet debit strings (`-RM 12.50`, Unicode minus `−18.90`), non-breaking spaces (`RM\u00A024.00`), and `MYR` suffixes.
  - Made multi-line Shortcut input parsing order-independent (automatically detects the amount line even if `Merchant` appears before `Amount`).
- **Live Apple Pay Tap Diagnostics**:
  - Webhook error responses (`400`/`401`) now always return a clear `notification` message so iPhone displays the exact reason instead of a blank banner.
  - Saves the last received Apple Pay webhook payload and status per user and displays it on `/setup-apple-pay` for instant troubleshooting.

## [0.1.0] - 2026-12-02

### Added
- **Custom FinTrackzilla App Icon**
  - Added full-bleed Godzilla + NFC contactless card icon across iOS Home Screen (`apple-touch-icon.png` / `src/app/apple-icon.png`), PWA manifest (`icon-192.png`, `icon-512.png`), multi-size `favicon.ico`, sidebar/header brand marks, and login screen.
- **Core MYR Daily Finance Tracker** (`154c63e`)
  - Next.js (App Router, TypeScript) mobile-first PWA with bespoke Vanilla CSS design system and Malaysia Time (`Asia/Kuala_Lumpur`) daily, weekly, and monthly rollups strictly in **MYR (`RM`)**.
  - Drizzle ORM + `@libsql/client` supporting zero-setup local SQLite and **Turso Cloud** on Vercel (`TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, plus standard aliases) with automatic schema bootstrap and default categories (**Grocery**, **Food**, **Personal Spending**, **Others**).
  - Full manual expense logging, search/filter ledger (`/transactions`), click-to-edit/delete modal, custom categories, and **Household Members** support in `/settings` for future spouse sharing.
  - Apple Pay iOS Shortcuts webhook (`POST`/`GET /api/v1/transactions/apple-pay`) with per-user Bearer API keys (`ft_live_...`), flexible `RM` amount parsing, emoji/case-insensitive category matching, `Uncategorized` fallback, and iOS notification banner summary.
- **One-Click Apple Shortcut Generator & In-App Publishing** (`718ec11`, `720625b`)
  - Programmatic Apple Shortcuts `.shortcut` XML plist generator (`POST /api/apple-shortcut`), including a secret-free **Shareable Template** using native `WFWorkflowImportQuestions` so each household member pastes their own personal API key on install.
  - Compact 3-line / pipe-delimited Shortcut input parsing (`Amount`, `Merchant`, `Card or Pass`) in the Apple Pay webhook.
  - In-app 1-tap shortcut publishing (`PUT /api/apple-shortcut`, `GET /api/apple-shortcut/download`) storing either an iCloud Shortcuts link or a Mac-signed `.shortcut` file in `app_settings`.
- **Phone-Friendly Auth & Password Recovery** (`8eb54b7`, `2049442`, `dede0e6`)
  - Unified `/login` screen with **Existing User** and **First-Time Setup** tabs plus Vercel Turso connection diagnostics.
  - **Personal Recovery Question** during setup and in **Settings → Phone Password Recovery** (`POST /api/auth/recovery`) for resetting forgotten passwords directly on iPhone without needing Vercel, with `SESSION_SECRET` kept as a backup recovery option (`GET`/`POST /api/auth/reset-password`).
  - Signed-in **Change Password** form in Settings (`POST /api/auth/change-password`).

### Changed
- **Simplified Apple Pay Setup Page** (`c516a8a`)
  - Streamlined `/setup-apple-pay` into a calm 2-card layout (**Set Up Your iPhone** 3-step checklist + **Test an Apple Pay Tap** simulator) with a collapsible **Manage Keys & Shortcut Settings** drawer for API keys, 1-tap link publishing, and webhook details.
- **Health Diagnostics & Auth Reliability** (`c281577`)
  - Simplified `hasAnyUsers()` to a direct `SELECT id ... LIMIT 1` lookup and added `usersCount`, `storage`, `env`, and `Cache-Control: no-store` headers to `/api/health`.

### Fixed
- **iOS "Invalid Profile" Download Prompt** (`183f3c9`)
  - Changed unsigned `.shortcut` Blob MIME type from `application/x-apple-aspen-config` to `application/octet-stream` so iOS Safari no longer mistakes it for an MDM Configuration Profile.
