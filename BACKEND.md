# Run the first backend milestone

Use Node.js 24, npm and Docker with Linux containers. The repository includes the Supabase command line tool. Run these commands in the project directory.

```sh
npm ci
npm run db:local
npm run dev
```

The database command starts the local Supabase Postgres container on port 54322 and applies pending migrations. It creates a Git ignored `.env.local` with the local connection string if the file does not exist. It preserves an existing file. Check that `DATABASE_URL` points at the local project before submitting fictional requests. Keep credentials out of Git, screenshots and client bundles.

Open [the phone preview](http://localhost:3000) or [the catalogue](http://localhost:3000/api/examples). The local database starts empty. The app has no fictional seed or fallback cards. The research files contain candidate products that still need human checks.

## Try a request

Run these PowerShell commands in a second terminal. Use the local database only.

```powershell
$base = "http://localhost:3000"
$body = Get-Content -Raw tests/fixtures/fictional/request.json
Invoke-RestMethod "$base/api/lookup?barcode=0012345678905&market=MY"
$first = Invoke-RestMethod "$base/api/requests" -Method Post -ContentType "application/json" -Body $body
$again = Invoke-RestMethod "$base/api/requests" -Method Post -ContentType "application/json" -Body $body
$first.receipt -eq $again.receipt
Invoke-RestMethod "$base$($first.statusUrl)"
npm run worker:once
Invoke-RestMethod "$base$($first.statusUrl)"
```

On an empty queue the lookup returns `unknown`. The comparison returns `True`. The receipt starts at `pending`. Without the AI module the worker records `needs_attention`. The receipt stays valid. A valid provider result moves a fresh job to `awaiting_review`. Public lookup still returns `unknown`. The shopper never receives the private reason, source text or draft.

The worker takes the oldest available public job. It prints `idle` if none is available. Repeating a request in `needs_attention` reuses the receipt. The protected retry route is planned. Use a different test pack for a fresh request. Once the real provider is connected, use a checked pack and expect provider charges.

## Run the checks

```sh
npm test
npm run test:db
npm run typecheck
npm run build
npm start
```

Stop the development server before running the production server on the same port. The unit tests validate the contracts, dates, fixture signature, input errors and absent storage. The database tests require `npm run db:local`. They create and drop a uniquely named database on local Supabase Postgres. They ignore the app's `DATABASE_URL`.

The database suite runs the migration, SQL functions and Next.js route handlers. It tests concurrent submissions, isolation, lease recovery, redaction and a known lookup with zero provider calls. It inserts fictional revisions and simulates review outcomes only in the disposable database. The suite uses the local Supabase database roles, a minimal `auth.users` table, a mocked Auth response and injected research functions. It does not contact external providers. See the [team guide](INTERFACES.md) for the exact responses.

## Deployment configuration

Use a Next.js Node server and a separate scheduled Node worker against the same Supabase Postgres database. Apply the [migration](supabase/migrations/20261213050000_buildgood.sql) to the intended project before starting either process. The app uses a direct PostgreSQL connection. Keep the `buildgood` schema outside the Supabase Data API.

* Give both processes a server-only `DATABASE_URL` with TLS and permission to `SET ROLE service_role`. Use a dedicated server login. The app sets this role inside each transaction. No browser access or Supabase service API key is needed.
* Set `TRUSTED_CLIENT_IP_HEADER` on the web server only if the reverse proxy replaces that header with one verified IP address and blocks direct connections. Otherwise leave it empty. The database allows ten valid submissions per minute per hashed IP. Missing or invalid addresses share one limit.
* Install the worker dependencies with `npm ci`, including `tsx`. Supply `TAVILY_API_KEY` and `GEMINI_API_KEY` only to the worker. Have the scheduler run `npm run worker:once` every minute with a process limit of at least 100 seconds. One invocation handles one job. Concurrent invocations skip locked jobs. The provider timeout is 60 seconds. A crashed attempt loses its lease after 90 seconds. A stale token cannot write a result.
* For the next milestone, configure `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and verified Auth users. Map users in `buildgood.reviewers` to `reviewer` or `judge_sandbox`. The server checks the bearer token with Supabase Auth before loading the database role. The local database command starts Postgres only.
* Before publication, generate a dedicated Ed25519 key pair. Store `PUBLISHER_ED25519_PRIVATE_KEY` only on the publication server. Give frontend the separate raw public key in lowercase hex. The fictional test key cannot authenticate live cards.

The next milestone covers protected review, retry, publish, reject, signed history and an HTTPS preview. The [planned transaction rules](INTERFACES.md#planned-routes) cover row locks, the null-safe revision check and HTTP 409 for stale decisions.
