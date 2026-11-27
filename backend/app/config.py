"""Settings from environment variables, with defaults that work for local development."""
from __future__ import annotations

import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent

# Where the ML package lives (folder that contains src/ and models/).
AI_DIR = Path(os.getenv("AI_DIR", BACKEND_DIR.parent / "ai")).resolve()
MODELS_DIR = Path(os.getenv("MODELS_DIR", AI_DIR / "models")).resolve()
SAMPLES_FILE = Path(os.getenv("SAMPLES_FILE", BACKEND_DIR / "app" / "data" / "samples.json"))

# Built frontend (Vite `dist/`). If it exists, FastAPI serves the dashboard at "/".
STATIC_DIR = Path(os.getenv("STATIC_DIR", BACKEND_DIR.parent / "frontend" / "dist")).resolve()

CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",") if o.strip()]

MAX_SAMPLES = int(os.getenv("MAX_SAMPLES", "200000"))       # per channel, protects the server
MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_BYTES", str(5 * 1024 * 1024)))
PREVIEW_POINTS = 1000                                        # waveform points sent back for plotting
SPECTRUM_POINTS = 251                                        # max spectrum points sent back

# Make `from src.inference import predict` work.
if str(AI_DIR) not in sys.path:
    sys.path.insert(0, str(AI_DIR))
