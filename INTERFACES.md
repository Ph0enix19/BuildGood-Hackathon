# How the three teammates connect their work

These are proposed implementation details for the first build. The examples use fictional data. Keep them out of the live catalogue.

## Frontend and backend

Use one Next.js app with TypeScript and Supabase Postgres. Backend owns `src/contracts.ts`, `src/app/api/`, `src/server/` and `supabase/`. Frontend owns pages, `src/ui/`, `src/verify/` and `tools/verify/`. The third teammate owns `src/research/`, its tests and the pack sheets.

| Module | Interface | What the caller can rely on |
| --- | --- | --- |
| Catalogue | `GET /api/lookup?barcode=…&market=MY` or `?name=…&market=MY` | Return `known`, `choose` with pack options, or `unknown`. Keep leading zeros. Validate check digits. A malformed barcode returns 400. A database error returns 503. Neither counts as an unknown pack. |
| Research | `POST /api/requests` with barcode, market, brand and size. Read `GET /api/requests/{receipt}`. | Return an opaque receipt and status link. Enforce one open request per normalized barcode and market in the database. Return the same receipt on retry. Hide private details. |
| Review | `GET /api/review/{packId}` and `POST /api/review/{packId}/publish` | Require a Supabase session and reviewer permission for that pack. Accept the expected revision, changed findings and reason. Use a null expected revision for first publication. Return 409 on stale edits and show the latest version before retrying. |
| History | `GET /api/revisions/{id}` | Return the original signed download plus a separate link to the next revision if one exists. Never edit the signed bytes when a source expires or a correction appears. |

### Example known response

```json
{
  "kind": "known",
  "pack": {"id":"demo-tea","name":"Example tea","size":"20 sachets","market":"MY"},
  "revisionId": "demo-r1",
  "findings": [
    {"topic":"certification","status":"Not checked","reason":"No current record matched this pack."},
    {"topic":"sourcing","status":"Manufacturer claim","statement":"The supplier says it packs this tea in Malaysia.","source":{"publisher":"Example supplier","url":"https://example.org/tea","scope":"Packing location only","checkedOn":"2026-12-13"}},
    {"topic":"wages","status":"Not checked","reason":"No facility wage audit was available."},
    {"topic":"financing","status":"Not checked","reason":"The team has not reviewed the parent company."},
    {"topic":"campaign","status":"Not checked","reason":"The team has not checked a campaign list."}
  ],
  "historyUrl": "/api/revisions/demo-r1"
}
```

The other lookup responses have shapes `{"kind":"unknown"}` and `{"kind":"choose","options":[{"id":"a","size":"20 sachets"},{"id":"b","size":"60 sachets"}]}`. Resolve a selection with `GET /api/lookup?packId=a&market=MY`. A successful request returns `{"receipt":"demo-ticket","statusUrl":"/api/requests/demo-ticket","status":"pending"}`.

## AI research and review

Backend creates a private pack ID and a pending job after the shopper confirms the brand, product name, variant, size, retail barcode and market. Include those fields in the request. Rate limit requests and reuse open jobs. A scan alone never starts research.

Backend runs a server worker that claims one job atomically and calls the third teammate's `researchPack(pack)`. The function returns a draft or a failure reason. Backend stores the result against the job. The function needs no database access, reviewer credentials or signing key.

1. Use Tavily to search issuer and manufacturer sites for the exact product. Start with two searches per job. Keep provider keys on the server. Send only product details to providers.
2. Give Gemini numbered source texts. Treat the text as untrusted data. Ask for one row per topic with either a proposed statement, source ID and exact passage, or a reason the evidence is missing. Never ask for a religious ruling.
3. Validate all five topics exactly once. Resolve links from the retrieved sources. Check the passage against the original document, then check subject, market, scope and dates. Leave mismatches, conflicting records and inaccessible originals unresolved. The reviewer decides whether the passage supports the wording.

### Example private draft

```json
{
  "sources": [
    {"id":"s1","publisher":"Example supplier","url":"https://example.org/tea","retrievedOn":"2026-12-13"}
  ],
  "rows": [
    {"topic":"certification","reason":"No matching issuer record found."},
    {"topic":"sourcing","statement":"The supplier says it packs this tea in Malaysia.","sourceId":"s1","passage":"We pack Example tea in Malaysia.","scope":"Packing location only"},
    {"topic":"wages","reason":"No facility audit found."},
    {"topic":"financing","reason":"Parent company unresolved."},
    {"topic":"campaign","reason":"No campaign list checked."}
  ]
}
```

The public receipt shows only progress and a link once published. Use `pending`, `researching`, `awaiting_review`, `needs_attention`, `rejected` or `published`. A timeout, exhausted quota or invalid response sets `needs_attention`. A reviewer can retry the same job or enter evidence manually. Label manual work as such.

The protected `GET /api/review` lists jobs. The pack review route returns the private draft and sources. Let the reviewer compare passages, edit findings, assign public statuses and publish with the draft ID and expected revision. Check that the draft belongs to the pack and remains open. Close the job in the publication transaction. A reviewer can instead call `POST /api/review/{packId}/reject` with the draft ID and reason. Rejection leaves any public revision unchanged.

## Backend and verifier

Agree on the following format before writing either module. Use a disposable test key for the first shared example.

1. The publication module checks reviewer permission, the expected revision and all five findings. Require a named source, scope and checked date for sourced findings. Record expiry and review dates where applicable. Keep private notes, credentials and shopper details out of the public record.
2. Include the schema and rubric versions, pack identity, findings, public attribution, publication time, revision identifier, correction reason and prior digest in the revision. Use null for the first prior digest. Serialize with RFC 8785 and encode as UTF-8.
3. Compute SHA-256 over those bytes. Sign the raw 32 digest bytes with Ed25519 on the server. Store the original bytes, digest and signature. Commit the revision and update the latest pointer in one transaction conditional on the expected revision. Reject direct browser writes. Keep judge test data separate.
4. The download contains `payloadBase64`, `digestHex` in lowercase and `signatureBase64`. Distribute the trusted public key separately in the verifier release. Never trust a replacement key supplied by the download.
5. Frontend implements `verifyRevision(download, trustedPublicKey)`. Decode the payload, recompute the digest, compare it and check the signature. Return `valid`, `malformed`, `digest_mismatch` or `invalid_signature`. The phone and standalone tool use the same module. No database or network access is needed for this check.

Test a valid original, a valid correction, a changed payload, a changed payload with a recomputed digest, a wrong key and malformed input. An older version can pass verification while a newer version exists. The history module reports that separately.
