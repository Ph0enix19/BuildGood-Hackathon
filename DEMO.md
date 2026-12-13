# Barakah Scan demo and judge guide

This guide serves two audiences:

1. **Judges evaluating the live submission** at `https://buildgood-eight.vercel.app`.
2. **Any presenter recording the 4-minute demo** with whichever real packaged grocery items they hold in hand.

## Judge evaluation guide

You can test every part of Barakah Scan without installing anything or using a camera:

1. **Shopper lookup without a camera.** Open `https://buildgood-eight.vercel.app/manual`. Any published public products appear under **Reviewed products**. You can also enter any valid EAN-8, UPC-A, or EAN-13 barcode with a two-letter country code such as `MY`. Invalid check digits and 14-digit outer carton codes are rejected with clear guidance.
2. **Camera scanner.** On a phone over HTTPS, open `https://buildgood-eight.vercel.app/scan`, tap **Start camera**, and scan an individual retail pack barcode. Confirming the digits on `/manual?scan=...` prevents silent UPC-A vs EAN-13 mismatches. Denying camera permission falls back cleanly to manual lookup.
3. **Isolated judge sandbox review.** Open `https://buildgood-eight.vercel.app/review` and sign in with the judge sandbox credentials provided in the submission form. You will see the **Judge sandbox · Fictional data** badge and two fictional drafts (`Moon pear tea`, `20000011`, and `Cloud apple tea`, `20000028`).
   - Open either draft to compare the cited passage inline beside the fetched source text and inspect validation mismatch flags.
   - Edit wording or source scope, click **Publish in sandbox**, then reopen the item to publish a correction with a reason, or click **Reject draft** on the second item.
   - Sandbox actions sign with a discarded disposable key under `Fictional judge sandbox`, cannot start live AI calls, and never appear in `/api/examples` or public `/api/lookup`.
4. **Signed revision history and zero-network offline verifier.** On any published public card, open **View publication record** to verify Ed25519 signatures in the browser, test a wrong 64-hex key, download any signed revision JSON, and download `https://buildgood-eight.vercel.app/verify.html`. Open `verify.html` offline, verify the original JSON with the publisher public key, then edit one letter inside `canonicalJson` in a local copy and confirm it fails with a digest mismatch.

## Presenter guide for recording the 4-minute demo

This script works with **any real packaged food or drink sold in Malaysia** that you physically hold in hand. You do not need a specific pre-chosen brand or barcode.

### Before you hit record (5 minutes)

1. **Pick one or two real individual retail packs in hand.**
   - Choose a packaged food or drink sold in Malaysia with a clean, legible 8-digit, 12-digit, or 13-digit barcode printed on the individual pack. Never scan an outer shipping carton.
   - A well-known Malaysian brand with an official product webpage (such as mineral water, milk, tea, biscuits, or sauces) gives the clearest live Tavily and Gemini draft because the validator verifies exact brand, product, variant, size, and market against official or manufacturer pages.
   - Inspect the physical label first and note: exact barcode digits (including any leading zero), brand, product name, variant, exact net size or count (for example `1250 ml`, `1 L`, `20 sachets`, or `12 sticks`), manufacturer or bottler, and any printed halal certification mark.
2. **Prepare two browser tabs or one phone plus one laptop.**
   - **Shopper view:** `https://buildgood-eight.vercel.app/scan` (phone over HTTPS for real camera scan) or `https://buildgood-eight.vercel.app/manual` (laptop).
   - **Reviewer view:** Sign into `https://buildgood-eight.vercel.app/review` as the reviewer account **before** starting screen recording so no password ever appears on video. If an earlier test draft is sitting in the queue and you want a clean slate, reject it privately first.
   - **Offline verifier tab:** Open `https://buildgood-eight.vercel.app/verify.html` in a third tab (or download the HTML file to your desktop ahead of time) so you can demonstrate offline verification smoothly.
   - **Do not modify the judge sandbox account** before submission so judges see both seeded sandbox drafts intact.
3. **Optional dry check.** If you have two physical packs, you can publish Pack 1 beforehand (or test Pack 2 live on camera). If you only have one physical pack, use that single pack for the complete live flow from unknown scan through signed correction.

### Exact recording sequence and narration (target 3 minutes 35 seconds)

Hard limit: **4 minutes maximum**. Keep every password out of the recording. If you use any pre-recorded clip or local simulation, label it clearly on screen and aloud.

#### 0:00 to 0:30 — Real shopper problem and scanning an unknown pack

**Show:** Hold up your physical Malaysian retail pack, open `https://buildgood-eight.vercel.app/scan` on your phone, tap **Start camera**, and scan the barcode. Show `/manual?scan=<digits>` pre-filled with the exact printed barcode, confirm the digits, and tap **Look up product**. Show **No reviewed card yet**.

**Say:** "Before iftar in Malaysia, shoppers want to know what is actually verified about the exact product in their hand, not an invented score or religious ruling. Barakah Scan checks five concrete questions for one exact retail pack: halal certification, sourcing, wages, corporate financing, and campaign match. I scan this pack, confirm every printed digit, and look it up. Because no human has reviewed this pack yet, the app shows an honest unknown instead of guessing."

#### 0:30 to 1:10 — Explicit research request and duplicate receipt reuse

**Show:** Tap **Request research**. Enter the exact Brand, Product name, Variant, Pack size, and Market (`MY`) printed on your physical pack, then tap **Submit request**. Show the 48-character receipt URL. Open `/request` again and submit the exact same pack a second time before review finishes; point out that it returns the exact same receipt. Open `/p/<barcode>?market=MY` in another tab (or mention it) to show the public lookup still returns **No reviewed card yet**.

**Say:** "Requesting research launches a live background worker on Vercel: Tavily searches official Malaysian halal issuer registers and the manufacturer's site, and Gemini extracts five structured rows. If another shopper requests the same pack while research is open, Postgres deduplicates it and returns the exact same receipt without running a second AI job. While the draft waits for review, public lookup stays unknown and never leaks unverified AI text."

#### 1:10 to 2:05 — Private draft, deterministic checks, and human review

**Show:** Switch to the signed-in `/review` tab and open your pack once its status reaches `awaiting review` (typically 10 to 25 seconds). Expand **Compare with fetched text** beside any supported finding, or expand **Retrieved sources** at the top to show the real pages Tavily fetched. Point out any red validation mismatch flags on `Not checked` rows. Edit a finding's statement or **Source scope** so it matches the physical pack accurately, then click **Approve and publish**.

**Say:** "Inside the private reviewer workspace, deterministic code validates every Gemini claim before a human sees it. Fabricated source IDs, missing verbatim passages, outer cartons, wrong pack sizes, expired records, third-party blogs, prompt injection, and religious rulings are all downgraded to Not checked with explicit flags. I compare the cited passage directly beside the fetched page text, tighten the wording and exact pack scope so we never overclaim, and publish a signed card."

#### 2:05 to 2:45 — Instant reuse on second scan with zero additional AI calls

**Show:** Return to the original shopper receipt and tap **Open reviewed card**. Tap any supported row to open the **Evidence detail** sheet showing publisher, scope, check date, and **Open original source**. Point out that unchecked rows explain why evidence is missing. Now scan or look up the exact same barcode again on a second tab or phone and show the reviewed card opens immediately.

**Say:** "The original receipt now opens the published card. Tapping any supported finding shows the exact publisher, scope, check date, and link to the original page, while missing topics stay honestly marked Not checked. When the next shopper scans the same barcode, Barakah Scan serves the reviewed card straight from Postgres in milliseconds with zero additional Tavily or Gemini calls."

#### 2:45 to 3:35 — Signed correction, offline verification, and roadmap

**Show:** Return to `/review`, open the published pack, make a small genuine clarification to wording or scope, enter a clear **Public correction reason**, and click **Publish correction**. On the public card, tap **View publication record**, show both Revision 2 and Revision 1, and tap **Verify all revisions** to show both signatures valid and the `priorDigest` chain intact. Download one revision JSON, switch to `/verify.html`, verify the original file against the publisher public key, then edit one letter in a local copy and upload it to show `The downloaded text differs from its digest.`

**Say:** "When evidence needs clarification, reviewers publish a signed correction instead of silently rewriting history. Each revision is canonicalized under RFC 8785, hashed with SHA-256, signed with Ed25519, and linked to the prior digest. Anyone can verify signatures in the browser or download our standalone offline verifier, which runs with all network requests blocked. The real download passes; changing a single character breaks the digest immediately. Judges can safely test this whole review flow in our isolated judge sandbox without touching public cards. Next, barcode metadata datasets can pre-fill pack names while keeping our live verification and human review gate intact."

### Failure recovery during recording

- **Live Tavily or Gemini returns `needs_attention` (timeout or quota error).** The receipt remains intact. In `/review`, click **Retry research** once. If an external API outage persists, switch to a clearly labeled local rehearsal (`npm run demo:local`) or pre-recorded live clip and state aloud that it is a backup recording.
- **All five rows on a niche pack return `Not checked`.** That is honest behavior, not a bug: show the retrieved sources and mismatch flags in `/review` to explain why the validator refused to guess (for example, carton-only listings or missing size confirmation), or switch to a major Malaysian retail brand with a dedicated official product page.
- **Camera permission denied or glossy barcode glare.** Tap **Enter barcode or product name** and type the printed digits directly.
- **Stale edit conflict (`HTTP 409`).** Another tab modified the pack. Click **Reload latest record**, inspect the latest revision, and submit again.

## Local rehearsal walkthrough

To rehearse the full flow offline with fictional data and zero API credits, run `npm ci`, `npm run build`, and `npm run demo:local` with local Docker Postgres on port `54322`.

1. Open `http://127.0.0.1:3000/manual`, enter barcode `0012345678905` with market `MY`, and request research with brand `Fictional Orchard`, name `Example tea`, variant `Plain`, and size `20 sachets`.
2. Repeat the exact request and confirm the same 48-character receipt returns while lookup stays unknown.
3. Open `http://127.0.0.1:3000/review`, sign in with `reviewer@example.invalid` and any nonempty throwaway text (local rehearsal only), compare the cited passage with the fetched source, edit the statement or scope, and publish.
4. Reopen the receipt, view the card, repeat the lookup, and confirm the terminal shows zero extra simulated Tavily or Gemini calls.
5. Publish a correction with a public reason, inspect **View publication record**, test browser verification and `http://127.0.0.1:3000/verify.html` with a 1-character tampered copy, and sign in as `judge@example.invalid` to verify sandbox isolation.
6. Press Enter in the rehearsal terminal to stop Next.js and drop only its disposable test database.
