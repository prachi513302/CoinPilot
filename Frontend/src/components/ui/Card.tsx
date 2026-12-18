import type { ReactNode } from 'react'

type CardProps = {
  title?: string
  children: ReactNode
  actions?: ReactNode
}

export function Card({ title, children, actions }: CardProps) {
  return (
    <section className="cp-card">
      {(title || actions) && (
        <header
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: title ? 12 : 0,
          }}
        >
          {title ? <h2>{title}</h2> : <span />}
          {actions}
        </header>
      )}
      {children}
    </section>
  )
}
