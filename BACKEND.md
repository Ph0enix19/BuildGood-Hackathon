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

Run these PowerShell commands in a second terminal with a local database and no live provider keys. A pending submission starts research automatically. With live credentials and the research module installed, a submission can incur provider charges.

```powershell
$base = "http://localhost:3000"
$body = Get-Content -Raw tests/fixtures/fictional/request.json
Invoke-RestMethod "$base/api/lookup?barcode=0012345678905&market=MY"
$first = Invoke-RestMethod "$base/api/requests" -Method Post -ContentType "application/json" -Body $body
$again = Invoke-RestMethod "$base/api/requests" -Method Post -ContentType "application/json" -Body $body
$first.receipt -eq $again.receipt
Invoke-RestMethod "$base$($first.statusUrl)"
```

On an empty queue the lookup returns `unknown`. The comparison returns `True`. The receipt starts at `pending`. Without the AI module the worker records `needs_attention`. The receipt stays valid. A valid provider result moves a fresh job to `awaiting_review`. Public lookup still returns `unknown`. The shopper never receives the private reason, source text or draft.

In a Next.js request, `after()` runs one worker for that pending receipt after the response. Duplicate callbacks compete for the same atomic database claim. A callback skips a job that has already started or belongs to a published pack. Lookup, rate limits and other submission statuses never schedule a worker. A reviewer can [retry](INTERFACES.md#frontend-and-backend) a job in `needs_attention` with its original receipt.

The optional local command `npm run worker:once` claims the oldest available public job or recovers an expired lease. It prints `idle` when the queue has no eligible work. The web callbacks only claim pending jobs. If a callback never starts, a repeat submission can schedule the pending job again. If a process dies after claiming a job, the lease expires after 90 seconds. Recovery of expired leases requires a queue runner. Vercel has no scheduled sweep in this setup.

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

The deployment target is Vercel Hobby with Fluid Compute in Singapore, `sin1`. Both POST routes declare `maxDuration = 300` seconds. The backend owner must review and apply the [research callback migration](supabase/migrations/20261213062500_research_callbacks.sql) after the [original migration](supabase/migrations/20261213050000_buildgood.sql) and before deploying these routes. Keep the `buildgood` schema outside the Supabase Data API.

* Give the Vercel server functions a server-only `DATABASE_URL` with TLS and permission to `SET ROLE service_role`. Use a dedicated server login. The app sets this role inside each transaction. No browser access or Supabase service API key is needed.
* Set `TRUSTED_CLIENT_IP_HEADER` on the web server only if the reverse proxy replaces that header with one verified IP address and blocks direct connections. Otherwise leave it empty. The database allows ten valid submissions per minute per hashed IP. Missing or invalid addresses share one limit.
* Supply `TAVILY_API_KEY` and `GEMINI_API_KEY` as server secrets on Vercel. The build resolves `@buildgood/research` to `src/research/index.ts` when present. Otherwise it bundles a fallback that returns `provider_unavailable`. Rebuild after merging the provider. The worker allows 60 seconds per provider call. A stale attempt token cannot write a result.
* For retry, configure `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and verified Auth users. The server checks the bearer token with Supabase Auth and requires the `reviewer` role in `buildgood.reviewers`. The local database command starts Postgres only.
* Before publication, generate a dedicated Ed25519 key pair. Store `PUBLISHER_ED25519_PRIVATE_KEY` only on the publication server. Give frontend the separate raw public key in lowercase hex. The fictional test key cannot authenticate live cards.

The next milestone covers protected draft review, publish, reject, signed history and an HTTPS preview. The [planned transaction rules](INTERFACES.md#planned-routes) cover row locks, the null-safe revision check and HTTP 409 for stale decisions.
