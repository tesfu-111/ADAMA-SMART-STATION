# Adama Smart Station — Backend (Render Ready)

Standalone Node.js + Express + TypeScript API powering:
- Public live station feed, schedules, fares, and Server-Sent Events (`/api/public/stream`)
- Top 10 cities daily vehicle entry/exit aggregation
- Gate QR scanner verification, offline sync, and barrier control
- Passenger reservations, parcels, news, admin/control center, driver, and police portals
- Health checks at `GET /` and `GET /api/health`

## Deploy on Render

1. Push this `backend/` folder to a Git repository (or deploy from the monorepo with Root Directory set to `backend`).
2. Create a new **Web Service** on Render (or use the included `render.yaml` Blueprint):
   - **Runtime:** Node (20+)
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
3. Set Environment Variables in Render:
   - `NODE_ENV` = `production`
   - `CORS_ORIGIN` = your deployed Vercel frontend URL (comma-separated if multiple, e.g. `https://your-app.vercel.app,http://localhost:5173`)
   - `SESSION_SECRET` = strong random secret
   - `TICKET_SIGNING_SECRET` = strong random secret
   - Optional: `GEMINI_API_KEY`, `TELEBIRR_API_KEY`, `TELEBIRR_SECRET_KEY`, `CBE_BIRR_API_KEY`, `CBE_BIRR_SECRET_KEY`, `CHAPA_SECRET_KEY`, `CHAPA_WEBHOOK_SECRET`

## Local Development

```bash
cp .env.example .env
npm install
npm run dev
```

Runs on `http://localhost:5000` by default.
