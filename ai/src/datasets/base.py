"""
The standard format every dataset is converted into.

Rule: each dataset gets its own loader file that turns raw files into a list of
Recording objects. Everything after loading (windowing, features, training)
only ever sees Recording objects, so adding a new dataset = writing one loader.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Protocol

import numpy as np


@dataclass
class Recording:
    dataset_id: str            # which dataset this came from, e.g. "ogaili2023"
    recording_id: str          # original file name; used to keep a file's windows together
    signal: np.ndarray         # 1-D vibration values
    fs: float                  # sampling rate in Hz
    unit: str                  # "g" for acceleration
    label: str                 # task label, e.g. "crack" or "crack_tip"
    task: str                  # which question this label answers: "fault_type" or "crack_location"
    wind_speed: float | None = None
    severity: str | None = None
    sensor: str = ""
    extra: dict = field(default_factory=dict)

    def __post_init__(self) -> None:
        self.signal = np.asarray(self.signal, dtype=np.float64).ravel()
        if self.signal.size == 0:
            raise ValueError(f"{self.recording_id}: empty signal")
        if not np.all(np.isfinite(self.signal)):
            raise ValueError(f"{self.recording_id}: signal contains NaN or inf")
        if self.fs <= 0:
            raise ValueError(f"{self.recording_id}: sampling rate must be positive")


class Loader(Protocol):
    """Every dataset loader is a function with this shape."""

    def __call__(self, root: str) -> list[Recording]: ...
