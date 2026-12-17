# Deploying the report API (Vercel, Hobby)

Status: prepared and tested locally. Nothing in this file has been run against
Vercel yet. Each step below changes an external service and needs approval.

## Shape

| Project | Root directory | What it serves | Deploys on |
|---|---|---|---|
| `close-acceleration-pack` (exists) | `frontend/` | The Vite site | Push to `main` |
| `close-acceleration-pack-api` (new) | repository root | `app/main.py` (FastAPI, Python 3.12) | Push to `main` |

The browser calls the API across origins. The API allows exactly one origin
(`CLOSE_PACK_ALLOWED_ORIGINS`). The site keeps working without the API: if
`VITE_REPORT_API_URL` is unset it is sample-only, as it is today.

The repository files that drive the API project:

- `pyproject.toml`: Python `>=3.12,<3.13`, exact dependency pins,
  `[tool.vercel] entrypoint = "app.main:app"`.
- `requirements.txt`: the same pins. Vercel's documentation does not state
  which file wins when both exist, so a test keeps them identical.
- `vercel.json`: `maxDuration` 60 s for `app/main.py`, and `excludeFiles`, which
  keeps `frontend/`, `video-production/`, `docs/`, `tests/`, `data/` and similar
  folders out of the function bundle. The existing site project uses
  `frontend/` as its root and does not read this file.

## Protection layers

| Layer | Scope | Setting |
|---|---|---|
| Vercel WAF rate-limit rule (Hobby: one rule per project) | Per client IP, counted per Vercel region | POST `/v2/*`: 10 requests per 60 s, then 429 |
| App limiter (`app/main.py`) | Per instance only, reset on every cold start | 10 per client per minute, 120 per hour across all clients |
| App concurrency and time caps | Per instance | 2 runs at once, 45 s per run; function maximum 60 s |
| Body limits | App 1 MiB file (+64 KiB form), platform 4.5 MB | 413 above the limit |
| CORS | Browser only, not access control | One exact origin |
| Automatic DDoS mitigation | Platform-wide, all plans | On by default |

There is no global (all-clients) cap on Hobby. The WAF counts only by IP or
JA4 on Hobby, and the app limiter is per instance. The remaining backstop is
the Hobby usage allowance, which pauses the feature rather than billing.

## Steps (in order)

1. **Push `main`.** This also redeploys the site with every commit since the
   last push (currently the scenario upgrade).

   ```sh
   git push origin v2-checkpoint:main
   ```

2. **Create and link the API project** (from the repository root):

   ```sh
   vercel project add close-acceleration-pack-api
   vercel link --yes --project close-acceleration-pack-api
   vercel git connect            # same GitHub repository, production branch main
   vercel env add CLOSE_PACK_ALLOWED_ORIGINS production   # value: https://close-acceleration-pack.vercel.app
   vercel deploy --prod
   ```

   In the project settings, confirm the following:
   - Root Directory is the repository root.
   - Framework Preset is FastAPI.
   - "Automatically expose System Environment Variables" is on. The app uses `VERCEL=1` to trust `x-real-ip`.

   The rate-limit defaults (10 and 120) are in the code, so no other variables are needed.

3. **Smoke-test the API's production URL directly.** The site doesn't call it yet.

   ```sh
   U=https://close-acceleration-pack-api.vercel.app
   curl -s $U/v2/health                                   # {"status":"ok",...}
   curl -s -o /dev/null -w '%{http_code}\n' $U/docs       # 404
   curl -s -o /dev/null -w '%{http_code} %{time_total}\n' -F file=@frontend/public/templates/beacon-baseline.csv $U/v2/generate   # 200; first call includes the cold start
   for i in $(seq 1 11); do curl -s -o /dev/null -w '%{http_code} ' -F file=@frontend/public/templates/beacon-baseline.csv $U/v2/validate; done; echo   # ten 200s, then 429
   ```

4. **Add the WAF rule** (staged as a draft), review it, then publish:

   ```sh
   vercel firewall rules add "Rate limit report API" \
     --condition '{"type":"path","op":"pre","value":"/v2/"}' \
     --condition '{"type":"method","op":"eq","value":"POST"}' \
     --action rate_limit --rate-limit-window 60 --rate-limit-requests 10 \
     --rate-limit-keys ip --rate-limit-action rate_limit --yes
   vercel firewall diff
   vercel firewall publish --yes   # run by the project owner
   ```

5. **Point the site at the API** (Production only) and redeploy the site:

   ```sh
   vercel link --yes --project close-acceleration-pack --cwd frontend
   vercel env add VITE_REPORT_API_URL production --cwd frontend   # value: https://close-acceleration-pack-api.vercel.app
   vercel deploy --prod --cwd frontend
   ```

6. **Check in a browser:**
   - Import Data: upload `beacon-baseline.xlsx`, then Check file, then Generate reports.
   - Download all three reports and the ZIP.
   - Open Scenarios → "Try the $1,000 invoice example".
   - Confirm no errors in the browser console.

## Rollback

- **Site:** remove `VITE_REPORT_API_URL` and redeploy. The site returns to sample-only.
- **API:** `vercel rollback` in the API project, or pause/delete the project.
  Neither affects the site's static build.

## Capacity (Hobby, verified against Vercel's documentation in December 2026)

- 4 CPU-hours of Active CPU, 360 GB-hours of provisioned memory and 1,000,000 invocations a month.
- 2 GB / 1 vCPU per function, fixed on Hobby.
- 300 s maximum duration.
- 4.5 MB request and response bodies.
- WAF rate limiting: one rule, IP or JA4 keys, a 10 s–10 min fixed window, and 1,000,000 allowed requests included.

**Measured locally on Python 3.12:**
- Warm report: about 0.4–0.55 s.
- Engine import: about 2.5 s.
- Response: about 0.5 MB.

**What that allows:**
- About 10,000–25,000 report runs a month before the CPU allowance is used up, depending on how many runs are cold starts.
- One client held at the WAF limit (10 a minute) for about two days without a break could use the whole month's CPU.
- If usage is exceeded, Vercel says the feature cannot be used again until 30 days have passed. The documentation does not say whether this applies to one project or the whole account.
