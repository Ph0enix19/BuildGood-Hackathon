# BuildGood demonstration and release checks

The [organizer's FAQ](https://build.launchgood.com/faq) sets the deadline at **12:59 p.m. Malaysia time on 14 December 2026**. Stop changing the submission when you submit. Keep any shared code and live app unchanged until the organizers announce the winners. The video must run four minutes or less. Code and a live link are optional. If you share a sign-in link, supply the isolated judge account and sample data through the submission form. Keep credentials out of the recording.

## Project readiness

This assessment covers the local `backend` integration on 14 December. The production checks used public reads and Vercel metadata only. A blocker refers to the proposed real product demonstration. The team can submit a video without a public deployment.

| Component | Current status | What we verified | Remaining work | Owner | Priority | Demo blocker |
| --- | --- | --- | --- | --- | --- | --- |
| Backend | Integrated locally | 32 unit and research tests plus 24 Docker tests passed. Both TypeScript checks and production builds passed. | Approve release after rehearsal. | Backend | High | No |
| Frontend | Connected locally | The browser opened manual entry, name search, a receipt, source details, review and the edited card. Vite proxies API calls to Next.js. | Test the real phone. Finish scanning and the independent verifier. | Person 1 | High | Partial |
| AI research | Real module bundled | The built Next.js worker used both Tavily searches and Gemini with simulated HTTP responses. Failure checks covered credentials, quota and timeout. | Run once on a confirmed pack. Check provider access and results. | Person 3 and Backend | Highest | Yes |
| Database | Four frozen migrations | A disposable Docker Postgres 17 database passed migration, concurrency, privacy and rollback tests. | No migration required. We did not inspect the hosted database directly. | Backend | High | No |
| Authentication | Connected locally | The sign-in exchange, bearer tokens and role checks passed with simulated Supabase Auth. Production returned 401 without a token. | Test real reviewer and judge sign-in after release approval. | Backend | High | For hosted review |
| Product scanning | Manual entry works | The app rejected the prototype's invalid digits and accepted a valid barcode with leading zeros. The original camera is simulated. | Connect a camera decoder. Match a real scan to the printed number. | Person 1 | Highest | For camera footage |
| Evidence quality | Stricter matching | Tests cover missing size, other products and variants, unconfirmed markets and reseller domains. The offline Farm Fresh example below passed. | Check the physical label, original passage, publisher, scope and dates. | Person 3 and reviewer | Highest | Yes |
| Human review | Connected locally | A reviewer compared a passage with fetched text, edited a finding and rejected a different draft. Public lookup kept the rejection private. | A human must review the real draft. | Reviewer | Highest | Yes |
| Publication | Signed locally | A published receipt opened the card. A correction preserved the original bytes and signed the previous digest. Tests checked tampering. | Obtain explicit approval of the final findings before public publication. | Reviewer and Backend | Highest | For a real card |
| Judge sandbox | Isolated locally | The judge published one fictional draft and rejected another. Neither appeared in public lookup. | Check the hosted queue without consuming the shared sample decisions. | Backend | High | For judge access |
| Physical product verification | Waiting for packs | No label photos or confirmed retail codes. The public examples endpoint returned zero packs. | Confirm two distinct packs. Prepare one reviewed example and one unknown pack. | Team lead and Person 3 | Highest | Yes |
| Production deployment | Older version live | Vercel reported `module_not_found` for `ff7b8c6` and `daba7a6`. The domain serves `92cf95c`. Both AI keys now exist as sensitive Production variables. | Approve a new deployment. Test the domain, both roles and the worker. | Team lead and Backend | High | For live link |
| End-to-end demonstration | Local simulation passed | The browser completed the real request, callback, review, signing and repeat read with fictional data. No further AI calls occurred. | Record one real run and a second shopper's lookup. | All | Highest | Yes |
| Hackathon submission | Incomplete | We checked the rules and deadline. We have no evidence of a finished recording or submission. | Record, check playback, disclose tools, complete the form and freeze. | Team lead | Highest | Yes |

## What changed

GitHub had three remote branches and no open pull requests. [Pull request 2](https://github.com/Ph0enix19/BuildGood-Hackathon/pull/2) is merged. The frontend was on `origin/main`, two commits after `92cf95c`. Research at `ad69908` had two separate commits on that same base. Both research diffs were identical. No older backend, contract, migration or lockfile replaced a newer one. Git merged the package scripts without conflicts.

A clean export of the AI branch passed 27 tests, type checking and the production build. The provider returned `missing_credentials` with both keys absent. We did not repeat or verify the reported live Lipton run. The provider uses a 52 second abort signal inside the worker's 60 second limit. Individual search and extraction limits are 20 and 30 seconds. The default model is `gemini-3.5-flash-lite`. A model can return five gaps. Never describe that outcome as a supported claim.

The original Vite app used sample cards, receipts, history and review state. It mixed tea and date evidence, simulated the camera, omitted sign-in and made no API calls. Submitting a request referenced an undefined variable. A clean root build also tried to import Vite plugins absent from the root install. The integrated build shares the design controls, handles the real contracts and keeps the original prototype in an explicit development mode. Next.js builds without a nested install. Vite builds without a root install.

The [production domain](https://buildgood-eight.vercel.app) still shows the earlier backend preview. We saw an empty `/api/examples` response, an unknown result for a sandbox barcode, a signed-out 401 at `/api/review` and a 404 at `/scan`. No push, production deployment, hosted database change, account change or live provider request took place. [Vercel applies environment changes to new deployments](https://vercel.com/docs/environment-variables/managing-environment-variables). Keep the two provider keys server-only. Their presence does not establish valid access or remaining quota. Preview deployments do not inherit these Production-only keys.

## Rehearse locally

Run the [root setup](README.md#run-the-complete-rehearsal) with local Docker Postgres on port 54322. On a machine with dependencies and the latest production build, run `npm run demo:local`. The command creates a disposable database and signing key. Only the rehearsal process substitutes the provider and authentication responses. Use fictional data and label any footage as a simulation.

1. Open [manual lookup](http://127.0.0.1:3000/manual). Type `0012345678905` with market `MY`. Request research. Enter brand `Fictional Orchard`, name `Example tea`, variant `Plain` and size `20 sachets`. These values match the [fixture](tests/fixtures/fictional/request.json).
2. Bookmark the receipt. Repeat the same request before publication. Check that the receipt is unchanged and the pack stays unknown.
3. Open [review](http://127.0.0.1:3000/review) in another tab. Only in this local rehearsal, use `reviewer@example.invalid` or `judge@example.invalid`. Type any nonempty throwaway text in the password field. Never enter an actual password in the rehearsal.
4. As the reviewer, open the pack. Expand the source and compare its text with the cited passage. Edit the statement, then publish in this disposable database. The simulation produces one manufacturer claim and four gaps.
5. Open the card from the receipt. Repeat the barcode lookup in another tab. The terminal should still show just two simulated searches and one simulated extraction. Try a correction with a reason. Use the judge account to check the separate examples.
6. Press Enter in the terminal. The server stops and the test helper drops only this run's database. Build again after code edits.

Two local browser checks measured 11.2 ms and 33.3 ms for an individual repeat lookup, including response parsing. Both used local Docker data. Neither measures live research or production latency.

## Physical packs

**Prefer Farm Fresh UHT Kurma Milk, 1 L, for the unknown pack.** [Farm Fresh's single-pack page](https://shop.farmfresh.com.my/products/farm-fresh-uht-kurma-milk-1l-x-1-pack) attributes the drink's ingredients to dates and cow's milk. A manually selected excerpt passed the local citation validator as a manufacturer claim about ingredients only. This says nothing about the farms or labour conditions. We did not run Tavily or Gemini. A [retail report](https://www.mystation.com.my/resources/cstore_management/cstore_royalty/reports/PS%20Category%20Sales%20Report%20RYT0873%20202107.pdf#page=6) lists `9555487801462` for Kurma 1 L without confirming the UHT variant. The [issuer directory](https://www.halal.gov.my/directory/slm_viewdetail.php?comp_code=COMP-20160914-153452&ty=CO&type=C) lists several formulations. Check the product, facility, certificate holder and size before attributing any record to the pack.

**Try labelled Spritzer Natural Mineral Water as the second pack.** [Spritzer](https://www.spritzer.com.my/our-product/spritzer-natural-mineral-water/) lists 550 ml and 1,250 ml bottles, including label-free variants. Its [sourcing statement](https://www.spritzer.com.my/faqs/) names Taiping, Perak. The [550 ml listing](https://mytarget.my/product/spritzer-mineral-water-600ml/) gives `9556145116058` but also says 600 ml. The [1.25 L listing](https://mytarget.my/product/spritzer-mineral-water-1-25l/) gives `9556145116157`. Both codes pass the checksum. Neither establishes the physical pack. The short extraction passage failed our offline size check because the size list was outside its citation context. The [Chuan Sin directory entry](https://www.halal.gov.my/directory/slm_viewdetail.php?comp_code=COMP-20050713-190503&ty=CO&type=C) does not establish the individual bottle size. Keep unsupported findings as "Not checked".

**Tea is a backup.** [BOH's 20 bag Cameronian Gold Blend](https://shop.bohtea.com/product/boh-cameronian-gold-blend-teabag-sachet-20s/) describes the tea varieties. The [issuer directory](https://www.halal.gov.my/directory/slm_viewdetail.php?comp_code=COMP-20050525-152518&ty=CO&type=C) lists the blend without an exact sachet count. Do not reuse the prototype's invalid barcode or infer a growing location from a plant variety.

For each individual retail pack, supply a front photo showing the variant and net quantity, a straight-on barcode photo with every digit legible, and back or side photos of the ingredients, manufacturer, bottler or importer, facility address and certification mark. Include any printed reference number, date or lot code. Type the digits with leading zeros and give the purchase country, shop, city and date. Confirm that the scanner and printed digits agree. Keep photos in the ignored private folder. Do not submit an outer shipping code.

## Recording priorities

The [Moonshot rubric](https://build.launchgood.com/tracks) gives each question up to five points. This order reflects the team's remaining risks.

1. **Works.** Record a real request, a private draft, human review and a repeat lookup. Count calls before and after the lookup.
2. **Moonshot.** Show how the reviewer checks the exact pack and why the next shopper can reuse the result. Show the source beside the proposed text.
3. **Useful.** Start with a shopper choosing a drink for iftar. Show the question the evidence can answer and one it cannot.
4. **Clear.** Keep the video under four minutes. Identify any typed input, simulation or replay. Show the reason for a gap.
5. **Creative.** Show the reusable reviewed card. A signed correction is optional if the main flow is complete.

## Live run and release

The team lead must approve a push, merge or production deployment first. Merging to `main` deploys automatically. Run the real provider only after physical confirmation. Use an isolated local database for development, keep live keys out of tests, and do not write production data during a test. A local live run needs separate secure key input. The Vercel secrets are write-only under [Vercel's secret settings](https://vercel.com/docs/environment-variables/sensitive-environment-variables).

For one controlled run, time the worker attempt separately from the human decision. Count retrieved results separately from the cleaned sources retained in the draft. Record supported and unresolved rows, private storage, reviewer edits and the decision. Obtain explicit approval of the actual findings before publishing any public card. Record the receipt result, signed revision, repeat lookup duration and provider call count before and after. Leave unavailable measurements unreported.

Person 1 should connect the camera to the same barcode validation used by manual entry. Test a phone over HTTPS, camera denial, loading and retry. The current publication record downloads the latest signed revision. It lacks independent verification and a complete timeline. Verify the original and modified fixture with the separate test key. Follow `nextRevisionUrl` from an older saved download. The current public contract does not offer a reverse list of earlier revision IDs.

Person 3 should compare the exact pack, passage and source owner. Brand matching is a heuristic. The validator cannot establish domain ownership or truth by itself. Preserve its rejection reasons and keep the reviewed claim within what the source actually says.
