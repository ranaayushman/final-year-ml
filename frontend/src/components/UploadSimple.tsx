import { useRef, useState, type DragEvent } from 'react'
import { api, prettyLabel, type ModelInfo as Info, type ModelName, type PredictResponse } from '../lib/api'
import { SpectrumChart, WaveformChart } from './Charts'
import { FeatureTable } from './FaultBreakdown'
import { IconFile, IconX } from './Icons'
import { ModelInfo } from './ModelInfo'
import { Turbine } from './PlaySimulator'

const PARAMS: { key: string; name: string; unit?: 'amp' | 'Hz'; hint: string }[] = [
  { key: 'rms', name: 'RMS', unit: 'amp', hint: 'Overall shaking strength' },
  { key: 'peak', name: 'Peak', unit: 'amp', hint: 'Largest single shake' },
  { key: 'peak_to_peak', name: 'Peak to peak', unit: 'amp', hint: 'Highest minus lowest point' },
  { key: 'crest_factor', name: 'Crest factor', hint: 'Peak ÷ RMS; high = sharp hits' },
  { key: 'kurtosis', name: 'Kurtosis', hint: 'Spikiness; about 3 = smooth' },
  { key: 'skewness', name: 'Skewness', hint: 'Leans more up or down' },
  { key: 'dominant_freq', name: 'Dominant frequency', unit: 'Hz', hint: 'Strongest tone in the signal' },
  { key: 'spectral_entropy', name: 'Spectral entropy', hint: 'Low = one clean tone, high = noisy' },
]

function fmtParam(v: number) {
  const a = Math.abs(v)
  return a === 0 ? '0' : a >= 100 ? v.toFixed(0) : a >= 1 ? v.toFixed(2) : v.toPrecision(3)
}

const GOOD = '#34d399'
const BAD = '#f87171'

/** Two-part ring: green = chance it is fine, red = chance of a fault. */
function GoodFaultRing({ good }: { good: number }) {
  const r = 70, c = 2 * Math.PI * r
  const healthy = good >= 0.5
  return (
    <svg viewBox="0 0 180 180" className="gf-ring" aria-label={`${(good * 100).toFixed(0)}% good`}>
      <circle cx="90" cy="90" r={r} fill="none" stroke={BAD} strokeWidth="22" />
      <circle cx="90" cy="90" r={r} fill="none" stroke={GOOD} strokeWidth="22"
              strokeDasharray={`${good * c} ${c}`} transform="rotate(-90 90 90)" />
      <text x="90" y="88" textAnchor="middle" className="gf-ring-value">{((healthy ? good : 1 - good) * 100).toFixed(0)}%</text>
      <text x="90" y="110" textAnchor="middle" className="gf-ring-label">{healthy ? 'good' : 'fault'}</text>
    </svg>
  )
}

export function UploadSimple({ model, fs, info, apiUp }: {
  model: ModelName; fs: number; info?: Info; apiUp: boolean | null
}) {
  const [file, setFile] = useState<File | null>(null)
  const [result, setResult] = useState<PredictResponse | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [drag, setDrag] = useState(false)
  const [details, setDetails] = useState(false)
  const [allParams, setAllParams] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  function pick(f: File | null) { setFile(f); setResult(null); setError(null) }
  function onDrop(e: DragEvent) { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files?.[0] ?? null) }

  async function analyse() {
    if (!file) return
    setBusy(true); setError(null); setResult(null)
    try { setResult(await api.predictFile(model, file, fs)) }
    catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }

  const p = result?.prediction
  const fault = p?.status === 'fault'
  const good = p ? 1 - p.fault_probability : 0
  const faultType = !p || !fault ? 'No fault'
    : p.cracked_blade != null ? `Blade ${p.cracked_blade}, ${p.crack_location} crack` : prettyLabel(p.label)

  return (
    <div className="simple">
      <h1 className="simple-title">Wind Turbine Blade Fault Detector</h1>

      <div className={`drop ${drag ? 'drop-on' : ''} ${file ? 'drop-has' : ''}`}
           onClick={() => input.current?.click()}
           onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={onDrop}
           role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') input.current?.click() }}>
        <input ref={input} type="file" accept=".csv,.txt" hidden onChange={(e) => pick(e.target.files?.[0] ?? null)} />
        <IconFile size={30} />
        {file ? (
          <div className="drop-file">
            <strong>{file.name}</strong>
            <span>{(file.size / 1024).toFixed(1)} KB · click to choose a different file</span>
            <button className="drop-clear" onClick={(e) => { e.stopPropagation(); pick(null) }} aria-label="Remove file"><IconX size={14} /></button>
          </div>
        ) : (
          <div className="drop-file">
            <strong>Upload your file</strong>
            <span>Drop a CSV here or click to browse · {model === 'turbine' ? 'one vibration column' : 'three columns, one per blade'}</span>
          </div>
        )}
      </div>

      <button className="simple-analyze" onClick={analyse} disabled={!file || busy || apiUp === false}>
        {busy ? 'Analysing…' : 'Analyse'}
      </button>

      {error && <p className="simple-error">{error}</p>}

      {p && p.features && !busy && (
        <section className="params-card">
          <div className="params-head">
            <h2>Extracted parameters</h2>
            <span>Measured from {p.windows_analysed} pieces of 0.1 s, then averaged{model === 'blade_crack' ? ' · blade 1 sensor' : ''}</span>
          </div>
          <div className="params-grid">
            {PARAMS.map((q) => (
              <div key={q.key} className="param">
                <span className="param-name">{q.name}</span>
                <strong className="param-value">
                  {fmtParam(p.features![q.key])}
                  {q.unit && <small>{q.unit === 'Hz' ? ' Hz' : model === 'turbine' ? ' g' : ' V'}</small>}
                </strong>
                <span className="param-hint">
                  {q.key === 'dominant_freq' && model === 'turbine' && [50, 100, 150].some((h) => Math.abs(p.features![q.key] - h) < 3)
                    ? 'This is the 50 Hz electrical hum of the lab, not the blade'
                    : q.hint}
                </span>
              </div>
            ))}
          </div>
          <button className="link-button params-more" onClick={() => setAllParams((v) => !v)}>
            {allParams ? 'Hide the other 14' : 'Show all 22 parameters'}
          </button>
          {allParams && <FeatureTable features={p.features} />}
        </section>
      )}

      {(busy || p) && (
        <section className="simple-result">
          {busy || !p ? (
            <div className="simple-busy">
              <Turbine wind={4} state="running" />
              <p>Cutting the recording into pieces and measuring 22 numbers…</p>
            </div>
          ) : (
            <>
              <div className="simple-visual">
                <GoodFaultRing good={good} />
                <Turbine wind={4} state={fault ? 'fault' : 'healthy'} />
              </div>
              <div className="simple-text">
                <span className="simple-kicker">Analysis result</span>
                <h2 className={fault ? 'simple-bad' : 'simple-good'}>{fault ? 'Fault detected' : 'Good working condition'}</h2>
                <p className="simple-line">Fault type: <b>{faultType}</b></p>
                <p className="simple-line">Good: <b>{(good * 100).toFixed(1)}%</b></p>
                <p className="simple-line">Fault: <b>{(p.fault_probability * 100).toFixed(1)}%</b></p>
                <div className="simple-legend">
                  <span className="legend-good">Green: good</span>
                  <span className="legend-bad">Red: fault</span>
                </div>
                <p className="simple-rule">The blade is called faulty when the fault chance is above 50%.
                  {fault && model === 'turbine' && ' The fault type is a best guess (right about half the time).'}</p>
              </div>
            </>
          )}
        </section>
      )}

      {p && result && !busy && (
        <div className="simple-details">
          <button className="link-button" onClick={() => setDetails((v) => !v)}>{details ? 'Hide details' : 'Show details'}</button>
          {details && (
            <div className="simple-details-body">
              <div className="play-charts">
                <div>
                  <h3 className="probability-heading">THE VIBRATION OVER TIME</h3>
                  <WaveformChart channels={result.analysis.preview} fs={result.analysis.fs} step={result.analysis.preview_step}
                                 unit={model === 'turbine' ? 'g' : 'V'} height={200} />
                </div>
                <div>
                  <h3 className="probability-heading">WHICH TONES IT CONTAINS (FFT)</h3>
                  <SpectrumChart freqs={result.analysis.spectrum.freqs} amps={result.analysis.spectrum.amps} markMains={model === 'turbine'} height={200} />
                </div>
              </div>
              {info && (
                <div>
                  <h3 className="probability-heading">HOW WELL DOES THE MODEL WORK?</h3>
                  <ModelInfo info={info} />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <p className="simple-foot">The model can make mistakes. Inspect the blade before making any decision.</p>
    </div>
  )
}
