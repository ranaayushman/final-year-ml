import { useCallback, useEffect, useRef, useState } from 'react'
import { api, prettyLabel, type SampleSummary, type StreamWindow } from '../lib/api'
import { ProbabilityBars, WaveformChart } from './Charts'
import { StatusBadge } from './ResultCard'
import { IconActivity } from './Icons'

const MAX_TIMELINE = 40

/** Replays a measured signal through the API window by window (Server-Sent Events). */
export function LiveMonitor({ sample, startToken = 0 }: { sample: SampleSummary; startToken?: number }) {
  const [running, setRunning] = useState(false)
  const [interval, setIntervalS] = useState(0.5)
  const [windows, setWindows] = useState<StreamWindow[]>([])
  const [error, setError] = useState<string | null>(null)
  const source = useRef<EventSource | null>(null)

  const keep = sample.model === 'turbine' ? 20 : 6   // ~2-3 s of signal on screen

  const stop = useCallback(() => {
    source.current?.close()
    source.current = null
    setRunning(false)
  }, [])

  const start = useCallback(() => {
    stop()
    setWindows([])
    setError(null)
    const es = new EventSource(api.streamUrl(sample.id, interval, 3))
    es.addEventListener('window', (e) => {
      const w = JSON.parse((e as MessageEvent).data) as StreamWindow
      setWindows((prev) => [...prev.slice(-(MAX_TIMELINE - 1)), w])
    })
    es.addEventListener('done', () => stop())
    es.onerror = () => { setError('Stream interrupted (is the API running?)'); stop() }
    source.current = es
    setRunning(true)
  }, [interval, sample.id, stop])

  const startRef = useRef(start)
  useEffect(() => { startRef.current = start }, [start])

  useEffect(() => {
    if (startToken <= 0) return
    startRef.current()
    return stop
  }, [startToken, stop])

  useEffect(() => stop, [sample.id, stop])

  const recent = windows.slice(-keep)
  const latest = windows.at(-1)
  const channels = recent.length
    ? recent[0].chunk.map((_, ch) => recent.flatMap((w) => w.chunk[ch]))
    : []
  const faults = windows.filter((w) => w.prediction.status === 'fault').length

  return (
    <div className="live-monitor">
      <div className="live-controls">
        <button onClick={running ? stop : start}
                className={`live-action ${running ? 'live-action-stop' : ''}`}>
          <span className={running ? 'live-action-square' : 'live-action-play'} aria-hidden="true" />
          {running ? 'Stop simulation' : 'Start simulation'}
        </button>
        <label className="live-interval-label">
          Update interval
          <select value={interval} disabled={running} onChange={(e) => setIntervalS(Number(e.target.value))}
                  className="live-interval-select">
            {[0.25, 0.5, 1].map((s) => <option key={s} value={s}>{s} s</option>)}
          </select>
        </label>
        {running && <span className="live-stream-state"><span />SIMULATING</span>}
      </div>
      {error && <p className="live-error">{error}</p>}

      {latest ? (
        <>
          <div className="live-latest">
            <StatusBadge status={latest.prediction.status} />
            <span className="live-latest-label">{prettyLabel(latest.prediction.label)}</span>
            <span className="live-latest-meta">
              LATEST RESULT · WINDOW {String(latest.index + 1).padStart(2, '0')} · {latest.t_start.toFixed(1)} S · {faults}/{windows.length} FAULT WINDOWS
            </span>
          </div>

          <div className="live-chart">
            <WaveformChart channels={channels} fs={1000} t0={recent[0].t_start} height={220}
                         unit={sample.model === 'turbine' ? 'g' : 'V'} />
          </div>

          <div>
            <h3 className="live-timeline-title">
              WINDOW HISTORY <span>NEWEST RIGHT</span>
            </h3>
            <div className="live-timeline">
              {windows.map((w) => (
                <span key={w.index} title={`#${w.index + 1}: ${prettyLabel(w.prediction.label)} (${(w.prediction.fault_probability * 100).toFixed(0)}% fault)`}
                      className={`live-window ${w.prediction.status === 'fault' ? 'live-window-fault' : 'live-window-healthy'}`}
                      style={{ opacity: 0.35 + 0.65 * Math.max(w.prediction.fault_probability, 1 - w.prediction.fault_probability) }} />
              ))}
            </div>
          </div>

          <div className="live-probabilities">
            <h3 className="probability-heading">LATEST WINDOW · CLASS PROBABILITIES</h3>
            <ProbabilityBars probabilities={latest.prediction.probabilities} highlight={latest.prediction.label} />
          </div>
        </>
      ) : (
        <div className="live-empty">
          <span className="live-empty-icon"><IconActivity size={22} /></span>
          <div>
            <strong>Simulation ready</strong>
            <p>Run <b>{sample.title}</b> through the trained model one vibration window at a time.</p>
          </div>
        </div>
      )}
    </div>
  )
}
