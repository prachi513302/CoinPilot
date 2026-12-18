
import { NavLink } from 'react-router-dom'

type SidebarProps = {
  open: boolean
  onNavigate: () => void
}

const coreLinks = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/markets', label: 'Markets', end: false },
  { to: '/scanner', label: 'Scanner', end: false },
  { to: '/watchlist', label: 'Watchlist', end: false },
  { to: '/portfolio', label: 'Portfolio', end: false },
  { to: '/transactions', label: 'Transaction History', end: false },
  { to: '/alerts/history', label: 'Alert History', end: false },
]

const aiReportLinks = [
  { to: '/explain', label: 'Coin Explanation', end: false },
  { to: '/compare', label: 'Coin Comparison', end: false },
  { to: '/daily-summary', label: 'Daily Market Summary', end: false },
  { to: '/reports', label: 'Saved Reports', end: false },
]

export function Sidebar({ open, onNavigate }: SidebarProps) {
  return (
    <aside
      className={`cp-sidebar${open ? ' open' : ''}`}
      aria-label="Sidebar navigation"
    >
      <NavLink to="/" className="cp-brand" onClick={onNavigate}>
        <span className="cp-brand-mark" aria-hidden="true">C</span>
        <span className="cp-brand-copy">
          <strong>CoinPilot</strong>
          <span>Market Intelligence</span>
        </span>
      </NavLink>

      <nav className="cp-nav" aria-label="Primary">
        <div className="cp-nav-group">
          <div className="cp-nav-heading">Market &amp; Tracking</div>
          {coreLinks.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              onClick={onNavigate}
            >
              {link.label}
            </NavLink>
          ))}
        </div>

        <div className="cp-nav-group">
          <div className="cp-nav-heading">AI Reports</div>
          {aiReportLinks.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              onClick={onNavigate}
            >
              {link.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </aside>
  )
}
