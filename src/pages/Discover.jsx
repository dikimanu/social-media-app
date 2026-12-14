import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search } from 'lucide-react'
import { useDiscover, useToggleFollow } from '../hooks/useProfile'
import QueryError from '../components/QueryError'

export default function Discover() {
  const [input, setInput] = useState('')
  const [debounced, setDebounced] = useState('')
  const toggleFollow = useToggleFollow()

  useEffect(() => {
    const id = setTimeout(() => setDebounced(input), 300)
    return () => clearTimeout(id)
  }, [input])

  const { data: people, isLoading, isError, error, refetch, isSuccess } = useDiscover(debounced)

  return (
    <main className="p-4">
      <h1 className="mb-3 text-xl font-bold">Discover</h1>

      <div className="relative mb-4">
        <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50" />
        <input
          type="search"
          className="input pl-10"
          placeholder="Search people by name or username…"
          aria-label="Search people"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
      </div>

      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider opacity-60">
        {debounced.trim() ? 'Search results' : 'Suggested people'}
      </h2>

      {isLoading && (
        <div className="space-y-3">
          <div className="h-16 animate-pulse rounded-2xl bg-ink/10 dark:bg-paper/10" />
          <div className="h-16 animate-pulse rounded-2xl bg-ink/10 dark:bg-paper/10" />
          <div className="h-16 animate-pulse rounded-2xl bg-ink/10 dark:bg-paper/10" />
        </div>
      )}

      {isError && <QueryError error={error} onRetry={() => refetch()} />}

      {isSuccess && !people?.length && (
        <p className="p-8 text-center text-sm opacity-70">
          {debounced.trim()
            ? 'No people matched your search. Try another name or username.'
            : 'No new suggestions right now. You are following everyone available.'}
        </p>
      )}

      <div className="space-y-2">
        {people?.map((u) => {
          const initials = (u.full_name || u.username || '?').slice(0, 2).toUpperCase()
          return (
            <div key={u.id} className="flex items-center justify-between gap-3 rounded-2xl border border-ink/5 bg-white/80 p-3 shadow-sm hover:border-ping/30 dark:border-paper/10 dark:bg-paper/5">
              <Link to={`/u/${u.username}`} className="flex min-w-0 flex-1 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-ping/20 text-sm font-bold text-ping">
                  {u.avatar_url ? (
                    <img src={u.avatar_url} alt={u.username} className="h-full w-full object-cover" />
                  ) : (
                    initials
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{u.full_name || `@${u.username}`}</p>
                  <p className="truncate text-xs opacity-60">@{u.username}</p>
                  {u.bio && <p className="mt-0.5 truncate text-xs opacity-75">{u.bio}</p>}
                </div>
              </Link>
              <button
                onClick={() => toggleFollow.mutate({ targetId: u.id, isFollowing: u.is_following })}
                disabled={toggleFollow.isPending}
                className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-ping ${
                  u.is_following
                    ? 'border border-ink/20 hover:bg-ink/5 dark:border-paper/25 dark:hover:bg-paper/10'
                    : 'bg-ping text-white'
                }`}
              >
                {u.is_following ? 'Following' : 'Follow'}
              </button>
            </div>
          )
        })}
      </div>
    </main>
  )
}
