"""Request and response shapes. FastAPI uses these for validation and the /docs page."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

ModelName = Literal["turbine", "blade_crack"]


class PredictRequest(BaseModel):
    model: ModelName = "turbine"
    fs: float = Field(1000.0, gt=0, description="Sampling rate in Hz")
    signal: list[float] | list[list[float]] = Field(
        ..., description="One list of samples (1 channel) or one list per channel")


class Spectrum(BaseModel):
    freqs: list[float]
    amps: list[list[float]]          # one list per channel


class Analysis(BaseModel):
    fs: float
    n_samples: int
    n_channels: int
    duration_s: float
    rms: list[float]                 # per channel
    preview: list[list[float]]       # downsampled waveform per channel, for plotting
    preview_step: int                # every n-th sample was kept
    spectrum: Spectrum


class Prediction(BaseModel):
    model: str
    model_version: str
    status: Literal["healthy", "fault"]
    fault_probability: float
    label: str
    probabilities: dict[str, float]
    diagnosis_reliability: Literal["low", "high"]
    windows_analysed: int
    cracked_blade: int | None = None
    crack_location: str | None = None
    features: dict[str, float] | None = None   # extracted features, averaged over windows


class PredictResponse(BaseModel):
    prediction: Prediction
    analysis: Analysis
    latency_ms: float


class SampleSummary(BaseModel):
    id: str
    model: ModelName
    label: str
    title: str
    wind_speed: float | None = None
    n_samples: int
    n_channels: int
    seen_in_training: bool
    source: str


class SampleDetail(SampleSummary):
    fs: float
    signal: list[list[float]]
