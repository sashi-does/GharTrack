# GharTrack — Speak Your Dream Home into Reality

**A voice-first home design and construction tracker for Indian families.**

You describe the house you want in your own language (English, हिंदी, తెలుగు, தமிழ், ಕನ್ನಡ, or a mix like Telugu-English). GharTrack turns that into an **interactive 3D house concept** that you can change by voice. Once building starts, you **log progress, material deliveries and payments by speaking**, and ask questions like *"How much have I spent this month?"*.

> Built for *Build for Bharat — Round 2*. Theme: **Livelihoods and small business / Everyday access for all**.
> Problem: about 98.5 lakh Indian households build homes for their own use each year (MoSPI). Design ideas, site updates, receipts and payments end up scattered across WhatsApp, notebooks and memory.

**Live demo:** https://ghartrack.vercel.app — click **Try the demo account** (best in Chrome or Edge for voice).

---

## Quick start (no API keys, no secrets)

```bash
docker compose up --build
# open http://localhost:8080   (use Chrome or Edge for voice input)
```

That's it. Sign up with any email, or click **Try the demo account** on the login page to open a sample home that is 4 months into construction. Data is stored in SQLite on a named Docker volume (`ghartrack-data`).

GharTrack is an **installable PWA**: in Chrome use *Install app* (desktop) or *Add to Home screen* (Android). It opens full-screen, and the app shell and site photos are cached, so it still loads on a weak connection at the site.

**Optional: natural voices.** Add `CARTESIA_API_KEY=...` to a `.env` file next to `docker-compose.yml` (see `.env.example`). Spoken replies then use Cartesia Sonic with native voices: Sana (Hindi and Indian English), Ramya (Telugu), Anitha (Tamil) and Chaitra (Kannada). The key stays on the server, and without it the app uses the browser's own voice.

> **Voice input** uses the browser's built-in Web Speech API, so no keys are needed. It works in Chrome, Edge and Android Chrome on `localhost` or HTTPS. In other browsers the app falls back to typing automatically, and every voice screen also has a **Type instead** option.

### Local development

```bash
npm install
npm run dev        # API on :8787, web on :5173 (proxies /api)
npm test           # 22 unit tests for the NLU, layout engine and tracking logic
npm run typecheck
```

Requires Node ≥ 22.13 (uses the built-in `node:sqlite`).

---

## App structure

| Page | What it does |
|---|---|
| **Login / Sign up** | Email + password accounts (scrypt-hashed). One-click demo account. |
| **Overview** | KPIs (progress, total spent, this month, pending work), voice logging, spending charts, next steps, recent activity, design preview |
| **New home** | Voice brief: describe → GharTrack asks what's missing → confirm |
| **Design Studio** | Interactive 3D / 2D plan, voice edits, room sizes, cost vs budget, change history |
| **Timeline · Payments · Materials · Pending work · Site photos** | Construction records, each on its own page |
| **Voice assistant** | Ask questions, get spoken answers with visual summaries |
| **My homes** | Several homes per account, switchable from the sidebar |
| **Settings** | Profile, voice language, spoken replies, install the app |

A floating mic / **Log update / Ask** button is on every page and does the right thing for the page you're on.

## The core flows (what the demo shows)

### 1. Voice → 3D home design
1. Tap the mic: *"I want a three-bedroom home with an open kitchen, a pooja room and a balcony facing the garden."*
2. GharTrack pulls out the requirements, then **asks only for what's missing** (plot size → floors → budget), out loud and in your language. It reads back a summary and waits for a "yes".
3. A **3D concept** is generated: stair core, rooms with approximate dimensions, furniture, balcony, garden, compound wall and road. You can rotate it, zoom, view one floor at a time, switch to cutaway or full walls, tap rooms to see their size, or open a **2D floor plan**.
4. Change it by voice: *"Make the kitchen bigger"*, *"Add a bathroom beside the master bedroom"*, *"Move the balcony to the front"*, *"Add one more floor"*, *"Undo"*. The changed rooms pulse orange and the change goes into the history.
5. You also see the built-up area, an **estimated cost compared with your budget**, and a room-by-room list with −/+ size controls.

### 2. Construction tracking (end to end)
1. Save the design. This creates a project with construction milestones based on the number of floors.
2. Speak an update: *"The first-floor slab is completed, 20 bags of cement arrived, and I paid the contractor ₹25,000."*
3. It becomes **3 structured records** (progress, material, payment). GharTrack **reads them back** and you must confirm, either by saying "yes" or tapping **Confirm & save**.
4. The dashboard then shows: a progress ring, spending against budget, a **timeline with site photos**, a payments donut and monthly bar chart, the **material log** and the **pending-work** checklist.

### 3. Voice questions
*"How much have I spent this month?"* · *"What work is pending?"* · *"Show me the progress of my house"* · *"How many bags of cement?"* · *"How much budget is left?"*. You get a spoken answer plus a visual summary.

### Voice reliability: no silent errors with money
- **Transcript always visible**, with the detected language mix (e.g. *Telugu + English*) and confidence.
- When confidence is low, or the recogniser's alternatives disagree on a **number**, a **review step** opens. You can **tap any word to correct it**, pick an alternative, or **replay your own recording** (captured with MediaRecorder).
- A payment with no clear amount is **never guessed**. The field is highlighted and GharTrack asks you to **say only the amount** (*"pachees hazaar"*, *"25 thousand"*, *"₹25,000"* all work).
- If the recognisers heard different amounts, you choose: *"Did you say ₹25,000 or ₹35,000?"*
- Financial entries are **always read back** and need an explicit yes or tap before saving.
- **Typing is always available** as a fallback, but it is never the main way in.

---

## Architecture

```
ghartrack/
├── packages/core/          # Shared TypeScript domain logic (no runtime deps)
│   ├── src/nlu.ts          # Multilingual NLU: native script lexicons, Indic transliteration
│   │                       #   + phonetic matching for loanwords ("కిచెన్" → kitchen),
│   │                       #   spoken numbers (lakh/hazaar/వేలు), intents, design commands
│   ├── src/conversation.ts # Slot-filling dialogue (bedrooms → plot → floors → budget)
│   ├── src/layout.ts       # Requirements → room program → packed floor plans + voice edits
│   ├── src/tracking.ts     # Milestones, applying updates, analytics (spend, progress, materials)
│   ├── src/i18n.ts         # Spoken prompts in 5 languages, ₹ formatting (lakh style)
│   ├── src/demo.ts         # Realistic sample project (dates relative to today)
│   └── test/               # Vitest suites
├── apps/api/               # Fastify + Zod + SQLite (node:sqlite), auth, photo storage on a volume
│   └── src/{server,db,auth,photos,schemas}.ts, routes/{auth,projects}.ts
├── apps/web/               # React 19 + TypeScript + Vite + Tailwind v4 + Zustand + Three.js + PWA
│   └── src/
│       ├── voice/VoiceEngine.ts     # Web Speech recognition + MediaRecorder replay + TTS
│       ├── store/                   # Zustand stores (app, promise-based voice sheet, design UI)
│       ├── features/                # Flow controllers: designFlow, trackFlow, session
│       ├── three/HouseScene.ts      # 3D house renderer (orbit, pick, highlight, cutaway)
│       ├── components/              # VoiceSheet, EntryConfirm, FloorPlan, charts, panels…
│       ├── lib/repository.ts        # Typed API client (auth token, error handling)
│       ├── layouts/                 # AuthLayout (login/signup), AppLayout (sidebar dashboard)
│       └── pages/                   # auth/*, app/* (Overview, Design Studio, Timeline, Payments…)
└── docker-compose.yml      # web (nginx, serves the SPA and proxies /api) + api (+ data volume)
```

**Design decisions**
- **No paid AI APIs, no keys.** Understanding happens on the device with deterministic, testable rules, so it is fast, free and private, and it works with patchy site connectivity. The NLU is behind clean functions (`parseDesign`, `parseUpdate`, `parseQuery`), so an LLM or IndicTrans/Bhashini model can be added later without touching the UI.
- **One domain core.** The API and the browser's offline mode run the *same* `@ghartrack/core` logic.
- **PWA.** A Workbox service worker precaches the app shell, caches site photos, and fetches project data network-first so the last data you saw still shows when the network drops.

### Deployment on Vercel
`vercel.json` deploys the web app as a static site, plus one serverless function (`api/tts.ts`) for natural voices. Vercel's filesystem doesn't persist, so the hosted demo uses the **browser storage backend**: accounts, homes and records are kept in the visitor's browser, using the same `@ghartrack/core` logic. Use `docker compose up` for the full stack with server-side SQLite.

### API
All `/api/projects*` routes need `Authorization: Bearer <token>`, and a user can only see their own homes.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Health check |
| POST | `/api/auth/signup` · `/api/auth/login` | Create an account / sign in → `{ token, user }` |
| POST | `/api/auth/demo` | Fresh demo account with a sample home |
| GET/POST | `/api/tts` | Natural-voice status / synthesize speech (`{ text, lang }` → `audio/mpeg`) |
| GET/PATCH | `/api/auth/me` | Current user / update name & language |
| GET | `/api/projects` | List my homes |
| DELETE | `/api/projects/:id` | Delete a home |
| POST | `/api/projects` | Create a project from a design |
| POST | `/api/projects/demo` | Create the sample project |
| GET | `/api/projects/:id` | Project, design, milestones and entries |
| PUT | `/api/projects/:id/design` | Save a new design version (keeps milestone progress) |
| POST | `/api/projects/:id/entries` | Add confirmed records (+ optional photo) |
| DELETE | `/api/projects/:id/entries/:entryId` | Delete a record |
| PATCH | `/api/projects/:id/milestones/:mid` | Set a milestone's status |
| GET | `/api/photos/:file` | Serve a stored site photo |

### Environment variables (all optional)
| Var | Default | |
|---|---|---|
| `WEB_PORT` | `8080` | Host port for the web app (compose) |
| `PORT` | `8787` | API port |
| `DATA_DIR` | `./data` (`/data` in Docker) | SQLite database and photos |
| `LOG_LEVEL` | `info` | Fastify log level |
| `CORS_ORIGIN` | `*` | Allowed origin(s) |
| `CARTESIA_API_KEY` | — | Optional. Turns on natural voice replies via `/api/tts`; it is only ever read on the server. |
| `AUTH_SECRET` | auto-generated | Session signing key. If it isn't set, a random key is created on first start and stored in `DATA_DIR`, so nothing needs configuring. |

---

## Impact targets (to be validated in a pilot, not yet established results)
- Communicate the initial home-design requirements in **under 5 minutes**. The app times the voice brief and shows it ("Home brief captured by voice in 32 s").
- Log a construction update in **under 30 seconds**. The time is shown after every save ("logged in 14 s").
- Keep progress, materials, payments and photos **in one place** for the whole build.

## Limitations and safety
- Designs are **concepts**, not construction drawings. They have not been checked structurally or against local building bylaws. The app says so and recommends review by a licensed engineer or architect.
- Cost estimates use an indicative ~₹1,850/ft² tier-2 rate.
- Speech recognition quality depends on the browser's speech service. Indian-language recognition is best in Chrome or Edge.
- Accounts are email + password. Shared access for family members and read-only links for contractors are on the roadmap.

## License
MIT
