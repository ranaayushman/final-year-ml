"""
Turn one vibration window into a row of numbers (features).

Used by BOTH training and the live API, so the model always sees features
computed exactly the same way. Never copy this logic anywhere else.
"""
from __future__ import annotations

import numpy as np
from scipy import stats

# Frequency bands (Hz) for band-energy features. Upper bands are clipped to
# the Nyquist frequency (fs / 2) at run time.
BANDS = [(0, 10), (10, 25), (25, 50), (50, 100), (100, 200), (200, 500)]

TIME_FEATURES = [
    "mean", "std", "rms", "peak", "peak_to_peak", "crest_factor",
    "kurtosis", "skewness", "shape_factor", "impulse_factor", "clearance_factor",
]
FREQ_FEATURES = ["dominant_freq", "dominant_amp", "spectral_centroid",
                 "spectral_spread", "spectral_entropy"] + \
                [f"band_{lo}_{hi}" for lo, hi in BANDS]
FEATURE_NAMES = TIME_FEATURES + FREQ_FEATURES

_EPS = 1e-12


def time_features(x: np.ndarray) -> dict[str, float]:
    abs_x = np.abs(x)
    mean_abs = abs_x.mean() + _EPS
    rms = np.sqrt(np.mean(x ** 2))
    peak = abs_x.max()
    return {
        "mean": float(x.mean()),
        "std": float(x.std()),
        "rms": float(rms),
        "peak": float(peak),
        "peak_to_peak": float(x.max() - x.min()),
        "crest_factor": float(peak / (rms + _EPS)),
        # fisher=False -> a normal (Gaussian) signal gives 3, as in the notes
        "kurtosis": float(stats.kurtosis(x, fisher=False, bias=True)),
        "skewness": float(stats.skew(x, bias=True)),
        "shape_factor": float(rms / mean_abs),
        "impulse_factor": float(peak / mean_abs),
        "clearance_factor": float(peak / (np.mean(np.sqrt(abs_x)) ** 2 + _EPS)),
    }


def spectrum(x: np.ndarray, fs: float) -> tuple[np.ndarray, np.ndarray]:
    """One-sided amplitude spectrum with a Hann window (reduces leakage)."""
    n = x.size
    win = np.hanning(n)
    mag = np.abs(np.fft.rfft(x * win)) * 2.0 / win.sum()
    freqs = np.fft.rfftfreq(n, d=1.0 / fs)
    return freqs, mag


def freq_features(x: np.ndarray, fs: float) -> dict[str, float]:
    freqs, mag = spectrum(x, fs)
    # ignore the 0 Hz bin: it is the leftover offset, not vibration
    f, m = freqs[1:], mag[1:]
    power = m ** 2
    total = power.sum() + _EPS
    p = power / total
    centroid = float((f * p).sum())
    k = int(np.argmax(m))
    feats = {
        "dominant_freq": float(f[k]),
        "dominant_amp": float(m[k]),
        "spectral_centroid": centroid,
        "spectral_spread": float(np.sqrt(((f - centroid) ** 2 * p).sum())),
        "spectral_entropy": float(-(p * np.log2(p + _EPS)).sum() / np.log2(p.size)),
    }
    nyq = fs / 2
    for lo, hi in BANDS:
        mask = (f >= lo) & (f < min(hi, nyq))
        # share of total vibration power that sits in this band (0..1)
        feats[f"band_{lo}_{hi}"] = float(power[mask].sum() / total) if mask.any() else 0.0
    return feats


def extract(x: np.ndarray, fs: float) -> dict[str, float]:
    x = np.asarray(x, dtype=np.float64).ravel()
    if x.size < 16:
        raise ValueError("window too short for feature extraction (need >= 16 samples)")
    return {**time_features(x), **freq_features(x, fs)}


def extract_vector(x: np.ndarray, fs: float) -> np.ndarray:
    f = extract(x, fs)
    return np.array([f[n] for n in FEATURE_NAMES], dtype=np.float64)


def extract_batch(X: np.ndarray, fs: float) -> np.ndarray:
    """Same features as extract_vector, computed for many windows at once.

    X: (n_windows, n_samples). Returns (n_windows, len(FEATURE_NAMES)).
    Used for large datasets; tests check it matches extract_vector exactly.
    """
    X = np.asarray(X, dtype=np.float64)
    if X.ndim != 2 or X.shape[1] < 16:
        raise ValueError("X must be (n_windows, n_samples) with n_samples >= 16")
    mean = X.mean(1)
    std = X.std(1)
    abs_x = np.abs(X)
    mean_abs = abs_x.mean(1) + _EPS
    rms = np.sqrt((X ** 2).mean(1))
    peak = abs_x.max(1)
    c = X - mean[:, None]
    m2 = (c ** 2).mean(1)
    kurt = (c ** 4).mean(1) / (m2 ** 2 + _EPS)
    skew = (c ** 3).mean(1) / (m2 ** 1.5 + _EPS)
    time_cols = [mean, std, rms, peak, X.max(1) - X.min(1), peak / (rms + _EPS), kurt, skew,
                 rms / mean_abs, peak / mean_abs, peak / (np.sqrt(abs_x).mean(1) ** 2 + _EPS)]

    n = X.shape[1]
    win = np.hanning(n)
    mag = np.abs(np.fft.rfft(X * win, axis=1)) * 2.0 / win.sum()
    freqs = np.fft.rfftfreq(n, d=1.0 / fs)
    f, m = freqs[1:], mag[:, 1:]
    power = m ** 2
    total = power.sum(1) + _EPS
    p = power / total[:, None]
    centroid = (p * f).sum(1)
    k = np.argmax(m, axis=1)
    freq_cols = [f[k], m[np.arange(len(m)), k], centroid,
                 np.sqrt((((f[None, :] - centroid[:, None]) ** 2) * p).sum(1)),
                 -(p * np.log2(p + _EPS)).sum(1) / np.log2(p.shape[1])]
    nyq = fs / 2
    for lo, hi in BANDS:
        mask = (f >= lo) & (f < min(hi, nyq))
        freq_cols.append(power[:, mask].sum(1) / total if mask.any() else np.zeros(len(X)))
    return np.column_stack(time_cols + freq_cols)
