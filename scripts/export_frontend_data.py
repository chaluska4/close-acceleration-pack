"""
Exports the real, computed project data to JSON for the frontend
(frontend/src/data/*.json), and copies the real deliverables/screenshots
into frontend/public/ so the frontend is a self-contained, deployable app.

This script contains NO financial logic of its own beyond simple
presentation-layer re-shaping (picking fields, formatting for JSON, and —
for the Actual-vs-Forecast variance view — mirroring the exact same
sort/filter algorithm variance.material_top_drivers() already uses for
Actual-vs-Budget, parameterized for the forecast columns that
variance.compute_variance() already computes). It never recomputes a
number; everything traces back to close_pack.variance/kpi/controls.

Run after `make all` has seeded the database (or run `make all` first via
the `export` Makefile target, which sequences both):

    python scripts/export_frontend_data.py
"""

import json
import shutil
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT))

from close_pack import controls, kpi, payloads, variance  # noqa: E402

DB_PATH = REPO_ROOT / "data" / "close_pack.db"
DELIVERABLES_DIR = REPO_ROOT / "deliverables"
DOCS_IMAGES_DIR = REPO_ROOT / "docs" / "images"

FRONTEND_DATA_DIR = REPO_ROOT / "frontend" / "src" / "data"
FRONTEND_PUBLIC_DELIVERABLES = REPO_ROOT / "frontend" / "public" / "deliverables"
FRONTEND_PUBLIC_IMAGES = REPO_ROOT / "frontend" / "public" / "images"


def build_close(current_period: str) -> dict:
    """Packaged sample: the simulated Day 1-5 calendar and the sample-mode
    controls log. (Regenerated runs use payloads.build_close with a fresh
    calendar.)"""
    return payloads.build_close(
        variance.month_label(current_period), controls.close_calendar(),
        controls.evaluate_controls(str(DB_PATH), mode="sample"), mode="sample")


def write_json(name: str, payload: dict) -> None:
    FRONTEND_DATA_DIR.mkdir(parents=True, exist_ok=True)
    out = FRONTEND_DATA_DIR / name
    out.write_text(json.dumps(payload, indent=2, allow_nan=False))
    print(f"  frontend/src/data/{name}")


def copy_static_assets() -> None:
    FRONTEND_PUBLIC_DELIVERABLES.mkdir(parents=True, exist_ok=True)
    FRONTEND_PUBLIC_IMAGES.mkdir(parents=True, exist_ok=True)
    for f in DELIVERABLES_DIR.glob("*.xlsx"):
        shutil.copy2(f, FRONTEND_PUBLIC_DELIVERABLES / f.name)
        print(f"  frontend/public/deliverables/{f.name}")
    for name in ("kpi-dashboard.png", "variance-summary.png", "close-calendar.png"):
        src = DOCS_IMAGES_DIR / name
        if src.exists():
            shutil.copy2(src, FRONTEND_PUBLIC_IMAGES / name)
            print(f"  frontend/public/images/{name}")


def main():
    if not DB_PATH.exists():
        print(f"{DB_PATH} not found. Run `make all` first.", file=sys.stderr)
        sys.exit(1)
    if not DELIVERABLES_DIR.exists() or not any(DELIVERABLES_DIR.glob("*.xlsx")):
        print(f"{DELIVERABLES_DIR} has no .xlsx files. Run `make deliverables` first.", file=sys.stderr)
        sys.exit(1)

    var_df = variance.compute_variance(variance.load_pnl(DB_PATH))
    kpi_inputs = kpi.load_kpi_inputs(DB_PATH)
    current_period = max(var_df["month"])
    cards_raw = kpi.compute_executive_kpis(kpi_inputs, current_period)

    print("Writing frontend data:")
    ctx = payloads.sample_context(current_period)
    write_json("meta.json", payloads.build_meta(ctx))
    write_json("kpis.json", payloads.build_kpis(kpi_inputs, current_period))
    # The sample carries the same engine-computed management note as a generated
    # run, so the Overview can lead with the finding in both modes.
    write_json("management-insights.json",
               payloads.build_management_insights(var_df, cards_raw, current_period, include_note=True))
    write_json("variance.json", payloads.build_variance(var_df, current_period))
    write_json("close.json", build_close(current_period))

    print("Copying static assets:")
    copy_static_assets()


if __name__ == "__main__":
    main()
