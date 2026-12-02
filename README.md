# FinTrack — Daily MYR Spending Tracker for Apple Pay

A clean, mobile-first daily finance tracker in **MYR (RM)** built with **Next.js (TypeScript)** and **SQLite / Turso**, designed specifically for instant **Apple Pay → iOS Shortcuts** logging.

## Key Features

- **Apple Pay + iOS Shortcuts Webhook**: Tap your card via Apple Pay → pick a category on your iPhone (**Grocery**, **Food**, **Personal Spending**, **Others**, or your own custom categories) → automatically pushed to FinTrack with an instant MYR confirmation banner showing your updated daily total.
- **Forgiving MYR Parser**: Accepts `18.50`, `"RM 18.50"`, `"MYR 18.50"`, `"1,234.50"`, and emoji-prefixed category labels like `"🛒 Grocery"`. Missing categories safely land in **Uncategorized** for 1-tap tagging later.
- **Manual Entry & Full Editing**: Log cash/online expenses and click any transaction to edit amount, merchant, category, date/time (MYT), card, or notes — or delete it.
- **Daily, Weekly & Monthly MYR Rollups**: Calculated in Malaysia Time (`Asia/Kuala_Lumpur`, UTC+8) with interactive category breakdowns.
- **Household-Ready**: Start solo today; add your wife's account anytime in **Settings → Household Members** so she gets her own login and her own Apple Pay Shortcut API key.

---

## Quick Start (Local Development)

Zero external database setup required — uses a local SQLite file (`./data/fintrack.db`) automatically.

```bash
npm install
npm run dev
```

Open `http://localhost:3000`:
1. Complete the 1-step **Create Account** screen (seeds default categories and generates your first Apple Pay API key).
2. Open **Apple Pay Setup** in the app to simulate an Apple Pay tap or copy your iOS Shortcut config.

---

## Deploying to Cloud (Recommended for Apple Pay on 4G/5G)

Because iOS Shortcuts pushes transactions over the internet whenever you tap Apple Pay at a store, deploy to **Vercel** + free-tier **Turso Cloud** (native Vercel Marketplace integration):

1. Push this repo to GitHub (`comex77/fintrack`).
2. Sign in to [vercel.com](https://vercel.com) → **Add New… → Project** → import `comex77/fintrack`.
3. Under **Environment Variables**, add:
   - `SESSION_SECRET` = a random 32-byte hex string (e.g. from `openssl rand -hex 32`)
   - `APP_TIMEZONE` = `Asia/Kuala_Lumpur`
4. Click **Deploy**.
5. Once deployed, open the **Storage** tab in your Vercel project → **Create Database** → choose **Turso Cloud** (Free plan, pick **Singapore `sin`** region for lowest latency in Malaysia). Vercel automatically injects `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.
6. Trigger one **Redeploy** in Vercel (**Deployments → ⋯ → Redeploy**) so production picks up the Turso variables. Tables and default categories initialize automatically on your first visit!

*(Alternative: create a DB directly at [turso.tech](https://turso.tech) and manually add `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` in Vercel → Settings → Environment Variables.)*

---

## iPhone Apple Pay Shortcut Setup

### Fastest Way (with a Mac)

1. Open your live FinTrack app on your Mac → go to **Apple Pay Setup** → click **Generate & Download Shortcut** (downloads `FinTrack Apple Pay.unsigned.shortcut` pre-configured with your live URL, a fresh API key, and your active categories).
2. Run this 1-line command in Mac **Terminal** and click **Add Shortcut** (iCloud syncs it to your iPhone automatically):
   ```bash
   plutil -convert binary1 ~/Downloads/"FinTrack Apple Pay.unsigned.shortcut" && shortcuts sign -m anyone -i ~/Downloads/"FinTrack Apple Pay.unsigned.shortcut" -o ~/Downloads/"FinTrack Apple Pay.shortcut" && open ~/Downloads/"FinTrack Apple Pay.shortcut"
   ```
3. On your **iPhone**, open **Shortcuts → Automation → + → Transaction** → pick your card(s) → **Run Immediately** → **New Blank Automation**:
   - Add **Text** with 3 lines from *Shortcut Input*: Line 1 `Amount`, Line 2 `Merchant`, Line 3 `Card or Pass`.
   - Add **Run Shortcut** → choose **FinTrack Apple Pay**. Tap **Done**!

### Manual iPhone-Only Setup (Alternative)

1. Open the iOS **Shortcuts** app → **Automation** → **+** → **Transaction** (Apple Wallet).
2. Select your Apple Pay card(s), choose **Run Immediately**, and tap **New Blank Automation**.
3. Add **List** with items: `Grocery`, `Food`, `Personal Spending`, `Others`.
4. Add **Choose from List** connected to that List.
5. Add **Get Contents of URL**:
   - **URL**: `https://<your-domain>/api/v1/transactions/apple-pay`
   - **Method**: `POST`
   - **Header**: `Authorization` → `Bearer <YOUR_API_KEY>`
   - **Request Body (JSON)**:
     - `amount`: Shortcut Input → *Amount*
     - `merchant`: Shortcut Input → *Merchant*
     - `card`: Shortcut Input → *Card or Pass*
     - `category`: *Chosen Item*
6. *(Optional)* Add **Get Dictionary Value** for key `notification` from *Contents of URL*, then **Show Notification**.

---

## Webhook API Reference

### `POST /api/v1/transactions/apple-pay`

```bash
curl -X POST "https://<your-domain>/api/v1/transactions/apple-pay" \
  -H "Authorization: Bearer ft_live_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": "RM 18.50",
    "merchant": "Zus Coffee",
    "card": "Maybank Visa",
    "category": "Food"
  }'
```

Response (`201 Created`):

```json
{
  "ok": true,
  "transaction": {
    "id": "...",
    "amountSen": 1850,
    "amountFormatted": "RM 18.50",
    "currency": "MYR",
    "merchant": "Zus Coffee",
    "cardName": "Maybank Visa",
    "categoryName": "Food",
    "source": "apple_pay"
  },
  "todayTotalSen": 1850,
  "todayTotalFormatted": "RM 18.50",
  "notification": "Logged RM 18.50 at Zus Coffee (Food) · Today: RM 18.50"
}
```

### `GET /api/v1/transactions/apple-pay`

Authenticated with `Authorization: Bearer <YOUR_API_KEY>` — returns your active category list and today's MYR spending total.

---

## Scripts

- `npm run dev` — Run local dev server
- `npm run build` — Production build
- `npm test` — Run unit tests (MYR parser, category matcher, MYT timezone windows)
- `npm run lint` — Run ESLint
