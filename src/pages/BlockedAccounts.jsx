import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useBlockedAccounts, useUnblockUser } from '../hooks/useModeration'
import QueryError from '../components/QueryError'

export default function BlockedAccounts() {
  const navigate = useNavigate()
  const { data: blocked, isLoading, isError, error, refetch, isSuccess } = useBlockedAccounts()
  const unblock = useUnblockUser()

  return (
    <main className="p-4">
      <div className="mb-4 flex items-center gap-3">
        <button
          aria-label="Go back"
          onClick={() => navigate(-1)}
          className="rounded-lg p-1.5 hover:bg-ink/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ping dark:hover:bg-paper/10"
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-xl font-bold">Blocked accounts</h1>
      </div>

      {isLoading && (
        <div className="space-y-3">
          <div className="h-14 animate-pulse rounded-2xl bg-ink/10 dark:bg-paper/10" />
          <div className="h-14 animate-pulse rounded-2xl bg-ink/10 dark:bg-paper/10" />
        </div>
      )}

      {isError && <QueryError error={error} onRetry={() => refetch()} />}

      {isSuccess && !blocked?.length && (
        <p className="p-8 text-center text-sm opacity-70">You have not blocked any accounts.</p>
      )}

      <div className="space-y-2">
        {blocked?.map((u) => (
          <div key={u.id} className="flex items-center justify-between gap-3 rounded-2xl border border-ink/5 bg-white/80 p-3 shadow-sm hover:border-ping/30 dark:border-paper/10 dark:bg-paper/5">
            <Link to={`/u/${u.username}`} className="min-w-0 flex-1">
              <p className="truncate font-semibold">{u.full_name || `@${u.username}`}</p>
              <p className="truncate text-xs opacity-60">@{u.username}</p>
            </Link>
            <button
              onClick={() => unblock.mutate(u.id)}
              disabled={unblock.isPending}
              className="rounded-full border border-ink/20 px-4 py-1.5 text-xs font-semibold hover:bg-ink/5 dark:border-paper/25 dark:hover:bg-paper/10"
            >
              Unblock
            </button>
          </div>
        ))}
      </div>
    </main>
  )
}
