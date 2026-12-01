"""
What the API calls: predict(signal, fs, model="turbine" | "blade_crack") -> dict.

A saved model file is a "bundle": the trained model(s) plus the settings they
were trained with (window length, sampling rate, channels, feature list,
version, test metrics). Keeping them together means the API can never feed a
model the wrong window length or feature order.
"""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path

import joblib
import numpy as np

from .features import FEATURE_NAMES, extract_batch

MODELS_DIR = Path(__file__).resolve().parent.parent / "models"
AVAILABLE = ("turbine", "blade_crack")


class InvalidSignal(ValueError):
    """Input the API should reject with HTTP 422."""


@lru_cache(maxsize=8)
def load_bundle(name: str, models_dir: str = str(MODELS_DIR)) -> dict:
    if name not in AVAILABLE:
        raise InvalidSignal(f"unknown model '{name}', choose one of {AVAILABLE}")
    b = joblib.load(Path(models_dir) / f"{name}.joblib")
    if b.get("feature_names") != FEATURE_NAMES:
        raise RuntimeError(f"{name}: trained with a different feature list; retrain it")
    return b


def _validate(signal, fs: float, b: dict) -> np.ndarray:
    x = np.asarray(signal, dtype=np.float64)
    if x.ndim == 1:
        x = x[None, :]
    if x.ndim != 2:
        raise InvalidSignal("signal must be a list of numbers, or one list per channel")
    if x.shape[0] != b["n_channels"]:
        raise InvalidSignal(f"model '{b['name']}' needs {b['n_channels']} channel(s), got {x.shape[0]}")
    if x.shape[1] < b["window_length"]:
        raise InvalidSignal(f"signal needs at least {b['window_length']} samples, got {x.shape[1]}")
    if not np.all(np.isfinite(x)):
        raise InvalidSignal("signal contains NaN or infinite values")
    if abs(fs - b["fs"]) > 1e-6 * b["fs"]:
        raise InvalidSignal(f"model expects fs = {b['fs']:g} Hz, got {fs:g} Hz")
    return x


def _windows(x: np.ndarray, n: int) -> np.ndarray:
    """(channels, samples) -> (n_windows, channels, n): non-overlapping, mean removed."""
    k = x.shape[1] // n
    w = x[:, : k * n].reshape(x.shape[0], k, n).transpose(1, 0, 2)
    return w - w.mean(axis=2, keepdims=True)


def _features(w: np.ndarray, fs: float) -> np.ndarray:
    return np.hstack([extract_batch(w[:, c, :], fs) for c in range(w.shape[1])])


def _avg_proba(model, F) -> dict[str, float]:
    p = model.predict_proba(F).mean(axis=0)
    return {str(c): round(float(v), 4) for c, v in zip(model.classes_, p)}


def predict(signal, fs: float, model: str = "turbine", models_dir: str = str(MODELS_DIR)) -> dict:
    b = load_bundle(model, models_dir)
    x = _validate(signal, fs, b)
    w = _windows(x, b["window_length"])
    F = _features(w, fs)
    out = {"model": b["name"], "model_version": b["version"], "windows_analysed": int(len(w))}
    # the extracted features (first channel, averaged over windows), shown in the dashboard
    f0 = F[:, : len(FEATURE_NAMES)].mean(axis=0)
    out["features"] = {n: float(v) for n, v in zip(FEATURE_NAMES, f0)}

    if b["name"] == "turbine":
        p_fault = _avg_proba(b["detector"], F)["fault"]
        diag = _avg_proba(b["diagnoser"], F)
        is_fault = p_fault >= 0.5
        faults_only = {k: v for k, v in diag.items() if k != "healthy"}
        out.update({
            "status": "fault" if is_fault else "healthy",
            "fault_probability": round(p_fault, 4),
            "label": max(faults_only, key=faults_only.get) if is_fault else "healthy",
            "probabilities": diag,
            # stage 2 scored ~49% on held-out wind speeds: show it as a suggestion only
            "diagnosis_reliability": "low",
        })
    else:  # blade_crack
        proba = _avg_proba(b["pipeline"], F)
        label = max(proba, key=proba.get)
        blade, loc = (None, None) if label == "healthy" else label.replace("blade", "").split("_")
        out.update({
            "status": "healthy" if label == "healthy" else "fault",
            "fault_probability": round(1.0 - proba.get("healthy", 0.0), 4),
            "label": label,
            "cracked_blade": int(blade) if blade else None,
            "crack_location": loc,
            "probabilities": proba,
            "diagnosis_reliability": "high",
        })
    return out


def model_info(model: str = "turbine", models_dir: str = str(MODELS_DIR)) -> dict:
    b = load_bundle(model, models_dir)
    classes = (b["diagnoser"] if "diagnoser" in b else b["pipeline"]).classes_
    return {
        "model": b["name"], "model_version": b["version"], "model_type": b["model_type"],
        "task": b["task"], "classes": [str(c) for c in classes],
        "input": {"fs_hz": b["fs"], "channels": b["n_channels"], "min_samples": b["window_length"]},
        "metrics": b["metrics"], "data_source": b["data"],
        "trained_with_sklearn": b["sklearn_version"], "trained_at": b["trained_at"],
    }
