# BuildGood Moonshot team plan

When an iftar shopper requests research on an unknown pack, Tavily finds sources and Gemini drafts findings. A reviewer checks the evidence and publishes a signed card. The next shopper can look up the same barcode without another research call. Camera decoding is still pending.

The integrated Next.js app runs on port 3000. It connects Barakah Scan to the research worker, private review and signed cards. Read the [demo checks and team handoff](DEMO.md) before recording. The original build schedule below is historical.

## Start here

### Run the complete rehearsal

Use Node.js 24 and [local Docker Postgres](BACKEND.md#local-setup) on port 54322. Run these commands at the repository root in a checkout without hosted secrets.

```sh
npm ci
npm run build
npm run demo:local
```

Open [manual lookup](http://127.0.0.1:3000/manual). This command runs the production build with a fresh local test database, disposable signing key and simulated external services. Follow the [rehearsal steps](DEMO.md#rehearse-locally). Press Enter in the terminal to stop and discard the test database.

### Run the frontend by itself

For frontend work, run the following commands at the repository root.

```bash
corepack pnpm@10.34.3 --dir frontend install
npm run frontend:dev
```

Open `http://localhost:5173`. Vite forwards API calls to port 3000. See the [frontend README](frontend/README.md) for the standalone design preview and connected routes.

| Owner | First 30 minutes | Owns through submission | Done when |
| --- | --- | --- | --- |
| 1. Frontend | Build the card and draft review screen against [sample data](INTERFACES.md). | Own scan and manual entry, request progress, reviewer dashboard, history, the independent verifier, phone tests and recording. | A reviewer can compare a draft with its source, edit or reject it and publish without a developer. The verifier rejects an edited download. |
| 2. Backend, proposed for you | Set up Next.js and Supabase. Share types and a pending request with both teammates. | Own lookup, the research queue, receipt status, private draft storage, reviewer permissions, signing, deployment and submission checks. | A repeat request reuses one job. Only a reviewer can publish. A rescan returns the signed card without calling AI. |
| 3. AI research | Pick two packs with the team. Use the [pack review sheet](PACK-CHECK.md) to check one source by hand. Share a sample draft. | Own the research worker, Tavily searches, Gemini extraction, citation checks, evidence tests and the reviewer demonstration. | A real request produces a private draft with at least one traceable claim. Unsupported findings explain what is missing. |

Backend owns shared dependencies and database changes. Agree on the [worker interface](INTERFACES.md#ai-research-and-review) first. Frontend can use a sample draft while the third teammate tests real sources and backend connects the queue.

## What to build first

1. Let a shopper scan or type the barcode of one reviewed pack. Show its variant, size and market above five findings. Open a source in one tap. Show the reason when evidence is missing.
2. Use a second pack with no published card. Display "No reviewed card yet". Let the shopper request research and reopen a receipt. Repeat the request and show the same pending receipt.
3. Run Tavily and Gemini on that request. Start with an issuer search and a manufacturer search. Draft all five rows. Aim for one well supported claim and one clear gap. Keep the draft private.
4. In the dashboard, compare the draft with the original source, edit unsupported wording and approve or reject the draft. After approval, rescan the second pack to open its first signed card.
5. Publish a correction to the first pack with a reason. Download the original and check the team's signature outside the app. Edit one character in a copy and repeat the check. The original passes and the copy fails. Shoppers still need the source to judge the claim.

The first extra is one Base Sepolia testnet receipt. Add it only after the recorded flow works. Defer more packs, alternatives, priority pinning, public reports and offline caching. Skip grades, religious rulings, shopper accounts and smart contracts.

## Sunday build schedule

These are proposed checkpoints in Malaysia time for December 13. If a checkpoint slips, drop extras first.

| Time | Team checkpoint |
| --- | --- |
| 1:00 to 2:00 p.m. | Share sample responses, pick packs and test camera access. Confirm the worker can call Tavily and Gemini with server credentials. |
| 2:00 to 5:00 p.m. | Publish the first reviewed pack. Connect the second pack's request to the worker. Inspect one genuine draft and its supporting passage in the dashboard. |
| 5:00 to 8:00 p.m. | Approve the draft and rescan. Test rejection and provider failure. Publish a signed correction to the first pack and verify both versions and an edited copy. |
| 8:00 to 10:00 p.m. | Test the deployed app on a phone and in a signed-out browser. Ask up to three shoppers to find a source and explain one unknown. Fix anything that blocks the demo. |
| 10:00 p.m. onward | Record the demo. Prepare the public app link, code link, tool disclosure and judge access. Save a backup recording. |

On Monday, December 14, aim to submit by **11:00 a.m. Malaysia time**. The [organizer's deadline](https://build.launchgood.com/faq) is **12:59 p.m. Malaysia time**. Preserve build-week commits. Keep the submitted app and code unchanged until the winners are announced. Give judges a separate test account with sample data for the dashboard. Keep its credentials in the submission form and isolate its edits from public product records.

## Evidence and release checks

The research identifies BOH tea in two pack sizes and Zaytoun dates with ambiguous retail and carton codes. Neither is ready to label as verified. Choose the pack with the best current issuer match and a documented sourcing claim. If neither qualifies, switch packs or show precisely what remains unresolved.

- [ ] The camera and typed digits open the same pack. A name shared by two sizes requires a choice. Give judges the actual example barcode beside manual entry.
- [ ] The card distinguishes a supplier statement from an independent finding. Expired evidence loses its current label. Missing evidence never becomes a religious judgment.
- [ ] Repeating a research request creates one pending job. A failed submission shows a retry option. A request cannot publish anything.
- [ ] One real Tavily search and Gemini extraction produce a draft. The reviewer opens the original passage. A wrong pack, invented citation or missing passage leaves the row unresolved.
- [ ] A provider outage leaves the receipt available. A rejected draft stays private. Approval makes the card available on rescan without another search.
- [ ] A signed-out publish attempt fails. Two open review tabs cannot overwrite each other. A failed signature leaves the last published card intact.
- [ ] The original receipt opens the original version and links to its correction. A changed copy and a wrong key both fail verification.
- [ ] A teammate tries the public link and judge account on another device. The team records only measurements and tests it actually completed.

## Video outline

The [Moonshot judges](https://build.launchgood.com/tracks) want to see a difficult part work and a reason to pursue the idea. Show how one shopper's request helps the next shopper. Save a recording of a real research run in case a provider is unavailable. Label any replay.

| Elapsed time | What to show |
| --- | --- |
| 0:00 to 0:35 | Scan the unknown pack and request research twice. Show the same receipt. |
| 0:35 to 1:30 | Open the private Gemini draft. Compare one finding with the passage Tavily found. Explain why another row lacks evidence. |
| 1:30 to 2:20 | Edit the wording, approve the card and scan the same pack on a second phone. Open the original source. |
| 2:20 to 3:15 | Show a signed correction on the first pack. Follow the original version's correction link. Verify the original download, then show the edited copy fail. |
| 3:15 to 3:40 | Share what a shopper understood or misunderstood. Explain how an issuer could sign its own findings later. Label staged or prerecorded steps. |

## Project references

Use the [glossary](GLOSSARY.md) for wording and the [Gemini prompt](GEMINI.md) for review or implementation. The [product research](BuildGood_Product_Research_and_Design.md) records evidence gaps. The [unified roadmap](BuildGood_Unified_Roadmap.html) lists longer-term work. The [earlier proposal](Shariah-Compliant_Consumerism_App_Research.html) explains the discarded scoring approach.
