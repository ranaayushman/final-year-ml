import { prettyLabel, type Prediction } from '../lib/api'
import { ProbabilityBars } from './Charts'

export function StatusBadge({ status }: { status: 'healthy' | 'fault' }) {
  const fault = status === 'fault'
  return (
    <span className={`status-badge ${fault ? 'status-badge-fault' : 'status-badge-healthy'}`}>
      <span className="status-badge-dot" />
      {fault ? 'FAULT DETECTED' : 'HEALTHY'}
    </span>
  )
}

export function ResultCard({ p, latencyMs, trueLabel }: {
  p: Prediction; latencyMs?: number; trueLabel?: string
}) {
  const fault = p.status === 'fault'
  const correct = trueLabel ? trueLabel === p.label : undefined
  return (
    <div className="result-content">
      <div className="result-status-row">
        <StatusBadge status={p.status} />
        {latencyMs !== undefined && (
          <span className="result-runtime">{p.windows_analysed} windows · {latencyMs.toFixed(0)} ms</span>
        )}
      </div>

      <div className="result-primary">
        <Stat label="Fault probability" value={`${(p.fault_probability * 100).toFixed(1)}%`}
              tone={fault ? 'bad' : 'good'} />
        <div className="result-diagnosis">
          <span className="result-stat-label">{p.model === 'turbine' ? 'MOST LIKELY CONDITION' : 'DIAGNOSIS'}</span>
          <strong>{prettyLabel(p.label)}</strong>
          {p.cracked_blade != null && <span className="diagnosis-detail">Blade {p.cracked_blade}{p.crack_location ? ` · ${p.crack_location}` : ''}</span>}
        </div>
      </div>

      {trueLabel && (
        <div className={`truth-note ${correct ? 'truth-note-correct' : 'truth-note-mismatch'}`}>
          <span className="truth-note-label">REFERENCE LABEL</span>
          <span>{prettyLabel(trueLabel)}</span>
          <strong>{correct ? 'MATCH' : 'MISMATCH'}</strong>
        </div>
      )}

      {p.diagnosis_reliability === 'low' && (
        <div className="reliability-note">
          <span className="reliability-mark">!</span>
          <p>Fault detection is reliable on unseen wind speeds. Fault type is indicative only: validation accuracy is about 49% (chance: 20%).</p>
        </div>
      )}

      <div>
        <h3 className="probability-heading">CLASS PROBABILITIES</h3>
        <ProbabilityBars probabilities={p.probabilities} highlight={p.label} />
      </div>
    </div>
  )
}

function Stat({ label, value, tone }: { label: string; value: string; tone: 'good' | 'bad' }) {
  return (
    <div className="result-stat">
      <span className="result-stat-label">{label}</span>
      <strong className={tone === 'bad' ? 'result-stat-value result-stat-value-fault' : 'result-stat-value'}>
        {value}
      </strong>
      <span className="result-stat-foot">STAGE 1 · BINARY CLASSIFIER</span>
    </div>
  )
}
