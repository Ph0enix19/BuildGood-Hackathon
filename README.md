# BuildGood Moonshot team plan

An iftar shopper scans a pack, checks who made a claim and sees what changed after a correction. The team publishes the card. Each source speaks only for the finding it covers.

**Status.** This repository contains the plan and original research. Application work has yet to start. The team chose Next.js, Supabase and a reviewer dashboard. This plan takes priority over conflicting scope in the original proposals.

## Start here

| Owner | First 30 minutes | Owns through submission | Done when |
| --- | --- | --- | --- |
| 1. Frontend | Sketch the card and reviewer screen using the example in [the interface guide](INTERFACES.md). | Own the shopper and reviewer pages, camera, manual entry, source details, request receipt, history and verification result. | A shopper can use the phone with the camera denied. A reviewer can publish a correction without a developer. |
| 2. Backend | Create the Next.js project in this repository, share the types and sample responses, and connect Supabase. | Own the server routes, database, reviewer login and permissions, approval, signing, automated checks for publication and deployment. | A public visitor can read published cards and request research. Only a reviewer can publish. Both versions remain downloadable. |
| 3. Evidence, verification and demo | Pick two physical packs. Complete the [pack review sheet](PACK-CHECK.md) for the strongest one. | Own the independent verifier, evidence wording, dashboard review, phone tests, recording and submission checklist. | The reviewer publishes alone, verifies the original, rejects an edited copy and shows a real source on a phone. |

The backend developer owns project setup, shared dependencies and database changes. Frontend owns page files. The third teammate owns the verifier and its tests. Share a sample signed revision early so the verifier and dashboard can develop independently. Never share the private signing key.

## What to build first

1. Let a shopper scan or type the barcode of one reviewed pack. Show its variant, size and market above five findings. Open a source in one tap. Show the reason when evidence is missing.
2. Use a second pack with no published card. Display "No reviewed card yet". Let the shopper request research and reopen a receipt. Repeat the request and show the same pending receipt.
3. Give the reviewer a single protected screen. Sign in, select the reviewed pack, edit one finding and its source, enter a reason, compare the wording and publish. Show the new version and a link to the original. No developer should need to run a command.
4. Download the original and check the team's signature outside the app. Edit one character in a copy and repeat the check. The original passes and the copy fails. The signature tells shoppers who published those bytes. They still need the source to judge the claim.

The first extra is one Base Sepolia testnet receipt. Add it only after the recorded flow works. Defer Tavily, more packs, alternatives, priority pinning, public reports and offline caching. Skip grades, religious rulings, shopper accounts and smart contracts.

## Sunday build schedule

These are proposed checkpoints in Malaysia time for December 13. If a checkpoint slips, drop extras first.

| Time | Team checkpoint |
| --- | --- |
| 1:00 to 2:00 p.m. | Share the repository and example responses. Pick the packs. Deploy the first page and try the camera on the demo phone. |
| 2:00 to 5:00 p.m. | Connect manual lookup and the five findings to Supabase. Publish the first reviewed revision. Give the third teammate a signed download and the trusted public key. |
| 5:00 to 8:00 p.m. | Finish the reviewer dashboard and request receipt. Publish a correction through the dashboard. Run the independent verifier on both versions and an edited copy. |
| 8:00 to 10:00 p.m. | Test the deployed app on a phone and in a signed-out browser. Ask up to three shoppers to find a source and explain one unknown. Fix anything that blocks the demo. |
| 10:00 p.m. onward | Record the demo. Prepare the public app link, code link, tool disclosure and judge access. Save a backup recording. |

On Monday, December 14, aim to submit by **11:00 a.m. Malaysia time**. The [organizer's deadline](https://build.launchgood.com/faq) is **12:59 p.m. Malaysia time**. Preserve build-week commits. Keep the submitted app and code unchanged until the winners are announced. Give judges a separate test account with sample data for the dashboard. Keep its credentials in the submission form and isolate its edits from public product records.

## Evidence and release checks

The research identifies BOH tea in two pack sizes and Zaytoun dates with ambiguous retail and carton codes. Neither is ready to label as verified. Choose the pack with the best current issuer match and a documented sourcing claim. If neither qualifies, switch packs or show precisely what remains unresolved.

- [ ] The camera and typed digits open the same pack. A name shared by two sizes requires a choice. Give judges the actual example barcode beside manual entry.
- [ ] The card distinguishes a supplier statement from an independent finding. Expired evidence loses its current label. Missing evidence never becomes a religious judgment.
- [ ] Repeating a research request creates one pending job. A failed submission shows a retry option. A request cannot publish anything.
- [ ] A signed-out publish attempt fails. Two open review tabs cannot overwrite each other. A failed signature leaves the last published card intact.
- [ ] The original receipt opens the original version and links to its correction. A changed copy and a wrong key both fail verification.
- [ ] A teammate tries the public link and judge account on another device. The team records only measurements and tests it actually completed.

## Video outline

The [Moonshot judges](https://build.launchgood.com/tracks) want to see a difficult part work and a reason to pursue the idea. Use the correction as the main demonstration.

| Elapsed time | What to show |
| --- | --- |
| 0:00 to 0:50 | Hold up the pack, scan it, open the strongest source and explain one gap. |
| 0:50 to 1:20 | Enter the unknown pack and request research twice. Show the same receipt. |
| 1:20 to 2:20 | Sign in as reviewer. Show the original wording, the source and the correction. Publish through the dashboard. |
| 2:20 to 3:15 | Reopen the old version and follow its correction link. Verify the original download, then show the edited copy fail. |
| 3:15 to 3:40 | Share what a shopper understood or misunderstood. Explain how an issuer could sign its own findings later. Label staged or prerecorded steps. |

## Project references

Use the [glossary](GLOSSARY.md) for wording and the [Gemini prompt](GEMINI.md) for review or implementation. The [product research](BuildGood_Product_Research_and_Design.md) records evidence gaps. The [unified roadmap](BuildGood_Unified_Roadmap.html) lists longer-term work. The [earlier proposal](Shariah-Compliant_Consumerism_App_Research.html) explains the discarded scoring approach.
