# BuildGood demonstration, rehearsal and submission guide

The [organizer FAQ](https://build.launchgood.com/faq) sets the deadline at **12:59 PM Malaysia time on 14 December 2026** (11:59 PM EST on 13 December 2026). Stop modifying submitted code and the live app once submitted, and keep both unchanged until winners are announced. The demo video must run 4 minutes or less. Supply the isolated judge sandbox credentials in the submission form only, never in the recording.

## Project readiness

This table reflects verified checks on branch `backend` on 14 December 2026. Production deployment verification is completed after merging to `main`. Live provider execution and public card publication still require a physically confirmed retail pack and explicit human approval of the actual findings.

| Area | Status | What is verified | Remaining human or physical dependency |
| --- | --- | --- | --- |
| Frontend | Ready | Connected shopper, scanner, manual lookup, request receipt, revision history, browser verifier, reviewer dashboard, dark and light modes and 375 px mobile layout tested in Chrome with zero console errors or overflow. | Test camera scanning on a real phone over HTTPS. |
| Backend | Ready | All public, receipt, history, publisher key and protected review API routes verified with 40 unit tests and 24 Docker Postgres integration tests. `/api/publisher-key` runs dynamically. | None for code. |
| AI research | Bundled and tested | Real Tavily and Gemini (`gemini-3.5-flash-lite`) module bundled in `.next/server/`. Preflight checks both keys before spending search credits. Deterministic checks reject fabricated IDs, missing passages, wrong sizes, cartons, wrong markets, invalid or expired dates, duplicate rows, prompt injection and rulings. | Run one live request on a physically confirmed pack to confirm provider quota and real output. |
| Database | Ready | Four frozen migrations tested on disposable Docker Postgres 17 for RLS, concurrency, privacy, upgrade safety and immutability. | No new migration needed. Never touch hosted migrations directly. |
| Authentication | Verified locally | Session exchange, bearer validation, role lookup and 401/403 enforcement pass in automated tests and local rehearsal. | Verify real sign-in after deployment without modifying shared data. |
| Scanning | Verified with generated frames | `@zxing/library` decoded a generated EAN-13 video stream (`0012345678905`) in Chrome, stopped video tracks on completion, handled camera denial and toggled 12-digit UPC-A vs 13-digit EAN-13 confirmation. | Scan a real physical barcode on a phone over HTTPS. |
| Review workflow | Verified locally | Reviewer opened private draft, compared cited passage inline beside fetched source text, edited statement and scope, approved, published a correction and rejected a second draft privately. | Human reviewer must check and approve any real pack findings before publication. |
| Signing and verification | Verified locally | RFC 8785 canonical JSON, SHA-256 and Ed25519 signing verified in Node and browser WebCrypto across two linked revisions. Standalone `/verify.html` passed valid revisions and failed 1-character tampering and wrong keys with CSP `default-src 'none'`. | Confirm `/api/publisher-key` against the separately held production public key. |
| Judge sandbox | Verified locally | Judge account sees only two fictional sandbox drafts, publishes with disposable keys, cannot access public records and leaves `/api/examples` and public lookups unchanged. | Include judge credentials in the submission form only. |
| Deployment | Clean root build verified | Clean root-only `npm ci && npm run build` succeeded without `frontend/node_modules`. Production client bundles contain zero secrets, server code or prototype fixtures. | Merge PR to `main` and run read-only smoke checks on `https://buildgood-eight.vercel.app`. |
| Submission | Pending recording | Demo sequence, narration script, physical pack checklist and recovery steps are prepared below. | Confirm physical pack, run live check, record under 4 minutes, submit and freeze. |

## Setup and URLs

Use Node.js 24, npm and Docker Desktop running local Postgres on port 54322.

```sh
npm ci
npm run build
npm run demo:local
```

Verified local URLs during rehearsal:

- Scanner: `http://127.0.0.1:3000/scan`
- Manual lookup and name search: `http://127.0.0.1:3000/manual`
- Research request and receipts: `http://127.0.0.1:3000/request`
- Reviewer and judge workspace: `http://127.0.0.1:3000/review`
- About and theme toggle: `http://127.0.0.1:3000/about`
- Portable offline verifier: `http://127.0.0.1:3000/verify.html`
- Standalone Vite dev server (`npm run frontend:dev`): `http://localhost:5173`

Production URLs:

- App home and scanner: `https://buildgood-eight.vercel.app/scan`
- Manual lookup: `https://buildgood-eight.vercel.app/manual`
- Reviewer and judge workspace: `https://buildgood-eight.vercel.app/review`
- Offline verifier download: `https://buildgood-eight.vercel.app/verify.html`
- Public catalogue endpoint: `https://buildgood-eight.vercel.app/api/examples`
- Public signing key endpoint: `https://buildgood-eight.vercel.app/api/publisher-key`

## Rehearse locally

`npm run demo:local` starts the built Next.js server with a disposable Docker database, a disposable Ed25519 key and simulated Auth, Tavily and Gemini responses. Use fictional data only and label any rehearsal footage as a simulation.

1. Open `http://127.0.0.1:3000/scan`. Confirm camera start, denial fallback or manual lookup.
2. Open `http://127.0.0.1:3000/manual`. Enter `0012345678905` with market `MY`. Click Look up product and confirm "No reviewed card yet".
3. Click Request research. Enter brand `Fictional Orchard`, product name `Example tea`, variant `Plain`, pack size `20 sachets` and market `MY`. Submit and note the 48-character receipt in the URL fragment.
4. Submit the exact same pack again before publication. Confirm the same receipt is returned and public lookup still returns "No reviewed card yet".
5. Open `http://127.0.0.1:3000/review` in another tab. Sign in with `reviewer@example.invalid` and any nonempty throwaway password (rehearsal only).
6. Open the pack. Expand "Compare with fetched text" beside the cited passage, edit the statement or source scope and click Approve and publish.
7. Return to the receipt URL and click Open reviewed card. Tap Sourcing to inspect the source sheet and original link.
8. Look up `0012345678905` again in another tab or search by name `Example tea`. Check the rehearsal terminal to confirm zero additional simulated Tavily or Gemini calls.
9. Click View publication record. Verify the signature with the server-supplied key and test a wrong key to confirm rejection. Download the signed revision and `/verify.html`, then test both the original file and a copy with one character edited.
10. Return to `/review`, publish a correction with a public reason, reload the publication record and confirm both revisions verify and link via `priorDigest`.
11. Submit a second unknown pack (`036000291452`, `60 sachets`), reject its draft with a private reason in `/review` and confirm the public receipt and lookup hide the draft and private reason.
12. Sign in to `/review` as `judge@example.invalid` (rehearsal only). Confirm "Judge sandbox · Fictional data", publish one fictional draft and confirm `/api/examples` and public lookups remain unchanged.
13. Press Enter in the rehearsal terminal to stop Next.js and drop only its disposable database.

Local simulated repeat lookup measurements were 11.2 ms, 33.3 ms and 33.8 ms against local Docker Postgres. These are local rehearsal numbers, not production latency measurements.

## Reviewer and judge workflow

- **Public reviewer (`reviewer@buildgood.app`).** Signs in at `/review` with email and password. Sessions stay in memory only and expire on reload or sign-out. The reviewer sees the public queue, inspects private AI drafts, compares cited passages inline with fetched source text, sees deterministic validation flags, retries failed jobs (`needs_attention`), edits statements and source scope, publishes first cards, publishes signed corrections with a public reason or rejects drafts with a private reason.
- **Judge sandbox (`judge@buildgood.app`).** Signs in at `/review`. The database scopes this account exclusively to two pre-seeded fictional sandbox drafts (`20000011` and `20000028`). Publishing signs with a discarded disposable Ed25519 key under publisher `Fictional judge sandbox`. Judge actions cannot start live AI calls, appear in public lookup or alter public cards.

## Physical product checklist

Do not publish any real product card until a human has physically inspected the retail pack and explicitly approved the five findings. Online store listings cannot establish a retail barcode or bottle size.

Two Malaysian candidate packs have manufacturer domain targeting ready (`spritzer.com.my` and `farmfresh.com.my`):

1. **Farm Fresh UHT Kurma Milk, 1 L** (preferred unknown pack). [Farm Fresh's single-pack page](https://shop.farmfresh.com.my/products/farm-fresh-uht-kurma-milk-1l-x-1-pack) states dates and cow's milk ingredients. A retail report lists `9555487801462` without confirming UHT. Check the [JAKIM directory](https://www.halal.gov.my/directory/slm_viewdetail.php?comp_code=COMP-20160914-153452&ty=CO&type=C) against the printed facility and pack size.
2. **Spritzer Natural Mineral Water, 550 ml or 1.25 L labelled bottle** (second pack). [Spritzer](https://www.spritzer.com.my/our-product/spritzer-natural-mineral-water/) lists 550 ml and 1,250 ml bottles and its [FAQ](https://www.spritzer.com.my/faqs/) names Taiping, Perak. Retail listings show `9556145116058` (with conflicting 550 ml vs 600 ml text) and `9556145116157` (1.25 L). Check the [Chuan Sin JAKIM entry](https://www.halal.gov.my/directory/slm_viewdetail.php?comp_code=COMP-20050713-190503&ty=CO&type=C) against the physical bottle.

Provide all nine items per physical pack in the gitignored `private/` folder:

- [ ] Front packaging photograph showing brand, product name, variant and net volume or count.
- [ ] Straight-on barcode photograph with every printed digit legible on the individual retail pack (never an outer carton).
- [ ] Typed barcode digits including leading zeros, confirmed to match the scanner output.
- [ ] Back and side label photographs showing ingredients and nutrition/origin text.
- [ ] Printed manufacturer, bottler or importer name and facility address.
- [ ] Printed certification mark, issuer logo and any certificate or reference number.
- [ ] Exact variant wording as printed on the pack.
- [ ] Exact net size or sachet count as printed on the pack.
- [ ] Purchase country (`MY`), store name, city and purchase date.

## Four-minute demo sequence and narration script

Target total runtime: **3 minutes 35 seconds** (under the 4-minute hard cap). Keep all passwords out of the screen recording. Label any prerecorded or simulated segment on screen.

### 0:00 to 0:30 — Shopper problem and unknown pack scan

Action: Open `/scan` on phone over HTTPS (or `/manual` if desktop). Scan the physical unknown pack (or show real scan landing on `/manual?scan=...` to confirm every digit). Look up the barcode. Show "No reviewed card yet".

Narration: "Before iftar in Malaysia, shoppers want to know what is actually verified about a product on the shelf, not an invented score or religious ruling. Barakah Scan checks five specific questions for one exact retail pack: halal certification, sourcing, wages, corporate financing and campaign match. I scan this exact bottle, confirm the printed digits and look it up. No reviewed card exists yet, so we show an honest unknown instead of guessing."

### 0:30 to 1:10 — Explicit research request and deduplicated receipt

Action: Click Request research. Enter exact pack details from the label and submit. Note the 48-character receipt. Submit the exact same pack a second time and show the identical receipt. Show public lookup still returns unknown.

Narration: "Requesting research starts a real background worker with Tavily searching official issuer registers and the manufacturer's own site, followed by Gemini extracting five rows. If a second shopper requests the same pack while research is open, the database reuses the exact same receipt and runs only one job. While the draft waits for human review, the public catalogue stays unknown and never leaks unverified AI output."

### 1:10 to 2:05 — Private draft, deterministic validation and human review

Action: Switch to `/review` (already signed in before recording, or blur login). Open the pack. Expand "Compare with fetched text" beside the cited passage. Point out the deterministic validation flags on unchecked rows. Edit the wording and source scope, then click Approve and publish.

Narration: "Inside the private reviewer workspace, every AI claim must pass deterministic checks before a human even sees it. Fabricated source IDs, missing passages, wrong pack sizes, cartons, expired certificates, third-party blogs, prompt injection and religious rulings are downgraded to Not checked with explicit flags. Here I compare the cited passage directly against the fetched page text, tighten the exact pack scope so we never overclaim, and publish a signed revision."

### 2:05 to 2:45 — Instant reuse on second scan with zero AI calls

Action: Open the original receipt and tap Open reviewed card. Open the source detail sheet and original source link. On a second browser tab or phone, look up the same barcode again and show the card loads immediately without calling Tavily or Gemini again.

Narration: "Back on the shopper's receipt, the reviewed card is now live. Tapping any supported finding shows the exact publisher, scope, check date and original source link. Unsupported topics explain why they are Not checked instead of faking certainty. Now a second shopper scans the exact same barcode: the app serves the signed card immediately from Postgres with zero additional AI calls."

### 2:45 to 3:35 — Signed correction, offline verification and honest scope

Action: Publish a small genuine scope clarification as Revision 2, open View publication record, verify both signatures and the intact `priorDigest` chain. Switch to `/verify.html`, verify the downloaded JSON, then upload a 1-character tampered copy and show it fail with digest mismatch. Briefly mention the isolated judge sandbox.

Narration: "If evidence changes, reviewers publish a correction with a public reason. Every revision is canonicalized under RFC 8785, hashed with SHA-256 and signed with Ed25519, linking back to the prior digest. Anyone can verify revisions in the browser or download our standalone offline verifier, which runs with network access disabled. The original download verifies; changing a single letter breaks the digest check immediately. Judges can test the full review flow safely in the isolated judge sandbox without touching public cards. Barakah Scan turns one shopper's question into a reusable, verifiable evidence record for the next shopper."

## Failure recovery during recording

- **Tavily or Gemini timeout or quota error.** The receipt moves cleanly to `needs_attention` without losing the request. In `/review`, click Retry research once. If the provider remains down, fall back to a clearly labeled pre-recorded live run or local rehearsal clip, and state the disclosure aloud and on screen.
- **Camera permission denied or poor lighting.** Use the built-in "Enter barcode or product name" fallback and type the printed digits directly.
- **Stale edit conflict (HTTP 409).** Two tabs edited the same pack. Click Reload latest record, verify the current revision and resubmit.
- **Database or signing error (HTTP 503).** The Postgres transaction rolls back completely, leaving prior published revisions intact. Retry after confirming environment variables.

## Honest disclosure of live vs simulated functionality

- **Automated and local rehearsal checks.** All 40 unit and research tests, 24 Docker Postgres tests and the 25-step local Chrome rehearsal used mocked Supabase Auth, mocked Tavily and Gemini HTTP responses, a disposable Docker database, a disposable Ed25519 key and fictional pack data. Camera decoding in Chrome used a generated EAN-13 video stream (`canvas.captureStream`) because no webcam or physical pack was attached.
- **Production deployment.** Production runs Next.js on Vercel (Singapore `sin1`, Fluid Compute 300 s) with hosted Supabase Postgres 17, Supabase Auth and real server-side signing and provider configuration. No live Tavily or Gemini call has been executed and no real product card has been published yet because physical pack confirmation and human approval of findings have not occurred.
- **User testing.** No shopper usability study or production latency benchmark has been run. Do not report unmeasured shopper interviews or treat local Docker timings as production latency.

## Final submission checklist

- [ ] Capture all 9 physical pack verification items in `private/` for your chosen Malaysian pack(s).
- [ ] Test camera scanning on a real phone over HTTPS at `https://buildgood-eight.vercel.app/scan`.
- [ ] Run one controlled live research request on the physically confirmed pack and inspect the private draft in `/review` as `reviewer@buildgood.app`.
- [ ] Explicitly review and approve every finding before clicking Approve and publish.
- [ ] Verify `/api/publisher-key` matches your independently held production public key hex, and test `/verify.html` on a downloaded real revision plus a 1-character modified copy.
- [ ] Record and watch back the full demo video (under 4 minutes, clear audio, no passwords visible, honest labels on any replay or simulation).
- [ ] Fill the BuildGood submission form with the live link (`https://buildgood-eight.vercel.app`), GitHub repo link, demo video, AI tool disclosure and isolated judge sandbox credentials (`judge@buildgood.app`) in the judge access field.
- [ ] Submit before **12:59 PM Malaysia time on 14 December 2026** and freeze all code and live deployments until winners are announced.
