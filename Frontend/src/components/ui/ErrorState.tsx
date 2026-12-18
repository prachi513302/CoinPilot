type ErrorStateProps = {
  title?: string
  message: string
  onRetry?: () => void
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
}: ErrorStateProps) {
  return (
    <div className="cp-state" role="alert">
      <div>
        <h3>{title}</h3>
        <p>{message}</p>
        {onRetry ? (
          <div style={{ marginTop: 14 }}>
            <button type="button" className="cp-danger-btn" onClick={onRetry}>
              Retry
            </button>
          </div>
        ) : null}
      </div>
    </div>
  )
}
