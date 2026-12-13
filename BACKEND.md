# BuildGood backend

## Local setup

Use Node.js 24, npm and Docker with Linux containers. Work in a local checkout with no hosted secrets. The repository includes the Supabase command line tool. Install dependencies with `npm ci`.

If the local BuildGood Postgres container already runs on port 54322, go straight to the [isolated demonstration](#isolated-demonstration). The test suite creates its own databases. It does not need migrations applied to the existing local database.

For a new local development database, run these commands in a dedicated checkout.

```sh
npm run db:local
npm run dev
```

The database command starts the local Supabase Postgres container and applies pending local migrations. It writes a local `DATABASE_URL` to the ignored `.env.local` only if the file does not exist. Check the target before starting Next.js. Never use a hosted connection or production keys for local testing. This command starts Postgres only. Interactive review requires local Supabase Auth and local reviewer assignments. The automated demonstration supplies both in isolation.

Open [the catalogue](http://localhost:3000/api/examples). A new database has no public cards. Two fictional drafts exist only in the judge sandbox.

## Isolated demonstration

With local Docker Postgres running, run the following command in the project directory.

```sh
node --import tsx --conditions=react-server --test tests/database/review.test.ts
```

The [review tests](tests/database/review.test.ts) call the actual route handlers. They use a new database, apply every migration in filename order and remove only that database afterward. They use mocked Supabase Auth, a local `auth.users` table, disposable Ed25519 keys and an injected research function. No browser, hosted account, signing secret or live research provider is needed.

1. The publication test looks up fictional barcode `0012345678905` in Malaysia. It submits a request, stores a private draft and checks the reviewer's edited finding.
2. It publishes with a null base. It checks the receipt link, repeat lookup, expired evidence label and absence of further research. It verifies the signature, detects tampering and follows two corrections.
3. The rejection test reopens the original evidence after a fresh request. Other tests race decisions and force failures during signing and after the database pointer update.
4. The judge test publishes and corrects one fictional draft, rejects another and compares every public pack, job, draft and revision with the original records.

Run the complete checks with a local database and no hosted credentials.

```sh
npm test
npm run test:db
npm run typecheck
npm run build
```

The database suites ignore the application's `DATABASE_URL`. They check the local host and port before creating their databases. Next.js reads local environment files during its build. Use a clean local checkout for the build.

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

## Reviewer authentication

Use Supabase email and password sign-in. Send `Authorization: Bearer <access_token>` on every review request. The server calls `/auth/v1/user` using `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. It looks up the verified user ID in `buildgood.reviewers`. Role `reviewer` selects public records. Role `judge_sandbox` selects sandbox records. Client headers, parameters and body fields cannot grant permissions. Postgres checks the role again for private reads and decisions.

See the [exact request and response examples](INTERFACES.md#protected-review). Public receipts contain the status and receipt only, plus a card URL after publication. The server marks responses private and disables caching.

## Publication, rejection and correction

1. Fetch `GET /api/review`. Open a pack with `GET /api/review/{packId}`. Compare the proposed rows, passages, fetched text and mismatch flags. A failed public job can use the existing retry route.
2. For a first publication, send the draft ID, `expectedRevision: null` and five reviewed findings to `POST /api/review/{packId}/publish`. The server sets the publisher to `BuildGood`. It signs no approval note.
3. To reject a draft, send its ID, expected revision and private reason to `POST /api/review/{packId}/reject`. Rejection preserves the draft and any previous card. A shopper can resubmit an unpublished pack. A reviewer can reopen the old job with `?jobId={uuid}`.
4. To correct a published card, open its detail and edit `currentRevision.findings`. Send `draftId: null`, the current `expectedRevision`, the edited findings and a public `reason` to the publish route. This path creates no research job. The server reads the prior digest from the locked pack's current revision.

The server holds one Postgres transaction through signing. The decision function locks the pack first and the associated job second. It checks the reviewer role, draft ownership and job status. It compares `latest_revision_id IS NOT DISTINCT FROM expected_revision`. A stale or ineligible decision returns HTTP 409 with `currentRevision`. Reload the detail before editing again.

Publication writes the immutable revision, moves the pack pointer and closes the associated job together. A signing error or failed write rolls back the transaction. Publication and rejection never schedule research.

## Signing and history

Use the existing server secret `PUBLISHER_ED25519_PRIVATE_KEY`. It contains a single line of standard Base64 representing an Ed25519 PKCS#8 DER private key. Keep it off the client. Missing, malformed and wrong algorithm keys fail publication with HTTP 503. Public publication has no fallback key. Frontend already has the trusted raw public key as 64 lowercase hexadecimal characters.

The signer validates the complete `Revision` and serializes it with RFC 8785. It computes SHA-256 over the canonical UTF-8 bytes and signs the raw 32-byte digest with Ed25519. Postgres stores the exact canonical text, lowercase digest and binary signature. The [download route](INTERFACES.md#public-signed-download) returns standard padded Base64 for the signature. It finds the immediate successor by matching its signed prior digest within the same public pack. It never rewrites signed text. Lookup alone adds freshness labels.

## Judge sandbox

The seed migration creates two manual drafts with fictional names, passages and reserved `example.invalid` URLs. Each has one proposed manufacturer claim and a flagged mismatch. The judge can publish one, correct it and reject the other. The judge account shares persistent sandbox state across sessions. The seed runs once. Use the isolated demonstration to replay both decisions without changing shared records.

Each sandbox publication uses a fresh disposable Ed25519 key and the publisher name `Fictional judge sandbox`. The server discards the key. The public key supplied to Frontend cannot authenticate those signatures. The judge can inspect the current revision through protected detail. Public downloads, receipts, examples and lookup exclude sandbox records. The public worker and retry endpoint cannot run sandbox research.

## Deployment and migrations

Four timestamped SQL migrations define the `buildgood` schema, worker callbacks, protected review transactions, and the two pre-seeded judge sandbox examples:

1. [20261213050000_buildgood.sql](supabase/migrations/20261213050000_buildgood.sql) creates the private `buildgood` schema, tables, Row Level Security policies, lookup and submission RPCs, and worker lease functions.
2. [20261213062500_research_callbacks.sql](supabase/migrations/20261213062500_research_callbacks.sql) adds targeted receipt claims and reviewer retry RPCs.
3. [20261213090000_review_publication.sql](supabase/migrations/20261213090000_review_publication.sql) adds private rejection notes, review and successor indexes, scoped reads, and atomic publish/reject transactions.
4. [20261213090100_judge_sandbox.sql](supabase/migrations/20261213090100_judge_sandbox.sql) seeds the two fictional judge sandbox drafts without altering Auth or reviewer assignments.

### Production safety review

The [upgrade tests](tests/database/upgrade.test.ts) start with the two frozen migrations on local Docker Postgres. They preserve an existing signed download, reviewer assignments and an active worker lease through the upgrade. They also check that a judge cannot wait on a public pack lock. The tests cover two conflicts that the original schema permits. The review did not inspect production data.

Before applying either file, confirm that the migration history ends at `20261213062500`. Run this read-only query with a role that can see all rows in the private schema.

```sql
select
  (select count(*) from (
    select 1 from buildgood.revisions
    where canonical_json::jsonb->>'priorDigest' is not null
    group by catalog_scope, pack_id, canonical_json::jsonb->>'priorDigest'
    having count(*) > 1
  ) as forks) as duplicate_parents,
  (select count(*) from buildgood.packs
   where catalog_scope = 'sandbox' and market = 'MY'
     and normalized_barcode in ('20000011','20000028')) as occupied_samples;
```

Proceed when both counts are zero. If `duplicate_parents` is positive, the new unique index would reject an existing branch in signed history. Preserve all revisions and review the affected chains. If `occupied_samples` is positive, the seed would abort. Preserve those packs and choose unused sandbox barcodes before retrying. A matching public barcode is safe.

Apply each file as one transaction during a quiet period. The [column change](https://www.postgresql.org/docs/17/sql-altertable.html) takes an exclusive lock on research jobs. The [index builds](https://www.postgresql.org/docs/17/sql-createindex.html) can block writes. Each file limits each lock wait to three seconds. The limit does not cap index build time. Keep function creation and [permissions](https://www.postgresql.org/docs/17/sql-createfunction.html) in the same transaction. If a lock times out, let the transaction roll back, check migration history and retry only the unapplied file.

Immediately after both files succeed, expect `2` ready examples and `0` client grants.

```sql
select
  (select count(*) from buildgood.packs p
   join buildgood.research_jobs j on (j.catalog_scope,j.pack_id) = (p.catalog_scope,p.id)
   join buildgood.research_drafts d on d.job_id = j.id
   where p.catalog_scope = 'sandbox' and p.market = 'MY'
     and p.normalized_barcode in ('20000011','20000028')
     and j.status = 'awaiting_review' and d.draft->>'draftOrigin' = 'manual') as ready_examples,
  (select count(*) from pg_proc
   where pronamespace = 'buildgood'::regnamespace
     and (has_function_privilege('anon',oid,'EXECUTE')
       or has_function_privilege('authenticated',oid,'EXECUTE'))) as client_grants;
```

If a check fails, pause the release. Keep the last working application version and investigate before applying any corrective migration. Do not reset the database, rewrite signed history or rerun a successful seed. Check that the public catalogue excludes the samples and the judge can open them. A shopper receipt opens the current card. A signed download URL always opens its original revision.

### Server configuration

Both earlier migrations are frozen and already applied. No new environment variables or account changes are required. Keep the `buildgood` schema outside the Supabase Data API. Vercel uses Fluid Compute in Singapore, `sin1`. The request and retry routes allow 300 seconds for background work.

* Give the Vercel server functions a server-only `DATABASE_URL` with TLS and permission to `SET ROLE service_role`. Use a dedicated server login. The app sets this role inside each transaction. No browser access or Supabase service API key is needed.
* Set `TRUSTED_CLIENT_IP_HEADER` on the web server only if the reverse proxy replaces that header with one verified IP address and blocks direct connections. Otherwise leave it empty. The database allows ten valid submissions per minute per hashed IP. Missing or invalid addresses share one limit.
* Supply `TAVILY_API_KEY` and `GEMINI_API_KEY` as server secrets on Vercel. The build resolves `@buildgood/research` to `src/research/index.ts` when present. Otherwise it bundles a fallback that returns `provider_unavailable`. Rebuild after merging the provider. The worker allows 60 seconds per provider call. A stale attempt token cannot write a result.

Keep the configured Supabase Auth settings and publisher signing secret server-side. After deployment, verify public revision downloads against the independently held public key and confirm judge sandbox isolation. Keep all credentials out of Git, logs, and client bundles.
