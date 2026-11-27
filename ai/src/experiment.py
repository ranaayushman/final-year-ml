"""
Build feature tables, run models, and evaluate them honestly.

Evaluation rule: all windows from one recording stay together, and in the main
test a whole wind-speed level is held out at a time ("leave-one-speed-out").
Because each class was recorded at slightly different speeds, recordings are
grouped by their speed RANK inside their class (1 = slowest ... 7 = fastest).
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from scipy import signal as sps
from sklearn.base import clone
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score
from sklearn.model_selection import LeaveOneGroupOut, StratifiedGroupKFold
from sklearn.naive_bayes import GaussianNB
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

from .datasets.base import Recording
from .features import FEATURE_NAMES, extract_vector
from .windowing import windows_from_recordings


def add_speed_rank(recs: list[Recording]) -> None:
    for lab in {r.label for r in recs}:
        group = sorted((r for r in recs if r.label == lab), key=lambda r: r.wind_speed)
        for rank, r in enumerate(group, start=1):
            r.extra["speed_rank"] = rank


def remove_mains(x: np.ndarray, fs: float, freqs=(50, 100, 150, 200), q: float = 10.0) -> np.ndarray:
    """Notch out the 50 Hz electrical hum and its harmonics (robustness test)."""
    y = x.copy()
    for f0 in freqs:
        if f0 < fs / 2:
            b, a = sps.iirnotch(f0, q, fs)
            y = sps.filtfilt(b, a, y)
    return y


def feature_table(recs: list[Recording], window: int, notch: bool = False) -> pd.DataFrame:
    rows = []
    for w in windows_from_recordings(recs, window):
        x = remove_mains(w.signal, w.fs) if notch else w.signal
        rows.append([*extract_vector(x, w.fs), w.label, w.recording_id, w.wind_speed, w.index])
    df = pd.DataFrame(rows, columns=[*FEATURE_NAMES, "label", "recording_id", "wind_speed", "win"])
    rank = {r.recording_id: r.extra["speed_rank"] for r in recs}
    df["speed_rank"] = df["recording_id"].map(rank)
    return df


def models(seed: int = 42) -> dict:
    return {
        "Baseline (most frequent)": DummyClassifier(strategy="most_frequent"),
        "Gaussian Naive Bayes": make_pipeline(StandardScaler(), GaussianNB()),
        "Logistic Regression": make_pipeline(StandardScaler(), LogisticRegression(max_iter=5000, C=1.0)),
        "kNN (k=5)": make_pipeline(StandardScaler(), KNeighborsClassifier(n_neighbors=5)),
        "SVM (RBF)": make_pipeline(StandardScaler(), SVC(C=10, gamma="scale", probability=True, random_state=seed)),
        "Random Forest": RandomForestClassifier(n_estimators=500, min_samples_leaf=2,
                                                random_state=seed, n_jobs=-1),
    }


def evaluate(df: pd.DataFrame, model, scheme: str = "speed", seed: int = 42):
    """Return (accuracy, macro-F1, confusion matrix, per-fold accuracies, y_true, y_pred)."""
    X = df[FEATURE_NAMES].to_numpy()
    y = df["label"].to_numpy()
    if scheme == "speed":            # hold out one wind-speed rank at a time (7 folds)
        splits = LeaveOneGroupOut().split(X, y, df["speed_rank"])
    elif scheme == "recording":      # 5-fold, windows of a file never split
        splits = StratifiedGroupKFold(5, shuffle=True, random_state=seed).split(X, y, df["recording_id"])
    else:
        raise ValueError(scheme)
    y_pred = np.empty_like(y)
    fold_acc = []
    for tr, te in splits:
        m = clone(model).fit(X[tr], y[tr])
        y_pred[te] = m.predict(X[te])
        fold_acc.append(accuracy_score(y[te], y_pred[te]))
    labels = sorted(set(y))
    return (accuracy_score(y, y_pred), f1_score(y, y_pred, average="macro"),
            confusion_matrix(y, y_pred, labels=labels), fold_acc, y, y_pred)
