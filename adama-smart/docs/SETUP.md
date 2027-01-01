# Run the project on your computer

## You need

- Node.js 20 or newer
- Docker Desktop, for PostgreSQL. You can also use a PostgreSQL you already have.

Run every command from the `adama-smart` folder. If PowerShell blocks `npm`, type `npm.cmd` instead.

## 1. Create the settings files

Copy each example file to a new file named `.env` in the same folder:

| Copy this | To this | Used by |
| --- | --- | --- |
| `.env.example` | `.env` | PostgreSQL container |
| `backend/.env.example` | `backend/.env` | Backend |
| `frontend/.env.example` | `frontend/.env` | Frontend |

Then change these values:

- `PGPASSWORD` in `.env`: choose a password with letters and numbers only.
- `DATABASE_URL` in `backend/.env`: replace `CHANGE_ME_DB_PASSWORD` with the same password.
- `SESSION_SECRET` and `TICKET_SIGNING_SECRET` in `backend/.env`: use long random text.

Git ignores the `.env` files. Never share them.

## 2. Install

```bash
npm run install:all
```

## 3. Start

```bash
npm run db:start
```

Then open two terminals:

```bash
npm run dev:backend
```

```bash
npm run dev:frontend
```

Open the address the frontend prints, usually http://localhost:5173. If that port is busy, Vite picks the next one.

On the first start the backend creates the tables and imports the demo data from `backend/data/station_store.json`.

## Demo accounts

All demo accounts use the password `Adama2026!`.

| Role | Email |
| --- | --- |
| Super admin | `superadmin@adama-demo.et` |
| Station admin | `station@adama-demo.et` |
| Station employee | `employee@adama-demo.et` |
| Company admin | `company@adama-demo.et` |
| Driver | `driver@adama-demo.et` |
| Passenger | `passenger@adama-demo.et` |
| City police | `police@adama-demo.et` |
| Traffic police | `traffic@adama-demo.et` |

The super admin and station admin also need an authenticator app such as Google Authenticator. The first sign-in shows the setup code.

## Common problems

| Message | What to do |
| --- | --- |
| `Server could not start: ... ECONNREFUSED` | PostgreSQL is not running. Start Docker Desktop, then run `npm run db:start` |
| `password authentication failed` | The passwords in `.env` and `backend/.env` are different. The container keeps the password from its first start, so changing `.env` later does not change it |
| `EADDRINUSE` on port 5000 | Another program uses the port. Close it, then start the backend again |
| `DATABASE_URL is not set` | The backend is saving to the JSON file, not PostgreSQL. Set `DATABASE_URL` in `backend/.env` |
