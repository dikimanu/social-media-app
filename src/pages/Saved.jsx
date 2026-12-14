import { useSavedPosts } from '../hooks/usePosts'
import PostCard from '../components/PostCard'
import QueryError from '../components/QueryError'

export default function Saved() {
  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
    isSuccess,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = useSavedPosts()
  const posts = data?.pages.flat() ?? []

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

      {isError && <QueryError error={error} onRetry={() => refetch()} />}

      {isSuccess && posts.length === 0 && (
        <p className="p-8 text-center text-sm opacity-70">
          No saved posts yet. Tap the bookmark icon on any post to save it here.
        </p>
      )}

      {posts.map((p) => (
        <PostCard key={p.id} post={{ ...p, author: { full_name: p.full_name, username: p.username } }} />
      ))}

      {hasNextPage && (
        <button
          onClick={() => fetchNextPage()}
          disabled={isFetchingNextPage}
          className="mx-auto my-4 block text-sm underline"
        >
          {isFetchingNextPage ? 'Loading…' : 'Load more'}
        </button>
      )}
    </main>
  )
}
