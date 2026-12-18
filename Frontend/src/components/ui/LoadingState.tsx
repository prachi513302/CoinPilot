type LoadingStateProps = {
  message?: string
}

export function LoadingState({ message = 'Loading market data…' }: LoadingStateProps) {
  return (
    <div className="cp-state" role="status" aria-live="polite">
      <div>
        <div className="cp-spinner" />
        <h3>Loading</h3>
        <p>{message}</p>
      </div>
    </div>
  )
}
