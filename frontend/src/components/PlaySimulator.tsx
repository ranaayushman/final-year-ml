import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, prettyLabel, type PredictResponse, type SampleDetail, type SampleSummary } from '../lib/api'
import { SpectrumChart, WaveformChart } from './Charts'
import { FaultBreakdown, FeatureTable } from './FaultBreakdown'
import {
  ConditionIcon, IconActivity, IconAlert, IconArrowRight, IconBrain, IconCheck, IconCheckCircle, IconHelp,
  IconPlay, IconRuler, IconScissors, IconX, WindLevel,
} from './Icons'

const PLAIN: Record<string, string> = {
  healthy: 'All three blades are fine. The turbine spins smoothly.',
  crack: 'A blade has a crack. Cracks make sudden small knocks in the vibration.',
  erosion: 'A blade edge is worn away, like rock worn by rain. The air flows unevenly over it.',
  imbalance: 'One blade is heavier than the others, so the rotor wobbles once every turn.',
  twist: 'A blade is bent out of shape, so it catches the wind differently from the others.',
}

// The features that matter most to the detector, in plain words
const KEY_FEATURES: { key: string; name: string; meaning: string }[] = [
  { key: 'rms', name: 'Shake strength (RMS)', meaning: 'How hard the turbine shakes overall' },
  { key: 'peak', name: 'Biggest jerk (peak)', meaning: 'The single largest shake' },
  { key: 'kurtosis', name: 'Spikiness (kurtosis)', meaning: 'About 3 = smooth; higher = sudden knocks' },
  { key: 'shape_factor', name: 'Shape factor', meaning: 'RMS ÷ average size; the shape of the wave' },
  { key: 'spectral_entropy', name: 'Spread of frequencies', meaning: 'Low = one clean tone; high = noisy mix' },
  { key: 'dominant_freq', name: 'Main frequency (Hz)', meaning: 'The strongest tone in the vibration' },
]

const windLevel = (v: number): 1 | 2 | 3 => (v < 2.5 ? 1 : v < 4 ? 2 : 3)
const windWord = (v: number) => ['', 'Light breeze', 'Medium wind', 'Strong wind'][windLevel(v)]

function shuffleKey(id: string) {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 9973
  return h
}

/** Quick numbers for a card, computed in the browser from the raw samples. */
function cardStats(x: number[]) {
  const n = x.length
  const mean = x.reduce((a, b) => a + b, 0) / n
  const d = x.map((v) => v - mean)
  const rms = Math.sqrt(d.reduce((a, v) => a + v * v, 0) / n)
  const peak = Math.max(...d.map(Math.abs))
  const kurt = d.reduce((a, v) => a + v ** 4, 0) / n / (rms ** 4 || 1)
  return { rms, peak, kurt }
}

const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 1 ? v.toFixed(2) : v.toPrecision(3))

function MiniWave({ signal }: { signal: number[] }) {
  const pts = useMemo(() => {
    const max = Math.max(...signal.map(Math.abs)) || 1
    const step = Math.max(1, Math.floor(signal.length / 160))
    const out: string[] = []
    for (let i = 0, k = 0; i < signal.length; i += step, k++) out.push(`${k},${(20 - (signal[i] / max) * 18).toFixed(1)}`)
    return { line: out.join(' '), w: out.length }
  }, [signal])
  return (
    <svg className="mini-wave" viewBox={`0 0 ${pts.w} 40`} preserveAspectRatio="none" aria-hidden="true">
      <polyline points={pts.line} fill="none" stroke="currentColor" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

export function Turbine({ wind, state }: { wind: number; state: 'idle' | 'running' | 'healthy' | 'fault' }) {
  const spin = state === 'idle' ? 0 : Math.max(0.6, 4 / wind)
  return (
    <svg viewBox="0 0 120 150" className={`turbine turbine-${state}`} aria-hidden="true">
      <path d="M57 60 L54 145 H66 L63 60 Z" fill="#646361" />
      <g className="turbine-rotor" style={{ animationDuration: spin ? `${spin}s` : '0s' }}>
        {[0, 120, 240].map((a) => (
          <path key={a} d="M60 58 C56 40 57 18 60 6 C63 18 64 40 60 58 Z" fill="#e5e4e2" transform={`rotate(${a} 60 60)`} />
        ))}
        <circle cx="60" cy="60" r="6" fill="#c3bcb5" />
      </g>
    </svg>
  )
}

function PipeStep({ icon, title, value, note }: { icon: ReactNode; title: string; value: string; note: string }) {
  return (
    <div className="pipe-step">
      <span className="pipe-icon">{icon}</span>
      <span className="pipe-title">{title}</span>
      <strong className="pipe-value">{value}</strong>
      <span className="pipe-note">{note}</span>
    </div>
  )
}

export function PlaySimulator({ apiUp }: { apiUp: boolean | null }) {
  const [samples, setSamples] = useState<SampleSummary[]>([])
  const [wind, setWind] = useState<number | null>(null)
  const [details, setDetails] = useState<Record<string, SampleDetail>>({})
  const [picked, setPicked] = useState('')
  const [showAnswers, setShowAnswers] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const [result, setResult] = useState<PredictResponse | null>(null)
  const [healthyRef, setHealthyRef] = useState<{ r: PredictResponse; speed: number } | null>(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => { api.samples('turbine').then(setSamples).catch((e: Error) => setError(e.message)) }, [])

  const speeds = useMemo(() =>
    [...new Set(samples.map((s) => s.wind_speed).filter((v): v is number => v !== null))].sort((a, b) => a - b), [samples])
  const cards = useMemo(() =>
    samples.filter((s) => s.wind_speed === wind).sort((a, b) => shuffleKey(a.id) - shuffleKey(b.id)), [samples, wind])

  useEffect(() => {
    cards.forEach((c) => {
      if (details[c.id]) return
      api.sample(c.id).then((d) => setDetails((prev) => ({ ...prev, [c.id]: d }))).catch(() => {})
    })
  }, [cards, details])

  const stats = useMemo(() => {
    const out: Record<string, ReturnType<typeof cardStats>> = {}
    cards.forEach((c) => { const d = details[c.id]; if (d) out[c.id] = cardStats(d.signal[0]) })
    return out
  }, [cards, details])

  function chooseWind(v: number) { setWind(v); setPicked(''); setResult(null); setHealthyRef(null); setError(null) }

  async function simulate() {
    const d = details[picked]
    const card = cards.find((c) => c.id === picked)
    if (!d || !card || wind === null) return
    setRunning(true); setResult(null); setHealthyRef(null); setError(null)
    try {
      // a healthy recording at the nearest wind speed, to compare the numbers against
      const healthy = samples.filter((s) => s.label === 'healthy' && s.wind_speed !== null)
        .sort((a, b) => Math.abs(a.wind_speed! - wind) - Math.abs(b.wind_speed! - wind))[0]
      const [r, h] = await Promise.all([
        api.predict('turbine', d.signal, d.fs),
        healthy && healthy.id !== card.id
          ? api.sample(healthy.id).then((hd) => api.predict('turbine', hd.signal, hd.fs)).then((hr) => ({ r: hr, speed: healthy.wind_speed! }))
          : Promise.resolve(null),
        new Promise((ok) => setTimeout(ok, 1200)),
      ])
      setResult(r); setHealthyRef(h)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setRunning(false)
    }
  }

  const pickedCard = cards.find((c) => c.id === picked)
  const p = result?.prediction
  const fault = p?.status === 'fault'
  const state = running ? 'running' : p ? (fault ? 'fault' : 'healthy') : wind ? 'running' : 'idle'
  const letter = (i: number) => String.fromCharCode(65 + i)
  const diag = p ? Object.entries(p.probabilities).filter(([k]) => k !== 'healthy').sort((a, b) => b[1] - a[1])[0] : null

  return (
    <div className="play">
      {error && <div className="error-banner" role="alert"><strong>Error</strong><span>{error}</span></div>}

      {/* STEP 1 */}
      <section className="panel play-step">
        <div className="play-step-head"><span className="play-num">1</span><h2>Pick the wind speed</h2>
          <span className="play-step-sub">Faster wind turns the rotor faster and changes the vibration</span></div>
        <div className="wind-chips">
          {speeds.map((v) => (
            <button key={v} onClick={() => chooseWind(v)} className={v === wind ? 'wind-chip wind-chip-on' : 'wind-chip'}>
              <WindLevel level={windLevel(v)} />
              <strong>{v} m/s</strong>
              <span>{windWord(v)}</span>
              <span className="wind-chip-count">{(() => { const n = samples.filter((s) => s.wind_speed === v).length; return `${n} recording${n === 1 ? '' : 's'}` })()}</span>
            </button>
          ))}
        </div>
      </section>

      {/* STEP 2 */}
      <section className={`panel play-step ${wind ? '' : 'play-step-locked'}`}>
        <div className="play-step-head">
          <span className="play-num">2</span><h2>Pick a vibration</h2>
          <span className="play-step-sub">Each card is a real 0.5 s recording from the blade sensor (1000 samples per second)</span>
          <label className="answers-toggle">
            <input type="checkbox" checked={showAnswers} onChange={(e) => setShowAnswers(e.target.checked)} />
            Show real answers
          </label>
        </div>
        {!wind ? <p className="play-hint">Pick a wind speed first.</p> : (
          <div className="vib-cards">
            {cards.map((c, i) => {
              const s = stats[c.id]
              return (
                <button key={c.id} onClick={() => { setPicked(c.id); setResult(null); setHealthyRef(null) }}
                        className={c.id === picked ? 'vib-card vib-card-on' : 'vib-card'}>
                  <span className="vib-card-title">Vibration {letter(i)}</span>
                  {details[c.id] ? <MiniWave signal={details[c.id].signal[0]} /> : <span className="mini-wave mini-wave-loading" />}
                  {s && (
                    <dl className="vib-stats">
                      <dt>Shake (RMS)</dt><dd>{fmt(s.rms)} g</dd>
                      <dt>Biggest jerk</dt><dd>{fmt(s.peak)} g</dd>
                      <dt>Spikiness</dt><dd>{s.kurt.toFixed(1)}</dd>
                    </dl>
                  )}
                  <span className="vib-card-sub">
                    {showAnswers
                      ? <><ConditionIcon label={c.label} size={15} /> {prettyLabel(c.label)}</>
                      : <><IconHelp size={15} /> Hidden</>}
                  </span>
                </button>
              )
            })}
          </div>
        )}
        {wind && cards.length < 5 && (
          <p className="play-hint">Only {cards.length} recording{cards.length > 1 ? 's' : ''} at this speed. 1.3 and 5.0 m/s have all five conditions.</p>
        )}
      </section>

      {/* STEP 3 */}
      <section className="panel play-step">
        <div className="play-step-head"><span className="play-num">3</span><h2>Simulate</h2></div>
        <div className="play-stage">
          <Turbine wind={wind ?? 1} state={state} />
          <div className="play-stage-right">
            <button className="simulate-button" onClick={simulate}
                    disabled={!pickedCard || !details[picked] || running || apiUp === false}>
              <IconPlay size={16} /> {running ? 'Reading the vibration…' : 'Simulate'}
            </button>
            {!pickedCard && <p className="play-hint">{wind ? 'Pick a vibration card above.' : 'Pick a wind speed and a vibration.'}</p>}

            {p && !running && (
              <div className={`play-result ${fault ? 'play-result-fault' : 'play-result-ok'}`}>
                <div className="play-result-big">
                  {fault ? <IconAlert size={28} /> : <IconCheckCircle size={28} />}
                  {fault ? 'FAULTY' : 'HEALTHY'}
                </div>
                {fault && (
                  <div className="play-result-which"><ConditionIcon label={p.label} size={18} /> Most likely: <b>{prettyLabel(p.label)}</b></div>
                )}
                <p>{PLAIN[p.label] ?? ''}</p>
                {pickedCard && (
                  <div className={pickedCard.label === p.label ? 'play-truth play-truth-ok' : 'play-truth play-truth-bad'}>
                    {pickedCard.label === p.label ? <IconCheck size={14} /> : <IconX size={14} />}
                    Real answer: {prettyLabel(pickedCard.label)}. {pickedCard.label === p.label ? 'The model got it right.' : 'The model got this one wrong.'}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* WHAT THE MODEL SAW */}
      {p && result && !running && (
        <section className="panel play-step">
          <div className="play-step-head"><span className="play-num play-num-info">i</span><h2>What the model saw</h2>
            <span className="play-step-sub">The same 4 steps happen for every recording</span></div>

          <div className="pipe">
            <PipeStep icon={<IconActivity size={18} />} title="1 · Signal" value={`${result.analysis.n_samples} samples`}
                      note={`${result.analysis.duration_s} s at ${result.analysis.fs} Hz`} />
            <IconArrowRight size={18} className="pipe-arrow" />
            <PipeStep icon={<IconScissors size={18} />} title="2 · Cut" value={`${p.windows_analysed} pieces`}
                      note="0.1 s each (100 samples)" />
            <IconArrowRight size={18} className="pipe-arrow" />
            <PipeStep icon={<IconRuler size={18} />} title="3 · Measure" value="22 numbers"
                      note="per piece: 11 time + 11 frequency" />
            <IconArrowRight size={18} className="pipe-arrow" />
            <PipeStep icon={<IconBrain size={18} />} title="4 · Decide" value={`${(p.fault_probability * 100).toFixed(1)}% fault`}
                      note={diag ? `Type: ${prettyLabel(diag[0])} (${(diag[1] * 100).toFixed(0)}%)` : ''} />
          </div>

          <div className="play-charts">
            <div>
              <h3 className="probability-heading">THE VIBRATION OVER TIME</h3>
              <WaveformChart channels={result.analysis.preview} fs={result.analysis.fs} step={result.analysis.preview_step} unit="g" height={200} />
              <p className="chart-explain">Up and down = how the blade sensor moved. Bigger swings = stronger shaking.</p>
            </div>
            <div>
              <h3 className="probability-heading">WHICH TONES IT CONTAINS (FFT)</h3>
              <SpectrumChart freqs={result.analysis.spectrum.freqs} amps={result.analysis.spectrum.amps} markMains height={200} />
              <p className="chart-explain">Tall bars = strong tones. Red lines are 50 Hz electrical hum from the lab, not the blades.</p>
            </div>
          </div>

          {p.features && (
            <div className="compare">
              <h3 className="probability-heading">
                THIS VIBRATION VS A HEALTHY ONE{healthyRef ? ` (HEALTHY AT ${healthyRef.speed} M/S)` : ''}
              </h3>
              <div className="compare-table">
                <div className="compare-head"><span>Measurement</span><span>This one</span><span>Healthy</span><span>Difference</span></div>
                {KEY_FEATURES.map((f) => {
                  const v = p.features![f.key]
                  const h = healthyRef?.r.prediction.features?.[f.key]
                  const ratio = h ? v / h : null
                  const width = ratio === null ? 0 : Math.min(100, Math.abs(ratio - 1) * 100)
                  return (
                    <div key={f.key} className="compare-row">
                      <span><b>{f.name}</b><i>{f.meaning}</i></span>
                      <span className="mono">{fmt(v)}</span>
                      <span className="mono muted">{h !== undefined ? fmt(h) : 'n/a'}</span>
                      <span className="compare-diff">
                        {ratio === null ? <span className="muted">this is the healthy one</span> : <>
                          <span className="diff-track"><span className={ratio >= 1 ? 'diff-fill diff-up' : 'diff-fill diff-down'} style={{ width: `${width}%` }} /></span>
                          <span className="mono">{ratio >= 1 ? '+' : ''}{((ratio - 1) * 100).toFixed(0)}%</span>
                        </>}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          <div className="play-bottom">
            <div className="play-donut">
              <h3 className="probability-heading">HOW SURE IS THE MODEL ABOUT EACH ANSWER?</h3>
              <FaultBreakdown p={p} />
            </div>
            <div className="play-explain">
              <h3 className="probability-heading">HOW TO READ THIS</h3>
              <p><b>Step 1, fault or not:</b> a yes/no model looks at all 22 numbers. It was right on 98% of recordings at wind speeds it had never seen.</p>
              <p><b>Step 2, which fault:</b> a second model picks one of five conditions. It was right about half the time (49%; guessing gives 20%), so treat the fault type as a hint.</p>
              <p><b>Why the numbers matter:</b> a fault changes how the blades shake. A crack adds sharp knocks (spikiness goes up), imbalance adds a wobble at the rotation speed, erosion and twist change how the air pushes on the blade.</p>
            </div>
          </div>

          {p.features && (
            <div className="all-features">
              <button className="link-button" onClick={() => setShowAll((v) => !v)}>
                {showAll ? 'Hide' : 'Show'} all 22 measured numbers
              </button>
              {showAll && <FeatureTable features={p.features} />}
            </div>
          )}
        </section>
      )}

      <p className="play-footnote">These are real lab recordings (Ogaili et al., 2023). The model saw them during training,
        so this screen is a demonstration. The honest test scores are on the upload screen.</p>
    </div>
  )
}
