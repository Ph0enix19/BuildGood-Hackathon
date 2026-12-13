# Barakah Scan frontend

Standalone React, TypeScript, Vite, and Tailwind CSS frontend. It contains no design-tool runtime, configuration, plugins, or remote asset dependencies.

## Run locally

Requirements: Node.js 22 and pnpm 10.

```bash
pnpm install
pnpm dev
```

The default development URL is `http://localhost:5173`.

## Production build

```bash
pnpm build
```

The deployable static output is written to `dist/`.

## Backend integration

- Copy this folder into your backend repository as its frontend package.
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
