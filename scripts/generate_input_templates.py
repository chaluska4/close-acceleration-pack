"""
Write the downloadable, prefilled input templates and the two example
files to frontend/public/templates/. All values are the packaged synthetic
Beacon dataset; the marketing example changes ONE cell (actual marketing,
December, +$1,000) and nothing else.

    python scripts/generate_input_templates.py

The generated files are committed so a static deploy can serve them; the
test-suite regenerates them in memory and checks they are current.
"""

import sys
from decimal import Decimal
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT))
sys.path.insert(0, str(REPO_ROOT / "data"))

import generate_data  # noqa: E402

from close_pack import templates  # noqa: E402

OUT_DIR = REPO_ROOT / "frontend" / "public" / "templates"


def baseline():
    d = generate_data.generate()
    return templates.from_series(2025, {k: d[k] for k in ("actual", "budget", "forecast")}, d["units_sold"])


def render_all() -> dict:
    base = baseline()
    plus = templates.with_changed_amount(base, "actual", "2025-12", "Marketing", Decimal("1000"))
    return {
        "beacon-baseline.csv": templates.render_csv(base),
        "beacon-baseline.xlsx": templates.render_xlsx(base),
        "beacon-dec-marketing-plus-1000.csv": templates.render_csv(plus),
    }


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for name, data in render_all().items():
        (OUT_DIR / name).write_bytes(data)
        print(f"  frontend/public/templates/{name} ({len(data):,} bytes)")


if __name__ == "__main__":
    main()
