# Barakah Scan frontend

Next.js and Vite use the same [shopper screens](src/Connected.tsx), [reviewer screens](src/Review.tsx) and [API calls](src/api.ts). The original [design prototype](src/App.tsx) supplies shared controls. Its sample routes run only in the explicit Vite development mode below.

Vite can run on its own for design work. Search, submission, tracking and review need a running backend.

## Run from the repository root

Use Node.js 24 and pnpm 10. Install the frontend dependencies once, then start Vite.

```bash
corepack pnpm@10.34.3 --dir frontend install
npm run frontend:dev
```

Open `http://localhost:5173`. Vite forwards `/api` to `http://127.0.0.1:3000`. Use the [local rehearsal](../DEMO.md#rehearse-locally) for an isolated backend. The app shows a service error if the backend is unavailable.

To inspect the original sample screens without a backend, run `corepack pnpm@10.34.3 --dir frontend dev --mode prototype`. Keep this labelled design preview out of the recording.

Inside `frontend/`, use these commands.

```bash
corepack pnpm@10.34.3 install
corepack pnpm@10.34.3 dev
```

## Production build

Run both commands at the repository root.

```bash
npm run frontend:build
npm run frontend:preview
```

Vite writes its output to `frontend/dist/`. The integrated Vercel project uses the root `npm run build`. Next.js copies static assets and compiles the connected screens with the server routes.

## Backend integration

- UI source is under `src/`.
- Images, SVG icons, and fonts are under `public/`.
- Use the [shared contracts](../src/contracts.ts) and [wire formats](../INTERFACES.md). Keep server code and credentials out of the frontend.
- Add camera support to `Scan` in [Connected.tsx](src/Connected.tsx). Parse the decoded string with `Barcode.safeParse`, preserve leading zeros and call `productPath` with the market. Keep manual entry available on camera denial.
- The publication record downloads the signed envelope. An independent verifier and a full history view remain open. Use the signed and modified fixtures and the separate test key only in development.

## Route map

- `/scan`
- `/p/:barcode?market=MY`
- `/p/:barcode/integrity`
- `/p/:barcode/history`
- `/manual`
- `/request` and `/request#<receipt>`
- `/about`
- `/review` and `/review/:packId`
