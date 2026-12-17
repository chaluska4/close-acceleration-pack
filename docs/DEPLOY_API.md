# Report API on Vercel (Hobby): production deployment

Status: **live since 17 December 2026.** The site uses the API for uploads
and examples; the firewall rule is published and enforcement was verified.
Everything runs on the free Hobby plan with no on-demand billing.

## Production

| Project | URL | Root directory | Deploys on |
|---|---|---|---|
| `close-acceleration-pack` (site) | https://close-acceleration-pack.vercel.app | `frontend/` | Push to `main` |
| `close-acceleration-pack-api` (API) | https://close-acceleration-pack-api.vercel.app | repository root | Push to `main` |

Both projects belong to the `chaluska4s-projects` Hobby team and are
connected to `chaluska4/close-acceleration-pack`. Health check:
`GET https://close-acceleration-pack-api.vercel.app/v2/health`.

## Configuration

**API project**

| Setting | Value |
|---|---|
| Framework preset | FastAPI, entrypoint `app.main:app` (`pyproject.toml`, `[tool.vercel]`) |
| Python | 3.12. The build reads `pyproject.toml` and installs with uv |
| Dependencies | Exact pins in `pyproject.toml`, the same as `requirements.txt` (a test keeps them identical) |
| Function | Fluid compute, region `iad1`, 2 GB / 1 vCPU (fixed on Hobby), `maxDuration` 60 s (`vercel.json`) |
| Bundle | About 71 MB. `excludeFiles` keeps `frontend/`, `video-production/`, `docs/`, `tests/`, `data/` and similar folders out |
| Environment | `CLOSE_PACK_ALLOWED_ORIGINS=https://close-acceleration-pack.vercel.app` (Production) |
| System environment variables | Exposed. The app uses `VERCEL=1` to trust Vercel's `x-real-ip` |

**Site project**

| Setting | Value |
|---|---|
| Environment | `VITE_REPORT_API_URL=https://close-acceleration-pack-api.vercel.app` (Production only) |
| Preview deployments | No API URL, so they run sample-only. The API's CORS setting allows only the production site in any case |

## Protection layers

| Layer | Scope | Setting |
|---|---|---|
| Vercel WAF rule "Rate limit report API uploads" (published) | Per client IP, counted per Vercel region | `POST` with path starting `/v2/`: 20 requests per 600 s fixed window, then 429 at the edge |
| App limiter (`app/main.py`) | Per instance only, reset on every cold start | 10 per client per minute, 120 per hour across all clients |
| App concurrency and time caps | Per instance | 2 runs at once, 45 s per run; function maximum 60 s |
| Body limits | App 1 MiB file (+64 KiB form), platform 4.5 MB | 413 above either |
| Upload checks | App | Macros, external links, embeddings, DTDs and formulas rejected (415); `defusedxml` |
| CORS | Browser only, not access control | One exact origin |
| Automatic DDoS mitigation | Platform-wide | On by default |

There is no global (all-clients) cap on Hobby. The WAF counts only by IP
or JA4 on Hobby, and the app limiter is per instance. The remaining backstop
is the Hobby usage allowance, which pauses the feature rather than billing.

## Verified at release (17 December 2026)

- **Firewall:** 20 POSTs allowed, the 21st blocked at the edge
  (`429`, `x-vercel-mitigated: deny`). `GET /v2/health` was unaffected.
- **App limiter:** the 11th request in a minute was refused (`429`,
  `Retry-After: 60`), even with forged `x-real-ip` and `x-forwarded-for`
  headers. Vercel overwrites them.
- **Financial accuracy:** for the baseline, the +$1,000 marketing case and the
  XLSX template, the payloads, all workbook cells and the embedded chart pixels
  are identical to the local Python 3.12 build. December Operating Income
  (C107) is 108,859.17.
- **Downloads:** all three workbooks and the ZIP. The ZIP passes its
  integrity check, and each entry is identical to its individual download.
- **Uploads:**
  - CSV and XLSX both pass through the live site.
  - Oversized files return 413: 1.2 MB is refused by the app, 5 MB at the edge.
  - Hostile workbooks return 415.
  - A CSV with the wrong columns gets a list of issues (422).
  - A malformed request gets a clean 422.
  - `/docs`, `/redoc`, `/openapi.json` and `/` return 404.
- **Logs:** each line holds only a reference, status, duration and byte counts.
  No filenames, IP addresses, file contents or tracebacks. No 5xx.
- **Mobile:** at 390 px, none of the six pages scrolls sideways.

## Measured performance (production, 17 December 2026)

| Measure | Value |
|---|---|
| Site home page | 104 ms first byte, 198 ms load, 572 ms largest contentful paint, 234 KB |
| File check from the browser | About 0.2 s |
| Report generation | About 1.5 s on the server; 1.6–1.9 s end to end including the 0.5 MB response |
| After about an hour idle | Health 0.22 s, full report 1.83 s (Vercel kept a warm instance) |
| Local comparison | About 0.43 s per report on the development Mac |

## Capacity (Hobby, verified against Vercel's documentation in December 2026)

- **Monthly allowance:** 4 CPU-hours of Active CPU, 360 GB-hours of
  provisioned memory and 1,000,000 invocations.
- **Firewall:** one rate-limit rule per project; 1,000,000 allowed requests
  are included.
- **What that allows:** at about 1.5 s of CPU per report, roughly 9,000–10,000
  reports a month.
- **Worst case:** one IP held at the firewall limit (20 per 10 minutes)
  would need about 10 days of nonstop requests to use the month's CPU.
- **If usage is exceeded:** Vercel says the feature cannot be used again until
  30 days have passed, and nothing is billed. The documentation does not say
  whether this applies to one project or the whole account.

## Deploying changes

Both projects redeploy automatically on every push to `main`. To deploy the
API by hand, use the clean, linked clone of `main`. Never deploy from a
working tree, because the CLI would upload untracked files.

```sh
cd ~/cap-v2-redesign/api/deploy     # linked to close-acceleration-pack-api
git pull --ff-only
vercel deploy --prod
```

Firewall changes are staged, then published by the project owner from the
same directory: `vercel firewall diff`, then `vercel firewall publish --yes`.
On Hobby, `vercel firewall overview` fails with a 402 because it also queries
IP Bypass, a Pro feature. `rules list`, `rules inspect`, `diff` and `publish`
all work.

## Rollback

- **Stop uploads on the site instantly** by promoting the earlier sample-only
  build. It is the same code without the API URL:

  ```sh
  vercel promote https://close-acceleration-pack-8noqbgwwk-chaluska4s-projects.vercel.app
  ```

  To make that permanent, remove the variable and redeploy:
  `vercel env rm VITE_REPORT_API_URL production --project close-acceleration-pack`.
- **API:** run `vercel rollback` from `~/cap-v2-redesign/api/deploy`, or pause
  the project in the dashboard. Neither affects the site's static build.
- **Firewall:** `vercel firewall rules disable "Rate limit report API uploads"`,
  then `vercel firewall publish --yes` (same directory).
