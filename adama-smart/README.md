# Adama Smart Station

> Your Station. Your Journey. Your Safety.

Adama Smart Station is a transportation and passenger information management platform for public transport in Adama, Ethiopia, connecting passengers, drivers, transport companies, station administrators, and police.

---

## Technology Stack & Tools

| Layer | Technology / Tools | Location |
| --- | --- | --- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4 | `frontend/` |
| **Backend** | Node.js (>= 20), Express, TypeScript (`tsx`) | `backend/` |
| **Database** | PostgreSQL 16 (SQL schemas & RLS policies) | `database/` |
| **Edge Gate Controller** | Python 3 (optional hardware gate controller) | `edge-controller/` |
| **Documentation** | Architecture, API, hardware wiring, deployment | `docs/` |

---

## Project Structure

```text
adama-smart/
├── backend/                  # Express + TypeScript API server (port 5000)
│   ├── data/                 # Local fallback seed store
│   ├── server/               # Database, auth, exit fees, city routes, translation
│   ├── src/                  # Shared types & API helpers
│   ├── .env.example          # Backend environment template (includes DB password)
│   ├── package.json
│   └── server.ts
├── frontend/                 # Vite + React + TypeScript web app (port 5173)
│   ├── public/assets/media/  # Station & city media assets
│   ├── src/                  # Components, hooks, i18n (en/om/am), API client
│   ├── .env.example          # Frontend environment template
│   ├── package.json
│   └── vite.config.ts
├── database/                 # PostgreSQL schema & migration scripts
│   ├── 001_schema.sql
│   ├── 002_rls_policies.sql
│   └── 003_automatic_gate_access_control.sql
├── edge-controller/          # Optional Python hardware gate controller
├── docs/                     # System & API documentation
├── docker-compose.yml        # Isolated PostgreSQL container setup
├── .env.example              # Root environment template (includes DB password)
└── package.json              # Workspace scripts
```

---

## Quick Start

### 1. Configure Environment & Database Password

Copy `.env.example` to `.env` (and `backend/.env.example` to `backend/.env`, `frontend/.env.example` to `frontend/.env`) and replace `CHANGE_ME_DB_PASSWORD` with your chosen PostgreSQL password:

```env
PGHOST=localhost
PGPORT=5432
PGDATABASE=adama_smart_station
PGUSER=adama_admin
PGPASSWORD=CHANGE_ME_DB_PASSWORD
DATABASE_URL=postgresql://adama_admin:CHANGE_ME_DB_PASSWORD@localhost:5432/adama_smart_station
```

### 2. Start PostgreSQL

**Option A — Using Docker (recommended, keeps your host system clean):**

```bash
docker compose up -d
```

This automatically creates the `adama_smart_station` database and runs all SQL scripts in `database/` on first startup.

**Option B — Existing local PostgreSQL:**

```bash
psql -U adama_admin -d adama_smart_station -f database/001_schema.sql
psql -U adama_admin -d adama_smart_station -f database/002_rls_policies.sql
psql -U adama_admin -d adama_smart_station -f database/003_automatic_gate_access_control.sql
```

### 3. Install Dependencies

```bash
npm run install:all
```

### 4. Run Backend & Frontend

Open two terminals:

```bash
# Terminal 1 — Backend API (http://localhost:5000)
npm run dev:backend

# Terminal 2 — Frontend App (http://localhost:5173)
npm run dev:frontend
```

### 5. Type-Check & Build

```bash
npm run lint
npm run build:frontend
```
