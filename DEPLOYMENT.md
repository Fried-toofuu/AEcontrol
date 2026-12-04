# Deployment

AEcontrol deploys as a static site (Cloudflare Pages Free, Git integration).

## Cloudflare Pages project settings

| Setting | Value |
| --- | --- |
| Project name | `aecontrol-app` (closest available slug if taken) |
| Repository | the owner's `AEcontrol` GitHub repository |
| Production branch | `main` |
| Framework preset | Vue (Vite) |
| Root directory | `/` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Node version | 22 (22.23.5 was used for local verification; any supported Node 22 runtime is acceptable) |
| Environment variables | none required |

Every push to `main` triggers a production build and deployment. Pull requests get preview deployments.

## Why no SPA redirect rules

The router uses **hash history** (`/#/overview`), so any deep link and refresh resolves to `/` on the host. No `_redirects` or 404 rewrites are needed; the static service worker, `theme-boot.js`, web manifest and firmware manifest are served from the build root as plain static assets.

## Firmware downloads and network behavior

- The application makes no network calls besides its own origin, except the existing firmware download host (`hub.xsyd.top`) used by the verified firmware-update flow — unchanged from upstream.
- Cloudflare may inject its Web Analytics beacon at the edge; it is controlled in the Cloudflare dashboard (Web Analytics → disable) and is not part of this repository. The desktop build and `vite preview` never include it.
- No analytics, no backend, no database, no Workers.

## Local production check

```bash
npm ci
npm run build
npm run preview   # http://127.0.0.1:4173
```

Demo transports (`AE64 Pro`, `AE64 Max`, `Pro XInput`, generic board) let you exercise the whole UI without hardware.

## Updating the deployed site

```bash
git pull
npm ci
npm test && npm run typecheck && npm run build
# then commit and push to main — Cloudflare rebuilds automatically
```

## Rollbacks

- Cloudflare dashboard → Pages project → Deployments → open a previous successful deployment → **Rollback to this deployment**.
- Or revert the offending commit on `main` and push; a new production build follows automatically.
