"""Checks the predict() contract with tiny models trained on fake signals."""
import joblib
import numpy as np
import pytest
import sklearn
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression

from src.features import FEATURE_NAMES, extract_vector
from src.inference import InvalidSignal, load_bundle, model_info, predict

FS = 1000.0


def tone(freq, n, rng):
    t = np.arange(n) / FS
    return np.sin(2 * np.pi * freq * t) + rng.normal(scale=0.1, size=n)


@pytest.fixture()
def models_dir(tmp_path):
    rng = np.random.default_rng(0)
    common = {"fs": FS, "feature_names": FEATURE_NAMES, "sklearn_version": sklearn.__version__,
              "trained_at": "test", "metrics": {}, "data": "fake", "task": "t", "model_type": "m"}
    # turbine: 1 channel, window 100
    labels = ["healthy", "crack", "twist"] * 20
    freq = {"healthy": 10, "crack": 120, "twist": 300}
    X = np.stack([extract_vector(tone(freq[l], 100, rng), FS) for l in labels])
    joblib.dump({**common, "name": "turbine", "version": "t-v0", "window_length": 100, "n_channels": 1,
                 "detector": LogisticRegression(max_iter=2000).fit(
                     X, ["healthy" if l == "healthy" else "fault" for l in labels]),
                 "diagnoser": RandomForestClassifier(20, random_state=0).fit(X, labels)},
                tmp_path / "turbine.joblib")
    # blade_crack: 3 channels, window 200
    labs = ["healthy", "blade2_tip"] * 20
    F = []
    for l in labs:
        ch = [tone(10, 200, rng) for _ in range(3)]
        if l == "blade2_tip":
            ch[1] = tone(150, 200, rng)
        F.append(np.hstack([extract_vector(c - c.mean(), FS) for c in ch]))
    joblib.dump({**common, "name": "blade_crack", "version": "b-v0", "window_length": 200, "n_channels": 3,
                 "pipeline": RandomForestClassifier(20, random_state=0).fit(np.stack(F), labs)},
                tmp_path / "blade_crack.joblib")
    load_bundle.cache_clear()
    return str(tmp_path)


def test_turbine_two_stage(models_dir):
    rng = np.random.default_rng(1)
    out = predict(tone(120, 350, rng), FS, "turbine", models_dir)
    assert out["status"] == "fault" and out["label"] == "crack"
    assert out["windows_analysed"] == 3  # 350 // 100, tail dropped
    assert sum(out["probabilities"].values()) == pytest.approx(1.0, abs=1e-3)
    assert out["diagnosis_reliability"] == "low"
    healthy = predict(tone(10, 200, rng), FS, "turbine", models_dir)
    assert healthy["status"] == "healthy" and healthy["label"] == "healthy"


def test_blade_crack_multichannel(models_dir):
    rng = np.random.default_rng(2)
    sig = [tone(10, 400, rng), tone(150, 400, rng), tone(10, 400, rng)]
    out = predict(sig, FS, "blade_crack", models_dir)
    assert out["label"] == "blade2_tip"
    assert out["cracked_blade"] == 2 and out["crack_location"] == "tip"
    assert model_info("blade_crack", models_dir)["input"]["channels"] == 3


@pytest.mark.parametrize("sig,fs,model", [
    (np.zeros(10), FS, "turbine"),                    # too short
    (np.full(100, np.nan), FS, "turbine"),            # NaN
    (np.zeros(100), 2000.0, "turbine"),               # wrong sampling rate
    (np.zeros(400), FS, "blade_crack"),               # needs 3 channels
    (np.zeros(100), FS, "nope"),                      # unknown model
])
def test_bad_input_rejected(models_dir, sig, fs, model):
    with pytest.raises(InvalidSignal):
        predict(sig, fs, model, models_dir)
