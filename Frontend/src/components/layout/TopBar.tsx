import { Link, useNavigate } from 'react-router-dom'
import { resetLiveMarketSocket } from '../../services/liveMarket'

type TopBarProps = {
  menuOpen?: boolean
  onMenu: () => void
}

export function TopBar({ menuOpen = false, onMenu }: TopBarProps) {
  const navigate = useNavigate()
  const isLoggedIn = Boolean(localStorage.getItem('token'))

  const handleLogout = () => {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    resetLiveMarketSocket()
    navigate('/login')
  }

  return (
    <header className="cp-topbar">
      <div className="cp-topbar-left">
        <button
          type="button"
          className="cp-menu-btn"
          onClick={onMenu}
          aria-label="Open menu"
          aria-expanded={menuOpen}
        >
          Menu
        </button>
      </div>
      <div className="cp-topbar-actions">
        {isLoggedIn ? (
          <button type="button" className="cp-ghost-btn" onClick={handleLogout}>
            Log Out
          </button>
        ) : (
          <Link className="cp-ghost-btn" to="/login">
            Sign In
          </Link>
        )}
      </div>
    </header>
  )
}
