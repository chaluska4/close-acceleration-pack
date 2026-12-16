"""
Run context: the identity of one report run.

The packaged sample and a regenerated run share every calculation; what
differs is only *which data* and *how it is labelled*. A `RunContext` is
how that label travels explicitly through the payload builders and the
Excel export, instead of being read from module-level sample state (a
hard-coded company, a fixed fiscal year, "Day 5" of a pre-baked close).

`excel_export` and the payload builders treat `context=None` as the
packaged sample and reproduce the original output, so the demo path is
unchanged.
"""

from dataclasses import dataclass
from typing import Optional

SAMPLE_ENTITY = "Beacon Outdoor Goods (fictional — synthetic data)"

GENERATED_DISCLOSURE = (
    "This report was generated from a file supplied in this session. Use fictional data only; the "
    "data is processed by a server, is not stored, and is not real company reporting."
)


@dataclass(frozen=True)
class RunContext:
    mode: str                      # "sample" | "generated"
    period: str                    # "2025-12"
    period_label: str              # "December 2025"
    entity: str = SAMPLE_ENTITY
    source: str = "Packaged sample"
    run_id: Optional[str] = None   # short reference, generated runs only
    generated_at: Optional[str] = None  # ISO-8601 UTC

    @property
    def header_line(self) -> str:
        """The one-line context stamped under every workbook title."""
        if self.mode != "generated":
            return self.entity
        return f"{self.entity} | Run {self.run_id} | {self.period_label} | Source: {self.source}"
