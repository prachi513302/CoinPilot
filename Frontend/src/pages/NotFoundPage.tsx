import { Link } from 'react-router-dom'
import { EmptyState } from '../components/ui/EmptyState'

export function NotFoundPage() {
  return (
    <div className="cp-auth">
      <EmptyState
        title="Page not found"
        message="That route is not part of the CoinPilot shell."
        action={
          <Link className="cp-primary-btn" to="/">
            Go to dashboard
          </Link>
        }
      />
    </div>
  )
}
