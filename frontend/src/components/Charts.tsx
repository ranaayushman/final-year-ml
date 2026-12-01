import {
  CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { prettyLabel } from '../lib/api'

export const CHANNEL_COLORS = ['#ff6b1a', '#facc15', '#c4b5fd']
const AXIS = { fontSize: 11, fill: '#a5a3a1' }
const GRID_STROKE = '#8f8c8938'
const TOOLTIP_CONTENT_STYLE = {
  color: '#e7e6e5',
  backgroundColor: '#252320',
  border: '1px solid #464441',
  borderRadius: 5,
  fontSize: 11,
}
const TOOLTIP_LABEL_STYLE = { color: '#b3b2b0', marginBottom: 3 }

function channelName(i: number, n: number) {
  return n === 1 ? 'Vibration' : `Blade ${i + 1}`
}

/** Time-domain plot. `channels` = samples per channel, `step` = keep-every-n used upstream. */
export function WaveformChart({ channels, fs, step = 1, t0 = 0, height = 220, unit = 'g' }: {
  channels: number[][]; fs: number; step?: number; t0?: number; height?: number; unit?: string
}) {
  const n = channels[0]?.length ?? 0
  const data = Array.from({ length: n }, (_, k) => {
    const row: Record<string, number> = { t: +(t0 + (k * step) / fs).toFixed(4) }
    channels.forEach((c, i) => { row[`c${i}`] = c[k] })
    return row
  })
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
        <XAxis dataKey="t" type="number" domain={['dataMin', 'dataMax']} tick={AXIS}
               tickFormatter={(v: number) => `${v.toFixed(2)}s`} />
        <YAxis tick={AXIS} width={64} tickFormatter={(v: number) => v.toPrecision(2)}
               label={{ value: unit, angle: -90, position: 'insideLeft', style: AXIS }} />
        <Tooltip contentStyle={TOOLTIP_CONTENT_STYLE} labelStyle={TOOLTIP_LABEL_STYLE}
                 formatter={(v) => Number(v).toPrecision(4)} labelFormatter={(t) => `t = ${t} s`} />
        {channels.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {channels.map((_, i) => (
          <Line key={i} dataKey={`c${i}`} name={channelName(i, channels.length)} dot={false}
                stroke={CHANNEL_COLORS[i]} strokeWidth={1.2} isAnimationActive={false} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  )
}

/** Amplitude spectrum. Mains harmonics (50 Hz multiples) are marked for the turbine model. */
export function SpectrumChart({ freqs, amps, markMains, height = 220 }: {
  freqs: number[]; amps: number[][]; markMains: boolean; height?: number
}) {
  const data = freqs.map((f, k) => {
    const row: Record<string, number> = { f }
    amps.forEach((a, i) => { row[`c${i}`] = a[k] })
    return row
  })
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: markMains ? 22 : 8, right: 12, bottom: 4, left: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
        <XAxis dataKey="f" type="number" domain={[0, 'dataMax']} tick={AXIS}
               tickFormatter={(v: number) => `${v} Hz`} />
        <YAxis tick={AXIS} width={64} tickFormatter={(v: number) => v.toPrecision(2)} />
        <Tooltip contentStyle={TOOLTIP_CONTENT_STYLE} labelStyle={TOOLTIP_LABEL_STYLE}
                 formatter={(v) => Number(v).toPrecision(3)} labelFormatter={(f) => `${f} Hz`} />
        {amps.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {markMains && [50, 100, 150].map((f) => (
          <ReferenceLine key={f} x={f} stroke="#f43f5e" strokeDasharray="4 4"
                         label={{ value: `${f} Hz`, position: 'top', fontSize: 10, fill: '#f43f5e' }} />
        ))}
        {amps.map((_, i) => (
          <Line key={i} dataKey={`c${i}`} name={channelName(i, amps.length)} dot={false}
                stroke={CHANNEL_COLORS[i]} strokeWidth={1.2} isAnimationActive={false} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  )
}

/** Class probabilities as horizontal bars, highest first. */
export function ProbabilityBars({ probabilities, highlight }: {
  probabilities: Record<string, number>; highlight: string
}) {
  const rows = Object.entries(probabilities).sort((a, b) => b[1] - a[1])
  return (
    <ul className="probability-list">
      {rows.map(([label, p]) => {
        const top = label === highlight
        const isHealthy = label === 'healthy'
        return (
          <li key={label} className="probability-row">
            <span className={top ? 'probability-label probability-label-active' : 'probability-label'}>
              {prettyLabel(label)}
            </span>
            <span className="probability-track">
              <span
                className={`probability-fill ${isHealthy ? 'probability-fill-healthy' : top ? 'probability-fill-active' : ''}`}
                style={{ width: `${Math.max(1, p * 100)}%` }}
              />
            </span>
            <span className="probability-value">
              {(p * 100).toFixed(1)}%
            </span>
          </li>
        )
      })}
    </ul>
  )
}
