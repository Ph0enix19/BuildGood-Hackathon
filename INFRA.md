# BuildGood infrastructure and team workflow

This file records the live hosting setup and Git rules for the team. Never commit `.env.local`, database passwords, API keys, or signing keys. Ask Backend in team chat for any local setup values not listed here.

## Live URLs

- **Backend HTTPS preview.** `https://buildgood-git-backend-ph0enix19s-projects.vercel.app`
  Updates on every push to `backend`. Deployment Protection is disabled so teammates can open it on phones over HTTPS for camera testing.
- **Health check.** `https://buildgood-git-backend-ph0enix19s-projects.vercel.app/api/examples`
  Returns `{"examples":[]}` when Vercel is connected to hosted Supabase.
- **Production URL.** `https://buildgood-eight.vercel.app`
  Builds from `main`. This URL will go live once `backend` is merged into `main`.

## Hosted infrastructure summary

- **Vercel.** Hobby plan, Next.js preset, serverless functions pinned to Singapore (`sin1`) to match Supabase latency. Environment variables (`DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `TRUSTED_CLIENT_IP_HEADER`) are stored in Vercel Project Settings, never in Git.
- **Supabase Cloud.** Free plan, Southeast Asia Singapore (`ap-southeast-1`), Postgres 17.
  - All application tables live in the private `buildgood` schema, outside the Supabase Data API.
  - Row Level Security is enabled on all six tables, and `anon` and `authenticated` have no grants on `buildgood`.
  - Applied migration: `supabase/migrations/20261213050000_buildgood.sql`. Treat this file as frozen. Never edit or rename applied migrations; add a new timestamped migration file instead.
  - Backend is the sole owner of pushing migrations to hosted Supabase (`--remote`). Keep all local development on local Docker (`npm run db:local`).
  - **Authentication.** Use email and password sign-in (`signInWithPassword`) and send the access token to backend routes as `Authorization: Bearer <token>`. Do not build magic links or password-reset email flows because Supabase's built-in email limit is 2 emails per hour. Redirect URLs are configured for `http://localhost:3000/**`, `https://buildgood-eight.vercel.app/**`, and `https://buildgood-*-ph0enix19s-projects.vercel.app/**`.
  - **Maintenance notice.** Supabase shows scheduled maintenance on 15 Dec, 22:15 to 23:15, which is after the 14 Dec 12:59 p.m. MYT submission deadline.
- **Research worker plan.** Local testing uses `npm run worker:once`. Production on Vercel Hobby triggers `runOne` through Next.js `after()` inside Fluid Compute (300-second limit) once the backend route update and `src/research/index.ts` are merged.

## Git branching workflow

1. Keep `main` working at all times. Do not push feature work directly to `main`.
2. Each teammate works on their own branch:
   - `frontend` for Person 1
   - `backend` for Person 2
   - `research` for Person 3
3. Base your branch on `main` once `backend` is merged into `main`. If you start before that first merge, branch from `backend` so you have Next.js and `src/contracts.ts`.
4. Merge into `main` through small GitHub Pull Requests after local checks pass (`npm run typecheck`, `npm test`, and `npm run build`).
5. After any pull request merges into `main`, update your branch right away (`git fetch origin && git merge origin/main`) so branches stay close.

## File ownership to avoid merge conflicts

- **Frontend (Person 1).** UI pages and components under `src/app/` excluding `src/app/api/`, client scanner, reviewer dashboard UI, independent signature verifier, and styles.
- **Backend (Person 2).** `supabase/migrations/`, `src/app/api/`, `src/server/`, `src/contracts.ts`, `package.json`, `next.config.ts`, `.env.example`, and `INFRA.md`.
- **AI Research (Person 3).** `src/research/` and research tests under `tests/`.
- **Shared files rule.** If Frontend or AI Research needs a new npm package in `package.json`, a schema change in `supabase/migrations/`, or a contract edit in `src/contracts.ts`, ask Backend to make or coordinate that edit first.