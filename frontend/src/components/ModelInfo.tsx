import type { ModelInfo as Info } from '../lib/api'

const METRIC_NAMES: Record<string, string> = {
  detection_accuracy: 'Fault detection accuracy',
  detection_macro_f1: 'Fault detection macro-F1',
  diagnosis_accuracy: 'Fault type accuracy',
  diagnosis_macro_f1: 'Fault type macro-F1',
  ten_class_accuracy: '10-class accuracy',
}

export function ModelInfo({ info }: { info: Info }) {
  const { evaluation, demo_holdout, ...scores } = info.metrics
  return (
    <div className="model-info">
      <dl className="model-facts">
        <dt>Estimator</dt><dd>{info.model_type} <span>({info.model_version})</span></dd>
        <dt>Input</dt><dd>{info.input.channels} channel{info.input.channels > 1 ? 's' : ''} · {info.input.fs_hz} Hz · ≥ {info.input.min_samples} samples</dd>
        <dt>Classes</dt><dd>{info.classes.length}</dd>
        <dt>Dataset</dt><dd className="model-data-source">{info.data_source}</dd>
      </dl>

      <div className="validation-block">
        <h3>HELD-OUT VALIDATION</h3>
        <ul className="validation-list">
          {Object.entries(scores).filter(([, v]) => typeof v === 'number').map(([k, v]) => (
            <li key={k}>
              <span>{METRIC_NAMES[k] ?? k}</span>
              <strong>{((v as number) * 100).toFixed(1)}%</strong>
            </li>
          ))}
        </ul>
        <p className="validation-method">{String(evaluation)}</p>
        {demo_holdout && <p className="validation-method">Demo set: {String(demo_holdout)}</p>}
      </div>

      <p className="model-version-note">scikit-learn {info.trained_with_sklearn} · trained {info.trained_at.slice(0, 10)}</p>
    </div>
  )
}
