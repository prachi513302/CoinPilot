import { Suspense, useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { LoadingState } from '../ui/LoadingState'
import { Sidebar } from './Sidebar'
import { TopBar } from './TopBar'


export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    if (!menuOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [menuOpen])

  return (
    <div className="cp-shell">
      <a href="#main-content" className="cp-skip-link">
        Skip to main content
      </a>
      <Sidebar open={menuOpen} onNavigate={() => setMenuOpen(false)} />
      {menuOpen ? (
        <button
          type="button"
          className="cp-overlay"
          aria-label="Close menu"
          onClick={() => setMenuOpen(false)}
        />
      ) : null}
      <TopBar menuOpen={menuOpen} onMenu={() => setMenuOpen(true)} />
      <main id="main-content" className="cp-main" tabIndex={-1}>
        <Suspense fallback={<LoadingState message="Loading view..." />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  )
}
