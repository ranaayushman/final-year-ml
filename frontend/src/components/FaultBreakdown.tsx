import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { prettyLabel, type Prediction } from '../lib/api'

// one fixed colour per condition, so the donut reads the same on every run
const CLASS_COLORS: Record<string, string> = {
  healthy: '#34d399', crack: '#f87171', erosion: '#facc15', imbalance: '#a78bfa', twist: '#38bdf8',
}
const FALLBACK = ['#f06f5f', '#ff6b1a', '#c3bcb5', '#c792ea', '#b1a89d', '#e98fb4', '#b5c46a', '#d7a27a', '#bfb8b0']
const colorFor = (label: string, i: number) => CLASS_COLORS[label] ?? FALLBACK[i % FALLBACK.length]

/** Donut of every condition's chance, with the detected condition in the centre. */
export function FaultBreakdown({ p }: { p: Prediction }) {
  const rows = Object.entries(p.probabilities)
    .map(([label, value]) => ({ label, name: prettyLabel(label), value }))
    .sort((a, b) => b.value - a.value)
  const fault = p.status === 'fault'

  return (
    <div className="breakdown">
      <div className="breakdown-chart">
        <ResponsiveContainer width="100%" height={210}>
          <PieChart>
            <Pie data={rows} dataKey="value" nameKey="name" innerRadius={62} outerRadius={92}
                 paddingAngle={1.5} stroke="none" isAnimationActive={false}>
              {rows.map((r, i) => <Cell key={r.label} fill={colorFor(r.label, i)} />)}
            </Pie>
            <Tooltip formatter={(v) => `${(Number(v) * 100).toFixed(1)}%`}
                     contentStyle={{ color: '#e7e6e5', backgroundColor: '#252320', border: '1px solid #464441', borderRadius: 5, fontSize: 11 }} />
          </PieChart>
        </ResponsiveContainer>
        <div className="breakdown-centre">
          <span className="breakdown-centre-label">{fault ? 'FAULT CHANCE' : 'HEALTHY'}</span>
          <strong className={fault ? 'breakdown-centre-value breakdown-fault' : 'breakdown-centre-value'}>
            {(p.fault_probability * 100).toFixed(1)}%
          </strong>
          <span className="breakdown-centre-sub">{prettyLabel(p.label)}</span>
        </div>
      </div>

      <ul className="breakdown-legend">
        {rows.map((r, i) => (
          <li key={r.label} className={r.label === p.label ? 'breakdown-row breakdown-row-active' : 'breakdown-row'}>
            <span className="breakdown-swatch" style={{ background: colorFor(r.label, i) }} />
            <span className="breakdown-name">{r.name}</span>
            <span className="breakdown-value">{(r.value * 100).toFixed(1)}%</span>
          </li>
        ))}
      </ul>

      <p className="breakdown-note">
        {fault
          ? `Best guess: ${prettyLabel(p.label)}. The other colours are the model's second guesses, not extra faults.`
          : 'No fault detected in this recording.'}
      </p>
    </div>
  )
}

const FEATURE_INFO: Record<string, string> = {
  mean: 'Average level', std: 'Spread of the shaking', rms: 'Overall shaking strength',
  peak: 'Biggest single jerk', peak_to_peak: 'Max minus min', crest_factor: 'Peak ÷ RMS',
  kurtosis: 'Spikiness (≈3 = no knocks)', skewness: 'Lean to one side', shape_factor: 'RMS ÷ mean |x|',
  impulse_factor: 'Peak ÷ mean |x|', clearance_factor: 'Impulse sensitivity',
  dominant_freq: 'Tallest FFT bar (Hz)', dominant_amp: 'Height of that bar', spectral_centroid: 'Centre of the spectrum (Hz)',
  spectral_spread: 'Width of the spectrum (Hz)', spectral_entropy: 'How spread the energy is',
}

function fmt(v: number) {
  if (v === 0) return '0'
  const a = Math.abs(v)
  return a >= 100 ? v.toFixed(0) : a >= 1 ? v.toFixed(3) : v.toPrecision(3)
}

/** The numbers the model actually reads: time-domain and frequency-domain features. */
export function FeatureTable({ features }: { features: Record<string, number> }) {
  const entries = Object.entries(features)
  const time = entries.filter(([k]) => !k.startsWith('band_') && !k.startsWith('dominant') && !k.startsWith('spectral'))
  const freq = entries.filter(([k]) => !time.some(([t]) => t === k))
  const block = (title: string, list: [string, number][]) => (
    <div className="feature-block">
      <h3 className="probability-heading">{title}</h3>
      <ul className="feature-list">
        {list.map(([k, v]) => (
          <li key={k} className="feature-row">
            <span className="feature-name">{k.startsWith('band_') ? `band ${k.slice(5).replace('_', '–')} Hz` : k.replace(/_/g, ' ')}</span>
            <span className="feature-info">{FEATURE_INFO[k] ?? 'Energy in this band'}</span>
            <span className="feature-value">{fmt(v)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
  return (
    <div className="feature-grid">
      {block(`TIME DOMAIN · ${time.length}`, time)}
      {block(`FREQUENCY DOMAIN · ${freq.length}`, freq)}
    </div>
  )
}
