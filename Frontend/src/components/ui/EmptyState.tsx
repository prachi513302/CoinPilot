import type { ReactNode } from 'react'

type EmptyStateProps = {
  title: string
  message: string
  action?: ReactNode
}

export function EmptyState({ title, message, action }: EmptyStateProps) {
  return (
    <div className="cp-state">
      <div>
        <div className="cp-badge">No data</div>
        <h3 style={{ marginTop: 10 }}>{title}</h3>
        <p>{message}</p>
        {action ? <div style={{ marginTop: 14 }}>{action}</div> : null}
      </div>
    </div>
  )
}
