import type { ModelInfo as Info } from '../lib/api'

/** One small square per test recording: green = model was right, red = model was wrong. */
function DotGrid({ total, wrong, tone }: { total: number; wrong: number; tone: 'fault' | 'healthy' }) {
  return (
    <div className="dot-grid" aria-label={`${total - wrong} of ${total} correct`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={i < total - wrong ? `dot dot-${tone}` : 'dot dot-wrong'} />
      ))}
    </div>
  )
}

function Score({ big, text, sub }: { big: string; text: string; sub?: string }) {
  return (
    <div className="test-score">
      <strong>{big}</strong>
      <div>
        <p>{text}</p>
        {sub && <span>{sub}</span>}
      </div>
    </div>
  )
}

const pct = (v: unknown) => Math.round(Number(v) * 100)

/** Test results in plain words, for someone who has never seen an ML report. */
export function ModelInfo({ info }: { info: Info }) {
  const m = info.metrics

  if (info.model === 'turbine') {
    // turbine-v1 test counts (leave-one-wind-speed-out): 139/140 faults caught, 33/35 healthy correct = 98.3%
    return (
      <div className="tested">
        <div className="test-how">
          <span className="test-step">HOW WE TESTED</span>
          <p>We had recordings at <b>7 wind speeds</b>. The model learned from 6 of them and was tested on the 7th,
            which it had <b>never seen</b>. We did this 7 times, so every wind speed got a turn as the exam.</p>
        </div>

        <div className="test-block">
          <span className="test-step">QUESTION 1 · IS SOMETHING WRONG?</span>
          <Score big={`${pct(m.detection_accuracy)}%`} text="right" sub="172 of 175 test recordings" />
          <div className="test-row">
            <span className="test-row-label">Faulty blades</span>
            <DotGrid total={140} wrong={1} tone="fault" />
            <span className="test-row-count">139 / 140 caught</span>
          </div>
          <div className="test-row">
            <span className="test-row-label">Healthy blades</span>
            <DotGrid total={35} wrong={2} tone="healthy" />
            <span className="test-row-count">33 / 35 correct</span>
          </div>
          <div className="dot-key"><span className="dot dot-fault" /> right <span className="dot dot-wrong" /> wrong</div>
        </div>

        <div className="test-block">
          <span className="test-step">QUESTION 2 · WHICH FAULT IS IT?</span>
          <Score big={`${pct(m.diagnosis_accuracy)}%`} text="right" sub="Random guessing would get 20%" />
          <div className="compare-bars">
            <div><span>Our model</span><i style={{ width: `${pct(m.diagnosis_accuracy)}%` }} className="bar-ours" /><b>{pct(m.diagnosis_accuracy)}%</b></div>
            <div><span>Guessing</span><i style={{ width: '20%' }} className="bar-guess" /><b>20%</b></div>
          </div>
          <p className="test-note">So trust the <b>fault / no fault</b> answer. Treat the fault <b>type</b> as a hint.</p>
        </div>
      </div>
    )
  }

  // bladed-rotor model
  return (
    <div className="tested">
      <div className="test-how">
        <span className="test-step">HOW WE TESTED</span>
        <p>Recordings were split into <b>5 time blocks</b>. The model learned from 4 and was tested on the 5th,
          which it had <b>never seen</b>. Repeated 5 times.</p>
      </div>
      <div className="test-block">
        <span className="test-step">WHICH BLADE IS CRACKED, AND WHERE?</span>
        <Score big={`${pct(m.ten_class_accuracy)}%`} text="right" sub="10 possible answers, so guessing would get 10%" />
        <div className="compare-bars">
          <div><span>Our model</span><i style={{ width: `${pct(m.ten_class_accuracy)}%` }} className="bar-ours" /><b>{pct(m.ten_class_accuracy)}%</b></div>
          <div><span>Guessing</span><i style={{ width: '10%' }} className="bar-guess" /><b>10%</b></div>
        </div>
      </div>
    </div>
  )
}
