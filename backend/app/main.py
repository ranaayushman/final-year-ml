"""
Wind Turbine Fault Detection API.

Run locally:  uvicorn app.main:app --reload --port 8000   (from the backend/ folder)
Docs:         http://localhost:8000/docs
"""
from __future__ import annotations

import asyncio
import json
import logging
import time
from contextlib import asynccontextmanager

import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse

from . import config  # noqa: F401  (sets up the import path for the ML package)
from .samples import get_sample, list_samples
from .schemas import ModelName, PredictRequest, PredictResponse, SampleDetail, SampleSummary
from .signal_io import BadInput, analyse, parse_csv, to_channels

from src.inference import AVAILABLE, InvalidSignal, load_bundle, model_info, predict  # noqa: E402

log = logging.getLogger("api")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")

MODELS_DIR = str(config.MODELS_DIR)


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Load both models once at start-up, so the first request is not slow."""
    for name in AVAILABLE:
        load_bundle(name, MODELS_DIR)
    log.info("models loaded from %s", MODELS_DIR)
    yield


app = FastAPI(title="Wind Turbine Fault Detection API", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ORIGINS,
                   allow_methods=["GET", "POST"], allow_headers=["*"])


@app.exception_handler(InvalidSignal)
@app.exception_handler(BadInput)
async def _bad_input(_: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(status_code=422, content={"detail": str(exc)})


def _run(x: np.ndarray, fs: float, model: str) -> dict:
    t0 = time.perf_counter()
    signal = x[0] if x.shape[0] == 1 else x
    pred = predict(signal, fs, model, MODELS_DIR)
    out = {"prediction": pred, "analysis": analyse(x, fs),
           "latency_ms": round((time.perf_counter() - t0) * 1000, 2)}
    log.info(json.dumps({"event": "prediction", "model": model, "status": pred["status"],
                         "label": pred["label"], "fault_probability": pred["fault_probability"],
                         "n_samples": int(x.shape[1]), "latency_ms": out["latency_ms"]}))
    return out


@app.get("/api/v1/health")
def health() -> dict:
    return {"status": "ok", "models": list(AVAILABLE)}


@app.get("/api/v1/models")
def models() -> list[dict]:
    return [model_info(m, MODELS_DIR) for m in AVAILABLE]


@app.get("/api/v1/models/{name}")
def model_detail(name: ModelName) -> dict:
    return model_info(name, MODELS_DIR)


@app.post("/api/v1/predict", response_model=PredictResponse)
def predict_json(req: PredictRequest) -> dict:
    return _run(to_channels(req.signal), req.fs, req.model)


@app.post("/api/v1/predict/file", response_model=PredictResponse)
async def predict_file(file: UploadFile = File(...), model: ModelName = Form("turbine"),
                       fs: float = Form(1000.0, gt=0)) -> dict:
    raw = await file.read(config.MAX_UPLOAD_BYTES + 1)
    if len(raw) > config.MAX_UPLOAD_BYTES:
        raise HTTPException(413, f"file too large (max {config.MAX_UPLOAD_BYTES // 1024} KB)")
    x = parse_csv(raw)
    return await asyncio.to_thread(_run, x, fs, model)


@app.get("/api/v1/samples", response_model=list[SampleSummary])
def samples(model: ModelName | None = None) -> list[dict]:
    return list_samples(model)


@app.get("/api/v1/samples/{sample_id}", response_model=SampleDetail)
def sample(sample_id: str) -> dict:
    s = get_sample(sample_id)
    if s is None:
        raise HTTPException(404, "sample not found")
    return s


@app.get("/api/v1/stream/{sample_id}")
async def stream(sample_id: str, interval: float = Query(0.5, ge=0.1, le=5.0),
                 loops: int = Query(2, ge=1, le=20)) -> StreamingResponse:
    """Replay a demo signal window by window as Server-Sent Events, like a live sensor."""
    s = get_sample(sample_id)
    if s is None:
        raise HTTPException(404, "sample not found")
    x = np.asarray(s["signal"], dtype=np.float64)
    fs, model = s["fs"], s["model"]
    n = load_bundle(model, MODELS_DIR)["window_length"]
    starts = list(range(0, x.shape[1] - n + 1, n))

    async def events():
        i = 0
        for _ in range(loops):
            for start in starts:
                chunk = x[:, start:start + n]
                pred = await asyncio.to_thread(predict, chunk[0] if len(chunk) == 1 else chunk,
                                               fs, model, MODELS_DIR)
                payload = {"index": i, "t_start": round(i * n / fs, 4), "window_s": n / fs,
                           "chunk": np.round(chunk, 6).tolist(), "prediction": pred}
                yield f"event: window\ndata: {json.dumps(payload)}\n\n"
                i += 1
                await asyncio.sleep(interval)
        yield "event: done\ndata: {}\n\n"

    return StreamingResponse(events(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


# Serve the built dashboard (frontend/dist) from the same origin, if present.
# Registered last so every /api route above takes priority.
if config.STATIC_DIR.is_dir():
    from fastapi.staticfiles import StaticFiles

    app.mount("/", StaticFiles(directory=config.STATIC_DIR, html=True), name="dashboard")
