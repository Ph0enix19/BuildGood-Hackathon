# Barakah Scan

**Verifiable, human-reviewed grocery evidence cards for Muslim shoppers, built for the BuildGood Ramadan Global Buildathon Moonshot track.**

Live application: `https://buildgood-eight.vercel.app`

## The problem

When a Muslim shopper picks up a packaged drink or snack before iftar, basic questions are hard to answer reliably: Which halal issuer actually covers this exact bottle or pack size? Where does the manufacturer say the ingredients or water come from? Is there any public wage audit, corporate financing record, or campaign match? Existing lookup tools rely on crowd-edited databases that mix pack sizes, outer shipping cartons, outdated certificates, and opaque scores.

## How Barakah Scan works

Barakah Scan treats one exact retail pack as the unit of truth and turns one shopper's question into a reusable, cryptographically verifiable evidence record for the next shopper:

1. **Scan or look up an exact retail pack.** Shoppers scan an EAN-8 or EAN-13 barcode with their phone camera using `@zxing/library`, confirm leading zeros for 12-digit UPC-A codes, or search by barcode or product name with a two-letter market code. A scan alone never triggers AI research.
2. **Request research once with atomic deduplication.** When no reviewed card exists, a shopper submits the printed pack identity (`brand`, `name`, `variant`, `size`, `market`, `barcode`). Postgres enforces a partial unique index across open jobs so repeat or concurrent submissions return the same 48-character receipt and run one worker job.
3. **Live AI research plus deterministic citation validation.** A Vercel Fluid Compute background worker runs two Tavily searches (official issuer registers plus manufacturer sites) and extracts five structured topics with Gemini (`gemini-3.5-flash-lite`): halal certification, sourcing, wages, corporate financing, and campaign match. Deterministic server code rejects fabricated source IDs, missing verbatim passages, wrong pack sizes, shipping cartons, wrong markets, invalid or expired dates, third-party blogs, duplicate rows, prompt injection, and religious rulings or scores.
4. **Private human review before publication.** AI drafts stay private inside Postgres and never appear on public lookup or receipts. A signed-in reviewer inspects each cited passage inline beside the fetched source text, sees validation mismatch flags, edits statements or scope, rejects unsupported drafts privately, or publishes an immutable revision.
5. **Instant zero-AI reuse on the next scan.** Once published, every subsequent shopper scanning that barcode receives the reviewed card straight from Postgres without another Tavily or Gemini call.
6. **RFC 8785 + Ed25519 signing, corrections, and zero-network verification.** Corrections create a new signed revision linked to the previous revision's SHA-256 `priorDigest` while preserving older bytes intact. Anyone can verify revisions in the browser or download the standalone offline verifier at `/verify.html`, which runs under `Content-Security-Policy: default-src 'none'`.

## Live URLs and judge evaluation

- Shopper camera scanner: `https://buildgood-eight.vercel.app/scan`
- Manual barcode and name lookup: `https://buildgood-eight.vercel.app/manual`
- Research requests and receipts: `https://buildgood-eight.vercel.app/request`
- Reviewer and judge workspace: `https://buildgood-eight.vercel.app/review`
- Methodology and dark/light theme toggle: `https://buildgood-eight.vercel.app/about`
- Portable offline signature verifier: `https://buildgood-eight.vercel.app/verify.html`
- Public catalogue endpoint: `https://buildgood-eight.vercel.app/api/examples`
- Server signing public key endpoint: `https://buildgood-eight.vercel.app/api/publisher-key`

Judges can test the full review, publication, correction, and rejection workflow safely at `/review` using the isolated judge sandbox account supplied in the submission form. Database-level scope checks and Row Level Security isolate judge actions from the public catalogue and sign sandbox revisions with discarded disposable keys. See [DEMO.md](DEMO.md) for the complete judge walkthrough and presenter guide.

## Architecture and security guarantees

- **Stack.** Next.js 16 App Router, React 19, TypeScript, Zod 4, Supabase Postgres 17, Supabase Auth, Vercel Hobby Fluid Compute in Singapore (`sin1`), Tavily Search API, Gemini API (`gemini-3.5-flash-lite`), `@zxing/library`, and `canonicalize` (RFC 8785).
- **Database isolation.** All six tables live in the private `buildgood` schema outside the Supabase Data API, with Row Level Security enabled on every table and zero grants for `anon` or `authenticated`. The server runs parameterized transactions under `service_role` with atomic row locks and optimistic concurrency (`HTTP 409` on stale edits).
- **Honest evidence rules.** Only three public statuses exist: `Verified` (official issuer record matching the exact pack), `Manufacturer claim` (attributed to the brand's own domain), and `Not checked` (explicit gap reason). No religious rulings or ethical scores are produced. Expiry and review-due overlays compute at read time without altering signed revision bytes.
- **Zero-trust client verification.** Browser and offline verifiers hash the exact UTF-8 bytes of `canonicalJson` with SHA-256, verify raw 32-byte digests with Ed25519, and explicitly distinguish server-supplied keys from separately obtained trusted keys.

## Local setup and automated tests

Requires Node.js 24, npm, and Docker running local Postgres on loopback port `54322`. Never point local tests at a hosted database.

### Run the isolated local browser rehearsal

```sh
npm ci
npm run build
npm run demo:local
```

Open `http://127.0.0.1:3000/scan` or `http://127.0.0.1:3000/manual`. This command boots the production build against a fresh disposable local Postgres database, a disposable Ed25519 key, and simulated Auth, Tavily, and Gemini responses. Follow [DEMO.md](DEMO.md#local-rehearsal-walkthrough) to test the full loop locally. Press Enter in the terminal to stop the server and drop its disposable database.

### Run all automated checks

With local Docker Postgres running on port `54322`:

```sh
npm test
npm run test:db
npm run typecheck
npm run build
corepack pnpm@10.34.3 --dir frontend install --frozen-lockfile
corepack pnpm@10.34.3 --dir frontend exec tsc --noEmit
npm run frontend:build
```

Current automated suite coverage:

- `npm test`: 41 unit, contract, HTTP, session, research validation, barcode decoding, and Ed25519 verification tests.
- `npm run test:db`: 24 local Docker Postgres 17 integration tests covering RLS, atomic deduplication, concurrency races, lease recovery, real research worker loading, signed correction chains, and judge sandbox isolation.

### Run standalone frontend dev server

```bash
corepack pnpm@10.34.3 --dir frontend install --frozen-lockfile
npm run frontend:dev
```

Open `http://localhost:5173`. Vite proxies `/api` requests to `http://127.0.0.1:3000`.

## Documentation index

- [DEMO.md](DEMO.md): Live demo presenter script (works with any retail pack), judge evaluation guide, failure recovery, and local rehearsal steps.
- [INTERFACES.md](INTERFACES.md): Shared Zod contracts, API routes, request and response shapes, and Ed25519 signing specification.
- [BACKEND.md](BACKEND.md): Local Postgres setup, worker leases, reviewer auth, signing, judge sandbox isolation, and migration checks.
- [GLOSSARY.md](GLOSSARY.md): Product terminology and allowed evidence statuses.
- [PACK-CHECK.md](PACK-CHECK.md): Physical retail pack verification worksheet for human reviewers.
- [frontend/README.md](frontend/README.md): Frontend routes, scanner, offline verifier build, and Vite commands.

## Disclosure of tools and current scope

- **AI tools used during development and runtime.** AI coding assistants helped draft, review, and test code and documentation. At runtime, the research worker calls Tavily Search and Google Gemini (`gemini-3.5-flash-lite`) inside deterministic validation gates and never publishes without human approval.
- **Current pilot scope.** Live production runs on Vercel (`sin1`) and Supabase Cloud with real Auth, real Tavily and Gemini credentials, real Ed25519 signing, and two pre-seeded fictional judge sandbox drafts. Automated tests and `npm run demo:local` use simulated external services and fictional fixtures. No third-party shopper usability study has been conducted yet.
