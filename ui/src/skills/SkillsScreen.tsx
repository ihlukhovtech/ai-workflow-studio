import { useEffect, useState } from 'react'
import { applyFilters, STALE_DAYS } from './filters.ts'
import { loadSkills, type ScreenState } from './screen.ts'

const cell = { padding: '6px 10px', borderBottom: '1px solid #e5e7eb', textAlign: 'left' } as const
const num = { ...cell, textAlign: 'right' } as const

/** Skills screen: which skills are alive, which are not called for long, which fail. */
export function SkillsScreen() {
  const [state, setState] = useState<ScreenState | null>(null)
  const [stale, setStale] = useState(false)
  const [failed, setFailed] = useState(false)
  // Fixed when the screen opens, so a re-render does not move the 30-day border.
  const [now] = useState(() => new Date())

  useEffect(() => {
    loadSkills().then(setState)
  }, [])

  if (state === null) return <p>Loading…</p>
  if (state.kind === 'error')
    return <p role="alert">The server does not answer. Start it with <code>./mvnw spring-boot:run</code>.</p>
  if (state.kind === 'empty')
    return (
      <p role="status">
        The database is empty. Load the logs: <code>./mvnw spring-boot:run -Dspring-boot.run.profiles=load</code>.
      </p>
    )

  const rows = applyFilters(state.skills, { stale, failed }, now)

  return (
    <section>
      <div style={{ display: 'flex', gap: 16, marginBottom: 8 }}>
        <label>
          <input type="checkbox" checked={stale} onChange={(e) => setStale(e.target.checked)} /> No calls for over{' '}
          {STALE_DAYS} days
        </label>
        <label>
          <input type="checkbox" checked={failed} onChange={(e) => setFailed(e.target.checked)} /> With failures
        </label>
        <span style={{ color: '#6b7280' }}>
          {rows.length} of {state.skills.length}
        </span>
      </div>
      <table style={{ borderCollapse: 'collapse', width: '100%', background: '#fff', fontSize: 14 }}>
        <thead>
          <tr>
            <th style={cell}>Skill</th>
            <th style={num}>By me</th>
            <th style={num}>By model</th>
            <th style={num}>Total</th>
            <th style={cell}>Last call</th>
            <th style={num} title="The model called the skill and the call ended in an error">
              Failed model calls
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.skillName}>
              <td style={cell}>
                <code>{s.skillName}</code>
              </td>
              <td style={num}>{s.userCalls}</td>
              <td style={num}>{s.modelCalls}</td>
              <td style={num}>{s.calls}</td>
              <td style={cell}>{new Date(s.lastCallAt).toLocaleString()}</td>
              <td style={{ ...num, color: s.failedCalls > 0 ? '#b91c1c' : undefined }}>{s.failedCalls}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul style={{ color: '#6b7280', fontSize: 13 }}>
        <li>A skill with 0 calls is not listed until some task calls it.</li>
        <li>
          Plugin skills (<code>anthropic-skills:*</code>) cannot be deleted here: the plugin owns them.
        </li>
        <li>"Failed model calls" counts calls by the model that ended in an error, not your refusals.</li>
      </ul>
    </section>
  )
}
