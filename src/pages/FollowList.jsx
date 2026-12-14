import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useFollowList, useToggleFollow } from '../hooks/useProfile'
import QueryError from '../components/QueryError'

export default function FollowList({ type }) {
  const { username } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { data: users, isLoading, isError, error, refetch, isSuccess } = useFollowList(username, type)
  const toggleFollow = useToggleFollow()

  const title = type === 'followers' ? 'Followers' : 'Following'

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
        <div>
          <h1 className="text-xl font-bold">{title}</h1>
          <p className="text-xs opacity-60">@{username}</p>
        </div>
      </div>

      {isLoading && (
        <div className="space-y-3">
          <div className="h-16 animate-pulse rounded-2xl bg-ink/10 dark:bg-paper/10" />
          <div className="h-16 animate-pulse rounded-2xl bg-ink/10 dark:bg-paper/10" />
        </div>
      )}

      {isError && <QueryError error={error} onRetry={() => refetch()} />}

      {isSuccess && !users?.length && (
        <p className="p-8 text-center text-sm opacity-70">
          {type === 'followers'
            ? 'No followers yet.'
            : 'Not following anyone yet. Explore Discover to find people.'}
        </p>
      )}

      <div className="space-y-2">
        {users?.map((u) => {
          const initials = (u.full_name || u.username || '?').slice(0, 2).toUpperCase()
          const isOwn = user?.id === u.id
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
              {!isOwn && (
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
              )}
            </div>
          )
        })}
      </div>
    </main>
  )
}
