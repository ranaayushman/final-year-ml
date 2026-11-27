"""
Build app/data/samples.json: the demo signals the dashboard can load and replay.

    python scripts/build_samples.py --ogaili <folder with 35 files> \
        --crack-cache <ai>/data/processed/crack_location_raw.npz

- Wind turbine: all 35 recordings. The turbine model was trained on all of them
  (too little data to hold any out), so they are marked seen_in_training=True.
- Bladed rotor: per case, 6 consecutive files (3 s) from the time block the
  blade_crack model never saw in training (seen_in_training=False).
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np

BACKEND = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND))
from app import config  # noqa: E402,F401  (import path for the ML package)

from src.datasets import crack_location, ogaili2023  # noqa: E402
from src.train import DEMO_BLOCK  # noqa: E402

NICE = {"healthy": "Healthy", "crack": "Crack", "erosion": "Erosion",
        "imbalance": "Mass imbalance", "twist": "Blade twist"}


def turbine_samples(root: str) -> list[dict]:
    out = []
    recs = sorted(ogaili2023.load(root), key=lambda r: (r.label, r.wind_speed))
    for r in recs:
        out.append({
            "id": f"turbine-{r.label}-{str(r.wind_speed).replace('.', 'p')}",
            "model": "turbine", "label": r.label,
            "title": f"{NICE[r.label]} · wind {r.wind_speed:g} m/s",
            "wind_speed": r.wind_speed, "fs": r.fs,
            "n_samples": int(r.signal.size), "n_channels": 1,
            "seen_in_training": True,
            "source": f"Ogaili et al. 2023 · {r.recording_id}",
            "signal": [np.round(r.signal, 6).tolist()],
        })
    return out


def crack_samples(cache: str, n_files: int = 6) -> list[dict]:
    X, meta = crack_location.load_arrays(None, cache=cache)
    out = []
    first = DEMO_BLOCK * 768 + 1
    for case, (blade, loc) in crack_location.CASES.items():
        rows = meta.index[(meta.case == case) & (meta.file_index >= first) &
                          (meta.file_index < first + n_files)].to_numpy()
        sig = np.concatenate([X[i] for i in rows], axis=1)  # (3, n_files * 500)
        label = "healthy" if blade == 0 else f"blade{blade}_{loc}"
        title = "Healthy rotor" if blade == 0 else f"Blade {blade} · {loc} crack"
        out.append({
            "id": f"rotor-case{case}", "model": "blade_crack", "label": label, "title": title,
            "wind_speed": None, "fs": crack_location.FS,
            "n_samples": int(sig.shape[1]), "n_channels": 3,
            "seen_in_training": False,
            "source": f"Sevilla Camacho et al. 2026 · Case {case}, files {first}-{first + n_files - 1}",
            "signal": np.round(sig.astype(float), 5).tolist(),
        })
    return out


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--ogaili", required=True)
    ap.add_argument("--crack-cache", required=True)
    a = ap.parse_args()
    items = turbine_samples(a.ogaili) + crack_samples(a.crack_cache)
    config.SAMPLES_FILE.parent.mkdir(parents=True, exist_ok=True)
    config.SAMPLES_FILE.write_text(json.dumps(items, separators=(",", ":")))
    print(f"wrote {len(items)} samples to {config.SAMPLES_FILE} "
          f"({config.SAMPLES_FILE.stat().st_size / 1e6:.2f} MB)")
