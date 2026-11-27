"""
Loader for: Sevilla Camacho et al. (2026), "Raw vibration signals of blades with
different cracked zones" (Mendeley Data DOI 10.17632/7ty5tktgh3.1), described in
"Vibration Dataset for Crack Analysis and Detection in a Rotating Bladed System",
Data 2026, 11(8), 204.

IMPORTANT: this is a laboratory fan test bench (3 steel-slab blades, 240 rpm),
NOT a wind turbine. Report it as "rotating bladed system".

Layout: Case_<k>_Raw/Case_<k>_(<i>).csv, k = 1..10, i = 1..7680.
Each file: columns Blade_1, Blade_2, Blade_3 (raw voltage, proportional to
acceleration, one accelerometer at the root of each blade), 500 samples @ 1 kHz.
Files with consecutive numbers continue each other in time.

Because this dataset is large (76,800 files) it is loaded into numpy arrays and
cached, instead of one Recording object per file.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

DATASET_ID = "crack_location2026"
FS = 1000.0
N_FILES_PER_CASE = 7680

# case -> (cracked blade, crack location); blade 0 = none
CASES = {
    1: (0, "none"),
    2: (1, "tip"), 3: (1, "middle"), 4: (1, "root"),
    5: (2, "tip"), 6: (2, "middle"), 7: (2, "root"),
    8: (3, "tip"), 9: (3, "middle"), 10: (3, "root"),
}


def _read(path: Path) -> np.ndarray:
    a = pd.read_csv(path).to_numpy(dtype=np.float32)
    if a.shape != (500, 3):
        raise ValueError(f"{path.name}: expected 500x3, got {a.shape}")
    if not np.all(np.isfinite(a)):
        raise ValueError(f"{path.name}: contains NaN/inf")
    return a.T  # -> (3 channels, 500 samples)


def load_arrays(root: str | Path, cache: str | Path | None = None):
    """Return X (N, 3, 500) float32 and a metadata DataFrame (case, file_index, blade, location)."""
    if cache and Path(cache).exists():
        z = np.load(cache, allow_pickle=False)
        meta = pd.DataFrame({"case": z["case"], "file_index": z["file_index"]})
        return z["X"], _add_labels(meta)
    root = Path(root)
    X, case, idx = [], [], []
    for k in CASES:
        folder = root / f"Case_{k}_Raw"
        for i in range(1, N_FILES_PER_CASE + 1):
            X.append(_read(folder / f"Case_{k}_({i}).csv"))
            case.append(k)
            idx.append(i)
    X = np.stack(X)
    case, idx = np.array(case, dtype=np.int16), np.array(idx, dtype=np.int16)
    if cache:
        np.savez(cache, X=X, case=case, file_index=idx)
    return X, _add_labels(pd.DataFrame({"case": case, "file_index": idx}))


def _add_labels(meta: pd.DataFrame) -> pd.DataFrame:
    meta["blade"] = meta["case"].map(lambda k: CASES[k][0])
    meta["location"] = meta["case"].map(lambda k: CASES[k][1])
    meta["cracked"] = meta["blade"] > 0
    # 10-class label, e.g. "healthy", "blade2_tip"
    meta["label"] = [("healthy" if b == 0 else f"blade{b}_{loc}")
                     for b, loc in zip(meta["blade"], meta["location"])]
    return meta
