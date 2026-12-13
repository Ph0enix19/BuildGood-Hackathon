# Barakah Scan frontend

Next.js and Vite share [Connected.tsx](src/Connected.tsx), [Scanner.tsx](src/Scanner.tsx), [History.tsx](src/History.tsx), [Review.tsx](src/Review.tsx), [api.ts](src/api.ts), [decode.ts](src/decode.ts), [verify.ts](src/verify.ts) and [ui.tsx](src/ui.tsx). The standalone [design prototype](src/App.tsx) runs only in explicit Vite prototype mode and stays out of production bundles.

Vite can run on its own for design work. Lookup, research requests, receipts, revision history and review need a running backend.

## Run from the repository root

Use Node.js 24 and pnpm 10. Install the frontend dependencies once, then start Vite.

```bash
corepack pnpm@10.34.3 --dir frontend install --frozen-lockfile
npm run frontend:dev
```

Open `http://localhost:5173`. Vite proxies `/api` to `http://127.0.0.1:3000`. Use the [local rehearsal](../DEMO.md#rehearse-locally) for an isolated backend.

To inspect the original sample screens without a backend, run `corepack pnpm@10.34.3 --dir frontend dev --mode prototype`. Keep this design preview out of the recording.

Inside `frontend/`, use these commands:

```bash
corepack pnpm@10.34.3 install --frozen-lockfile
corepack pnpm@10.34.3 dev
```

## Production build

Run both commands at the repository root:

```bash
npm run frontend:build
npm run frontend:preview
```

Vite writes its output to `frontend/dist/`. `scripts/verifier.mjs` builds the standalone offline signature verifier at `public/verify.html`. The integrated Vercel project runs the root `npm run build`, which copies static assets, builds `public/verify.html` and compiles the connected screens with the API routes.

## Architecture and routes

- UI source lives in `src/`.
- Images, SVG icons and fonts live in `public/`.
- `Scanner.tsx` and `decode.ts` decode EAN-8 and EAN-13 barcodes using `@zxing/library`, preserve UPC-A leading zeros with confirmation, stop camera tracks on exit or denial and fall back to manual entry.
- `History.tsx` and `verify.ts` load the signed `priorDigest` chain, check SHA-256 and Ed25519 signatures in WebCrypto, distinguish server-supplied keys from separately entered keys and link to the offline `/verify.html` verifier.
- Shared contracts live in [src/contracts.ts](../src/contracts.ts) and [INTERFACES.md](../INTERFACES.md). Production client bundles contain no server credentials, provider code or prototype fixtures.

Route map:

- `/`, `/scan`
- `/manual` and `/manual?scan=<digits>`
- `/p/:barcode?market=MY`
- `/p/:barcode/history?market=MY` and `/p/:barcode/integrity?market=MY`
- `/request` and `/request#<receipt>`
- `/about`
- `/review` and `/review/:packId`
- `/verify.html`
