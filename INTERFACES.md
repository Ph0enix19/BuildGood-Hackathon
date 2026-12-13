# BuildGood integration guide

[The TypeScript contracts](src/contracts.ts) define the wire format. Each schema has a `.parse(value)` method. Import the same name as a type when a caller needs only a TypeScript annotation. The [fixtures](tests/fixtures/fictional) contain fictional packs and evidence. Keep them out of the live catalogue.

Backend owns the contracts, routes, server code and migrations. Frontend owns the shopper screens, dashboard, history and independent verifier. The AI teammate owns `src/research/`, citation checks, provider tests and pack sheets. See [backend setup](BACKEND.md) for local commands.

## Frontend and backend

```ts
import {
  Barcode, Examples, LookupResponse, RequestInput, RequestResponse, RequestStatus,
  PublishAction, RejectAction, RetryAction, SignedDownload, TrustedPublicKey,
} from "@/contracts";
```

| Implemented route | Result |
| --- | --- |
| `GET /api/lookup?barcode=0012345678905&market=MY` | The server returns a [known card](tests/fixtures/fictional/known.json) or `{"kind":"unknown"}`. A scan never queues research. |
| `GET /api/lookup?name=tea&market=MY` | The server matches part of the brand and name without regard to case. Multiple matches return `choose`. |
| `GET /api/lookup?packId={uuid}` | The server returns only that public card. An optional `market` must match. |
| `GET /api/examples` | The server returns `{"examples":[]}` until a reviewer publishes real cards. Entries contain the complete pack and its ID. |
| `POST /api/requests` | Send the full [request](tests/fixtures/fictional/request.json) as `application/json`. Read the [pending response](tests/fixtures/fictional/pending.json) or open the existing card when the status is `published`. |
| `GET /api/requests/{receipt}` | The response contains only the receipt and status. A published receipt also includes `cardUrl`. |
| `POST /api/review/{packId}/retry` | A public reviewer can retry a failed job. Send a Supabase bearer token and a `RetryAction` body with `jobId`. Success returns HTTP 202 with `{"status":"pending"}`. |

Use this fictional request body for local tests.

```json
{"brand":"Fictional Orchard","name":"Example tea","variant":"Plain","size":"20 sachets","market":"MY","barcode":"0012345678905","unitType":"retail_pack"}
```

A choice includes the complete retail identity for every option.

```json
{"kind":"choose","options":[
  {"id":"10000000-0000-4000-8000-000000000001","brand":"Fictional Orchard","name":"Example tea","variant":"Plain","size":"20 sachets","market":"MY","barcode":"0012345678905","unitType":"retail_pack"},
  {"id":"10000000-0000-4000-8000-000000000002","brand":"Fictional Orchard","name":"Example tea","variant":"Plain","size":"60 sachets","market":"MY","barcode":"036000291452","unitType":"retail_pack"}
]}
```

Keep barcode strings intact. The schema strips ASCII spaces and hyphens, preserves leading zeros and checks EAN-8, UPC-A and EAN-13 check digits. It rejects 14 digits. Markets use two letters. Each lookup accepts one selector. The server returns 400 for invalid input, 404 for a missing receipt, 429 for too many submissions and 503 when storage fails. Treat only `unknown` as a missing card.

A request returns the same 48 character receipt and `statusUrl` while its status is `pending`, `researching`, `awaiting_review` or `needs_attention`. A shopper can submit again after `rejected`. Posting a known pack returns `published` and the lookup URL without creating a job. A published status response looks like this.

```json
{"receipt":"abababababababababababababababababababababababab","status":"published","cardUrl":"/api/lookup?packId=10000000-0000-4000-8000-000000000001"}
```

The server schedules research after a pending submission or a successful retry. Poll the original receipt for progress. Retry requires a matching public pack and a job in `needs_attention`. It returns 401 for a missing authorization header, 403 for a caller without public reviewer access and 409 if the job cannot be retried. Sandbox accounts cannot start live research.

Each card has exactly one finding per topic. A "Not checked" finding needs a reason. "Verified" and "Manufacturer claim" findings need a statement and a public source. A source includes its publisher, URL, scope and `checkedOn`. It can include `expiresOn`, `reviewDueOn` and `searchSteps` as an ordered list of strings. Dates use YYYY-MM-DD and remain current through the stated UTC day.

Lookup adds `freshness` to sourced findings only. Use the current status badge only for `current`. Show "Recheck needed" for `expired` or `review_overdue` and retain the dated finding. Expiry takes precedence. This calculation leaves the original signed text intact.

## AI research and review

Export a named `researchPack` function in `src/research/index.ts`. Use these imports.

```ts
import { WorkerResult, type PackIdentity, type ResearchDraft, type ResearchPack } from "@/contracts";
```

The function must match `ResearchPack`, which takes one `PackIdentity` and returns `Promise<WorkerResult>`. The worker supplies just the product fields shown in the request. It handles the lease and private storage. The provider has 60 seconds per attempt. Set shorter network timeouts.

Return the [full success example](tests/fixtures/fictional/worker.json) with real research data or a failure like this.

```json
{"ok":false,"code":"timeout","reason":"The provider timed out."}
```

Use `draftOrigin: "ai_draft"` for the worker. Reserve `manual` for reviewer entry. Private sources include an ID, title, publisher, URL, domain, source role, retrieval date, search query and fetched text. Source roles are `official_issuer`, `manufacturer` and `third_party`. Each proposed claim needs a listed source ID, passage, scope, statement, checked date and empty `mismatchFlags`. Include expiry and review dates when available. A gap needs `proposedStatus: "Not checked"`, a reason and a list of mismatch flags.

Start with issuer and manufacturer searches. Treat fetched text as untrusted. The AI teammate checks passage containment, issuer authority, pack identity, market and dates before returning a draft. Keep unsupported claims unresolved. A valid draft enters `awaiting_review`. A timeout, malformed result or provider failure leaves the receipt at `needs_attention`. No provider can publish through this function.

## Backend and verifier

Use [signed.json](tests/fixtures/fictional/signed.json), [modified.json](tests/fixtures/fictional/modified.json) and the separate [disposable public key](tests/fixtures/fictional/publicKeyHex.json). The edited fixture changes one letter in a statement. The expected results are `valid` and `digest_mismatch`. Discard the test public key before release.

1. The signed payload is a `Revision`. It includes version numbers, pack, findings, publisher, date and time, revision ID, correction reason and prior digest. The first revision uses null for the prior digest and correction reason.
2. Serialize with RFC 8785. Hash the exact UTF-8 bytes of `canonicalJson` with SHA-256. Encode the digest as 64 lowercase hex characters in `digestHex`. Sign the raw 32 digest bytes with Ed25519. Encode the signature as padded standard Base64 in `signatureBase64`.
3. Keep `nextRevisionUrl` outside the signed text. Use null when there is no successor. The trusted public key is 32 raw Ed25519 bytes encoded as 64 lowercase hex characters. Pin it separately in the verifier.
4. Frontend owns `verifyRevision(download, trustedPublicKey)` for the phone and offline tool. Return `valid`, `malformed`, `digest_mismatch` or `invalid_signature`. Also test a correction, a changed payload with a recomputed digest, a wrong key and malformed input.

## Planned routes

These routes are outside the first milestone. Reviewer routes will require a verified Supabase session. Database roles map reviewers to the public catalogue and judges to the sandbox.

| Planned route | Contract |
| --- | --- |
| `GET /api/review` and `GET /api/review/{packId}` | List jobs and open a private draft in the reviewer's scope. |
| `POST /api/review/{packId}/publish` | Send `PublishAction` with draft ID, expected revision, reason and five findings. |
| `POST /api/review/{packId}/reject` | Send `RejectAction` with draft ID, expected revision and reason. |
| `GET /api/revisions/{id}` | Return the original `SignedDownload` and its separate successor link. |

Each publish or reject decision will run in one transaction. Lock the pack first, then the job. Check scope, draft ownership and open status. Compare `latest_revision_id IS NOT DISTINCT FROM expected_revision`, with null for the first publication. Return HTTP 409 and the current revision on a stale decision. Publication must insert the signed revision, change the current pointer and close the job together. Roll back on failure. Rejection must preserve the current card.
