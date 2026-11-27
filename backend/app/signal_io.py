"""Parsing uploaded files and preparing data for the dashboard charts."""
from __future__ import annotations

import io

import numpy as np
import pandas as pd

from src.features import spectrum  # same FFT as the model uses

from .config import MAX_SAMPLES, PREVIEW_POINTS, SPECTRUM_POINTS


class BadInput(ValueError):
    """Becomes HTTP 422."""


def to_channels(signal) -> np.ndarray:
    """list[float] or list[list[float]] -> array (channels, samples)."""
    try:
        x = np.asarray(signal, dtype=np.float64)
    except (ValueError, TypeError) as e:
        raise BadInput("signal must contain only numbers, with all channels the same length") from e
    if x.ndim == 1:
        x = x[None, :]
    if x.ndim != 2 or x.shape[1] == 0:
        raise BadInput("signal must be a non-empty list, or a list of equal-length lists")
    if x.shape[1] > MAX_SAMPLES:
        raise BadInput(f"too many samples: max {MAX_SAMPLES} per channel")
    return x


def parse_csv(raw: bytes) -> np.ndarray:
    """Read a CSV/TXT upload into (channels, samples).

    Accepts comma, semicolon or tab separators, with or without a header.
    A first column that is an evenly spaced, increasing time axis is dropped,
    so files from both datasets can be uploaded unchanged.
    """
    text = raw.decode("utf-8-sig", errors="replace")
    sample = text[:2000]
    sep = max([",", ";", "\t"], key=sample.count)
    try:
        df = pd.read_csv(io.StringIO(text), sep=sep, header=None)
    except Exception as e:  # noqa: BLE001 - any parse failure is the user's file
        raise BadInput(f"could not read the file as CSV: {e}") from e
    df = df.apply(pd.to_numeric, errors="coerce")
    df = df.dropna(how="all")                       # header line(s) become all-NaN rows
    df = df.dropna(axis=1, how="all")
    df = df.dropna(how="any")                       # e.g. a trailing summary row
    if df.empty:
        raise BadInput("no numeric data found in the file")
    if df.shape[1] > 1:
        t = df.iloc[:, 0].to_numpy()
        d = np.diff(t)
        if len(d) > 2 and np.all(d > 0) and np.allclose(d, d[0], rtol=1e-3):
            df = df.iloc[:, 1:]                     # drop the time column
    return to_channels(df.to_numpy().T)


def analyse(x: np.ndarray, fs: float) -> dict:
    n = x.shape[1]
    step = max(1, int(np.ceil(n / PREVIEW_POINTS)))
    centred = x - x.mean(axis=1, keepdims=True)
    freqs, _ = spectrum(centred[0], fs)
    amps = [spectrum(c, fs)[1] for c in centred]
    k = max(1, int(np.ceil(len(freqs) / SPECTRUM_POINTS)))
    return {
        "fs": fs,
        "n_samples": int(n),
        "n_channels": int(x.shape[0]),
        "duration_s": round(n / fs, 4),
        "rms": [round(float(np.sqrt(np.mean(c ** 2))), 6) for c in centred],
        "preview": [np.round(c[::step], 6).tolist() for c in x],
        "preview_step": step,
        "spectrum": {"freqs": np.round(freqs[::k], 2).tolist(),
                     "amps": [np.round(a[::k], 7).tolist() for a in amps]},
    }
