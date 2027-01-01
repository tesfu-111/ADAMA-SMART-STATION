# Adama Smart Station

> Your Station. Your Journey. Your Safety.

A bus station management system for Adama, Ethiopia. It connects passengers, drivers, transport companies, station staff and police.

| Part | Tools | Folder |
| --- | --- | --- |
| Frontend | React 19, TypeScript, Tailwind CSS 4, Vite | [`frontend/`](frontend/) |
| Backend | Node.js, Express 4, TypeScript | [`backend/`](backend/) |
| Database | PostgreSQL 16 | [`backend/database/`](backend/database/) |
| Gate controller (optional) | Python | [`edge-controller/`](edge-controller/) |
| Documentation | | [`docs/`](docs/) |

## Quick start

You need Node.js 20 or newer and Docker Desktop.

1. Create the three `.env` files and set the database password. [SETUP.md](docs/SETUP.md) shows how.
2. Install, and start PostgreSQL:

   ```bash
   npm run install:all
   npm run db:start
   ```

3. Start the backend and the frontend in two terminals:

   ```bash
   npm run dev:backend
   ```

   ```bash
   npm run dev:frontend
   ```

4. Open http://localhost:5173.

## Commands

| Command | What it does |
| --- | --- |
| `npm run install:all` | Installs backend and frontend packages |
| `npm run db:start` | Starts PostgreSQL |
| `npm run db:stop` | Stops PostgreSQL and keeps the data |
| `npm run dev:backend` | Starts the backend on port 5000 |
| `npm run dev:frontend` | Starts the frontend on port 5173 |
| `npm run lint` | Checks the code for type errors |
| `npm run build:frontend` | Builds the frontend for production |

## Documentation

[Setup](docs/SETUP.md) · [Architecture and folders](docs/ARCHITECTURE.md) · [Database](docs/DATABASE.md) · [API](docs/API.md) · [Deployment](docs/DEPLOYMENT.md) · [Gate hardware](docs/hardware/)
