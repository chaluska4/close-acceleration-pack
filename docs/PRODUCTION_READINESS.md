# V2.0 production readiness assessment

Status: assessment only. Nothing is deployed, configured or purchased.
All figures are synthetic-data measurements taken locally
(`python scripts/measure_report_run.py`). Prices below were checked against
the vendors' public pages in December 2026 and should be re-checked before
purchase.

## What one report run costs

| Measure | Value |
|---|---|
| CPU time per run | about 0.5 to 0.6 s (cold 0.6 s) |
| Peak memory | about 180 MB measured over sequential runs (two concurrent runs not measured; budget 512 MiB) |
| Request body | at most 1 MiB (typical file: 3 to 8 KB) |
| Response | about 0.5 MB (hard cap 3.5 MB) |
| Storage | none; each run uses a temporary directory that is deleted afterwards |
| Outbound network calls | none |

## Review of the current API

| Area | Today | Gap before a public release |
|---|---|---|
| Rate limiting | 20 requests per minute per client and 400 per hour overall, in memory | Per process only. Keyed on the connecting address, so behind a proxy everyone shares one bucket unless forwarded addresses are trusted. Needs an edge rule. |
| Resource use | Two runs at once, extra requests get 503; 45 s timeout; response size cap | Fine for a demo. Set the platform's instance and concurrency caps to match. |
| Upload security | 1 MiB limit; type and format checks; XLSX limited to 8 MiB expanded and 100 members; macros, external links, embedded objects, DTD/entities, formulas and encryption rejected; defusedxml | Add a platform-level body limit so oversized uploads are dropped before reaching Python. |
| Temporary files | Per-run temporary directory, removed on success, error and cancellation (tested) | None. Keep the filesystem read-only except the temp directory where the host allows it. |
| CORS | Exact origins from `CLOSE_PACK_ALLOWED_ORIGINS`; no credentials; POST and GET only | Set to the production site origin only. CORS is not access control. |
| Errors and logs | Generic 5xx with an 8-character reference; logs contain sizes and timings, never file content (tested) | Ship logs to the host's log viewer and alert on 5xx and 429 counts. |
| Monitoring | `/v2/health` only | Add an uptime check on `/v2/health` and an error-rate alert. |
| Execution limits | Timeout releases the slot only when the work really finishes | Also set a host-level request timeout slightly above 45 s. |

## Hosting options

| Option | Fit | Estimated monthly cost |
|---|---|---|
| **A. Vercel Functions (Python) in the existing project** | Simplest. Same site, so no CORS. Python bundles can be up to 500 MB uncompressed and Hobby functions can run up to 300 s, both well above need. Hobby has hard usage caps rather than surprise bills. Cold starts of a few seconds are likely. | $0 on Hobby (non-commercial use). Pro is $20 per seat if the site ever becomes commercial. |
| **B. Google Cloud Run (container) with the site staying on Vercel** | Best control: scale to zero, one container, explicit memory, concurrency, timeout and maximum-instance settings. Free monthly allowance of about 180,000 vCPU-seconds, 360,000 GiB-seconds and 2 million requests. At 0.6 s per run that is roughly 300,000 runs a month. Requires a billing account and a card. | $0 at demo volume. Even 10,000 runs a month stays inside the free allowance. Cap the instance count at 2 and set a $5 budget alert. |
| C. Always-on small VM or container host | Most predictable, least elastic, and you manage the OS. | About $5 to $7 |

## Recommendation

1. **Start with option A.** It is one vendor, no card, no CORS, and hard caps
   act as the cost ceiling. Add a firewall rate-limit rule on `/v2/*`
   (for example 20 requests per minute per address) and a platform body
   limit of 1 MiB.
2. **If cold starts or limits are a problem, move the API to option B** and set
   `CLOSE_PACK_ALLOWED_ORIGINS` to the site origin. Maximum instances 2,
   memory 512 MiB to 1 GiB, request timeout 60 s, concurrency 2, a budget
   alert at $5, and an uptime check on `/v2/health`. Put a free proxy rate
   limit in front if abuse appears.
3. In both cases keep the in-app disclosure ("fictional data only") and keep
   the API stateless.

## Not yet tested

- Python bundle size and cold-start time on Vercel Functions with
  pandas, matplotlib and openpyxl (expected to fit; not built).
- Behaviour under real load or hostile traffic from the internet.
- Forwarded-address handling behind a proxy.
