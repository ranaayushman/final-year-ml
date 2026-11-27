"""
Make every explanatory figure from the real data (for the report and the viva).

    python -m src.figures --ogaili data/raw/ogaili2023 --crack-cache data/processed/crack_location_raw.npz
Figures are written to reports/figures/.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
from sklearn.decomposition import PCA  # noqa: E402
from sklearn.ensemble import RandomForestClassifier  # noqa: E402
from sklearn.metrics import confusion_matrix  # noqa: E402
from sklearn.model_selection import GroupKFold, LeaveOneGroupOut  # noqa: E402
from sklearn.preprocessing import StandardScaler  # noqa: E402

from .datasets import crack_location, ogaili2023  # noqa: E402
from .experiment import add_speed_rank, evaluate, feature_table, models, remove_mains  # noqa: E402
from .features import FEATURE_NAMES, extract, spectrum  # noqa: E402
from .train import _logreg  # noqa: E402

OUT = Path(__file__).resolve().parent.parent / "reports" / "figures"
LABELS = ogaili2023.LABELS
NICE = {"healthy": "Healthy", "crack": "Crack", "erosion": "Erosion", "imbalance": "Imbalance", "twist": "Twist"}
COL = {"healthy": "#10b981", "crack": "#ef4444", "erosion": "#f59e0b", "imbalance": "#8b5cf6", "twist": "#0ea5e9"}

plt.rcParams.update({"figure.dpi": 130, "font.size": 10, "axes.spines.top": False,
                     "axes.spines.right": False, "axes.grid": True, "grid.alpha": 0.25})


def save(fig, name):
    OUT.mkdir(parents=True, exist_ok=True)
    fig.tight_layout()
    fig.savefig(OUT / name, bbox_inches="tight")
    plt.close(fig)
    print("wrote", name)


# ---------------------------------------------------------------- turbine dataset
def fig_windows(recs):
    r = next(r for r in recs if r.label == "crack" and r.wind_speed == 1.3)
    x = r.signal - r.signal.mean()
    t = np.arange(x.size) / r.fs
    fig, ax = plt.subplots(figsize=(10, 3.2))
    ax.plot(t, x, lw=0.8, color="#334155")
    for k in range(5):
        ax.axvspan(k * 0.1, (k + 1) * 0.1, color=["#e0f2fe", "#fef3c7"][k % 2], alpha=0.7, zorder=0)
        ax.text(k * 0.1 + 0.05, x.max() * 1.15, f"window {k + 1}\n100 samples", ha="center", fontsize=8.5)
    ax.set_ylim(x.min() * 1.2, x.max() * 1.6)
    ax.set_xlabel("time (s)")
    ax.set_ylabel("acceleration (g)")
    ax.set_title("Step 1 · One recording (crack, 1.3 m/s) = 500 samples, cut into 5 windows of 0.1 s")
    save(fig, "10_windowing.png")


def fig_one_window(recs):
    r = next(r for r in recs if r.label == "crack" and r.wind_speed == 1.3)
    w = r.signal[:100] - r.signal[:100].mean()
    f = extract(w, r.fs)
    freqs, mag = spectrum(w, r.fs)
    fig, ax = plt.subplots(1, 3, figsize=(12, 3.4), gridspec_kw={"width_ratios": [1.1, 1.1, 0.9]})
    t = np.arange(100) / r.fs * 1000
    ax[0].plot(t, w, color="#334155", lw=1)
    ax[0].axhline(f["rms"], color="#0ea5e9", ls="--", lw=1)
    ax[0].axhline(-f["rms"], color="#0ea5e9", ls="--", lw=1, label=f"± RMS = {f['rms']:.4f} g")
    ax[0].axhline(f["peak"] * np.sign(w[np.argmax(np.abs(w))]), color="#ef4444", ls=":", lw=1,
                  label=f"peak = {f['peak']:.4f} g")
    ax[0].set_xlabel("time (ms)")
    ax[0].set_ylabel("g")
    ax[0].set_title("Time domain (window 1)")
    ax[0].legend(fontsize=8, loc="lower right")
    ax[1].bar(freqs, mag, width=8, color="#94a3b8")
    ax[1].axvline(f["spectral_centroid"], color="#8b5cf6", lw=1.5,
                  label=f"centroid = {f['spectral_centroid']:.0f} Hz")
    for lo, hi in [(0, 10), (10, 25), (25, 50), (50, 100), (100, 200), (200, 500)]:
        ax[1].axvline(hi, color="#cbd5e1", lw=0.8)
    ax[1].set_xlabel("frequency (Hz) · bars are 10 Hz apart (Δf = fs/N)")
    ax[1].set_ylabel("amplitude (g)")
    ax[1].set_title("Frequency domain (FFT of the same window)")
    ax[1].legend(fontsize=8)
    show = ["rms", "peak", "crest_factor", "kurtosis", "skewness", "dominant_freq",
            "spectral_centroid", "spectral_entropy", "band_50_100", "band_200_500"]
    ax[2].axis("off")
    ax[2].set_title("→ a row of numbers (10 of the 22)", loc="left")
    for i, k in enumerate(show):
        ax[2].text(0.0, 0.92 - i * 0.095, k, fontsize=9, family="monospace", transform=ax[2].transAxes)
        ax[2].text(0.75, 0.92 - i * 0.095, f"{f[k]:.4g}", fontsize=9, family="monospace",
                   transform=ax[2].transAxes, ha="right")
    fig.suptitle("Step 2 · Feature extraction: 100 raw numbers become 22 meaningful ones", y=1.03)
    save(fig, "11_window_to_features.png")


def fig_feature_boxes(df):
    feats = [("rms", "RMS (g) — vibration energy"), ("kurtosis", "Kurtosis — spikiness"),
             ("crest_factor", "Crest factor — peak / RMS"), ("spectral_centroid", "Spectral centroid (Hz)"),
             ("band_50_100", "Power share 50–100 Hz"), ("band_200_500", "Power share 200–500 Hz")]
    fig, axes = plt.subplots(2, 3, figsize=(12, 6.2))
    for ax, (k, title) in zip(axes.ravel(), feats):
        data = [df.loc[df.label == c, k] for c in LABELS]
        bp = ax.boxplot(data, patch_artist=True, widths=0.6, showfliers=False)
        for patch, c in zip(bp["boxes"], LABELS):
            patch.set_facecolor(COL[c])
            patch.set_alpha(0.55)
        ax.set_xticks(range(1, 6), [NICE[c] for c in LABELS], fontsize=8.5)
        ax.set_title(title, fontsize=10)
    fig.suptitle("Step 3 · How each feature differs between conditions (175 windows, 35 recordings)", y=1.0)
    save(fig, "12_feature_boxplots.png")


def fig_feature_space(df):
    X = StandardScaler().fit_transform(df[FEATURE_NAMES])
    pca = PCA(2, random_state=0).fit(X)
    Z = pca.transform(X)
    fig, ax = plt.subplots(1, 2, figsize=(12, 4.6))
    for c in LABELS:
        m = (df.label == c).to_numpy()
        ax[0].scatter(Z[m, 0], Z[m, 1], s=16, color=COL[c], alpha=0.75, label=NICE[c])
    ax[0].set_title("All 5 conditions")
    ax[0].legend(fontsize=8)
    healthy = (df.label == "healthy").to_numpy()
    ax[1].scatter(Z[~healthy, 0], Z[~healthy, 1], s=16, color="#ef4444", alpha=0.5, label="Any fault")
    ax[1].scatter(Z[healthy, 0], Z[healthy, 1], s=16, color="#10b981", alpha=0.85, label="Healthy")
    ax[1].set_title("Healthy vs fault")
    ax[1].legend(fontsize=8)
    for a in ax:
        a.set_xlabel(f"PC1 ({pca.explained_variance_ratio_[0]:.0%} of variation)")
        a.set_ylabel(f"PC2 ({pca.explained_variance_ratio_[1]:.0%})")
    fig.suptitle("Step 4 · Feature space: each dot is one window, 22 features squeezed into 2D (PCA)", y=1.0)
    save(fig, "13_feature_space_turbine.png")


def fig_stage1(df):
    binary = df.assign(label=np.where(df.label == "healthy", "healthy", "fault"))
    X = binary[FEATURE_NAMES].to_numpy()
    y = binary.label.to_numpy()
    p = np.empty(len(y))
    for tr, te in LeaveOneGroupOut().split(X, y, binary.speed_rank):
        m = _logreg().fit(X[tr], y[tr])
        p[te] = m.predict_proba(X[te])[:, list(m.classes_).index("fault")]
    fig, ax = plt.subplots(1, 2, figsize=(12, 3.8))
    bins = np.linspace(0, 1, 21)
    ax[0].hist(p[y == "healthy"], bins=bins, color="#10b981", alpha=0.75, label="truly healthy windows")
    ax[0].hist(p[y == "fault"], bins=bins, color="#ef4444", alpha=0.55, label="truly faulty windows")
    ax[0].axvline(0.5, color="k", ls="--", lw=1)
    ax[0].text(0.51, ax[0].get_ylim()[1] * 0.9, "threshold 0.5", fontsize=8.5)
    ax[0].set_xlabel("fault probability given by the model (on a wind speed it never saw)")
    ax[0].set_ylabel("number of windows")
    ax[0].legend(fontsize=8)
    ax[0].set_title("Stage 1 · healthy vs fault")
    m = _logreg().fit(X, y)
    # scikit-learn's binary coef_ points toward classes_[1]; classes are sorted, so classes_[1] == "healthy".
    # Flip the sign so that a positive weight means "pushes toward FAULT".
    coef = m[-1].coef_[0] * (-1 if m[-1].classes_[1] == "healthy" else 1)
    order = np.argsort(np.abs(coef))[::-1][:10][::-1]
    ax[1].barh([FEATURE_NAMES[i] for i in order], coef[order],
               color=["#ef4444" if c > 0 else "#10b981" for c in coef[order]])
    ax[1].axvline(0, color="k", lw=0.8)
    ax[1].set_title("What Stage 1 looks at (10 largest weights)")
    ax[1].set_xlabel("weight on standardised feature  (red → pushes toward FAULT, green → toward HEALTHY)")
    save(fig, "14_stage1_detector.png")


def fig_confusions(df):
    binary = df.assign(label=np.where(df.label == "healthy", "healthy", "fault"))
    a1, _, cm1, *_ = evaluate(binary, _logreg(), "speed")
    a5, _, cm5, *_ = evaluate(df, _logreg(), "speed")
    fig, ax = plt.subplots(1, 2, figsize=(11, 4.4), gridspec_kw={"width_ratios": [0.7, 1.3]})
    for a, cm, labels, title in [(ax[0], cm1, ["fault", "healthy"], f"Stage 1: healthy vs fault ({a1:.1%})"),
                                 (ax[1], cm5, sorted(LABELS), f"Stage 2: which condition ({a5:.1%})")]:
        a.imshow(cm, cmap="Blues")
        a.set_xticks(range(len(labels)), [NICE.get(l, l.title()) for l in labels], rotation=30, ha="right")
        a.set_yticks(range(len(labels)), [NICE.get(l, l.title()) for l in labels])
        for i in range(len(labels)):
            for j in range(len(labels)):
                a.text(j, i, cm[i, j], ha="center", va="center",
                       color="white" if cm[i, j] > cm.max() / 2 else "black")
        a.set_xlabel("predicted")
        a.set_ylabel("true")
        a.set_title(title, fontsize=10)
        a.grid(False)
    fig.suptitle("Step 5 · Honest results: every window scored on a wind speed the model never trained on", y=1.02)
    save(fig, "15_confusion_turbine.png")


def fig_leakage(recs, df):
    from sklearn.model_selection import StratifiedKFold, cross_val_predict
    from .features import extract_vector
    from .windowing import make_windows
    rows = [[*extract_vector(w.signal, w.fs), w.label] for r in recs for w in make_windows(r, 100, step=10)]
    L = pd.DataFrame(rows, columns=[*FEATURE_NAMES, "label"])
    yp = cross_val_predict(RandomForestClassifier(300, random_state=0, n_jobs=-1), L[FEATURE_NAMES], L.label,
                           cv=StratifiedKFold(5, shuffle=True, random_state=0))
    leaky = float((yp == L.label).mean())
    honest, *_ = evaluate(df, models()["Random Forest"], "speed")
    fig, ax = plt.subplots(figsize=(7.5, 3.6))
    bars = ax.bar(["Chance\n(random guess)", "HONEST\nunseen wind speed", "LEAKY\noverlapping windows,\nrandom split"],
                  [0.2, honest, leaky], color=["#cbd5e1", "#0ea5e9", "#f43f5e"])
    for b in bars:
        ax.text(b.get_x() + b.get_width() / 2, b.get_height() + 0.02, f"{b.get_height():.0%}", ha="center")
    ax.set_ylim(0, 1)
    ax.set_ylabel("5-class accuracy (Random Forest)")
    ax.set_title("Same data, same model: the evaluation method changes the answer")
    save(fig, "16_leakage.png")


def fig_notch(recs):
    r = next(r for r in recs if r.label == "crack" and r.wind_speed == 1.3)
    x = r.signal - r.signal.mean()
    y = remove_mains(x, r.fs)
    f, a = spectrum(x, r.fs)
    _, b = spectrum(y, r.fs)
    scores = {}
    for notch in (False, True):
        d = feature_table(recs, 100, notch=notch)
        db = d.assign(label=np.where(d.label == "healthy", "healthy", "fault"))
        scores[notch] = (evaluate(db, _logreg(), "speed")[0], evaluate(d, _logreg(), "speed")[0])
    fig, ax = plt.subplots(1, 2, figsize=(12, 3.6), gridspec_kw={"width_ratios": [1.4, 1]})
    ax[0].plot(f, a, color="#94a3b8", lw=1, label="original")
    ax[0].plot(f, b, color="#0ea5e9", lw=1, label="50/100/150/200 Hz notched out")
    for h in (50, 100, 150, 200):
        ax[0].axvline(h, color="#f43f5e", ls=":", lw=0.8)
    ax[0].set_xlim(0, 300)
    ax[0].set_xlabel("frequency (Hz)")
    ax[0].set_ylabel("amplitude (g)")
    ax[0].legend(fontsize=8)
    ax[0].set_title("Removing the electrical hum (crack, 1.3 m/s)")
    xs = np.arange(2)
    ax[1].bar(xs - 0.18, [scores[False][0], scores[False][1]], 0.36, color="#94a3b8", label="original")
    ax[1].bar(xs + 0.18, [scores[True][0], scores[True][1]], 0.36, color="#0ea5e9", label="hum removed")
    for i, k in enumerate((0, 1)):
        ax[1].text(i - 0.18, scores[False][k] + 0.02, f"{scores[False][k]:.0%}", ha="center", fontsize=8.5)
        ax[1].text(i + 0.18, scores[True][k] + 0.02, f"{scores[True][k]:.0%}", ha="center", fontsize=8.5)
    ax[1].set_xticks(xs, ["Stage 1\nhealthy vs fault", "Stage 2\nwhich condition"])
    ax[1].set_ylim(0, 1.1)
    ax[1].legend(fontsize=8)
    ax[1].set_title("Is the model cheating on the hum?")
    save(fig, "17_mains_robustness.png")


# ---------------------------------------------------------------- rotor dataset
def rotor_features(cache):
    from .train import crack_features
    X, meta = crack_location.load_arrays(None, cache=cache)
    F = crack_features(X, crack_location.FS)
    cols = [f"b{c + 1}_{n}" for c in range(3) for n in FEATURE_NAMES]
    return pd.DataFrame(F, columns=cols), meta


def fig_rotor_space(F, meta):
    idx = np.random.default_rng(0).choice(len(F), 4000, replace=False)
    X = StandardScaler().fit_transform(F.iloc[idx])
    Z = PCA(2, random_state=0).fit_transform(X)
    lab = meta.label.to_numpy()[idx]
    cmap = plt.get_cmap("tab10")
    fig, ax = plt.subplots(figsize=(8, 5.2))
    for i, c in enumerate(sorted(set(lab), key=lambda s: (s != "healthy", s))):
        m = lab == c
        ax.scatter(Z[m, 0], Z[m, 1], s=5, alpha=0.5, color=cmap(i), label=c.replace("_", " "))
    ax.legend(fontsize=7.5, markerscale=3, ncol=2)
    ax.set_xlabel("PC1")
    ax.set_ylabel("PC2")
    ax.set_title("Bladed rotor: 4,000 random windows in feature space — 10 conditions form separate clusters")
    save(fig, "18_feature_space_rotor.png")


def fig_rotor_importance(F, meta):
    keep = ((meta.file_index - 1) // 768 != 9).to_numpy()
    rf = RandomForestClassifier(150, min_samples_leaf=2, random_state=42, n_jobs=-1)
    rf.fit(F[keep], meta.label[keep])
    imp = pd.Series(rf.feature_importances_, index=F.columns).sort_values()[-15:]
    fig, ax = plt.subplots(figsize=(8, 5))
    colors = {"b1": "#0ea5e9", "b2": "#f59e0b", "b3": "#8b5cf6"}
    ax.barh(imp.index, imp.values, color=[colors[i[:2]] for i in imp.index])
    ax.set_xlabel("importance (share of impurity reduction across all trees)")
    ax.set_title("Random Forest: the 15 most useful features (colour = which blade's sensor)")
    save(fig, "19_rf_importance_rotor.png")


def fig_cnn(history_path):
    if not Path(history_path).exists():
        return
    h = json.loads(Path(history_path).read_text())
    ep = np.arange(1, len(h["loss"]) + 1)
    fig, ax = plt.subplots(1, 2, figsize=(11, 3.6))
    ax[0].plot(ep, h["loss"], "o-", label="training", color="#0ea5e9")
    ax[0].plot(ep, h["val_loss"], "o-", label="validation", color="#f43f5e")
    ax[0].set_xlabel("epoch")
    ax[0].set_ylabel("cross-entropy loss")
    ax[0].set_title("Loss goes down = the CNN is learning")
    ax[0].legend()
    ax[1].plot(ep, h["accuracy"], "o-", label="training", color="#0ea5e9")
    ax[1].plot(ep, h["val_accuracy"], "o-", label="validation", color="#f43f5e")
    ax[1].set_xlabel("epoch")
    ax[1].set_ylabel("accuracy")
    ax[1].set_ylim(0, 1.02)
    ax[1].set_title("Accuracy per epoch (bladed rotor, 10 classes)")
    ax[1].legend()
    save(fig, "20_cnn_training.png")


def fig_summary():
    fig, ax = plt.subplots(figsize=(10, 3.8))
    groups = ["Turbine\nhealthy vs fault", "Turbine\n5 conditions", "Rotor\n10 conditions"]
    classical = [0.983, 0.491, 0.998]
    cnn = [0.954, 0.417, 0.998]
    chance = [0.5, 0.2, 0.1]
    x = np.arange(3)
    ax.bar(x - 0.27, chance, 0.27, color="#cbd5e1", label="chance")
    ax.bar(x, classical, 0.27, color="#0ea5e9", label="best classical model (hand-made features)")
    ax.bar(x + 0.27, cnn, 0.27, color="#8b5cf6", label="1D CNN (raw signal)")
    for xs, vals in [(x - 0.27, chance), (x, classical), (x + 0.27, cnn)]:
        for xi, v in zip(xs, vals):
            ax.text(xi, v + 0.02, f"{v:.1%}" if v > 0.9 else f"{v:.0%}", ha="center", fontsize=8.5)
    ax.set_xticks(x, groups)
    ax.set_ylim(0, 1.15)
    ax.set_ylabel("accuracy")
    ax.text(1, 1.07, "35 recordings", ha="center", fontsize=9, color="#64748b")
    ax.text(2, 1.07, "76,800 recordings", ha="center", fontsize=9, color="#64748b")
    ax.legend(fontsize=8, loc="upper center", bbox_to_anchor=(0.5, -0.2), ncol=3, frameon=False)
    ax.set_title("Results summary: more data matters more than the choice of model", pad=22)
    save(fig, "21_results_summary.png")


if __name__ == "__main__":
    import warnings
    warnings.filterwarnings("ignore")
    ap = argparse.ArgumentParser()
    ap.add_argument("--ogaili", required=True)
    ap.add_argument("--crack-cache", required=True)
    ap.add_argument("--cnn-history", default="reports/cnn_ds2_history.json")
    a = ap.parse_args()
    recs = ogaili2023.load(a.ogaili)
    add_speed_rank(recs)
    df = feature_table(recs, 100)
    fig_windows(recs)
    fig_one_window(recs)
    fig_feature_boxes(df)
    fig_feature_space(df)
    fig_stage1(df)
    fig_confusions(df)
    fig_leakage(recs, df)
    fig_notch(recs)
    F, meta = rotor_features(a.crack_cache)
    fig_rotor_space(F, meta)
    fig_rotor_importance(F, meta)
    fig_cnn(a.cnn_history)
    fig_summary()
