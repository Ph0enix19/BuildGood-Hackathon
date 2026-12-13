# Barakah Scan frontend

Standalone React, TypeScript, Vite, and Tailwind CSS frontend. It contains no design-tool runtime, configuration, plugins, or remote asset dependencies.

This app lives in `frontend/` alongside the backend in this repository. It can be run and tested on its own; no backend configuration or services are required. The repository root is the directory containing the root `package.json` and `frontend/` folder.

## Run from the repository root

Requirements: Node.js 22 and pnpm 10. Install this app's dependencies once, then start the Vite development server:

```bash
corepack pnpm@10.34.3 --dir frontend install
npm run frontend:dev
```

The default development URL is `http://localhost:5173`.

You can also work from this directory instead:

```bash
corepack pnpm@10.34.3 install
corepack pnpm@10.34.3 dev
```

## Production build

From the repository root:

```bash
npm run frontend:build
npm run frontend:preview
```

The deployable static output is written to `frontend/dist/`.

## Backend integration

- UI source is under `src/`.
- Images, SVG icons, and fonts are under `public/`.
- Replace the prototype form handlers and static product data in `src/App.tsx` with calls to your backend.
- Preserve the existing route paths when configuring your production server.
- Configure your server to return `index.html` for frontend routes such as `/scan`, `/manual`, `/p/*`, and `/review/*`.

## Route map

- `/scan`
- `/p/:barcode`
- `/p/:barcode/integrity`
- `/p/:barcode/history`
- `/manual`
- `/request`
- `/flag`
- `/about`
- `/review/:draftId`
