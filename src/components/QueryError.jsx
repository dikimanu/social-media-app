export default function QueryError({ error, onRetry, message }) {
  return (
    <div className="m-4 rounded-2xl border border-ping/30 bg-ping/5 p-4 text-center text-sm">
      <p className="font-medium text-ping">{error?.message || message || 'Something went wrong'}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn mt-3 text-xs">
          Retry
        </button>
      )}
    </div>
  )
}
