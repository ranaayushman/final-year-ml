import { prettyLabel, type Prediction } from '../lib/api'
import { IconAlert, IconCheck } from './Icons'

export function StatusBadge({ status }: { status: 'healthy' | 'fault' }) {
  const fault = status === 'fault'
  return (
    <span className={`status-badge ${fault ? 'status-badge-fault' : 'status-badge-healthy'}`}>
      <span className="status-badge-dot" />
      {fault ? 'FAULT DETECTED' : 'HEALTHY'}
    </span>
  )
}

/** The answer in one glance: big verdict, one plain sentence. */
export function ResultCard({ p, trueLabel }: { p: Prediction; latencyMs?: number; trueLabel?: string }) {
  const fault = p.status === 'fault'
  const chance = (p.fault_probability * 100).toFixed(0)
  const correct = trueLabel ? trueLabel === p.label : undefined
  return (
    <div className={`verdict ${fault ? 'verdict-fault' : 'verdict-healthy'}`}>
      <div className="verdict-icon">{fault ? <IconAlert size={20} /> : <IconCheck size={20} />}</div>
      <div className="verdict-text">
        <strong>{fault ? 'Fault found' : 'Blade looks healthy'}</strong>
        <p>
          {fault
            ? <>The model is <b>{chance}%</b> sure something is wrong. Most likely: <b>{prettyLabel(p.label)}</b>
              {p.cracked_blade != null && <> on blade {p.cracked_blade}{p.crack_location ? ` (${p.crack_location})` : ''}</>}.</>
            : <>Only a <b>{chance}%</b> chance of a fault. No action needed.</>}
        </p>
        {trueLabel && (
          <span className={correct ? 'verdict-check verdict-check-ok' : 'verdict-check verdict-check-bad'}>
            Real answer: {prettyLabel(trueLabel)} · {correct ? 'model was right' : 'model was wrong'}
          </span>
        )}
      </div>
    </div>
  )
}
