type StatCardProps = {
  label: string
  value: string
  hint?: string
  trend?: 'up' | 'down'
}

export function StatCard({ label, value, hint, trend }: StatCardProps) {
  return (
    <article className="cp-card">
      <div className="cp-stat-label">{label}</div>
      <div className="cp-stat-value">{value}</div>
      {hint ? <p className={trend ? `cp-trend ${trend}` : undefined}>{hint}</p> : null}
    </article>
  )
}
