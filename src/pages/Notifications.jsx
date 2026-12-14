import { Link } from 'react-router-dom'
import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'
import { CheckCheck } from 'lucide-react'
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from '../hooks/useNotifications'
import QueryError from '../components/QueryError'

dayjs.extend(relativeTime)

function describe(n) {
  if (n.type === 'like') return 'liked your post'
  if (n.type === 'comment') return 'commented on your post'
  if (n.type === 'follow') return 'started following you'
  if (n.type === 'message') return 'sent you a message'
  return 'interacted with you'
}

function targetLink(n) {
  if (n.post_id) return `/post/${n.post_id}`
  if (n.type === 'message' && n.actor?.username) return `/messages/${n.actor.username}`
  if (n.actor?.username) return `/u/${n.actor.username}`
  return '/'
}

export default function Notifications() {
  const { data: items, isLoading, isError, error, refetch, isSuccess } = useNotifications()
  const markOne = useMarkNotificationRead()
  const markAll = useMarkAllNotificationsRead()

  const hasUnread = items?.some((n) => !n.read)

  return (
    <main>
      <div className="flex items-center justify-between border-b border-ink/10 px-4 py-3 dark:border-paper/15">
        <h1 className="text-xl font-bold">Notifications</h1>
        {hasUnread && (
          <button
            onClick={() => markAll.mutate()}
            disabled={markAll.isPending}
            className="flex items-center gap-1 text-xs font-semibold text-ping hover:underline"
          >
            <CheckCheck size={16} />
            Mark all read
          </button>
        )}
      </div>

      {isLoading && (
        <div className="space-y-3 p-4">
          <div className="h-16 animate-pulse rounded-2xl bg-ink/10 dark:bg-paper/10" />
          <div className="h-16 animate-pulse rounded-2xl bg-ink/10 dark:bg-paper/10" />
        </div>
      )}

      {isError && <QueryError error={error} onRetry={() => refetch()} />}

      {isSuccess && !items?.length && (
        <p className="p-8 text-center text-sm opacity-70">
          No notifications yet. Likes, comments, follows, and messages will show up here.
        </p>
      )}

      <div className="space-y-2 p-2 sm:px-4">
        {items?.map((n) => {
          const actor = n.actor
          const initials = (actor?.full_name || actor?.username || '?').slice(0, 2).toUpperCase()
          return (
            <Link
              key={n.id}
              to={targetLink(n)}
              onClick={() => {
                if (!n.read) markOne.mutate(n.id)
              }}
              className={`flex items-center gap-3 rounded-2xl border border-ink/5 bg-white/80 p-3 shadow-sm hover:border-ping/30 dark:border-paper/10 dark:bg-paper/5 ${
                !n.read ? 'ring-2 ring-ping/40' : ''
              }`}
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-ping/20 text-xs font-bold text-ping">
                {actor?.avatar_url ? (
                  <img src={actor.avatar_url} alt={actor.username} className="h-full w-full object-cover" />
                ) : (
                  initials
                )}
              </div>
              <div className="min-w-0 flex-1 text-sm">
                <p>
                  <span className="font-semibold">
                    {actor?.full_name || (actor?.username ? `@${actor.username}` : 'unavailable')}
                  </span>{' '}
                  {describe(n)}
                </p>
                <p className="text-xs opacity-60">{dayjs(n.created_at).fromNow()}</p>
              </div>
              {!n.read && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-ping" aria-label="Unread" />}
            </Link>
          )
        })}
      </div>
    </main>
  )
}
