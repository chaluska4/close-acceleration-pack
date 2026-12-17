# Close Acceleration Pack

**Month-end close reporting for FP&A, calculated instead of assembled by hand.**
Beacon Outdoor Goods is a fictional consumer-goods company; every figure here is
synthetic (seeded, reproducible), and nothing is real company reporting.

## The business problem

Each month the finance team re-keys the ledger into spreadsheets, rebuilds the
variance bridge, rechecks controls, and chases a close calendar. It is slow, and
the errors that matter are quiet ones: a bridge that is a few dollars off, a
favorable/unfavorable flag with the wrong sign, a control marked "Effective"
because nobody retested it, a task marked done while its prerequisite is still open.

## The method

Every number comes from one ledger of actuals, budget and forecast, and is
recomputed each run:

- **Variance vs. budget and forecast** for every P&L line, with favorable or
  unfavorable judged economically (lower COGS is favorable), not by sign.
- **Materiality** flags a variance only when it is more than 5% *and* more than
  $10,000 (with a $1,000 floor), so noise does not bury the drivers that matter.
- **An operating income bridge built from leaf lines only**, checked
  independently to the cent. If it does not reconcile to $0.00, no report is
  produced.
- **Controls tested against the data**, not hard-coded. COGS as a share of
  revenue is compared with budget and forecast (exception beyond 200 bps).
  Controls a P&L file cannot support are shown as *Not assessed*, never as passing.
- **A close checklist with dependencies**: a task cannot stay Complete while a
  prerequisite is unresolved.

## The business value

A reviewer sees the finding first, then the dollars, then what to check next.
The same data always yields the same workbooks, so the close is repeatable and
auditable. A one-cell change shows its full effect: add $1,000 to December
marketing and operating income falls by exactly $1,000, and nothing else moves.

![Original vs. revised: one cell changed, +$1,000 December marketing (synthetic data)](docs/images/v2-marketing-comparison.png)

## What it does

- **KPI Dashboard** — six executive KPI cards (Revenue, Budget Attainment
  %, Gross Margin %, Operating Income, Operating Margin %, Forecast
  Accuracy %) with plain-language status/trend labels, RAG-coded against
  target, three trend charts, and a management-insights block (top
  favorable driver, top unfavorable driver, risk & action) computed from
  the data every run.
- **Variance Analysis** — actuals vs. budget vs. forecast across the full
  P&L, with materiality-threshold flagging, an Operating Income waterfall
  bridge that reconciles exactly, and an auto-generated executive summary
  (top favorable/unfavorable drivers) — written from the numbers, not
  hand-typed.
- **Close Checklist & Controls Log** — a Day 1–5 close calendar (task,
  owner, reviewer/approver, dependency, evidence, status) with live
  dependency-cascade logic (a task can't stay "Complete" if a prerequisite
  is in Exception), plus a 12-control testing log spanning completeness,
  accuracy, and authorization, evaluated live against the dataset rather
  than hardcoded to "Effective."

## Finance credibility

This isn't just numbers dropped into a template — the logic a reviewer
would actually check is implemented and tested:

- **Actual vs. Budget vs. Forecast**, computed from the same SQLite ledger
  for every P&L line, every month.
- **Favorable/unfavorable logic is economic, not sign-based** — a lower
  COGS actual is favorable even though it's a negative variance; a sign
  flip in a profit line (e.g. Operating Income crossing from positive to
  negative) is flagged as not-meaningful rather than shown as a
  misleading percentage.
- **Materiality handling** — variances are flagged only past a configurable
  threshold (±5% or $10K), so immaterial noise doesn't crowd out the
  drivers that matter.
- **Operating Income waterfall reconciles exactly** — built from leaf-level
  P&L lines only (never a calculated subtotal double-counted as its own
  bar); the bridge sums to the OI variance to the penny, asserted in tests
  and shown explicitly on the Waterfall sheet.
- **Close dependencies, control ownership, retained evidence, and
  exception handling** — the close calendar cascades status through task
  dependencies (a downstream task depending on an open Exception becomes
  Blocked, not silently Complete), and each of the 12 logged controls
  carries an owner, reviewer, evidence reference, and — when triggered —
  a specific exception note naming which comparison breached threshold.

## Try it

Run the two commands under *Live reports API* below, then open http://localhost:5173. Open the Overview. (1) Click **Run example**:
the baseline CSV is uploaded through the real path and a finding appears.
(2) Click **Add $1,000 to December marketing**: original and revised runs show
side by side. Operating income moves $108,859.17 -> $107,859.17 and operating
income vs. budget -$58,521.26 -> -$59,521.26, with a $0.00 bridge residual.
(3) **Show exact dollars**, then **Inspect the variance**. (4) **Reset to
sample**. (5) **Try your own synthetic data**: pick a file (nothing is sent
yet), **Check file**, review the preview, **Generate reports**; the Outputs tab
then offers the three workbooks (held in memory, never stored).


<img src="docs/images/v2-mobile-390.png" alt="The same screen at 390px wide (synthetic data)" width="260">

## Screenshots

**Executive KPI Dashboard**
![KPI Dashboard — executive KPI cards and management insights](docs/images/kpi-dashboard.png)

**Variance Analysis — Favorable/Unfavorable Drivers**
![Variance Analysis — favorable and unfavorable drivers with $ and % impact](docs/images/variance-summary.png)

**Close Calendar**
![Close Calendar — Day 1-5 tasks with dependency-cascade status](docs/images/close-calendar.png)

## Portfolio note

**Beacon Outdoor Goods and all financial data in this repository are
fictional and synthetically generated** (seeded RNG, reproducible from a
clean clone). This is a portfolio project demonstrating an FP&A reporting
workflow — not real company reporting, and not based on any actual
company's financials.

## Technical implementation

### Architecture

```
Synthetic source data → SQLite → Python validation/calculations → Excel deliverables
```

Calculation modules (`variance.py`, `kpi.py`, `controls.py`) never import
`openpyxl` — they return plain pandas DataFrames/dicts and are unit-tested
as such. All spreadsheet formatting lives in `excel_export.py` alone, so
the math and the presentation are independently verifiable.

### How to run

```bash
git clone <this-repo> && cd close-acceleration-pack
python3.12 -m venv .venv && source .venv/bin/activate   # Python 3.12 required
pip install -r requirements.txt
make all
```

Dependencies are pinned exactly (see the note in `requirements.txt`); the
security-patched web and imaging packages need Python 3.11+, and 3.12 is the
version the API runs on in production.

That generates `output/variance_analysis.xlsx`, `output/kpi_dashboard.xlsx`,
and `output/close_checklist.xlsx` from a freshly-seeded database. No setup
needed to just look at the output, though — the current deliverables are
already committed in [`deliverables/`](deliverables/).

Other targets: `make test` runs the full suite; `make deliverables` copies
fresh output into `deliverables/`; `make dashboard-screenshots` regenerates
the screenshots below (macOS only, see
[`docs/generate_dashboard_screenshots.py`](docs/generate_dashboard_screenshots.py)).

### Live reports API (V2.0)

The four tabs now have a compact **Run a close** panel (Overview and Outputs).
The packaged sample stays instant, static and API-free. The other paths go
through a small stateless Python API that recomputes every figure with the
same engine and returns the payload plus three fresh workbooks.

```bash
pip install -r requirements.txt -r requirements-api.txt
make api         # terminal 1: http://127.0.0.1:8000  (GET /v2/health)
make web-live    # terminal 2: http://localhost:5173  (Vite, pointed at the API)
# `make web` runs the static, sample-only app (no API configured; live actions hidden)
make templates   # regenerate the downloadable templates (a test checks they are current)
```

**Input contract v1.** CSV (UTF-8) or one-sheet XLSX (`Data`, no formulas), 12
months of one year, 23 named columns, exact cents (up to 2 decimals, up to
$1B), units 1 to 100,000,000, at most 1 MiB. Macros, external links, embedded
objects, DTD/entities and encrypted files are rejected.

**Assumptions and limits.**
- Fictional data only. The file is sent to a server and processed; nothing is
  persisted. No inputs or reports appear in URLs, storage or analytics, and a
  refresh returns to the sample.
- Materiality uses 5%, $10,000, a $1,000 floor and 200 bps (strictly "more than"),
  evaluated in exact cents. They are model assumptions, not your policy.
- Generated runs have a fresh not-started checklist; controls with no evidence
  show **Not assessed**. The Day 1-5 story on the sample is simulated.
- The forecast is used as supplied; its creation date cannot be verified.
- The API has a body limit, concurrency cap, timeout and in-memory rate limit
  per process. A public deployment would still need edge rate limits, hosting
  and monitoring, which are out of scope for V2.0.
- Set `VITE_REPORT_API_URL` to enable live mode; the API allows only the
  origins in `CLOSE_PACK_ALLOWED_ORIGINS` (see `app/main.py`).

### Web App (Frontend)

A standalone, deployable web UI for this project lives in [`frontend/`](frontend/) —
a React + TypeScript + Tailwind single-page app with four views (Executive
Overview, Variance Analysis, Close Checklist & Controls, Outputs) built for
a finance audience, not a code audience. It reads the same computed numbers
as the Excel workbooks — never re-derived, never mocked — through a small
JSON export layer (`scripts/export_frontend_data.py`) that calls the
existing `variance`/`kpi`/`controls` modules and serializes their output;
no financial logic lives in the frontend.

**Run it:**

```bash
# from the repo root, after `make all` has seeded the database
make frontend-data   # copies output/*.xlsx -> deliverables/, then writes
                      # frontend/src/data/*.json + frontend/public/ assets

cd frontend
npm install
npm run dev           # http://localhost:5173
```

`npm run build` produces a static `frontend/dist/` deployable to any static
host (Vercel, Netlify, GitHub Pages, S3) with zero server configuration —
routing is hash-based (`/#/variance`) specifically so a direct link works
without a rewrite rule. Re-run `make frontend-data` any time the
underlying data or deliverables change; the frontend has no independent
data source to go stale against.

### Validation

- `python -m unittest discover -s tests -v` — 146 tests covering variance
  math, waterfall reconciliation, KPI/RAG logic, controls dependency
  cascades, input validation, the report-generation service and API, and
  end-to-end workbook generation.
- `tests/test_validation.py` independently reconstructs and checks the
  cross-cutting financial safeguards: OI waterfall reconciliation to the
  penny for every month, forecast accuracy computed with no look-ahead
  (quarterly forecasts use only actuals known before that quarter
  started), and sign-flip handling on profit-line variances.
- `tests/test_controls.py` checks the dependency-cascade logic (generic
  toy cases and the real scenario data) and the exact bps-threshold
  boundary behavior for the COGS-ratio control.
- Every test builds a **fresh** workbook in an isolated temp directory
  rather than just inspecting committed output, so a regression fails the
  suite instead of hiding in a stale file.

## Design decisions

**Why SQLite.** A single-file, auditable ledger with no server to stand
up — anyone reviewing this repo can open `data/close_pack.db` directly and
see exactly what fed the workbooks.

**Why the module boundaries (calculation vs. presentation).** Keeping
`openpyxl` entirely out of `variance.py`/`kpi.py`/`controls.py` is what
makes the math testable as plain DataFrames, independent of how it's
eventually drawn into a spreadsheet.

**Why synthetic data.** No real company's numbers appear anywhere in this
repo. The dataset is generated with a seeded RNG, so every test, control
result, and screenshot built on it is reproducible from a clean clone.

## Known limitations

- No line item in this model is called "EBITDA" — what's shown is
  Operating Margin % (`Operating Income / Revenue`) under its real name;
  the model has no D&A/interest line items, so true EBITDA can't be
  derived.
- No YoY growth metric is shown anywhere — this dataset covers one fiscal
  year, and synthesizing a second year from an assumed growth rate would
  be fabricated data presented as a real trend. `tests/test_validation.py`
  asserts it's absent from both the KPI registry and the database schema.

## Project docs

- [`SKILLS.md`](SKILLS.md) — full skill → file/function mapping
- [`ASSUMPTIONS.md`](ASSUMPTIONS.md) — every judgment call made while building this, and why
- [`REVIEW.md`](REVIEW.md) — per-phase self-review log
