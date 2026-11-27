# One image = API + dashboard.  Build from the repository root:
#   docker build -t wt-monitor .   &&   docker run -p 8000:8000 wt-monitor
# then open http://localhost:8000

# ---- stage 1: build the Vite frontend into static files ----
FROM node:22-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ---- stage 2: Python API that also serves the built dashboard ----
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    AI_DIR=/srv/ai STATIC_DIR=/srv/web
WORKDIR /srv/backend

COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# only what is needed at run time: inference code, trained models, API, demo samples, built UI
COPY ai/src /srv/ai/src
COPY ai/models /srv/ai/models
COPY backend/app ./app
COPY --from=web /web/dist /srv/web

RUN useradd --create-home api && chown -R api /srv
USER api
EXPOSE 8000
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
