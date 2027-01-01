# How the project is built

| Part | Tools | Folder |
| --- | --- | --- |
| Frontend | React 19, TypeScript, Tailwind CSS 4, Vite | `frontend/` |
| Backend | Node.js, Express 4, TypeScript | `backend/` |
| Database | PostgreSQL 16 | `backend/database/` and `backend/src/database/` |
| Gate controller (optional) | Python | `edge-controller/` |

```text
Browser (React)
   |  requests to /api, live updates from /api/public/stream
   v
routes  ->  middleware  ->  controllers  ->  services
                                 |
                                 v
                        getDb() / saveDb()
                                 |
                                 v
                            PostgreSQL
```

## Folders

```text
adama-smart/
├── backend/
│   ├── database/migrations/    SQL files that create the tables
│   ├── data/                   Demo data and uploaded files
│   └── src/
│       ├── server.ts           Starts everything
│       ├── app.ts              Express setup
│       ├── config/             Environment settings and file paths
│       ├── routes/             Addresses, and who may use them
│       ├── controllers/        Read the request, send the answer
│       ├── services/           Station rules: booking, gates, parcels, fees
│       ├── middleware/         Sign-in checks, rate limits, CORS
│       ├── database/           PostgreSQL connection, loading, saving, demo data
│       ├── jobs/               Work that repeats, such as SOS escalation
│       ├── types/              Shape of every record
│       └── utils/              Small helpers: passwords, plates
├── frontend/
│   ├── public/                 Icons, videos, images
│   └── src/
│       ├── App.tsx             Chooses which page to show
│       ├── features/           One folder per topic: each page with its own parts
│       ├── components/ui/      Shared buttons, tables, forms, cards, pop-ups
│       ├── components/layout/  Footer, offline message, install button
│       ├── hooks/              Online status, app install
│       ├── i18n/               Translations
│       ├── lib/                API client and helpers
│       └── types/              Shape of every record
├── edge-controller/            Python program for the gate hardware
├── docs/                       This documentation
└── docker-compose.yml          PostgreSQL for local development
```

## Example: a passenger holds a seat

1. The React page sends `POST /api/booking/holds`.
2. `routes/booking.routes.ts` applies the rate limit and calls `createSeatHold`.
3. `controllers/booking.controller.ts` checks the trip, name and phone number.
4. `services/booking.service.ts` finds the free seats.
5. The controller adds the hold to the data and calls `saveDb(db)`.
6. PostgreSQL stores the change. Only then does the passenger get the answer.
7. Every open browser receives the new seat count.

## Add a new feature

1. Add the record shape in `backend/src/types/models.ts`.
2. If it needs new columns, follow "Change a table" in [DATABASE.md](DATABASE.md).
3. Write the function in a controller. Put rules that several controllers share in a service.
4. Add the address in the matching file in `routes/`.
5. Call it from `frontend/src/lib/api.ts` and use it in a page inside `frontend/src/features/`.
6. Run `npm run lint` to check for mistakes.

## Frontend pages

| Folder in `features/` | What is inside |
| --- | --- |
| `home` | Top banner and city traffic board |
| `departures` | Check Live Departures |
| `booking` | Bus details, seat choice, payment, ticket |
| `passenger` | Passenger area: search, station, profile |
| `station-map` | City map and indoor map |
| `cities` | City list, city page, city management |
| `news` | Public news and the news editor |
| `parcels` | Parcel workspace for staff |
| `gate` | Gate scanner, gate display board, QR camera |
| `driver` | Driver page, wallet, exit ticket |
| `police` | Road check and SOS |
| `admin` | Company dashboard, control center, tariffs |
| `finance` | Exit fees, finance, payment review |
| `auth` | Passenger and staff sign-in |
| `help` | Help center and assistant |

Files in the same folder import each other with `./`. Everything else uses `@/`, which means `frontend/src/`.

## Shared components

Use these for every new screen, so that all pages look the same:

```tsx
import { Button, Card, Input, Label, Table } from '@/components/ui';

<Button>Save</Button>
<Button variant="secondary" size="sm">Cancel</Button>
<Button variant="danger">Delete</Button>
<Button variant="ghost" size="icon" aria-label="Close"><X className="size-4" /></Button>
```

| Component | Use it for |
| --- | --- |
| `Button` | Every action. `variant`: primary, secondary, dark, success, warning, danger, dangerOutline, ghost, link. `size`: sm, md, lg, icon, iconLg |
| `TabButton` | Tabs and filters. Set `active` on the selected one |
| `Table`, `TableHead`, `TableBody`, `TableRow`, `TableHeader`, `TableCell` | Every table |
| `Input`, `Select`, `Textarea`, `Checkbox`, `Label` | Every form |
| `Card` | White box around content |
| `Modal` | Dark background behind a pop-up. Put a `Card` inside |
| `StatusText` | Status with an icon, such as "Verified" |

- To change how all buttons look, edit `components/ui/Button.tsx`. The other components work the same way.
- To change the main colour of the shared components, edit `--color-primary` in `src/index.css`.
- Use `className` only for position and width, such as `w-full` or `mt-4`.
- A `Button` inside a form sends the form. Add `type="button"` when it should not.

Some parts keep their own design on purpose: the home banner, top menu, footer, seat picker, gate display board and passenger sign-in.

## Good to know

- **Gate hardware is not connected yet.** The Python controller calls addresses that start with `/api/v1/`. The backend uses `/api/`, so the two need to be matched before using real gates.
- **These components are not used by any page:** `PoliceDashboard` (with `PoliceRoadCheckPanel`), `PassengerSosModal`, `IndoorStationMap`, `VehicleOccupancyBoard`, `QrTicketCard`, `ParcelPortal` (only one helper in its file is used), `HeroCanvasAnimation` and `DaylightSceneBackground`.
