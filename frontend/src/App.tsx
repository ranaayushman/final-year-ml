import { useEffect, useState } from 'react'
import { api, type ModelInfo as Info, type ModelName } from './lib/api'
import { PlaySimulator } from './components/PlaySimulator'
import { UploadSimple } from './components/UploadSimple'
import { IconBook, IconFile, IconGrid, IconPlay, IconUsers } from './components/Icons'
import { LearnPage } from './learn/LearnPage'
import { AboutPage } from './components/AboutPage'

const MODELS: { id: ModelName; name: string; blurb: string }[] = [
  { id: 'turbine', name: 'Wind turbine', blurb: 'Single-channel vibration' },
  { id: 'blade_crack', name: 'Bladed rotor', blurb: 'Three blade-root sensors' },
]

type Source = 'demo' | 'upload'
type Page = 'monitor' | 'learn' | 'about'

const SHOW_LEARN = false   // Learn page hidden for the demo; set true to bring it back
const pageFromHash = (): Page =>
  window.location.hash === '#about' ? 'about' : SHOW_LEARN && window.location.hash === '#learn' ? 'learn' : 'monitor'

export default function App() {
  const [page, setPage] = useState<Page>(pageFromHash)
  const [apiUp, setApiUp] = useState<boolean | null>(null)
  const [model, setModel] = useState<ModelName>('turbine')
  const [infos, setInfos] = useState<Info[]>([])
  const [source, setSource] = useState<Source>('demo')
  const [fs, setFs] = useState(1000)

  useEffect(() => {
    const onHash = () => { setPage(pageFromHash()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    api.health().then(() => setApiUp(true)).catch(() => setApiUp(false))
    api.models().then(setInfos).catch(() => {})
  }, [])

  const info = infos.find((i) => i.model === model)

  return (
    <div className="dashboard-shell">
      <aside className="control-rail">
        <div className="brand-lockup">
          <div className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 40 40" fill="none">
              <circle cx="20" cy="20" r="3" fill="currentColor" />
              <path d="M20 17V5.5c0-1.6 2-2.2 2.9-.9l4.4 6.4L21.8 18M17 21H6.5c-1.6 0-2.2-2-.9-2.9l5.8-4.1L18 19.3M22 22l6.3 7.3c1 1.2-.2 3-1.7 2.6l-7-2.2L20 22"
                    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div>
            <div className="brand-name">Wind Turbine Fault Detection</div>
          </div>
        </div>

        {SHOW_LEARN && <><div className="rail-section rail-navigation">
          <div className="rail-label">WORKSPACE</div>
          <a href="#" className={`nav-entry ${page === 'monitor' ? 'nav-entry-active' : ''}`}>
            <span className="nav-entry-icon"><IconGrid size={14} /></span>
            <span>Asset overview</span>
            {page === 'monitor' && <span className="nav-entry-dot" />}
          </a>
          {SHOW_LEARN && <a href="#learn" className={`nav-entry ${page === 'learn' ? 'nav-entry-active' : ''}`}>
            <span className="nav-entry-icon"><IconBook size={14} /></span>
            <span>Learn the project</span>
            {page === 'learn' && <span className="nav-entry-dot" />}
          </a>}
        </div>
        <div className="rail-divider" /></>}

        {page !== 'learn' && <>
          {page === 'monitor' && source === 'upload' && <div className="rail-section model-section">
            <div className="rail-label">Model</div>
            <div className="model-picker">
              {MODELS.map((m) => (
                <button key={m.id} onClick={() => setModel(m.id)} aria-pressed={model === m.id}
                        className={`model-option ${model === m.id ? 'model-option-active' : ''}`}>
                  <span className="model-option-indicator" />
                  <span className="model-option-copy">
                    <span className="model-option-name">{m.name}</span>
                    <span className="model-option-detail">{m.blurb}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>}

          <div className="rail-section source-section">
            <div className="rail-section-heading">
              <div className="rail-label">Mode</div>
            </div>
            <div className="source-switch" role="group" aria-label="Signal source">
              {(['demo', 'upload'] as Source[]).map((s) => (
                <button key={s} onClick={() => { setSource(s); if (page !== 'monitor') window.location.hash = '' }}
                        className={source === s && page === 'monitor' ? 'source-switch-active' : ''}>
                  {s === 'demo' ? <><IconPlay size={12} /> Simulator</> : <><IconFile size={13} /> Upload file</>}
                </button>
              ))}
            </div>

            {page !== 'monitor' ? null : source === 'demo' ? (
              <p className="simulator-note">Pick a wind speed, pick a vibration card, then press Simulate. Everything happens on the right.</p>
            ) : (
              <div className="source-fields upload-fields">
                <label className="field-label sampling-label" htmlFor="sampling-rate">Sampling rate <span>Hz</span></label>
                <input id="sampling-rate" type="number" value={fs} min={1} onChange={(e) => setFs(Number(e.target.value))} />
                <p className="field-hint">The lab recordings were taken at 1000 Hz.</p>
              </div>
            )}
          </div>

          <div className="rail-section">
            <a href={page === 'about' ? '#' : '#about'} className={page === 'about' ? 'about-link about-link-on' : 'about-link'}>
              <IconUsers size={15} /> About the project
            </a>
          </div>
        </>}

        {apiUp === false && (
          <div className="rail-bottom">
            <p className="offline-note">Cannot reach the backend. Start it with <code>uvicorn app.main:app --port 8000</code> in the backend folder.</p>
          </div>
        )}
      </aside>

      <main className="dashboard-main">

        <div className="dashboard-content">
          {page === 'learn' ? (
            <>
              <section className="page-heading">
                <div>
                  <h1>Learn the project</h1>
                  <p>Every idea behind the monitor, from sensor physics to the API.</p>
                </div>
              </section>
              <LearnPage />
            </>
          ) : page === 'about' ? (
            <AboutPage />
          ) : source === 'demo' ? (
            <>
              <section className="page-heading">
                <div>
                  <h1>Is the turbine healthy?</h1>
                  <p>Pick a wind speed and a vibration, then let the model decide.</p>
                </div>
              </section>
              <PlaySimulator apiUp={apiUp} />
            </>
          ) : (
            <UploadSimple key={model} model={model} fs={fs} info={info} apiUp={apiUp} />
          )}

          <footer className="dashboard-footer">
            <span>Data: Ogaili et al., Data in Brief 49 (2023) and Sevilla Camacho et al., Data 11 (2026)</span>
          </footer>
        </div>
      </main>
    </div>
  )
}

