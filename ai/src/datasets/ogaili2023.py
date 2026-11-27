"""
Loader for: Ogaili, Jaber & Hamzah (2023), "Wind turbine blades fault diagnosis
based on vibration dataset analysis", Data in Brief 49, 109414.
Mendeley Data DOI 10.17632/5d7vbdp8f7.4

Folder: "Vibration dataset vs. wind speed" - 35 files, 5 conditions x 7 wind speeds.
- 28 CSV files: semicolon-separated, header "Time - sec;Amplitude - g"
- 7 XLSX files (twist fault): header "Time - Voltage_1;Amplitude - Voltage_1"
Each holds 500 samples at 1 ms spacing (fs = 1000 Hz, 0.5 s).

File names are inconsistent ("H-for Vw=1.3", "unbalnce fault state-Vw=3",
"twsist faut when Vw=2", "Vwind=4"), so label and wind speed are parsed with
tolerant rules below.
"""
from __future__ import annotations

import re
from pathlib import Path

import numpy as np
import pandas as pd

from .base import Recording

DATASET_ID = "ogaili2023"
FS = 1000.0
LABELS = ["healthy", "crack", "erosion", "imbalance", "twist"]

_SPEED = re.compile(r"Vw(?:ind)?\s*=\s*([0-9]+(?:\.[0-9]+)?)", re.IGNORECASE)


def parse_name(name: str) -> tuple[str, float]:
    stem = Path(name).stem.lower()
    if stem.startswith("h"):            # "H-for Vw=1.3", "H-Vw=5.3"
        label = "healthy"
    elif "crack" in stem:
        label = "crack"
    elif "erosion" in stem:
        label = "erosion"
    elif "unbal" in stem:               # also catches the "unbalnce" typo
        label = "imbalance"
    elif "tw" in stem and "s" in stem:  # "twist", "twsist"
        label = "twist"
    else:
        raise ValueError(f"cannot work out the condition from file name: {name}")
    m = _SPEED.search(Path(name).stem)
    if not m:
        raise ValueError(f"cannot find wind speed in file name: {name}")
    return label, float(m.group(1))


def _read_table(path: Path) -> pd.DataFrame:
    if path.suffix.lower() == ".xlsx":
        df = pd.read_excel(path)
    else:
        df = pd.read_csv(path, sep=";")
    df = df.iloc[:, :2]
    df.columns = ["time", "amp"]
    df = df.apply(pd.to_numeric, errors="coerce")
    # Drop rows with no time stamp (one file ends with a summary value, not a sample).
    return df.dropna(subset=["time", "amp"]).reset_index(drop=True)


def load(root: str | Path) -> list[Recording]:
    root = Path(root)
    files = sorted(p for p in root.iterdir() if p.suffix.lower() in {".csv", ".xlsx"})
    if not files:
        raise FileNotFoundError(f"no .csv/.xlsx files in {root}")
    recs = []
    for p in files:
        label, speed = parse_name(p.name)
        df = _read_table(p)
        dt = np.diff(df["time"].to_numpy())
        if not np.allclose(dt, 1.0 / FS, atol=1e-6):
            raise ValueError(f"{p.name}: time step is not 1 ms; check the file")
        recs.append(Recording(
            dataset_id=DATASET_ID, recording_id=p.name, signal=df["amp"].to_numpy(),
            fs=FS, unit="g", label=label, task="fault_type", wind_speed=speed,
            sensor="PCB 352C65 uniaxial accelerometer on nacelle near hub",
        ))
    return recs
