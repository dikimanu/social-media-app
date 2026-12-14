import { Link } from 'react-router-dom'
import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'
import { useConversations } from '../hooks/useChat'
import QueryError from '../components/QueryError'

dayjs.extend(relativeTime)

export default function Messages() {
  const { data: conversations, isLoading, isError, error, refetch, isSuccess } = useConversations()

  return (
    <main>
      <div className="px-5 pb-1 pt-4">
        <h1 className="text-xl font-bold">Messages</h1>
      </div>

      {isLoading && (
        <div className="space-y-3 p-4">
          <div className="h-16 animate-pulse rounded-2xl bg-ink/10 dark:bg-paper/10" />
          <div className="h-16 animate-pulse rounded-2xl bg-ink/10 dark:bg-paper/10" />
        </div>
      )}

      {isError && <QueryError error={error} onRetry={() => refetch()} />}

      {isSuccess && !conversations?.length && (
        <p className="p-8 text-center text-sm opacity-70">
          No conversations yet. Visit someone&apos;s profile to send a message.
        </p>
      )}

      <div className="space-y-2 p-2 sm:px-4">
        {conversations?.map((c) => {
          const initials = (c.full_name || c.username || '?').slice(0, 2).toUpperCase()
          const preview = c.last_content || (c.last_image_url ? 'Sent a photo' : '')
          return (
            <Link
              key={c.other_id}
              to={`/messages/${c.username}`}
              className="flex items-center gap-3 rounded-2xl border border-ink/5 bg-white/80 p-3 shadow-sm hover:border-ping/30 dark:border-paper/10 dark:bg-paper/5"
            >
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-ping/20 text-sm font-bold text-ping">
                {c.avatar_url ? (
                  <img src={c.avatar_url} alt={c.username} className="h-full w-full object-cover" />
                ) : (
                  initials
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate font-semibold">{c.full_name || `@${c.username}`}</p>
                  <span className="shrink-0 text-xs opacity-60">{dayjs(c.last_at).fromNow()}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm opacity-70">{preview}</p>
                  {c.unread_count > 0 && (
                    <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-ping px-1.5 text-[11px] font-bold text-white">
                      {c.unread_count}
                    </span>
                  )}
                </div>
              </div>
            </Link>
          )
        })}
      </div>
    </main>
  )
}
