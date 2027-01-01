# Put the project online

The backend goes on Render and the frontend on Vercel.

## 1. Database

Create a PostgreSQL database, for example on Render, and copy its connection address.

## 2. Backend on Render

| Setting | Value |
| --- | --- |
| Root Directory | `adama-smart/backend` |
| Build Command | `npm install` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |

Environment variables:

| Name | Value |
| --- | --- |
| `DATABASE_URL` | The connection address from step 1 |
| `DATABASE_SSL` | `true` if the database requires an encrypted connection |
| `CORS_ORIGIN` | Your frontend address |
| `SESSION_SECRET` | Long random text |
| `TICKET_SIGNING_SECRET` | Different long random text |

Optional: `GEMINI_API_KEY` for the assistant, `GOOGLE_TRANSLATE_API_KEY`, and the payment keys in `backend/.env.example`.

**Without `DATABASE_URL`, data goes into a file on the server.** Unless the server has a persistent disk, that file is lost on every redeploy. Uploaded images and receipts are also files, so they need a persistent disk even with PostgreSQL.

Keep the service at one instance. See [DATABASE.md](DATABASE.md).

## 3. Frontend on Vercel

| Setting | Value |
| --- | --- |
| Root Directory | `adama-smart/frontend` |
| Framework Preset | Vite |
| Build Command | `npm run build` |
| Output Directory | `dist` |

`frontend/vercel.json` sends `/api` requests to the backend. Change the address there if your backend address changes. Add `VITE_GOOGLE_MAPS_API_KEY` to show the Google map.

## Before real users

- Change the password of every demo account, or suspend the accounts. The demo password is public.
- Replace the demo payment account numbers in the admin settings.
- Set up database backups.
