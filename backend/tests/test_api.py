"""API tests: real models, real demo samples, in-process (no server needed)."""
import json

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:  # runs the startup hook (loads models)
        yield c


def test_health(client):
    r = client.get("/api/v1/health")
    assert r.status_code == 200 and r.json()["status"] == "ok"


def test_models_have_metrics(client):
    ms = {m["model"]: m for m in client.get("/api/v1/models").json()}
    assert set(ms) == {"turbine", "blade_crack"}
    assert ms["turbine"]["metrics"]["detection_accuracy"] > 0.9
    assert ms["blade_crack"]["input"]["channels"] == 3


def test_samples_list_and_detail(client):
    rotor = client.get("/api/v1/samples", params={"model": "blade_crack"}).json()
    assert len(rotor) == 10 and all(not s["seen_in_training"] for s in rotor)
    d = client.get(f"/api/v1/samples/{rotor[0]['id']}").json()
    assert len(d["signal"]) == 3 and len(d["signal"][0]) == d["n_samples"]
    assert client.get("/api/v1/samples/nope").status_code == 404


def test_predict_json_turbine(client):
    s = client.get("/api/v1/samples/turbine-crack-1p3").json()
    r = client.post("/api/v1/predict", json={"model": "turbine", "fs": 1000, "signal": s["signal"][0]})
    assert r.status_code == 200
    body = r.json()
    assert body["prediction"]["status"] in {"healthy", "fault"}
    assert body["prediction"]["windows_analysed"] == 5
    a = body["analysis"]
    assert a["n_channels"] == 1 and a["n_samples"] == 500
    assert len(a["spectrum"]["freqs"]) == len(a["spectrum"]["amps"][0])


def test_predict_json_blade(client):
    s = client.get("/api/v1/samples/rotor-case6").json()
    body = client.post("/api/v1/predict", json={"model": "blade_crack", "fs": 1000,
                                                "signal": s["signal"]}).json()
    p = body["prediction"]
    assert p["label"] == "blade2_middle" and p["cracked_blade"] == 2


@pytest.mark.parametrize("payload,fragment", [
    ({"model": "turbine", "fs": 1000, "signal": [0.1] * 10}, "at least 100"),
    ({"model": "turbine", "fs": 2000, "signal": [0.1] * 200}, "fs"),
    ({"model": "blade_crack", "fs": 1000, "signal": [0.1] * 600}, "3 channel"),
    ({"model": "turbine", "fs": 1000, "signal": [[0.1, 0.2], [0.3]]}, "same length"),
])
def test_bad_input_is_422(client, payload, fragment):
    r = client.post("/api/v1/predict", json=payload)
    assert r.status_code == 422
    assert fragment in json.dumps(r.json())


def test_predict_file_with_time_column_and_semicolons(client):
    rng = np.random.default_rng(0)
    rows = "\n".join(f"{i / 1000:.3f};{v:.6f}" for i, v in enumerate(rng.normal(0, 0.004, 300)))
    csv = "Time - sec;Amplitude - g\n" + rows + "\n;0.000876\n"   # like the real files
    r = client.post("/api/v1/predict/file", files={"file": ("x.csv", csv, "text/csv")},
                    data={"model": "turbine", "fs": "1000"})
    assert r.status_code == 200, r.text
    assert r.json()["analysis"]["n_samples"] == 300  # time column and summary row dropped


def test_predict_file_three_channels(client):
    rng = np.random.default_rng(1)
    csv = "Blade_1,Blade_2,Blade_3\n" + "\n".join(",".join(f"{v:.4f}" for v in rng.normal(size=3))
                                                    for _ in range(500))
    r = client.post("/api/v1/predict/file", files={"file": ("y.csv", csv, "text/csv")},
                    data={"model": "blade_crack", "fs": "1000"})
    assert r.status_code == 200 and r.json()["analysis"]["n_channels"] == 3


def test_stream_emits_windows(client):
    with client.stream("GET", "/api/v1/stream/turbine-healthy-1p3",
                       params={"interval": 0.1, "loops": 1}) as r:
        text = "".join(r.iter_text())
    events = [line for line in text.splitlines() if line.startswith("event: window")]
    assert len(events) == 5 and "event: done" in text
