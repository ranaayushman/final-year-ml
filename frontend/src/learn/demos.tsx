import { useMemo, useState, type ReactNode } from 'react'
import {
  CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import type { DemoKey } from './content'

const AXIS = { fontSize: 11, fill: '#91a19a' }
const GRID = '#2a3c3c'
const TIP = { contentStyle: { background: '#152426', border: '1px solid #2a3c3c', fontSize: 12 }, labelStyle: { color: '#dce8e2' } }

// Small deterministic random generator, so a demo looks the same every time.
function rng(seed: number) {
  let a = seed >>> 0
  const uniform = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const normal = () => Math.sqrt(-2 * Math.log(uniform() + 1e-12)) * Math.cos(2 * Math.PI * uniform())
  return { uniform, normal }
}

function Slider({ label, value, min, max, step, onChange, suffix = '', display }: {
  label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; suffix?: string; display?: string
}) {
  return (
    <label className="demo-slider">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value}
             onChange={(e) => onChange(Number(e.target.value))} />
      <b>{display ?? `${value}${suffix}`}</b>
    </label>
  )
}

function Readout({ items }: { items: [string, string, ('good' | 'bad' | 'plain')?][] }) {
  return (
    <div className="demo-readout">
      {items.map(([k, v, tone = 'plain']) => (
        <span key={k} className={`demo-pill ${tone === 'bad' ? 'demo-pill-bad' : tone === 'good' ? 'demo-pill-good' : ''}`}>
          {k}: <b>{v}</b>
        </span>
      ))}
    </div>
  )
}

function Frame({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <div className="demo">
      <div>
        <div className="demo-title">TRY IT · {title.toUpperCase()}</div>
        <div className="demo-hint">{hint}</div>
      </div>
      {children}
    </div>
  )
}

/* ---------- 1. Aliasing: a fast vibration sampled at 1 kHz ---------- */
function AliasingDemo() {
  const [f, setF] = useState(700)
  const fs = 1000
  const T = 0.02
  const apparent = Math.abs(f - Math.round(f / fs) * fs)
  const dense = useMemo(() => Array.from({ length: 801 }, (_, i) => {
    const t = (i / 800) * T
    return { t: +(t * 1000).toFixed(3), v: Math.sin(2 * Math.PI * f * t) }
  }), [f])
  const samples = useMemo(() => Array.from({ length: Math.round(T * fs) + 1 }, (_, n) => {
    const t = n / fs
    return { t: +(t * 1000).toFixed(3), s: Math.sin(2 * Math.PI * f * t) }
  }), [f])
  const aliased = f > fs / 2
  return (
    <Frame title="Nyquist & aliasing" hint="Grey = real vibration. Blue dots = what a 1 kHz sensor records. Push the frequency past 500 Hz.">
      <Slider label="Vibration frequency" value={f} min={10} max={990} step={10} onChange={setF} suffix=" Hz" />
      <ResponsiveContainer width="100%" height={200}>
        <LineChart margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
          <XAxis dataKey="t" type="number" domain={[0, 20]} tick={AXIS} tickFormatter={(v: number) => `${v} ms`} allowDuplicatedCategory={false} />
          <YAxis domain={[-1.2, 1.2]} tick={AXIS} />
          <Line data={dense} dataKey="v" dot={false} stroke="#5d7470" strokeWidth={1} isAnimationActive={false} />
          <Line data={samples} dataKey="s" stroke="#59c19e" strokeWidth={2} dot={{ r: 3, fill: '#59c19e' }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
      <Readout items={[
        ['Nyquist limit', `${fs / 2} Hz`],
        ['Real frequency', `${f} Hz`],
        ['What the samples show', `${apparent} Hz`, aliased ? 'bad' : 'good'],
      ]} />
      <p className="demo-note">
        {aliased
          ? `Aliasing: ${f} Hz is above ${fs / 2} Hz, so the samples trace a fake ${apparent} Hz wave. Only a low-pass filter before the ADC can prevent this.`
          : 'Below the Nyquist limit, the samples follow the real wave correctly.'}
      </p>
    </Frame>
  )
}

/* ---------- 2. Frequency resolution: window length vs detail ---------- */
const N_OPTIONS = [100, 250, 500, 1000, 3000]

function ResolutionDemo() {
  const [idx, setIdx] = useState(0)
  const N = N_OPTIONS[idx]
  const fs = 1000
  const df = fs / N
  const data = useMemo(() => {
    const r = rng(7)
    const x = Array.from({ length: N }, (_, n) => {
      const t = n / fs
      return Math.sin(2 * Math.PI * 4 * t) + 0.6 * Math.sin(2 * Math.PI * 12 * t)
        + 0.8 * Math.sin(2 * Math.PI * 50 * t) + 0.15 * r.normal()
    })
    const mean = x.reduce((a, b) => a + b, 0) / N
    const w = x.map((_, n) => 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / (N - 1)))
    const wsum = w.reduce((a, b) => a + b, 0)
    const out = []
    for (let k = 0; k * df <= 70; k++) {
      let re = 0, im = 0
      for (let n = 0; n < N; n++) {
        const v = (x[n] - mean) * w[n]
        re += v * Math.cos((2 * Math.PI * k * n) / N)
        im -= v * Math.sin((2 * Math.PI * k * n) / N)
      }
      out.push({ f: +(k * df).toFixed(2), a: (2 * Math.hypot(re, im)) / wsum })
    }
    return out
  }, [N, df])
  return (
    <Frame title="frequency resolution" hint="The signal contains 4 Hz (1P), 12 Hz (3P) and 50 Hz (hum). Lengthen the window and watch the low peaks separate.">
      <Slider label="Window length N" value={idx} min={0} max={N_OPTIONS.length - 1} step={1}
              onChange={setIdx} display={`${N}`} />
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
          <XAxis dataKey="f" type="number" domain={[0, 70]} tick={AXIS} tickFormatter={(v: number) => `${v} Hz`} />
          <YAxis tick={AXIS} />
          <Tooltip {...TIP} formatter={(v) => Number(v).toFixed(3)} labelFormatter={(f) => `${f} Hz`} />
          {[4, 12, 50].map((f) => <ReferenceLine key={f} x={f} stroke="#e0786c" strokeDasharray="3 3" />)}
          <Line dataKey="a" stroke="#59c19e" strokeWidth={1.5} dot={{ r: 2 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
      <Readout items={[
        ['Window', `${N} samples = ${(N / fs).toFixed(2)} s`],
        ['Δf = fs / N', `${df.toFixed(2)} Hz`, df <= 2 ? 'good' : df >= 10 ? 'bad' : 'plain'],
        ['4 Hz resolvable?', df <= 2 ? 'yes' : 'no', df <= 2 ? 'good' : 'bad'],
      ]} />
      <p className="demo-note">
        Our turbine windows use N = 100: Δf = 10 Hz, so 4 Hz and 12 Hz blur into the lowest bins. The rotor demo signals are 3 s long, with Δf = 0.33 Hz.
      </p>
    </Frame>
  )
}

/* ---------- 3. Features: RMS, peak, crest factor, kurtosis ---------- */
function FeaturesDemo() {
  const [spikes, setSpikes] = useState(0)
  const [size, setSize] = useState(6)
  const x = useMemo(() => {
    const r = rng(11)
    const base = Array.from({ length: 500 }, () => r.normal())
    const r2 = rng(99)
    for (let i = 0; i < spikes; i++) base[Math.floor(r2.uniform() * 500)] += size * (r2.uniform() > 0.5 ? 1 : -1)
    return base
  }, [spikes, size])
  const n = x.length
  const mean = x.reduce((a, b) => a + b, 0) / n
  const c = x.map((v) => v - mean)
  const m2 = c.reduce((a, v) => a + v * v, 0) / n
  const rms = Math.sqrt(x.reduce((a, v) => a + v * v, 0) / n)
  const peak = Math.max(...x.map(Math.abs))
  const kurt = c.reduce((a, v) => a + v ** 4, 0) / n / (m2 * m2)
  const data = x.map((v, i) => ({ i, v }))
  return (
    <Frame title="time-domain features" hint="Random vibration (like a healthy signal). Add sudden knocks (like a crack) and compare the features.">
      <Slider label="Number of knocks" value={spikes} min={0} max={20} step={1} onChange={setSpikes} />
      <Slider label="Knock size (× noise)" value={size} min={2} max={12} step={1} onChange={setSize} />
      <ResponsiveContainer width="100%" height={170}>
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
          <XAxis dataKey="i" tick={AXIS} />
          <YAxis tick={AXIS} domain={[-14, 14]} />
          <ReferenceLine y={rms} stroke="#e4aa59" strokeDasharray="4 4" />
          <ReferenceLine y={-rms} stroke="#e4aa59" strokeDasharray="4 4" />
          <Line dataKey="v" dot={false} stroke="#9caddc" strokeWidth={1} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
      <Readout items={[
        ['RMS', rms.toFixed(2)],
        ['Peak', peak.toFixed(2)],
        ['Crest = peak/RMS', (peak / rms).toFixed(2), peak / rms > 4 ? 'bad' : 'plain'],
        ['Kurtosis', kurt.toFixed(2), kurt > 4 ? 'bad' : 'good'],
      ]} />
      <p className="demo-note">
        With no knocks, kurtosis is about 3 (random noise). A few knocks raise kurtosis and crest factor sharply while RMS barely changes. Kurtosis uses the 4th power, so rare large values dominate it.
      </p>
    </Frame>
  )
}

/* ---------- 4. Sigmoid: how Stage 1 turns a score into P(fault) ---------- */
function SigmoidDemo() {
  const [s, setS] = useState(1.5)
  const p = 1 / (1 + Math.exp(-s))
  const curve = useMemo(() => Array.from({ length: 121 }, (_, i) => {
    const x = -6 + i * 0.1
    return { s: +x.toFixed(1), p: 1 / (1 + Math.exp(-x)) }
  }), [])
  return (
    <Frame title="Stage 1 decision" hint="The score s = w·z + b comes from the window's 22 standardised features. Move it and watch the fault probability.">
      <Slider label="Score s" value={s} min={-6} max={6} step={0.1} onChange={(v) => setS(+v.toFixed(1))} />
      <ResponsiveContainer width="100%" height={180}>
        <LineChart data={curve} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
          <XAxis dataKey="s" type="number" domain={[-6, 6]} tick={AXIS} />
          <YAxis domain={[0, 1]} tick={AXIS} />
          <ReferenceLine y={0.5} stroke="#5d7470" strokeDasharray="4 4" />
          <Line dataKey="p" dot={false} stroke="#59c19e" strokeWidth={2} isAnimationActive={false} />
          <ReferenceDot x={s} y={p} r={6} fill={p >= 0.5 ? '#e0786c' : '#73b78a'} stroke="#0c1719" />
        </LineChart>
      </ResponsiveContainer>
      <Readout items={[
        ['p = 1 / (1 + e^(−s))', p.toFixed(3)],
        ['Verdict', p >= 0.5 ? 'FAULT' : 'HEALTHY', p >= 0.5 ? 'bad' : 'good'],
      ]} />
      <p className="demo-note">
        s = 0 gives exactly 0.5, the threshold. Higher RMS, standard deviation and peak raise s, which is why noisier windows push toward FAULT.
      </p>
    </Frame>
  )
}

export function Demo({ k }: { k: DemoKey }) {
  if (k === 'aliasing') return <AliasingDemo />
  if (k === 'resolution') return <ResolutionDemo />
  if (k === 'features') return <FeaturesDemo />
  return <SigmoidDemo />
}
