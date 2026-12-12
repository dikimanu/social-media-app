import { useSavedPosts } from '../hooks/usePosts'
import PostCard from '../components/PostCard'

export default function Saved() {
  const { data: posts, isLoading, isError, error, refetch } = useSavedPosts()

  return (
    <main>
      <div className="border-b border-ink/10 px-4 py-3 dark:border-paper/15">
        <h1 className="text-xl font-bold">Saved posts</h1>
      </div>

      {isLoading && (
        <div className="space-y-3 p-4">
          <div className="h-24 animate-pulse rounded-2xl bg-ink/10 dark:bg-paper/10" />
          <div className="h-24 animate-pulse rounded-2xl bg-ink/10 dark:bg-paper/10" />
        </div>
      )}

      {isError && (
        <div className="m-4 rounded-2xl border border-ping/30 bg-ping/5 p-4 text-center text-sm">
          <p className="font-medium text-ping">{error?.message || 'Could not load saved posts'}</p>
          <button onClick={() => refetch()} className="btn mt-3 text-xs">
            Retry
          </button>
        </div>
      )}

      {!isLoading && !isError && !posts?.length && (
        <p className="p-8 text-center text-sm opacity-70">
          No saved posts yet. Tap the bookmark icon on any post to save it here.
        </p>
      )}

      {posts?.map((p) => (
        <PostCard key={p.id} post={{ ...p, author: { full_name: p.full_name, username: p.username } }} />
      ))}
    </main>
  )
}
