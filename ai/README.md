# Wind Turbine Blade Fault Detection — ML pipeline

Vibration-based fault detection for wind turbine blades: classical ML on
hand-made features, compared with a 1D CNN, validated on two public datasets.

## Datasets

| ID | Source | What | Size |
|---|---|---|---|
| `ogaili2023` | Ogaili et al., *Data in Brief* 49 (2023) 109414 · DOI 10.17632/5d7vbdp8f7.4 | Lab wind turbine (~60 W), 1 accelerometer on nacelle; healthy, crack, erosion, imbalance, twist × 7 wind speeds | 35 recordings × 500 samples @ 1 kHz |
| `crack_location2026` | Sevilla Camacho et al., *Data* 11(8) 204 (2026) · DOI 10.17632/7ty5tktgh3.1 | Lab **bladed rotor test bench** (not a wind turbine), 3 steel blades @ 240 rpm, 1 accelerometer per blade root; healthy + crack at tip/middle/root of each blade | 76,800 recordings × 3 channels × 500 samples @ 1 kHz |

Put the raw files here (not committed):

```
data/raw/ogaili2023/                         # the 35 .csv/.xlsx files
data/raw/crack_location/Raw_Data_500_Samples_Case_By_Case/Case_1_Raw/...
```

## Layout

```
src/
  datasets/base.py           standard Recording format every dataset is converted into
  datasets/ogaili2023.py     loader (handles misspelled file names, CSV + XLSX)
  datasets/crack_location.py loader for the 76,800-file dataset (cached as one .npz)
  windowing.py               fixed-length windows that remember their source file
  features.py                22 features per channel (11 time-domain, 11 frequency-domain)
  experiment.py              models + leakage-safe evaluation (leave-one-wind-speed-out)
  cnn.py                     1D CNN (Keras 3)
  train.py                   trains and saves the production models
  inference.py               predict(signal, fs, model) — the only thing the API calls
models/                      turbine.joblib, blade_crack.joblib
tests/                       16 tests (feature maths, windowing, predict contract)
```

## Results (honest evaluation)

**Wind turbine dataset** — leave-one-wind-speed-out (train on 6 speed levels, test on the 7th):

| Task | Best model | Accuracy |
|---|---|---|
| Healthy vs fault | Logistic Regression | **98.3 %** |
| Healthy vs fault, 50/100/150/200 Hz removed | Logistic Regression | 94.9 % |
| 5 conditions | Logistic Regression / SVM | 49 % (chance 20 %) |
| 5 conditions, 1D CNN | CNN | 42 % |
| Same data, *leaky* evaluation (overlapping windows, random split) | Random Forest | 85 % — misleading |

**Bladed rotor dataset** — 5-fold, grouped by time block:

| Task | Random Forest |
|---|---|
| Healthy vs cracked | 98.6 % |
| 10 conditions (healthy or blade × location) | 97.1 % |
| Which blade | 99.8 % |
| Crack location (tip / middle / root) | 97.9 % |
| 10 conditions, held-out blocks 2 & 7: RF vs **1D CNN on raw signal** | 99.8 % vs **99.8 %** |

Key findings: (1) detection is reliable on both datasets; (2) identifying the
fault type needs far more data than 35 recordings; (3) the CNN loses on small
data and matches hand-made features on large data; (4) the turbine spectrum is
dominated by 50 Hz electrical harmonics — removing them barely hurts detection.

## Use

```bash
pip install -r requirements.txt
python -m pytest -q
python -m src.train --ogaili data/raw/ogaili2023 \
                    --crack data/raw/crack_location/Raw_Data_500_Samples_Case_By_Case
```

```python
from src.inference import predict, model_info, InvalidSignal
predict(signal, fs=1000.0, model="turbine")       # 1 channel, >= 100 samples
predict([b1, b2, b3], fs=1000.0, model="blade_crack")  # 3 channels, >= 500 samples
```

`InvalidSignal` → return HTTP 422 (too short, NaN, wrong fs, wrong channel count).
