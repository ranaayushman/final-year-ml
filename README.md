# Wind Turbine Blade Fault Detection

Vibration-based condition monitoring with machine learning, served through a
FastAPI backend and a React dashboard.

```
ai/         ML pipeline: loaders, features, models, evaluation, training (see ai/README.md)
backend/    FastAPI: predictions, demo signals, model info, live replay stream
frontend/   Vite + React dashboard
Dockerfile  one image = API + dashboard
```

## Run locally (development)

Terminal 1 — API:
```bash
cd backend
# scikit-learn 1.9.1 requires Python 3.11 or newer
python3.12 -m venv .venv312 && source .venv312/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000  # docs: http://localhost:8000/docs
```

Terminal 2 — dashboard:
```bash
cd frontend
npm install
npm run dev                                      # http://localhost:5173
```

## Run as one container (production / demo)

```bash
docker build -t wt-monitor .
docker run -p 8000:8000 wt-monitor               # http://localhost:8000
```

Deploys unchanged to Render / Railway / Fly.io (they set `$PORT`).

### Deploy to Render with a Blueprint

The root [`render.yaml`](./render.yaml) creates one Docker web service for the
frontend, API, and bundled models. Push this repository to GitHub, then in
Render choose **New → Blueprint**, connect the repository, and apply the
Blueprint. Render builds from the root `Dockerfile`; the dashboard and API are
available from the same service URL. The Blueprint uses Render's free plan for
a demo deployment; change `plan` in `render.yaml` if you need a paid instance.

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/health` | liveness |
| GET | `/api/v1/models` | both models: input spec, honest test scores, data source |
| GET | `/api/v1/samples?model=` | demo signals |
| GET | `/api/v1/samples/{id}` | one demo signal |
| POST | `/api/v1/predict` | JSON `{model, fs, signal}` → prediction + spectrum + waveform preview |
| POST | `/api/v1/predict/file` | CSV upload (comma/semicolon/tab; time column auto-dropped) |
| GET | `/api/v1/stream/{id}` | Server-Sent Events: replay a signal window by window |

Invalid input (too short, NaN, wrong sampling rate, wrong channel count) → **422** with a reason.

## Tests

```bash
cd ai && python -m pytest -q        # 16 tests: feature maths, windowing, predict contract
cd backend && python -m pytest -q   # 12 tests: every endpoint, CSV formats, streaming
```

## Rebuilding models and demo data

Needs the raw datasets (not in git), see `ai/README.md`:
```bash
cd ai && python -m src.train --ogaili data/raw/ogaili2023 --crack data/raw/crack_location/Raw_Data_500_Samples_Case_By_Case
cd backend && python scripts/build_samples.py --ogaili ../ai/data/raw/ogaili2023 --crack-cache ../ai/data/processed/crack_location_raw.npz
```
`scikit-learn` must be the same version for training and serving (pinned in both requirements files).
