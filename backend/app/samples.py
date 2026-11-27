"""Demo signals shipped with the backend (built by scripts/build_samples.py)."""
from __future__ import annotations

import json
from functools import lru_cache

from .config import SAMPLES_FILE


@lru_cache(maxsize=1)
def _all() -> dict[str, dict]:
    if not SAMPLES_FILE.exists():
        return {}
    items = json.loads(SAMPLES_FILE.read_text())
    return {s["id"]: s for s in items}


def list_samples(model: str | None = None) -> list[dict]:
    out = []
    for s in _all().values():
        if model and s["model"] != model:
            continue
        out.append({k: v for k, v in s.items() if k not in ("signal", "fs")})
    return out


def get_sample(sample_id: str) -> dict | None:
    return _all().get(sample_id)
