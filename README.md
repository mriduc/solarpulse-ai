# SolarPulse AI

SolarPulse AI is a full-stack demo operations platform for SunGrid Energy, a fictional renewable energy operator. It brings plant generation, inverter condition, performance alerts, maintenance work, and estimated revenue impact into one workspace.

**All included records are simulated demo data. The app does not connect to live solar equipment.** Performance monitoring uses transparent threshold rules and database readings; it is not a trained predictive maintenance model.

## Problem and objectives

Solar operations teams need to see which sites and assets are underperforming, understand the energy shortfall, and coordinate follow-up work. SolarPulse demonstrates those workflows with relational records, backend calculations, role-aware access, and clear operational screens.

## Features

- JWT login, registration, logout, bcrypt password hashing, Admin and Asset Manager roles.
- Portfolio overview with backend-calculated KPIs, generation trends, plant comparisons, asset health, alerts, work orders, and a data-backed assistant fallback.
- Solar plant and inverter inventories, search, status filtering, and detail pages.
- Rule-based deviation classification: up to 5% normal, above 5% through 10% warning, above 10% critical. These are illustrative demo thresholds, not universal solar standards.
- Alert status updates, assignment field in the API, and duplicate-condition-friendly schema key.
- Maintenance ticket creation, priority, due date, plant and inverter association, and status updates.
- Revenue estimates using positive energy shortfall multiplied by an assumed INR/kWh tariff. The result is an estimate, not audited financial loss.
- Date-filtered report records and CSV export.
- Responsive layout and empty/loading/error states.

## Technology and architecture

- Client: React, Vite, JavaScript, Tailwind CSS, React Router, Recharts, Lucide React, Axios.
- API: Node.js, Express, Zod, JWT, bcryptjs.
- Persistence: MySQL 8 with foreign keys and indexes.
- Optional AI: `OPENAI_API_KEY` is reserved for a server-side provider integration. The current assistant is a deterministic, database-backed fallback and works without an API key.

The React client calls `/api`. Vite proxies those calls to Express in development. Express verifies JWTs, checks roles, queries MySQL, and calculates analytics. Credentials and secrets are supplied through environment variables.

## Database schema

`server/schema.sql` creates `users`, `solar_plants`, `user_plants`, `inverters`, `generation_readings`, `performance_alerts`, `maintenance_tickets`, `technicians`, `electricity_tariffs`, and `activity_logs`. Plant-to-inverter and inverter-to-reading relationships are one-to-many. User-to-plant assignments are many-to-many. Alerts and work orders can reference a plant, inverter, and assigned user.

Rule thresholds can be adjusted with `WARNING_THRESHOLD_PCT` and `CRITICAL_THRESHOLD_PCT` in `.env` (defaults: 5 and 10). `server/seed.js` creates two demo accounts, three plants, 18 inverters, 30 days of deterministic simulated generation readings, nine alerts, nine tickets, and a default INR 5/kWh tariff. Demo inserts run in a transaction and the script skips seeding when users already exist.

## Requirements

- Node.js 20 or newer
- MySQL 8

## Setup

1. Install dependencies: `npm install`.
2. On macOS with Homebrew MySQL 8.4, start and check the service:

   ```sh
   brew services start mysql@8.4
   mysqladmin --socket=/tmp/mysql.sock ping
   ```

   Create a database and scoped user in MySQL (replace the password with a unique local secret):

   ```sql
   CREATE DATABASE solarpulse CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'solarpulse_app'@'127.0.0.1' IDENTIFIED BY 'replace-with-a-unique-password';
   GRANT ALL PRIVILEGES ON solarpulse.* TO 'solarpulse_app'@'127.0.0.1';
   FLUSH PRIVILEGES;
   ```

3. Copy `.env.example` to `.env`; set `DB_USER`, `DB_PASSWORD`, `DB_NAME`, and a long random `JWT_SECRET`. For a Homebrew MySQL 8.4 server using `caching_sha2_password`, set `DB_SERVER_PUBLIC_KEY` to the server’s trusted `public_key.pem` path, or configure a verified TLS connection. The driver pins this key; it does not enable public-key retrieval.
4. Initialize tables and demo data: `npm run seed`.
5. Start client and API: `npm run dev`.
6. Open the Vite URL shown in the terminal (usually `http://localhost:5173`). The API listens on port 4000.

To serve the built client separately, run `npm run build`, then `npm start` for the API. In production, serve the built `dist/` through a static host or reverse proxy and route `/api` to Express. Configure TLS, a strong JWT secret, restricted CORS, database backups, and managed secrets for deployment.

## Public demo deployment

The repository includes `vercel.json` for the Vite static client and `railway.json` for the Express API. A low-cost split deployment is Vercel Hobby for the frontend and Railway Free for the API plus its MySQL service. Railway's Free plan includes a monthly usage credit and sleeps services when idle; it is suitable for an interview demo, not an uptime guarantee. If service usage exceeds the free allowance, Railway can pause workloads until the credit resets. Review current [Vercel Hobby limits](https://vercel.com/docs/plans/hobby) and [Railway pricing](https://docs.railway.com/pricing/faqs) before provisioning.

1. Create a Railway project and add a MySQL service. Add the app service from this GitHub repository, with the root directory `/`, start command `npm start`, and health check `/api/health`. Keep the API and MySQL in the same Railway project so the API can use the MySQL private host.
2. Set API variables in Railway's service settings: `PORT` is assigned by Railway; `NODE_ENV=production`; `JWT_SECRET` must be a new random value with at least 32 characters; `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` should reference the MySQL service's private connection values. Set `CORS_ORIGINS` to the exact Vercel production origin once it is known (for example `https://your-project.vercel.app`). Do not set `DB_SERVER_PUBLIC_KEY` unless the provider supplies a trusted key file. Do not set an OpenAI key; the assistant works with the database-backed rules.
3. Deploy the API and verify `https://<railway-domain>/api/health` returns `ok: true`. In the Railway API service, run the one-time command `npm run seed` against the new database. It creates the schema and deterministic demo rows only when the `users` table is empty. Confirm 3 plants, 18 inverters, 540 readings, 9 alerts, and 9 tickets before exposing the demo.
4. Import the repository into Vercel as a Vite project. Use build command `npm run build`, output directory `dist`, and set `VITE_API_URL=https://<railway-domain>/api`. Deploy, then set Railway `CORS_ORIGINS` to the exact Vercel production origin and redeploy/restart the API.
5. Verify the public health endpoint, sign in with the demo accounts below, and test the live flows. The seeded Admin credentials are public demo credentials: anyone who knows them can perform Admin actions against the demo database. Use only simulated data, never personal or customer data. Rotate/reseed the demo database if its state needs restoring.

The frontend uses Vercel's SPA rewrite for browser routes. Local development remains unchanged: leave `VITE_API_URL` blank and Vite proxies `/api` to localhost. To deploy updates, push to `main`; Vercel and Railway can build from the connected repository. Check both provider deployment logs and the API health endpoint after each release. For a manual restart, use **Redeploy** in each provider dashboard; restart the Railway API after changing environment variables.

Cloud provisioning is not automated by the repository. Do not put provider credentials in GitHub or in this file. The live public URL should be added here after an actual deployment has passed the live verification checklist.

## Demo logins

Seed-only demo credentials (do not reuse for production):

- Admin: `admin@sungrid.demo` / `SunGridDemo!26`
- Asset Manager: `manager@sungrid.demo` / `AssetDemo!26`

These are generated by the local seed script and are not embedded as production authentication defaults. Registration creates Asset Manager users.

## API documentation

All endpoints are prefixed with `/api`. Protected routes use `Authorization: Bearer <JWT>`. JSON errors use `{ "error": "..." }`.

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/auth/register`, `/auth/login` | Public | Create Asset Manager account or sign in |
| GET | `/auth/me` | Signed in | Current account |
| GET/POST | `/plants` | Signed in / Admin | List or create plants |
| GET/PUT/DELETE | `/plants/:id` | Signed in / Admin for writes | Plant detail, update, delete |
| GET/POST | `/inverters` | Signed in / Admin | List or create inverters |
| GET/PUT/DELETE | `/inverters/:id` | Signed in / Admin for writes | Inverter detail, update, delete |
| GET | `/analytics/overview` | Signed in | Dashboard KPIs, trends, portfolio summaries |
| GET | `/analytics/generation?days=30` | Signed in | Date-bounded generation data |
| GET | `/analytics/performance` | Signed in | Seven-day inverter deviations |
| POST | `/analytics/run-detection?plant_id=1` | Admin | Reconcile a plant’s latest readings into deduplicated alerts and resolve normal conditions; omit the filter to check all plants |
| GET | `/analytics/revenue-impact` | Signed in | Daily plant shortfalls and estimated INR impact |
| GET/POST | `/alerts` | Signed in / Admin | List or create alert |
| PUT | `/alerts/:id` | Signed in | Update status and/or assigned user |
| GET/POST | `/maintenance` | Signed in | List or create work order |
| PUT | `/maintenance/:id` | Signed in | Update ticket fields (Asset Manager can update status only) |
| DELETE | `/maintenance/:id` | Admin | Delete a work order |
| GET | `/tariffs` | Signed in | List assumed tariffs |
| PUT | `/tariffs/:id` | Admin | Update tariff |
| GET | `/reports?from=YYYY-MM-DD&to=YYYY-MM-DD` | Signed in | Report rows for CSV export |
| POST | `/ai/ask` | Signed in | Data-backed rule-based assistant fallback |
| GET | `/users` | Admin | Workspace user list |
| GET | `/health` | Public | API and DB health |

Pagination is currently capped with bounded list sizes rather than cursor pagination. Search and status filters are supported on plant, inverter, alert, and ticket lists where exposed by the API.

## Testing

Run `npm test` for calculation tests plus MySQL-backed integration tests. The integration suite requires the configured database and verifies both seeded logins, scoped access, CRUD, calculations, alert deduplication/escalation/resolution, dashboard totals, revenue, reports, and the assistant. Run `npm run build` for a production client build. The frontend was also checked in a browser for login, plant and inverter editing, maintenance create/delete confirmation, empty state, populated CSV download, and clean console logs.

## Screenshots

No screenshots are bundled. Run the app locally and capture the overview and detail pages after seeding.

## Known limitations

- No live telemetry connector, time-series ingestion worker, or external equipment integration.
- The assistant uses a limited set of server-side rules; an OpenAI provider is not wired in this initial implementation.
- Demo readings are generated once at seed time and do not roll forward automatically.
- No PDF export, technician directory UI, or plant assignment editor. Admins can manage plant and inverter CRUD from their lists; destructive actions ask for confirmation. The user screen is currently read-only.
- Alert reconciliation runs when an Admin selects “Run anomaly check” in Performance Analytics. A scheduled ingest-time reconciliation job should be added before operational use.
- Date filtering and bounded list responses are basic; larger production portfolios need stronger pagination and reporting indexes.
- Account registration creates a user account, but plant assignment is an Admin-managed database/API concern in this initial version.

## Future improvements

Add validated telemetry ingestion, configurable threshold records and alert reconciliation, user and plant assignment management, audit-friendly tariff history, AI provider integration with citations to record IDs, notification delivery, PDF reporting, and integration tests against disposable MySQL.
