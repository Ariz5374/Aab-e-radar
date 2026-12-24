# AabRadar

> **Connecting Communities. Tracking Water.**
> *Built for the Paani Alert challenge at CodeStorm (Hack Day Karachi, MLH).*

Water leaks, flooded streets, sewage overflows, and outages in Karachi often go unreported until streets become impassable. **AabRadar** gives citizens a fast, mobile-first way to report water emergencies with photos and map pins, tracks repair progress live across devices, manages a fair town-by-town water tanker queue, and uses Gemini to triage report photos automatically.

---

## Features

### P0 — Core
- **Report flow (`src/report.js`)**
  - Issue types: `Leak`, `Flooded street`, `Sewage overflow`, `No water`.
  - Camera/gallery photo input (required for `Leak` and `Flooded street`), compressed in-browser to max **1280px JPEG** before upload to Supabase Storage (`report-photos`).
  - Location via **Use my location** GPS button or tap/drag pin on a Karachi mini-map (zero manual lat/lng typing; works even if GPS is denied).
  - Disabled submit state while sending, inline validation, and clear success/error feedback with no silent mock fallback.
- **Live Map (`src/map.js`, `src/main.js`)**
  - Status-colored pins paired with symbols and text labels: **New** (red `!`), **In progress** (amber `…`), **Fixed** (green `✓`), plus a visible legend.
  - Popups display photo, type, status text, urgency rating, AI assessment & photo check, relative time, description, and `Demo data` marker where applicable.
  - Status filters (`All`, `New`, `In progress`, `Fixed`) and live counts with tabular numerals.
  - **Supabase Realtime** pushes new reports, status changes, AI ratings, and confirmations to all open devices without refreshing.
- **Tanker Queue (`src/tanker.js`)**
  - Form: full name, phone, Karachi town dropdown, and tanker size (`1000 gal`, `2000 gal`, `4000 gal`).
  - Shows a persistent ticket card: **You are `#N` in the queue for `<town>`**, storing only the opaque `ticket_id` in `localStorage`.
  - Auto-refreshes position every **5 seconds**, counting only unfulfilled requests in the same town, oldest first.
- **Crew Dispatch (`src/crew.js`)**
  - Separate **Crew** tab protected by a PIN checked exclusively inside PostgreSQL (`pgcrypto` bcrypt hash). PIN stays only in memory while unlocked — never hardcoded or stored in `localStorage`.
  - Change report status (`new` -> `in_progress` -> `fixed`).
  - View waiting tanker queues by town and mark the oldest waiting tanker as **delivered**, visibly moving citizen ticket numbers up.

### P1 — Bonus
- **Gemini Photo Urgency (`supabase/functions/analyze-report/index.ts`)**
  - Supabase Edge Function receives `{ reportId }`, verifies the photo belongs to this project's `report-photos` Storage bucket (never fetching arbitrary URLs), downloads image bytes directly from Storage, and calls Gemini with structured JSON output (`urgency`, one-sentence `reason`, `shows_water_problem`).
  - `GEMINI_API_KEY` and `GEMINI_MODEL` live strictly as Edge Function secrets.
  - Defaults to `gemini-flash-lite-latest` in code; set secret `GEMINI_MODEL=gemini-3.5-flash-lite` (verified live on `@google/genai` `v1`).
  - Shows **Rating urgency...** while analyzing and gracefully stays **Awaiting review** if the call fails or times out.

### P2 — Enhancements
- **1 km Flood Warning Banner:** Tap **Check nearby floods** (with **Check at map center** fallback if GPS is unavailable) to warn drivers with a prominent yellow **Avoid this street** banner when an unfixed `high` or `critical` flooded street is within 1 km.
- **"I see this too" Confirmations:** One-tap popup button backed by the atomic `confirm_report` RPC to cut down duplicate reports.
- **English / Urdu Toggle (`src/i18n.js`):** Full RTL Urdu translation across Map, Report, Tanker, Crew, and popups while keeping phone numbers, ticket IDs, and English descriptions cleanly oriented.

---

## Tech Stack
- **Frontend:** Vite, vanilla JavaScript (ES modules), plain CSS (`#14235C` navy, `#2FA8E6` water blue, `#FFC629` warm yellow, `#F0F5FD` off-white), Leaflet + OpenStreetMap
- **Backend:** Supabase (PostgreSQL, Row Level Security, Storage, Realtime, `SECURITY DEFINER` RPCs, Edge Functions)
- **AI:** `@google/genai` (server-side inside Supabase Edge Function)

---

## Project Structure
```text
/index.html                                   App shell, map hero, 4 tabs & bottom nav
/vite.config.js                               Vite config (0.0.0.0:3000)
/.env.example                                 Required client env vars template
/supabase/schema.sql                          Complete DB schema, RLS, Storage, Realtime, RPCs & seed data
/supabase/functions/analyze-report/index.ts   P1 Gemini photo urgency Edge Function
/src/main.js                                  Routing, Realtime, flood warning & confirm wiring
/src/config.js                                Karachi towns, types, statuses, sizes & keys
/src/i18n.js                                  English / Urdu dictionary & reactive RTL toggle
/src/supabase.js                              Strict Supabase client (no silent mock fallback)
/src/utils.js                                 Safe DOM builder, URL validation, timeAgo & haversineKm
/src/map.js                                   Leaflet map, colored pins, popups & "I see this too"
/src/report.js                                Photo compression, upload & tap/drag pin picker
/src/tanker.js                                Tanker form, localStorage ticket & 5s RPC poller
/src/crew.js                                  PIN-verified crew console (reports + tanker dispatch)
/src/style.css                                Mobile-first civic utility styling
```

---

## Security Design
- **Crew PIN:** Stored only as a bcrypt hash (`pgcrypto`) in `public.app_config` (RLS enabled, zero public access) and verified inside Postgres via `SECURITY DEFINER` RPCs with `set search_path = public, extensions`.
- **Tanker Privacy:** `public.tanker_requests` has zero public `SELECT`, `INSERT`, `UPDATE`, or `DELETE`. Names and phone numbers are never publicly readable; citizens only fetch rank/status by opaque UUID ticket.
- **Reports Integrity:** Anonymous users can insert (`status = 'new'`, `is_demo = false`, Karachi bounds, photo required for `leak` / `flooded_street`) and read, never update status or urgency directly.
- **Edge Function SSRF Guard:** `analyze-report` validates `photo_url` matches the exact `<SUPABASE_URL>/storage/v1/object/public/report-photos/<filename>` prefix and downloads via the Storage SDK — never calling `fetch()` on arbitrary URLs.
- **XSS Prevention:** All dynamic text is rendered exclusively with `textContent` (never `innerHTML`).

---

## Setup & Deployment

### 1. Database Setup (Supabase SQL Editor)
1. Open your Supabase project -> **SQL Editor** -> **New query**.
2. Paste `/supabase/schema.sql`, replace `CHANGE_ME_PIN` with your crew PIN, and click **Run**.
3. Verify `reports` (8 seeded demo rows) and `tanker_requests` (3 seeded demo rows) exist.

To rotate your crew PIN later:
```sql
update public.app_config
set value = extensions.crypt('YOUR_NEW_PIN', extensions.gen_salt('bf', 10)),
    updated_at = now()
where key = 'crew_pin_hash';
```

### 2. Local App Setup
```bash
npm install
cp .env.example .env
# Fill in VITE_SUPABASE_URL and VITE_SUPABASE_KEY
npm run dev
```

### 3. Deploy Gemini Edge Function (`analyze-report`)
**Via Dashboard:** Edge Functions -> Deploy a new function -> Via Editor -> name it `analyze-report` -> paste `/supabase/functions/analyze-report/index.ts` -> **Deploy**, then turn **OFF** JWT verification in Settings, and add secrets:
- `GEMINI_API_KEY` = your Gemini API key
- `GEMINI_MODEL` = `gemini-3.5-flash-lite`

**Via CLI:**
```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase secrets set GEMINI_API_KEY=your_gemini_key_here GEMINI_MODEL=gemini-3.5-flash-lite
npx supabase functions deploy analyze-report --no-verify-jwt
```

### 4. Build & Deploy Frontend
```bash
npm run build
```
Deploy the generated `dist/` folder to **Vercel**, **Netlify**, or **Cloudflare Pages** (set `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` in the host's environment variables), or publish directly from AI Studio.

---

## 2-Minute Live Hackathon Demo Script

**Setup before stepping on stage:**
- **Device A (Projector / Laptop):** Open the live app on the **Map** tab (all filters set to **All**).
- **Device B (Phone):** Open the shared link; have a real flood/water photo ready in your camera roll and know your crew PIN.

| Time | Action | What Judges See |
| --- | --- | --- |
| **0:00 – 0:15** | **Hook (Map Hero):** Show the Karachi map on the projector. Point out red (`!`), amber (`…`), green (`✓`) pins, live counts, and seeded demo label. | Clear civic value, outdoor-readable mobile/projector UI, non-color-only status signaling. |
| **0:15 – 0:45** | **Citizen Report (Phone):** Tap **Report a problem** -> pick **Flooded street** -> attach photo (call out live JPEG compression size drop) -> tap map pin -> enter short description -> **Submit report**. | Photo uploads cleanly to Storage; confirmation card immediately reads **Rating urgency...**. |
| **0:45 – 1:00** | **Gemini Triage + Realtime:** Keep eyes on the projector (**Device A**). Within seconds the new red pin appears **without refreshing**. Open its popup on the projector. | Gemini's urgency rating (`high`/`critical`), one-sentence reason, and **Photo check: Water problem visible** appear live via Realtime. |
| **1:00 – 1:25** | **Crew Dispatch (Phone):** Open **Crew** tab -> enter PIN (note: checked inside Postgres, never in JS) -> change the new flood report from **New** to **In progress** -> **Update status**. | On the projector, the pin flips from **red (`!`)** to **amber (`…`)** and counts update automatically. |
| **1:25 – 1:50** | **Tanker Queue Moves (Both):** On **Phone**, switch to **Tanker**, request `2000 gal` in **Gulshan-e-Iqbal** (shows **`#3`** — refresh to prove `localStorage` persistence). In **Crew → Tanker queue**, tap **Deliver next in Gulshan-e-Iqbal**. | Wait up to 5 seconds on the citizen ticket — `#3` visibly moves up to **`#2`** with zero personal info exposed publicly. |
| **1:50 – 2:00** | **Quick Closer (Bonus):** Tap **اردو** to show full RTL Urdu support (**آب ریڈار**), then **EN**. Close on *"AabRadar — Connecting Communities. Tracking Water."* | Memorable, complete, working end-to-end demo. |

### Backup Tip for Stage Wi-Fi
Keep 1–2 extra demo pins on screen and note that **Demo data** tags clearly separate seed records from live submissions. If venue GPS is weak, tap **Check at map center** over Clifton Block 4 or Gulshan Block 7 to trigger the yellow **Avoid this street** banner on command.
