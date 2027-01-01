# Backend

Node.js, Express and TypeScript API for Adama Smart Station. Data is stored in PostgreSQL.

```bash
npm install
npm run dev
```

It runs on http://localhost:5000. Copy `.env.example` to `.env` first.

| Folder | What it holds |
| --- | --- |
| `database/migrations/` | SQL files that create the tables |
| `data/` | Demo data and uploaded files |
| `src/routes/` | Addresses, and who may use them |
| `src/controllers/` | Read the request, send the answer |
| `src/services/` | Station rules |
| `src/database/` | PostgreSQL connection, loading and saving |

More: [setup](../docs/SETUP.md), [architecture](../docs/ARCHITECTURE.md), [database](../docs/DATABASE.md), [API](../docs/API.md), [deployment](../docs/DEPLOYMENT.md).
