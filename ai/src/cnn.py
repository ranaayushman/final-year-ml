"""
Small 1D CNN that learns its own features from raw vibration windows.

Written with Keras 3, so it runs on any backend: TensorFlow (Kaggle/Colab
default), JAX or PyTorch. Input shape: (samples, channels), e.g. (500, 3).
"""
from __future__ import annotations

import numpy as np


def build_cnn(n_samples: int, n_channels: int, n_classes: int, seed: int = 42):
    import keras
    from keras import layers

    keras.utils.set_random_seed(seed)
    inp = keras.Input(shape=(n_samples, n_channels))
    x = layers.Conv1D(16, 7, padding="same", activation="relu")(inp)   # 16 learned filters
    x = layers.BatchNormalization()(x)
    x = layers.MaxPooling1D(2)(x)                                       # keep the biggest of each pair
    x = layers.Conv1D(32, 5, padding="same", activation="relu")(x)
    x = layers.BatchNormalization()(x)
    x = layers.MaxPooling1D(2)(x)
    x = layers.Conv1D(64, 3, padding="same", activation="relu")(x)
    x = layers.GlobalAveragePooling1D()(x)                              # one number per filter
    x = layers.Dropout(0.3)(x)                                          # fights overfitting
    out = layers.Dense(n_classes, activation="softmax")(x)
    model = keras.Model(inp, out)
    model.compile(optimizer=keras.optimizers.Adam(1e-3),
                  loss="sparse_categorical_crossentropy", metrics=["accuracy"])
    return model


def prepare(X: np.ndarray, scale: float | None = None) -> tuple[np.ndarray, float]:
    """X: (n, channels, samples) -> (n, samples, channels), mean removed and scaled.
    `scale` must be computed on TRAINING data only and reused for test data."""
    X = X - X.mean(axis=2, keepdims=True)
    if scale is None:
        scale = float(X.std()) or 1.0
    return np.transpose(X / scale, (0, 2, 1)).astype("float32"), scale


def fit_predict(X_tr, y_tr, X_te, classes, epochs=30, batch_size=64, X_val=None, y_val=None,
                verbose=0, seed=42):
    """Train on (X_tr, y_tr) and return (predicted labels for X_te, training history)."""
    import keras

    idx = {c: i for i, c in enumerate(classes)}
    Xtr, scale = prepare(X_tr)
    Xte, _ = prepare(X_te, scale)
    ytr = np.array([idx[c] for c in y_tr])
    model = build_cnn(Xtr.shape[1], Xtr.shape[2], len(classes), seed)
    cb, val = [], None
    if X_val is not None:
        Xv, _ = prepare(X_val, scale)
        val = (Xv, np.array([idx[c] for c in y_val]))
        cb = [keras.callbacks.EarlyStopping(patience=5, restore_best_weights=True)]
    hist = model.fit(Xtr, ytr, epochs=epochs, batch_size=batch_size, validation_data=val,
                     callbacks=cb, verbose=verbose)
    pred = np.asarray(classes)[model.predict(Xte, verbose=0).argmax(1)]
    return pred, hist.history
