# Adama Smart Station — Frontend (Vercel Ready)

Latest React + Vite + Tailwind CSS + Google Maps frontend including:
- Interactive **City Station Map** (Adama hub + all 11 destination cities + live GPS buses)
- All-day **Top 10 Cities Entry & Exit** traffic board
- `#4FB3DA` primary action button theme across all portals
- Passenger portal, Live Departures, Gate QR Scanner, Control Center, Admin, Driver, Police, and Parcel views
- Includes `vercel.json` SPA rewrites

## Deploy on Vercel

1. Push this `frontend/` folder to a Git repository (or deploy from the monorepo with Root Directory set to `frontend`).
2. Import the project on Vercel:
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Set Environment Variables in Vercel:
   - `VITE_API_BASE_URL` = your Render backend URL (no trailing slash, e.g. `https://adama-smart-station-backend.onrender.com`)
   - `VITE_GOOGLE_MAPS_API_KEY` = your Google Maps JavaScript API key (restricted to your Vercel domain)
4. Redeploy after adding environment variables so Vite embeds them into the build.

## Local Development

```bash
cp .env.example .env
npm install
npm run dev
```

Runs on `http://localhost:5173` and proxies `/api` to `VITE_API_PROXY_TARGET` (default `http://localhost:5000`).
