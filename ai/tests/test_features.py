"""Known-answer tests: signals whose features we can work out by hand."""
import numpy as np
import pytest

from src.datasets.base import Recording
from src.features import FEATURE_NAMES, extract, extract_vector
from src.windowing import make_windows

FS = 1000.0


def sine(freq, amp=1.0, n=1000):
    t = np.arange(n) / FS
    return amp * np.sin(2 * np.pi * freq * t)


def test_sine_rms_is_amp_over_root2():
    f = extract(sine(10, amp=2.0), FS)
    assert f["rms"] == pytest.approx(2.0 / np.sqrt(2), rel=1e-3)
    assert f["crest_factor"] == pytest.approx(np.sqrt(2), rel=1e-2)


def test_sine_dominant_frequency():
    # 70 Hz sits in the middle of the 50-100 Hz band (a tone exactly on a band
    # edge would split its power between two bands)
    f = extract(sine(70), FS)
    assert f["dominant_freq"] == pytest.approx(70, abs=1.0)
    assert f["band_50_100"] > 0.9


def test_gaussian_noise_kurtosis_near_3():
    rng = np.random.default_rng(0)
    f = extract(rng.normal(size=20000), FS)
    assert f["kurtosis"] == pytest.approx(3.0, abs=0.15)


def test_impulses_raise_kurtosis():
    rng = np.random.default_rng(0)
    x = rng.normal(scale=0.1, size=1000)
    x[::100] += 3.0  # periodic knocks, like a crack hitting
    assert extract(x, FS)["kurtosis"] > 10


def test_vector_matches_names():
    v = extract_vector(sine(10), FS)
    assert v.shape == (len(FEATURE_NAMES),)
    assert np.all(np.isfinite(v))


def test_batch_matches_single_window_version():
    from src.features import extract_batch
    rng = np.random.default_rng(3)
    X = np.vstack([sine(30, n=500) + rng.normal(scale=0.3, size=500) for _ in range(5)]
                  + [rng.standard_t(3, size=500) for _ in range(5)])
    single = np.stack([extract_vector(x, FS) for x in X])
    np.testing.assert_allclose(extract_batch(X, FS), single, rtol=1e-6, atol=1e-9)


def test_too_short_window_rejected():
    with pytest.raises(ValueError):
        extract(np.ones(5), FS)


def test_windows_keep_recording_identity_and_drop_tail():
    rec = Recording("ds", "file1", np.arange(1050, dtype=float), FS, "g", "healthy", "fault_type")
    ws = make_windows(rec, length=250)
    assert len(ws) == 4  # 1050 // 250, the last 50 samples are dropped
    assert all(w.recording_id == "file1" for w in ws)
    assert all(abs(w.signal.mean()) < 1e-9 for w in ws)  # mean removed


def test_recording_rejects_nan():
    with pytest.raises(ValueError):
        Recording("ds", "bad", np.array([1.0, np.nan]), FS, "g", "x", "fault_type")
