"""
Cut long recordings into fixed-length windows.

Each window keeps the identity of the recording it came from, so that later we
can make sure all windows of one recording land on the same side of a
train/test split (otherwise the model "recognises the file" = data leakage).
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from .datasets.base import Recording


@dataclass
class Window:
    signal: np.ndarray
    fs: float
    label: str
    task: str
    dataset_id: str
    recording_id: str
    wind_speed: float | None
    index: int  # position of this window inside its recording


def make_windows(rec: Recording, length: int, step: int | None = None,
                 remove_mean: bool = True) -> list[Window]:
    """Split one recording into windows of `length` samples.

    step = length  -> no overlap (default, safest)
    step < length  -> overlapping windows (more windows, but they are not independent)
    A recording shorter than `length` gives no windows.
    """
    if length <= 0:
        raise ValueError("window length must be positive")
    step = step or length
    x = rec.signal
    out: list[Window] = []
    for i, start in enumerate(range(0, x.size - length + 1, step)):
        seg = x[start:start + length].copy()
        if remove_mean:
            seg -= seg.mean()  # remove sensor DC offset; vibration is about the swings
        out.append(Window(seg, rec.fs, rec.label, rec.task, rec.dataset_id,
                          rec.recording_id, rec.wind_speed, i))
    return out


def windows_from_recordings(recs: list[Recording], length: int,
                            step: int | None = None) -> list[Window]:
    out: list[Window] = []
    for r in recs:
        out.extend(make_windows(r, length, step))
    return out
