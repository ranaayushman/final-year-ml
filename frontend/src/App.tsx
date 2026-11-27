import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, type ModelInfo as Info, type ModelName, type PredictResponse, type SampleSummary } from './lib/api'
import { SpectrumChart, WaveformChart } from './components/Charts'
import { LiveMonitor } from './components/LiveMonitor'
import { ModelInfo } from './components/ModelInfo'
import { ResultCard } from './components/ResultCard'
import { LearnPage } from './learn/LearnPage'

const MODELS: { id: ModelName; name: string; blurb: string }[] = [
  { id: 'turbine', name: 'Wind turbine', blurb: 'Single-channel vibration' },
  { id: 'blade_crack', name: 'Bladed rotor', blurb: 'Three blade-root sensors' },
]

type Source = 'demo' | 'upload'
type View = 'analyse' | 'live'
type Page = 'monitor' | 'learn'

const pageFromHash = (): Page => (window.location.hash === '#learn' ? 'learn' : 'monitor')

export default function App() {
  const [page, setPage] = useState<Page>(pageFromHash)
  const [apiUp, setApiUp] = useState<boolean | null>(null)
  const [model, setModel] = useState<ModelName>('turbine')
  const [infos, setInfos] = useState<Info[]>([])
  const [samples, setSamples] = useState<SampleSummary[]>([])
  const [sampleId, setSampleId] = useState<string>('')
  const [source, setSource] = useState<Source>('demo')
  const [view, setView] = useState<View>('analyse')
  const [file, setFile] = useState<File | null>(null)
  const [fs, setFs] = useState(1000)
  const [result, setResult] = useState<PredictResponse | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onHash = () => { setPage(pageFromHash()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    api.health().then(() => setApiUp(true)).catch(() => setApiUp(false))
    api.models().then(setInfos).catch(() => {})
  }, [])

  // load the demo list for the chosen model
  useEffect(() => {
    setResult(null)
    setError(null)
    api.samples(model).then((list) => {
      setSamples(list)
      // open on the healthy signal, so both models start from the same baseline
      setSampleId((list.find((s) => s.label === 'healthy') ?? list[0])?.id ?? '')
    }).catch((e: Error) => setError(e.message))
  }, [model])

  const sample = useMemo(() => samples.find((s) => s.id === sampleId), [samples, sampleId])
  const info = infos.find((i) => i.model === model)

  // analyse a demo signal as soon as it is picked
  useEffect(() => {
    if (source !== 'demo' || !sampleId || view !== 'analyse') return
    let cancelled = false
    setBusy(true)
    setError(null)
    api.sample(sampleId)
      .then((s) => api.predict(s.model, s.signal, s.fs))   // a sample is always analysed by its own model
      .then((r) => { if (!cancelled) setResult(r) })
      .catch((e: Error) => { if (!cancelled) setError(e.message) })
      .finally(() => { if (!cancelled) setBusy(false) })
    return () => { cancelled = true }
  }, [sampleId, source, view])

  async function analyseUpload() {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      setResult(await api.predictFile(model, file, fs))
    } catch (e) {
      setResult(null)
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const grouped = useMemo(() => {
    const g: Record<string, SampleSummary[]> = {}
    samples.forEach((s) => { (g[s.label] ??= []).push(s) })
    // healthy first, then the faults in a stable order
    return Object.fromEntries(Object.entries(g).sort(([a], [b]) =>
      a === 'healthy' ? -1 : b === 'healthy' ? 1 : a.localeCompare(b)))
  }, [samples])

  const p = result?.prediction
  const fault = p?.status === 'fault'
  const mode = page === 'learn' ? 'STUDY MODE' : source === 'demo' ? 'HISTORICAL SAMPLE' : 'FILE ANALYSIS'

  return (
    <div className="dashboard-shell">
      <aside className="control-rail">
        <div className="brand-lockup">
          <div className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 40 40" fill="none">
              <circle cx="20" cy="20" r="3" fill="currentColor" />
              <path d="M20 17V5.5c0-1.6 2-2.2 2.9-.9l4.4 6.4L21.8 18M17 21H6.5c-1.6 0-2.2-2-.9-2.9l5.8-4.1L18 19.3M22 22l6.3 7.3c1 1.2-.2 3-1.7 2.6l-7-2.2L20 22"
                    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div>
            <div className="brand-name">FIELDNOTE</div>
            <div className="brand-caption">RELIABILITY SYSTEMS</div>
          </div>
        </div>

        <div className="rail-section rail-navigation">
          <div className="rail-label">WORKSPACE</div>
          <a href="#" className={`nav-entry ${page === 'monitor' ? 'nav-entry-active' : ''}`}>
            <span className="nav-entry-icon" aria-hidden="true">◫</span>
            <span>Asset overview</span>
            {page === 'monitor' && <span className="nav-entry-dot" />}
          </a>
          <a href="#learn" className={`nav-entry ${page === 'learn' ? 'nav-entry-active' : ''}`}>
            <span className="nav-entry-icon" aria-hidden="true">✦</span>
            <span>Learn the project</span>
            {page === 'learn' && <span className="nav-entry-dot" />}
          </a>
        </div>
        <div className="rail-divider" />

        {page === 'monitor' && <>
          <div className="rail-section model-section">
            <div className="rail-label">DIAGNOSTIC MODEL</div>
            <div className="model-picker">
              {MODELS.map((m) => (
                <button key={m.id} onClick={() => setModel(m.id)} aria-pressed={model === m.id}
                        className={`model-option ${model === m.id ? 'model-option-active' : ''}`}>
                  <span className="model-option-indicator" />
                  <span className="model-option-copy">
                    <span className="model-option-name">{m.name}</span>
                    <span className="model-option-detail">{m.blurb}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="rail-section source-section">
            <div className="rail-section-heading">
              <div className="rail-label">SIGNAL SOURCE</div>
              <span className="rail-index">01</span>
            </div>
            <div className="source-switch" role="group" aria-label="Signal source">
              {(['demo', 'upload'] as Source[]).map((s) => (
                <button key={s} onClick={() => { setSource(s); setResult(null); setError(null) }}
                        className={source === s ? 'source-switch-active' : ''}>
                  {s === 'demo' ? 'Sample' : 'Upload'}
                </button>
              ))}
            </div>

            {source === 'demo' ? (
              <div className="source-fields">
                <label className="field-label" htmlFor="sample-select">Recording</label>
                <select id="sample-select" value={sampleId} onChange={(e) => setSampleId(e.target.value)}>
                  {Object.entries(grouped).map(([label, list]) => (
                    <optgroup key={label} label={list[0].title.split(' · ')[0]}>
                      {list.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
                    </optgroup>
                  ))}
                </select>
                {sample && (
                  <div className="sample-facts">
                    <div className="sample-facts-line">
                      <span>{sample.n_samples.toLocaleString()} samples</span>
                      <span>{sample.n_channels} ch</span>
                      {sample.wind_speed !== null && <span>{sample.wind_speed} m/s</span>}
                    </div>
                    <div className="sample-source">{sample.source}</div>
                    <div className={`sample-integrity ${sample.seen_in_training ? 'integrity-caution' : 'integrity-good'}`}>
                      <span className="integrity-dot" />
                      {sample.seen_in_training ? 'Seen during model training' : 'Held out from model training'}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="source-fields upload-fields">
                <label className="field-label" htmlFor="signal-file">CSV / TXT recording</label>
                <input id="signal-file" type="file" accept=".csv,.txt" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                <label className="field-label sampling-label" htmlFor="sampling-rate">Sampling rate <span>Hz</span></label>
                <input id="sampling-rate" type="number" value={fs} min={1} onChange={(e) => setFs(Number(e.target.value))} />
                <p className="field-hint">
                  {model === 'turbine' ? 'One vibration column; time columns are ignored.' : 'Three columns, one per blade.'}
                </p>
                <button className="analyze-button" onClick={analyseUpload} disabled={!file || busy}>
                  {busy ? 'Analysing…' : 'Analyse recording'}
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            )}
          </div>
        </>}

        <div className="rail-bottom">
          <div className="api-indicator">
            <span className={`api-indicator-dot ${apiUp ? 'api-dot-online' : apiUp === false ? 'api-dot-offline' : ''}`} />
            <span>{apiUp === null ? 'Connecting to API' : apiUp ? 'Analysis service online' : 'Analysis service offline'}</span>
          </div>
          <div className="rail-footnote">VIBRATION CONDITION MONITORING</div>
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="topbar">
          <div className="breadcrumbs">
            <span>OPERATIONS</span>
            <span className="breadcrumb-separator">/</span>
            <span>{page === 'learn' ? 'LEARN THE PROJECT' : 'CONDITION MONITORING'}</span>
          </div>
          <div className="topbar-right">
            <span className={`service-pill ${apiUp ? 'service-pill-online' : apiUp === false ? 'service-pill-offline' : ''}`}>
              <span className="service-pill-dot" />
              {apiUp === null ? 'CONNECTING' : apiUp ? 'SYSTEM ONLINE' : 'API OFFLINE'}
            </span>
            <span className="topbar-divider" />
            <span className="source-mode">{mode}</span>
          </div>
        </header>

        <div className="dashboard-content">
          {page === 'learn' ? (
            <>
              <section className="page-heading">
                <div>
                  <div className="page-kicker">VIVA PREPARATION · EE TO ML</div>
                  <h1>Learn the project</h1>
                  <p>Every idea behind the monitor, from sensor physics to the API.</p>
                </div>
              </section>
              <LearnPage />
            </>
          ) : (
            <>
              <section className="page-heading">
                <div>
                  <div className="page-kicker">WIND ENERGY · ASSET INTELLIGENCE</div>
                  <h1>Condition overview</h1>
                  <p>Vibration-based diagnostics for rotating blade systems.</p>
                </div>
                <div className="selected-model">
                  <span className="selected-model-label">ACTIVE MODEL</span>
                  <span className="selected-model-name">{MODELS.find((m) => m.id === model)?.name}</span>
                </div>
              </section>

              {error && (
                <div className="error-banner" role="alert">
                  <strong>Analysis error</strong>
                  <span>{error}</span>
                </div>
              )}

              <section className="metrics-grid" aria-label="Analysis summary">
                <MetricCard label="Current assessment" accent={fault ? 'fault' : p ? 'healthy' : 'neutral'}>
                  <div className="metric-status">
                    <span className={`metric-status-dot ${fault ? 'status-dot-fault' : p ? 'status-dot-healthy' : ''}`} />
                    <strong>{p ? (fault ? 'Fault detected' : 'Healthy') : busy ? 'Processing' : 'Awaiting signal'}</strong>
                  </div>
                  <div className="metric-foot">{p ? 'Latest model assessment' : 'Select a recording to begin'}</div>
                </MetricCard>
                <MetricCard label="Fault probability" accent={fault ? 'fault' : 'neutral'}>
                  <div className={`metric-value ${fault ? 'metric-value-fault' : ''}`}>
                    {p ? `${(p.fault_probability * 100).toFixed(1)}%` : '—'}
                  </div>
                  <div className="metric-foot">Stage 1 · binary detection</div>
                </MetricCard>
                <MetricCard label="Signal analyzed">
                  <div className="metric-value">
                    {result ? `${result.analysis.n_samples.toLocaleString()}` : '—'}
                    {result && <span className="metric-unit"> samples</span>}
                  </div>
                  <div className="metric-foot">
                    {result
                      ? `${result.analysis.n_channels} channel${result.analysis.n_channels === 1 ? '' : 's'} · ${result.analysis.fs.toLocaleString()} Hz`
                      : 'Acquisition details'}
                  </div>
                </MetricCard>
                <MetricCard label="Inference time">
                  <div className="metric-value">
                    {result ? `${result.latency_ms.toFixed(0)}` : '—'}
                    {result && <span className="metric-unit"> ms</span>}
                  </div>
                  <div className="metric-foot">{p ? `${p.windows_analysed} analysis windows` : 'Model execution'}</div>
                </MetricCard>
              </section>

              {source === 'demo' && (
                <div className="view-tabs" role="tablist" aria-label="Analysis view">
                  <button role="tab" aria-selected={view === 'analyse'} onClick={() => setView('analyse')}
                          className={view === 'analyse' ? 'view-tab view-tab-active' : 'view-tab'}>
                    <span className="tab-icon tab-icon-wave" aria-hidden="true">∿</span>Recording analysis
                  </button>
                  <button role="tab" aria-selected={view === 'live'} onClick={() => setView('live')}
                          className={view === 'live' ? 'view-tab view-tab-active' : 'view-tab'}>
                    <span className="tab-icon tab-icon-live" aria-hidden="true">◉</span>Live replay
                  </button>
                </div>
              )}

              {source === 'demo' && view === 'live' && sample ? (
                <section className="panel live-panel">
                  <PanelHeading title="Live signal replay" eyebrow="STREAMING ANALYSIS" aside={sample.title} />
                  <LiveMonitor sample={sample} />
                </section>
              ) : result ? (
                <div className="analysis-grid">
                  <div className="signal-column">
                    <section className="panel chart-panel">
                      <PanelHeading title="Vibration waveform" eyebrow="TIME DOMAIN"
                                    aside={`${result.analysis.duration_s} s · RMS ${result.analysis.rms.map((r) => r.toPrecision(3)).join(' / ')}`} />
                      <WaveformChart channels={result.analysis.preview} fs={result.analysis.fs}
                                     step={result.analysis.preview_step} unit={model === 'turbine' ? 'g' : 'V'} height={248} />
                      <div className="chart-caption">
                        <span>RECORDED SIGNAL</span>
                        <span>{model === 'turbine' ? 'ACCELERATION · g' : 'BLADE RESPONSE · V'}</span>
                      </div>
                    </section>
                    <section className="panel chart-panel spectrum-panel">
                      <PanelHeading title="Frequency spectrum" eyebrow="FREQUENCY DOMAIN"
                                    aside={model === 'turbine' ? '50 Hz mains harmonics marked' : 'FFT amplitude by channel'} />
                      <SpectrumChart freqs={result.analysis.spectrum.freqs} amps={result.analysis.spectrum.amps}
                                     markMains={model === 'turbine'} height={218} />
                      <div className="chart-caption">
                        <span>FAST FOURIER TRANSFORM</span>
                        <span>FREQUENCY · Hz</span>
                      </div>
                    </section>
                  </div>
                  <div className="insight-column">
                    <section className="panel diagnosis-panel">
                      <PanelHeading title="Diagnostic result" eyebrow="MODEL OUTPUT" />
                      <ResultCard p={result.prediction} latencyMs={result.latency_ms}
                                  trueLabel={source === 'demo' ? sample?.label : undefined} />
                    </section>
                    {info && (
                      <section className="panel model-panel">
                        <PanelHeading title="Model & validation" eyebrow="MODEL CARD" />
                        <ModelInfo info={info} />
                      </section>
                    )}
                  </div>
                </div>
              ) : (
                <section className="panel empty-panel">
                  <div className="empty-graphic" aria-hidden="true">
                    <svg viewBox="0 0 64 64" fill="none">
                      <path d="M8 45h48M14 45V23l18-10 18 10v22M23 45V31h18v14M32 13V6" stroke="currentColor"
                            strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                      <circle cx="32" cy="6" r="2" fill="currentColor" />
                    </svg>
                  </div>
                  <div className="empty-copy">
                    <div className="page-kicker">{busy ? 'ANALYSIS IN PROGRESS' : 'READY FOR ANALYSIS'}</div>
                    <h2>{busy ? 'Processing vibration signal' : 'Select a recording to inspect'}</h2>
                    <p>
                      {busy
                        ? 'The model is extracting signal features and evaluating the selected sample.'
                        : 'Choose a historical sample or upload a CSV from the signal source panel.'}
                    </p>
                  </div>
                  {busy && <span className="loading-indicator" aria-label="Loading" />}
                </section>
              )}
            </>
          )}

          <footer className="dashboard-footer">
            <span>RESEARCH DATASETS</span>
            <span>Ogaili et al. · Data in Brief 49 (2023) <i /> Sevilla Camacho et al. · Data 11 (2026)</span>
            <span>LABORATORY SIGNALS</span>
          </footer>
        </div>
      </main>
    </div>
  )
}

function MetricCard({ label, accent, children }: {
  label: string; accent?: 'fault' | 'healthy' | 'neutral'; children: ReactNode
}) {
  return (
    <article className={`metric-card ${accent ? `metric-card-${accent}` : ''}`}>
      <div className="metric-label">{label}</div>
      {children}
    </article>
  )
}

function PanelHeading({ title, eyebrow, aside }: { title: string; eyebrow: string; aside?: string }) {
  return (
    <div className="panel-heading">
      <div>
        <div className="panel-eyebrow">{eyebrow}</div>
        <h2>{title}</h2>
      </div>
      {aside && <span className="panel-aside">{aside}</span>}
    </div>
  )
}
