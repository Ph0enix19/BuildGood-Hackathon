# BuildGood Moonshot team plan

When an iftar shopper scans or enters an unknown retail pack, Tavily searches official issuer registers and manufacturer pages, and Gemini extracts five structured evidence rows. Deterministic citation validation rejects fabricated IDs, missing passages, wrong pack sizes, cartons, wrong markets, expired records, prompt injection and rulings. A human reviewer inspects each cited passage beside the fetched source text, edits wording or scope and publishes an Ed25519-signed evidence card. The next shopper scans the same barcode and immediately opens the reviewed card without another AI call.

The integrated Next.js app runs on port 3000 and deploys to Vercel at `https://buildgood-eight.vercel.app`. Read [DEMO.md](DEMO.md) for the readiness table, physical product checklist, 4-minute demo script, failure recovery and submission checklist.

## Start here

### Run the complete local rehearsal

Use Node.js 24 and [local Docker Postgres](BACKEND.md#local-setup) on port 54322. Run these commands at the repository root in a checkout without hosted secrets:

```sh
npm ci
npm run build
npm run demo:local
```

Open `http://127.0.0.1:3000/scan` or `http://127.0.0.1:3000/manual`. The rehearsal starts the production build with a disposable local database, a disposable Ed25519 signing key and simulated Auth, Tavily and Gemini responses. Follow the [rehearsal steps](DEMO.md#rehearse-locally). Press Enter in the rehearsal terminal to stop the server and drop its disposable database.

### Run the frontend by itself

For standalone frontend work, run these commands at the repository root:

```bash
corepack pnpm@10.34.3 --dir frontend install --frozen-lockfile
npm run frontend:dev
```

Open `http://localhost:5173`. Vite proxies `/api` to `http://127.0.0.1:3000`. See [frontend/README.md](frontend/README.md) for standalone commands and route details.

### Run all automated checks

With local Docker Postgres running on port 54322:

```sh
npm test
npm run test:db
npm run typecheck
npm run build
corepack pnpm@10.34.3 --dir frontend install --frozen-lockfile
corepack pnpm@10.34.3 --dir frontend exec tsc --noEmit
npm run frontend:build
```

## Key URLs

- Local rehearsal shopper scanner: `http://127.0.0.1:3000/scan`
- Local rehearsal manual lookup: `http://127.0.0.1:3000/manual`
- Local rehearsal reviewer workspace: `http://127.0.0.1:3000/review`
- Local rehearsal offline verifier: `http://127.0.0.1:3000/verify.html`
- Standalone Vite dev server: `http://localhost:5173`
- Production app: `https://buildgood-eight.vercel.app`
- Production scanner: `https://buildgood-eight.vercel.app/scan`
- Production manual lookup: `https://buildgood-eight.vercel.app/manual`
- Production reviewer workspace: `https://buildgood-eight.vercel.app/review`
- Production offline verifier: `https://buildgood-eight.vercel.app/verify.html`

## Team responsibilities and interfaces

| Owner | Scope | Reference |
| --- | --- | --- |
| Frontend | Scanner, manual lookup, evidence cards, request tracking, reviewer UI, revision history, browser and offline Ed25519 verifiers, phone tests and recording. | [frontend/README.md](frontend/README.md) |
| Backend | Shared Zod contracts, API routes, atomic queue and leases, private draft storage, reviewer and judge sandbox permissions, RFC 8785 + Ed25519 signing and Vercel deployment. | [BACKEND.md](BACKEND.md), [INFRA.md](INFRA.md) |
| AI research | Tavily issuer and manufacturer search, Gemini extraction (`gemini-3.5-flash-lite`), deterministic citation validation and physical pack evidence checks. | [INTERFACES.md](INTERFACES.md), [PACK-CHECK.md](PACK-CHECK.md) |

## Deadline and submission freeze

The [organizer FAQ](https://build.launchgood.com/faq) sets the deadline at **12:59 PM Malaysia time on 14 December 2026** (11:59 PM EST on 13 December 2026). Stop changing code and the live app after submitting, and keep both unchanged until winners are announced. Supply the isolated judge sandbox credentials in the submission form only, never in the demo recording.

## Project references

- [DEMO.md](DEMO.md) has the readiness table, physical pack checklist, 4-minute video script, failure recovery and submission checklist.
- [INTERFACES.md](INTERFACES.md) defines API routes, contracts and signing rules.
- [BACKEND.md](BACKEND.md) documents local setup, database migrations, worker leases and judge sandbox isolation.
- [INFRA.md](INFRA.md) documents Vercel, Supabase Cloud and Git workflow.
- [GLOSSARY.md](GLOSSARY.md) defines shopper-facing wording.
- [PACK-CHECK.md](PACK-CHECK.md) holds the physical pack review worksheet.
