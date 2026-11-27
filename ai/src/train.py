"""
Train the final production models and save them as bundles in models/.

    python -m src.train --ogaili data/raw/ogaili2023 \
                        --crack data/raw/crack_location/Raw_Data_500_Samples_Case_By_Case

Model choices come from the experiments (see notebooks / report):
- turbine:      two stages on the wind-turbine dataset (Ogaili 2023), 100-sample windows.
                Stage 1 (detector):  Logistic Regression, healthy vs fault  (~98% leave-one-speed-out)
                Stage 2 (diagnoser): Logistic Regression, 5 conditions        (~49%, so flagged "low")
- blade_crack:  Random Forest on the bladed-rotor dataset (2026), 3 channels, 500 samples
                (~97% 10-class, block-grouped 5-fold CV)
"""
from __future__ import annotations

import argparse
import datetime as dt
from pathlib import Path

import joblib
import numpy as np
import sklearn
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from .datasets import crack_location, ogaili2023
from .experiment import add_speed_rank, evaluate, feature_table
from .features import FEATURE_NAMES, extract_batch

MODELS = Path(__file__).resolve().parent.parent / "models"
TURBINE_WINDOW = 100


def _logreg():
    return make_pipeline(StandardScaler(), LogisticRegression(max_iter=5000))


def train_turbine(root: str) -> dict:
    recs = ogaili2023.load(root)
    add_speed_rank(recs)
    df = feature_table(recs, TURBINE_WINDOW)
    binary = df.assign(label=np.where(df.label == "healthy", "healthy", "fault"))

    # honest scores, measured before the final fit on all data
    det_acc, det_f1, *_ = evaluate(binary, _logreg(), "speed")
    dia_acc, dia_f1, *_ = evaluate(df, _logreg(), "speed")

    X = df[FEATURE_NAMES].to_numpy()
    return {
        "name": "turbine", "version": "turbine-v1", "task": "fault_detection_and_type",
        "model_type": "two-stage Logistic Regression",
        "detector": _logreg().fit(X, binary.label), "diagnoser": _logreg().fit(X, df.label),
        "window_length": TURBINE_WINDOW, "fs": ogaili2023.FS, "n_channels": 1,
        "feature_names": FEATURE_NAMES,
        "metrics": {"evaluation": "leave-one-wind-speed-out (7 folds)",
                    "detection_accuracy": round(det_acc, 4), "detection_macro_f1": round(det_f1, 4),
                    "diagnosis_accuracy": round(dia_acc, 4), "diagnosis_macro_f1": round(dia_f1, 4)},
        "data": "Ogaili et al. 2023, Data in Brief 49:109414, DOI 10.17632/5d7vbdp8f7.4",
    }


def crack_features(X: np.ndarray, fs: float) -> np.ndarray:
    """X: (n, 3 channels, samples) -> (n, 3 * 22) features, mean removed per channel."""
    X = X - X.mean(axis=2, keepdims=True)
    return np.hstack([extract_batch(X[:, c, :], fs) for c in range(X.shape[1])])


DEMO_BLOCK = 9  # last 768 files of every case: never used for training, kept for the demo


def train_blade_crack(root: str, cache: str, cv_accuracy: float | None = None) -> dict:
    X, meta = crack_location.load_arrays(root, cache=cache)
    keep = ((meta.file_index - 1) // 768 != DEMO_BLOCK).to_numpy()
    F = crack_features(X[keep], crack_location.FS)
    rf = RandomForestClassifier(n_estimators=300, min_samples_leaf=2, random_state=42, n_jobs=-1)
    rf.fit(F, meta.label.to_numpy()[keep])
    return {
        "name": "blade_crack", "version": "blade-crack-v1", "task": "crack_blade_and_location",
        "model_type": "Random Forest (300 trees)", "pipeline": rf,
        "window_length": 500, "fs": crack_location.FS, "n_channels": 3,
        "feature_names": FEATURE_NAMES,
        "metrics": {"evaluation": "5-fold, grouped by time block (no neighbouring files split)",
                    "ten_class_accuracy": cv_accuracy,
                    "demo_holdout": f"files {DEMO_BLOCK * 768 + 1}-{(DEMO_BLOCK + 1) * 768} of each case "
                                    "were excluded from training and are used for the demo"},
        "data": "Sevilla Camacho et al. 2026, Data 11(8):204, DOI 10.17632/7ty5tktgh3.1 "
                "(laboratory bladed rotor, not a wind turbine)",
    }


def save(bundle: dict) -> Path:
    bundle["sklearn_version"] = sklearn.__version__
    bundle["trained_at"] = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
    MODELS.mkdir(exist_ok=True)
    path = MODELS / f"{bundle['name']}.joblib"
    joblib.dump(bundle, path, compress=3)
    return path


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--ogaili", required=True)
    ap.add_argument("--crack")
    ap.add_argument("--crack-cache", default="data/processed/crack_location_raw.npz")
    ap.add_argument("--crack-cv-accuracy", type=float, default=0.971)
    a = ap.parse_args()
    print("saved", save(train_turbine(a.ogaili)))
    if a.crack:
        print("saved", save(train_blade_crack(a.crack, a.crack_cache, a.crack_cv_accuracy)))
