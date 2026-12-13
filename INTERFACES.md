# How the three teammates connect their work

These are proposed implementation details for the first build. The examples use fictional data. Keep them out of the live catalogue.

## Frontend and backend

Use one Next.js app with TypeScript and Supabase Postgres. Backend owns `src/contracts.ts`, `src/app/api/`, `src/server/` and `supabase/`. Frontend owns the pages under `src/app/` and shared views under `src/ui/`. The third teammate owns `src/verify/`, `tools/verify/` and the pack sheets.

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

## Backend and verifier

Agree on the following format before writing either module. Use a disposable test key for the first shared example.

1. The publication module checks reviewer permission, the expected revision and all five findings. Require a named source, scope and checked date for sourced findings. Record expiry and review dates where applicable. Keep private notes, credentials and shopper details out of the public record.
2. Include the schema and rubric versions, pack identity, findings, public attribution, publication time, revision identifier, correction reason and prior digest in the revision. Use null for the first prior digest. Serialize with RFC 8785 and encode as UTF-8.
3. Compute SHA-256 over those bytes. Sign the raw 32 digest bytes with Ed25519 on the server. Store the original bytes, digest and signature. Commit the revision and update the latest pointer in one transaction conditional on the expected revision. Reject direct browser writes. Keep judge test data separate.
4. The download contains `payloadBase64`, `digestHex` in lowercase and `signatureBase64`. Distribute the trusted public key separately in the verifier release. Never trust a replacement key supplied by the download.
5. The third teammate implements `verifyRevision(download, trustedPublicKey)`. Decode the payload, recompute the digest, compare it and check the signature. Return `valid`, `malformed`, `digest_mismatch` or `invalid_signature`. The phone and standalone tool use the same module. No database or network access is needed for this check.

Test a valid original, a valid correction, a changed payload, a changed payload with a recomputed digest, a wrong key and malformed input. An older version can pass verification while a newer version exists. The history module reports that separately.
