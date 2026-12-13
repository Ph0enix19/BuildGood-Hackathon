# BuildGood integration guide

[The TypeScript contracts](src/contracts.ts) define the wire format. Each schema has a `.parse(value)` method. Import the same name as a type when a caller needs only a TypeScript annotation. The [fixtures](tests/fixtures/fictional) contain fictional packs and evidence. Keep them out of the live catalogue.

Shared schemas, API routes, server modules, and database migrations live under `src/` and `supabase/migrations/`. Shopper screens, the reviewer workspace, revision history, and the independent verifier live under `frontend/src/`. The research pipeline, citation checks, and research tests live under `src/research/` and `tests/research/`. See [BACKEND.md](BACKEND.md) for local commands.

## Frontend and backend

```ts
import {
  Barcode, Examples, LookupResponse, RequestInput, RequestResponse, RequestStatus,
  PublishAction, RejectAction, RetryAction, ReviewQueue, ReviewDetail,
  ReviewDecision, ReviewConflict, SignedDownload, TrustedPublicKey,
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
| `GET /api/publisher-key` | Returns the server's 64-character lowercase hex Ed25519 public key as JSON (`TrustedPublicKey`). Compare with an independently obtained key before trusting signatures. |
| `GET /api/revisions/{id}` | Returns one `SignedDownload` envelope with `canonicalJson`, `digestHex`, `signatureBase64` and `nextRevisionUrl`. |
| `GET /api/revisions/{id}/history` | Returns `RevisionHistory`, walking signed `priorDigest` links from the requested revision back to the initial revision. |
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

Start with issuer and manufacturer searches. Treat fetched text as untrusted. The research module checks passage containment, issuer authority, pack identity, market, and dates before returning a draft. Keep unsupported claims unresolved. A valid draft enters `awaiting_review`. A timeout, malformed result, or provider failure leaves the receipt at `needs_attention`. No provider can publish through this function.

## Backend and verifier

Use [signed.json](tests/fixtures/fictional/signed.json), [modified.json](tests/fixtures/fictional/modified.json) and the separate [disposable public key](tests/fixtures/fictional/publicKeyHex.json). The edited fixture changes one letter in a statement. The expected results are `valid` and `digest_mismatch`. Discard the test public key before release.

1. The signed payload is a `Revision`. It includes version numbers, pack, findings, publisher, date and time, revision ID, correction reason and prior digest. The first revision uses null for the prior digest and correction reason.
2. Serialize with RFC 8785. Hash the exact UTF-8 bytes of `canonicalJson` with SHA-256. Encode the digest as 64 lowercase hex characters in `digestHex`. Sign the raw 32 digest bytes with Ed25519. Encode the signature as padded standard Base64 in `signatureBase64`.
3. Keep `nextRevisionUrl` outside the signed text. Use null when there is no successor. The trusted public key is 32 raw Ed25519 bytes encoded as 64 lowercase hex characters. Pin it separately in the verifier.
4. Frontend owns `verifyRevision(download, trustedPublicKey)` for the phone and offline tool. Return `valid`, `malformed`, `digest_mismatch` or `invalid_signature`. Also test a correction, a changed payload with a recomputed digest, a wrong key and malformed input.

## Protected review

The browser posts only `email` and `password` as JSON to `POST /api/review/session`. The server exchanges them with Supabase Auth and returns only `access_token`. The reviewer screen keeps the token in memory. Reloading or leaving the workspace requires a new sign-in. No refresh token reaches the browser.

Send `Authorization: Bearer <access_token>` on all queue, detail and decision requests. Send POST bodies as `application/json`. The server verifies the token at Supabase Auth and reads the role in Postgres. It ignores scope headers and query parameters. Strict request schemas reject extra body fields. Keep all review data out of shopper pages and shared caches. Treat source text as untrusted plain text.

| Route | Request | HTTP 200 response |
| --- | --- | --- |
| `GET /api/review` | No body | `ReviewQueue` |
| `GET /api/review/{packId}` | Optional `?jobId={uuid}` | `ReviewDetail` |
| `POST /api/review/{packId}/publish` | `PublishAction` | `ReviewDecision` with `status: "published"` |
| `POST /api/review/{packId}/reject` | `RejectAction` | `ReviewDecision` with `status: "rejected"` |

The four routes return HTTP 401 for a missing or invalid session and 403 for a missing role or another scope's pack. An unknown pack or unavailable job returns 404. Invalid input returns 400. Storage or signing failure returns 503 with `{"error":"storage_unavailable"}`. Reload the detail before retrying a failed request. The existing public reviewer retry route still returns 202 on success.

### Queue

Use `ReviewQueue.parse` on this example response to `GET /api/review`. Use `item.pack.id` in the detail and decision paths. Show "Judge sandbox" when `scope` is `sandbox`. Do not offer live retries or public downloads there.

```json
{
  "scope": "public",
  "items": [
    {
      "pack": {
        "barcode": "0012345678905",
        "brand": "Fictional Orchard",
        "id": "10000000-0000-4000-8000-000000000001",
        "market": "MY",
        "name": "Example tea",
        "size": "20 sachets",
        "unitType": "retail_pack",
        "variant": "Plain"
      },
      "expectedRevision": null,
      "job": {
        "jobId": "30000000-0000-4000-8000-000000000001",
        "status": "awaiting_review",
        "createdAt": "2026-12-12T23:55:00.000Z",
        "draftId": "40000000-0000-4000-8000-000000000001"
      }
    }
  ]
}
```

The queue includes open jobs and published cards available for correction. A card without research has `job: null`. Use `job.status` to distinguish pending work, research in progress, failures and drafts ready for review. The queue omits rejected packs without a published card.

### Private draft

This is the response to `GET /api/review/10000000-0000-4000-8000-000000000001`. The default detail shows the active job or latest closed job. Add `?jobId=30000000-0000-4000-8000-000000000001` to reopen that job after resubmission. The pack fields describe the current pack record.

```json
{
  "scope": "public",
  "pack": {
    "barcode": "0012345678905",
    "brand": "Fictional Orchard",
    "id": "10000000-0000-4000-8000-000000000001",
    "market": "MY",
    "name": "Example tea",
    "size": "20 sachets",
    "unitType": "retail_pack",
    "variant": "Plain"
  },
  "expectedRevision": null,
  "job": {
    "jobId": "30000000-0000-4000-8000-000000000001",
    "status": "awaiting_review",
    "createdAt": "2026-12-12T23:55:00.000Z",
    "draftId": "40000000-0000-4000-8000-000000000001"
  },
  "draft": {
    "draftOrigin": "ai_draft",
    "sources": [
      {
        "id": "s1",
        "title": "Example tea",
        "publisher": "Fictional Orchard",
        "url": "https://example.org/tea",
        "domain": "example.org",
        "sourceRole": "manufacturer",
        "retrievedOn": "2026-12-13",
        "query": "Example tea Malaysia",
        "fetchedText": "We pack Example tea in Malaysia. This is fictional evidence."
      }
    ],
    "rows": [
      {"topic": "certification", "proposedStatus": "Not checked", "reason": "No matching issuer record found.", "mismatchFlags": []},
      {"topic": "sourcing", "proposedStatus": "Manufacturer claim", "statement": "The supplier says it packs this tea in Malaysia.", "sourceId": "s1", "passage": "We pack Example tea in Malaysia.", "scope": "Packing location only", "checkedOn": "2026-12-13", "reviewDueOn": "2027-06-01", "expiresOn": "2027-12-01", "mismatchFlags": []},
      {"topic": "wages", "proposedStatus": "Not checked", "reason": "No facility audit found.", "mismatchFlags": []},
      {"topic": "financing", "proposedStatus": "Not checked", "reason": "Parent company unresolved.", "mismatchFlags": []},
      {"topic": "campaign", "proposedStatus": "Not checked", "reason": "No campaign list checked.", "mismatchFlags": []}
    ]
  },
  "failure": null,
  "rejectionReason": null,
  "currentRevision": null
}
```

Match each `sourceId` to `draft.sources[].id`. Compare `passage` with `fetchedText` and show `mismatchFlags`. A job without a draft has `draft: null` and `job.draftId: null`. A failed job has a private `failure` such as `{"ok":false,"code":"timeout","reason":"Research timed out."}`. Use its `jobId` for retry. Only a reviewer can see `rejectionReason`.

### First publication

For `awaiting_review`, send this body to `POST /api/review/10000000-0000-4000-8000-000000000001/publish`. Copy `job.draftId` and `expectedRevision` from the detail. The human reviewer supplies five final findings. Copy only the public source fields. Omit `freshness`, private evidence and review notes. The server accepts an omitted or null first reason. It discards a first approval note sent by older clients.

```json
{
  "draftId": "40000000-0000-4000-8000-000000000001",
  "expectedRevision": null,
  "findings": [
    {
      "reason": "No matching issuer record found.",
      "status": "Not checked",
      "topic": "certification"
    },
    {
      "source": {
        "checkedOn": "2026-12-13",
        "expiresOn": "2027-12-01",
        "publisher": "Fictional Orchard",
        "reviewDueOn": "2027-06-01",
        "scope": "Packing location only",
        "searchSteps": [
          "Open the tea listing."
        ],
        "url": "https://example.org/tea"
      },
      "statement": "The supplier says it packs this tea in Malaysia.",
      "status": "Manufacturer claim",
      "topic": "sourcing"
    },
    {
      "reason": "No facility audit found.",
      "status": "Not checked",
      "topic": "wages"
    },
    {
      "reason": "Parent company unresolved.",
      "status": "Not checked",
      "topic": "financing"
    },
    {
      "reason": "No campaign list checked.",
      "status": "Not checked",
      "topic": "campaign"
    }
  ]
}
```

The response identifies the new revision.

```json
{"status":"published","revisionId":"20000000-0000-4000-8000-000000000001"}
```

Refresh the detail after success. A public reviewer can also open `GET /api/lookup?packId=10000000-0000-4000-8000-000000000001`. Use its `revisionId` for the public download.

### Correction

Open the published pack with the same detail route. Start with `currentRevision.findings`. The complete `currentRevision` follows the `Revision` schema without freshness labels. Send the edited findings to the same publish route with `draftId: null`, the returned `expectedRevision` and a nonempty public reason. No new job or provider call is necessary. If a separate open follow-up draft exists, send its ID to decide that draft as part of the correction.

```json
{
  "draftId": null,
  "expectedRevision": "20000000-0000-4000-8000-000000000001",
  "reason": "Clarified which pack the supplier statement covers.",
  "findings": [
    {
      "reason": "No matching issuer record found.",
      "status": "Not checked",
      "topic": "certification"
    },
    {
      "source": {
        "checkedOn": "2026-12-13",
        "expiresOn": "2027-12-01",
        "publisher": "Fictional Orchard",
        "reviewDueOn": "2027-06-01",
        "scope": "Packing location for the 20 sachet pack only",
        "searchSteps": [
          "Open the tea listing."
        ],
        "url": "https://example.org/tea"
      },
      "statement": "The supplier says it packs this tea in Malaysia.",
      "status": "Manufacturer claim",
      "topic": "sourcing"
    },
    {
      "reason": "No facility audit found.",
      "status": "Not checked",
      "topic": "wages"
    },
    {
      "reason": "Parent company unresolved.",
      "status": "Not checked",
      "topic": "financing"
    },
    {
      "reason": "No campaign list checked.",
      "status": "Not checked",
      "topic": "campaign"
    }
  ]
}
```

The response identifies the correction.

```json
{"status":"published","revisionId":"20000000-0000-4000-8000-000000000002"}
```

### Rejection

As an alternative to first publication, send this body to `POST /api/review/10000000-0000-4000-8000-000000000001/reject`. Use the actual base revision if a card already exists. The reason stays private. An existing card remains available.

```json
{
  "draftId": "40000000-0000-4000-8000-000000000001",
  "expectedRevision": null,
  "reason": "The retrieved listing names a different size."
}
```

The response confirms the decision.

```json
{"status":"rejected"}
```

### Stale edit

A repeated decision, wrong draft, closed job or superseded revision returns HTTP 409. Parse the body with `ReviewConflict`. The identifier is null when no card exists. Reload the detail and ask the reviewer to compare changes before resubmitting.

```json
{"error":"conflict","currentRevision":"20000000-0000-4000-8000-000000000002"}
```

## Public signed download

Fetch `GET /api/revisions/20000000-0000-4000-8000-000000000001` without authentication. Parse the envelope with `SignedDownload`. Hash the UTF-8 bytes of the returned `canonicalJson` string. Preserve those bytes when saving it. A missing, malformed or sandbox ID returns HTTP 404.

This exact example uses the existing disposable [verifier fixture](tests/fixtures/fictional/signed.json) and its fictional publisher. The public server attributes new cards to `BuildGood`. The example shows the original after a correction. Before correction, `nextRevisionUrl` was null.

```json
{
  "canonicalJson": "{\"correctionReason\":null,\"findings\":[{\"reason\":\"No matching issuer record found.\",\"status\":\"Not checked\",\"topic\":\"certification\"},{\"source\":{\"checkedOn\":\"2026-12-13\",\"expiresOn\":\"2027-12-01\",\"publisher\":\"Fictional Orchard\",\"reviewDueOn\":\"2027-06-01\",\"scope\":\"Packing location only\",\"searchSteps\":[\"Open the tea listing.\"],\"url\":\"https://example.org/tea\"},\"statement\":\"The supplier says it packs this tea in Malaysia.\",\"status\":\"Manufacturer claim\",\"topic\":\"sourcing\"},{\"reason\":\"No facility audit found.\",\"status\":\"Not checked\",\"topic\":\"wages\"},{\"reason\":\"Parent company unresolved.\",\"status\":\"Not checked\",\"topic\":\"financing\"},{\"reason\":\"No campaign list checked.\",\"status\":\"Not checked\",\"topic\":\"campaign\"}],\"pack\":{\"barcode\":\"0012345678905\",\"brand\":\"Fictional Orchard\",\"id\":\"10000000-0000-4000-8000-000000000001\",\"market\":\"MY\",\"name\":\"Example tea\",\"size\":\"20 sachets\",\"unitType\":\"retail_pack\",\"variant\":\"Plain\"},\"priorDigest\":null,\"publishedAt\":\"2026-12-13T00:00:00Z\",\"publisher\":\"Fictional test publisher\",\"revisionId\":\"20000000-0000-4000-8000-000000000001\",\"rubricVersion\":1,\"schemaVersion\":1}",
  "digestHex": "fb6bf5ed05a023a6fbc9475f7d34cd369e04b989ed2d3d1998f6e6a01fefa9d6",
  "signatureBase64": "IFhPqIwDz0ts5dnsI+cpUFqptiEZrxO05P47i0T49qdBoBpZLwsLKB5FcZWtSDfulZLuaqzl0nQgLh+gxAX2CA==",
  "nextRevisionUrl": "/api/revisions/20000000-0000-4000-8000-000000000002"
}
```

Follow `nextRevisionUrl` one correction at a time. It sits outside the signature. Each correction signs the preceding digest in `priorDigest`. The latest revision has no successor. Use lookup for expiry and review dates as of today.
