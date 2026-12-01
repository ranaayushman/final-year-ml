// About the project and the team. Edit TEAM to add each member's role.
const TEAM: { name: string; roll: string; role?: string }[] = [
  { name: 'Ayushman Rana', roll: '23/EE/022', role: 'ML model, data pipeline and web app' },
  { name: 'Aditi Upadhyay', roll: '23/EE/004' },
  { name: 'Prabhakar Ranjan', roll: '23/EE/054' },
  { name: 'Prince Kumar', roll: '23/EE/056' },
  { name: 'Priyansha Kumari', roll: '23/EE/057' },
]

const initials = (name: string) => name.split(' ').map((w) => w[0]).slice(0, 2).join('')

function Facts({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="about-facts">
      {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
    </dl>
  )
}

export function AboutPage() {
  return (
    <div className="about">
      <header className="about-hero">
        <h1>Fault Detection in Wind Turbine Blades using AI/ML</h1>
        <p>Finding blade damage from how the turbine shakes.</p>
      </header>

      <section className="about-card">
        <h2>The team</h2>
        <div className="team-grid">
          {TEAM.map((m) => (
            <article key={m.roll} className="member">
              <div className="member-avatar" aria-hidden="true">{initials(m.name)}</div>
              <div className="member-text">
                <strong>{m.name}</strong>
                <span className="member-roll">{m.roll}</span>
                <span className="member-course">B.Tech Electrical Engineering, 2023–27</span>
                {m.role && <span className="member-role">{m.role}</span>}
              </div>
            </article>
          ))}
        </div>
      </section>

      <div className="about-two">
        <section className="about-card">
          <h2>Guide</h2>
          <div className="member member-guide">
            <div className="member-avatar" aria-hidden="true">SM</div>
            <div className="member-text">
              <strong>Prof. Dr. Shouvik Maulik</strong>
              <span className="member-course">Department of Electrical Engineering</span>
            </div>
          </div>
        </section>
        <section className="about-card">
          <h2>Project</h2>
          <Facts rows={[
            ['College', 'Haldia Institute of Technology'],
            ['Department', 'Electrical Engineering'],
            ['Course', 'Project Stage-I (PR-EE 782)'],
            ['Session', '2026–27'],
          ]} />
        </section>
      </div>

      <section className="about-card">
        <h2>What we built</h2>
        <div className="about-points">
          <div><strong>98.3%</strong><span>of recordings correctly called healthy or faulty, tested on wind speeds the model never saw</span></div>
          <div><strong>22</strong><span>numbers measured from every 0.1 s piece of vibration, in time and frequency</span></div>
          <div><strong>2 stages</strong><span>Logistic Regression: first fault or not, then which of five conditions</span></div>
        </div>
        <Facts rows={[
          ['Data', 'Ogaili et al., Data in Brief 49 (2023): 5 conditions × 7 wind speeds, 1000 readings per second'],
          ['Software', 'Python, scikit-learn, FastAPI backend, React frontend'],
        ]} />
      </section>
    </div>
  )
}
