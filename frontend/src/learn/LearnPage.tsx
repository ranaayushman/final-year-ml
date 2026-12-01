import { useEffect, useMemo, useState } from 'react'
import { ALL_TOPICS, BRANCHES, type Branch, type Topic } from './content'
import { Demo } from './demos'
import './learn.css'
import { IconArrowLeft, IconArrowRight, IconStar } from '../components/Icons'

const Stars = ({ n, of = 0 }: { n: number; of?: number }) => (
  <span className="star-row">
    {Array.from({ length: Math.max(n, of) }, (_, i) => <IconStar key={i} size={11} filled={i < n} />)}
  </span>
)

const STORE_KEY = 'wt-learned-v1'

function loadLearned(): Set<string> {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    return new Set(raw ? (JSON.parse(raw) as string[]) : [])
  } catch {
    return new Set()
  }
}

function saveLearned(s: Set<string>) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify([...s])) } catch { /* storage unavailable: keep in memory */ }
}

// ---- mind map geometry (SVG units) ----
const VB_W = 820, VB_H = 640
const ROOT = { x: 16, y: 292, w: 150, h: 56 }
const BR = { x: 214, w: 196, h: 46, gap: 86, top: 36 }
const TP = { x: 468, w: 336, h: 34, gap: 41 }

const branchY = (i: number) => BR.top + i * BR.gap
const curve = (x1: number, y1: number, x2: number, y2: number) =>
  `M${x1} ${y1} C${(x1 + x2) / 2} ${y1}, ${(x1 + x2) / 2} ${y2}, ${x2} ${y2}`

function MindMap({ branch, topic, learned, onBranch, onTopic }: {
  branch: Branch; topic: Topic; learned: Set<string>
  onBranch: (b: Branch) => void; onTopic: (t: Topic) => void
}) {
  const bi = BRANCHES.findIndex((b) => b.id === branch.id)
  const bcy = branchY(bi) + BR.h / 2
  const n = branch.topics.length
  const ty0 = Math.min(Math.max(bcy - ((n - 1) * TP.gap) / 2 - TP.h / 2, 8), VB_H - 8 - (n - 1) * TP.gap - TP.h)

  return (
    <svg viewBox={`0 0 ${VB_W} ${VB_H}`} className="mm" role="img" aria-label="Interactive mind map of the project's topics">
      {BRANCHES.map((b, i) => (
        <path key={b.id} d={curve(ROOT.x + ROOT.w, ROOT.y + ROOT.h / 2, BR.x, branchY(i) + BR.h / 2)}
              className={b.id === branch.id ? 'mm-link mm-link-on' : 'mm-link'} />
      ))}
      {branch.topics.map((t, j) => (
        <path key={t.id} d={curve(BR.x + BR.w, bcy, TP.x, ty0 + j * TP.gap + TP.h / 2)}
              className={topic.id === t.id ? 'mm-link mm-link-on' : 'mm-link'} />
      ))}

      <g className="mm-root">
        <rect x={ROOT.x} y={ROOT.y} width={ROOT.w} height={ROOT.h} rx={10} />
        <text x={ROOT.x + ROOT.w / 2} y={ROOT.y + 24} textAnchor="middle">Wind turbine</text>
        <text x={ROOT.x + ROOT.w / 2} y={ROOT.y + 43} textAnchor="middle">fault detection</text>
      </g>

      {BRANCHES.map((b, i) => {
        const done = b.topics.filter((t) => learned.has(t.id)).length
        const y = branchY(i)
        return (
          <g key={b.id} onClick={() => onBranch(b)} className="mm-node" role="button" aria-label={b.title}>
            <rect x={BR.x} y={y} width={BR.w} height={BR.h} rx={8}
                  className={b.id === branch.id ? 'mm-box mm-box-on' : 'mm-box'} />
            <text x={BR.x + 12} y={y + 20} className="mm-title">{b.title}</text>
            <text x={BR.x + 12} y={y + 37} className="mm-sub">{b.subtitle}</text>
            <text x={BR.x + BR.w - 10} y={y + 20} textAnchor="end"
                  className={done === b.topics.length ? 'mm-count mm-count-full' : 'mm-count'}>
              {done}/{b.topics.length}
            </text>
            <rect x={BR.x + 12} y={y + BR.h - 5} width={(BR.w - 24) * (done / b.topics.length)} height={2.5} rx={1} className="mm-meter" />
          </g>
        )
      })}

      {branch.topics.map((t, j) => {
        const y = ty0 + j * TP.gap
        const sel = topic.id === t.id
        const ok = learned.has(t.id)
        return (
          <g key={t.id} onClick={() => onTopic(t)} className="mm-node" role="button" aria-label={t.title}>
            <rect x={TP.x} y={y} width={TP.w} height={TP.h} rx={7}
                  className={sel ? 'mm-box mm-box-sel' : ok ? 'mm-box mm-box-done' : 'mm-box'} />
            <text x={TP.x + 12} y={y + 23} className={sel ? 'mm-topic mm-topic-sel' : 'mm-topic'}>
              {t.title}
            </text>
            <g className={sel ? 'mm-stars mm-stars-sel' : 'mm-stars'}>
              {Array.from({ length: t.priority }, (_, i) => (
                <polygon key={i} transform={`translate(${TP.x + TP.w - 20 - i * 13} ${y + 12}) scale(0.5)`}
                         points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              ))}
            </g>
          </g>
        )
      })}
    </svg>
  )
}

function TopicPanel({ topic, branch, learned, toggle, go }: {
  topic: Topic; branch: Branch; learned: boolean; toggle: () => void; go: (step: number) => void
}) {
  const [reveal, setReveal] = useState(false)
  useEffect(() => setReveal(false), [topic.id])

  return (
    <article className="topic">
      <div className="topic-meta">
        <span className="topic-chip">{branch.title}</span>
        <span className="topic-stars"><Stars n={topic.priority} of={3} /></span>
        <span className="topic-meta-note">
          {topic.priority === 3 ? 'almost certainly asked' : topic.priority === 2 ? 'likely asked' : 'good to know'}
        </span>
      </div>
      <h2>{topic.title}</h2>

      <div className="topic-explain">
        {topic.explain.map((p, i) => <p key={i}>{p}</p>)}
      </div>

      {topic.formula && (
        <div className="topic-formula">
          {topic.formula.map((f) => <div key={f}>{f}</div>)}
        </div>
      )}

      <div className="topic-box topic-project">
        <div className="topic-box-label">IN OUR PROJECT</div>
        {topic.inProject}
      </div>

      {topic.demo && <Demo k={topic.demo} />}

      <div className="topic-box topic-viva">
        <div className="topic-box-label">VIVA QUESTION</div>
        <p className="topic-viva-q">{topic.viva.q}</p>
        {reveal
          ? <p className="topic-viva-a">{topic.viva.a}</p>
          : <button onClick={() => setReveal(true)} className="topic-reveal">
              Answer it out loud first, then show the model answer <IconArrowRight size={13} />
            </button>}
      </div>

      <div className="topic-foot">
        <label className="topic-check">
          <input type="checkbox" checked={learned} onChange={toggle} />
          I can explain this without notes
        </label>
        <div className="topic-nav">
          <button onClick={() => go(-1)} className="learn-btn learn-btn-ghost"><IconArrowLeft size={13} /> Prev</button>
          <button onClick={() => go(1)} className="learn-btn">Next <IconArrowRight size={13} /></button>
        </div>
      </div>
    </article>
  )
}

export function LearnPage() {
  const [learned, setLearned] = useState<Set<string>>(loadLearned)
  const [branch, setBranch] = useState<Branch>(BRANCHES[0])
  const [topic, setTopic] = useState<Topic>(BRANCHES[0].topics[0])

  const total = ALL_TOPICS.length
  const done = ALL_TOPICS.filter((t) => learned.has(t.id)).length
  const mustKnow = ALL_TOPICS.filter((t) => t.priority === 3)
  const mustDone = mustKnow.filter((t) => learned.has(t.id)).length
  const index = useMemo(() => ALL_TOPICS.findIndex((t) => t.id === topic.id), [topic.id])

  function select(t: Topic) {
    setBranch(BRANCHES.find((x) => x.topics.some((y) => y.id === t.id))!)
    setTopic(t)
  }

  function toggle() {
    setLearned((prev) => {
      const next = new Set(prev)
      if (next.has(topic.id)) next.delete(topic.id); else next.add(topic.id)
      saveLearned(next)
      return next
    })
  }

  function quizMe() {
    const pool = ALL_TOPICS.filter((t) => !learned.has(t.id))
    const from = pool.length ? pool : ALL_TOPICS
    select(from[Math.floor(Math.random() * from.length)])
  }

  return (
    <div className="learn">
      <div className="learn-progress">
        <div className="learn-progress-body">
          <div className="learn-progress-row">
            <strong>Your progress</strong>
            <span>{done}/{total} topics · <Stars n={3} /> {mustDone}/{mustKnow.length}</span>
          </div>
          <div className="learn-bar"><span style={{ width: `${(done / total) * 100}%` }} /></div>
        </div>
        <button onClick={quizMe} className="learn-btn learn-btn-amber">Quiz me: random topic I haven't ticked</button>
      </div>

      <div className="learn-grid">
        <section className="learn-panel learn-map-panel">
          <p className="learn-hint">Click a branch to open its topics, then click a topic. <Stars n={3} /> = almost certainly asked in the viva.</p>
          <MindMap branch={branch} topic={topic} learned={learned}
                   onBranch={(b) => { setBranch(b); setTopic(b.topics[0]) }} onTopic={setTopic} />
        </section>
        <section className="learn-panel">
          <TopicPanel topic={topic} branch={branch} learned={learned.has(topic.id)} toggle={toggle}
                      go={(step) => select(ALL_TOPICS[(index + step + total) % total])} />
        </section>
      </div>
    </div>
  )
}
