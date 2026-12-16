"""
Measure one report run: wall time per stage, peak memory, and the size of
the full encoded API response. Run from the repository root:

    python scripts/measure_report_run.py

Uses only the packaged synthetic data and the temp-dir run service; it
writes nothing to the repository.
"""

import json
import resource
import sys
import time
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT))
sys.path.insert(0, str(REPO_ROOT / "tests"))

import _support as S  # noqa: E402

from app import main as api  # noqa: E402
from close_pack import report_run, templates  # noqa: E402


def peak_rss_mb() -> float:
    rss = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    return rss / (1024 * 1024) if sys.platform == "darwin" else rss / 1024  # macOS: bytes, Linux: KiB


def main() -> None:
    data = templates.render_csv(S.baseline())
    xlsx = templates.render_xlsx(S.baseline())
    print(f"input: csv {len(data):,} B, xlsx {len(xlsx):,} B")
    print(f"peak RSS after imports: {peak_rss_mb():.0f} MB")
    for label, blob, name in (("first run (cold)", data, "a.csv"), ("warm run (csv)", data, "a.csv"),
                              ("warm run (xlsx)", xlsx, "a.xlsx")):
        t = time.perf_counter()
        body = api._do_generate(blob, name, None)
        ms = (time.perf_counter() - t) * 1000
        payload = json.loads(body)
        sizes = {k: v["bytes"] for k, v in payload["workbooks"].items()}
        print(f"{label}: {ms:,.0f} ms | response {len(body):,} B "
              f"(limit {api.MAX_RESPONSE_BYTES:,}) | workbooks {sizes}")
    print(f"peak RSS: {peak_rss_mb():.0f} MB")


if __name__ == "__main__":
    main()
