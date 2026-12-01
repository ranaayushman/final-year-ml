// Typed client for the FastAPI backend. Same-origin by default (`/api/...`);
// set VITE_API_URL at build time to point at a separately hosted API.
const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? ''

export type ModelName = 'turbine' | 'blade_crack'

export interface ModelInfo {
  model: ModelName
  model_version: string
  model_type: string
  task: string
  classes: string[]
  input: { fs_hz: number; channels: number; min_samples: number }
  metrics: Record<string, string | number | null>
  data_source: string
  trained_with_sklearn: string
  trained_at: string
}

export interface SampleSummary {
  id: string
  model: ModelName
  label: string
  title: string
  wind_speed: number | null
  n_samples: number
  n_channels: number
  seen_in_training: boolean
  source: string
}

export interface SampleDetail extends SampleSummary {
  fs: number
  signal: number[][]
}

export interface Prediction {
  model: ModelName
  model_version: string
  status: 'healthy' | 'fault'
  fault_probability: number
  label: string
  probabilities: Record<string, number>
  diagnosis_reliability: 'low' | 'high'
  windows_analysed: number
  cracked_blade?: number | null
  crack_location?: string | null
  features?: Record<string, number> | null
}

export interface Analysis {
  fs: number
  n_samples: number
  n_channels: number
  duration_s: number
  rms: number[]
  preview: number[][]
  preview_step: number
  spectrum: { freqs: number[]; amps: number[][] }
}

export interface PredictResponse {
  prediction: Prediction
  analysis: Analysis
  latency_ms: number
}

export interface StreamWindow {
  index: number
  t_start: number
  window_s: number
  chunk: number[][]
  prediction: Prediction
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, init)
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`
    try {
      const body = await res.json()
      if (typeof body.detail === 'string') detail = body.detail
      else if (Array.isArray(body.detail)) detail = body.detail.map((d: { msg: string }) => d.msg).join('; ')
    } catch { /* not JSON */ }
    throw new Error(detail)
  }
  return res.json() as Promise<T>
}

export const api = {
  health: () => request<{ status: string }>('/api/v1/health'),
  models: () => request<ModelInfo[]>('/api/v1/models'),
  samples: (model: ModelName) => request<SampleSummary[]>(`/api/v1/samples?model=${model}`),
  sample: (id: string) => request<SampleDetail>(`/api/v1/samples/${encodeURIComponent(id)}`),
  predict: (model: ModelName, signal: number[][], fs: number) =>
    request<PredictResponse>('/api/v1/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, fs, signal: signal.length === 1 ? signal[0] : signal }),
    }),
  predictFile: (model: ModelName, file: File, fs: number) => {
    const form = new FormData()
    form.append('file', file)
    form.append('model', model)
    form.append('fs', String(fs))
    return request<PredictResponse>('/api/v1/predict/file', { method: 'POST', body: form })
  },
  streamUrl: (sampleId: string, interval: number, loops: number) =>
    `${BASE}/api/v1/stream/${encodeURIComponent(sampleId)}?interval=${interval}&loops=${loops}`,
}

// Human-readable class names
export function prettyLabel(label: string): string {
  const m = /^blade(\d)_(tip|middle|root)$/.exec(label)
  if (m) return `Blade ${m[1]} · ${m[2]} crack`
  const names: Record<string, string> = {
    healthy: 'Healthy', crack: 'Crack', erosion: 'Erosion', imbalance: 'Mass imbalance', twist: 'Blade twist',
  }
  return names[label] ?? label
}
