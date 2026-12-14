import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Trash2 } from 'lucide-react'
import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'
import { useAuth } from '../context/AuthContext'
import { useAddComment, useComments, useDeleteComment, usePost } from '../hooks/usePosts'
import PostCard from '../components/PostCard'
import QueryError from '../components/QueryError'

dayjs.extend(relativeTime)

export default function PostDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [text, setText] = useState('')

  const { data: post, isLoading: postLoading, isError: postIsError, error: postError, refetch: refetchPost, isSuccess: postIsSuccess } = usePost(id)
  const commentsQuery = useComments(id)
  const addComment = useAddComment(id)
  const deleteComment = useDeleteComment(id)

  const comments = commentsQuery.data?.pages.flat() ?? []

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!text.trim()) return
    try {
      await addComment.mutateAsync(text)
      setText('')
    } catch {
      // handled by mutation onError
    }
  }

  return (
    <main>
      <div className="flex items-center gap-3 border-b border-ink/10 px-4 py-3 dark:border-paper/15">
        <button
          aria-label="Go back"
          onClick={() => navigate(-1)}
          className="rounded-lg p-1.5 hover:bg-ink/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ping dark:hover:bg-paper/10"
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-bold">Post</h1>
      </div>

      {postLoading && (
        <div className="p-4">
          <div className="h-32 animate-pulse rounded-2xl bg-ink/10 dark:bg-paper/10" />
        </div>
      )}

      {postIsError && <QueryError error={postError} onRetry={() => refetchPost()} />}

      {postIsSuccess && !post && (
        <div className="p-8 text-center">
          <p className="font-semibold">Post not found</p>
          <p className="mt-1 text-sm opacity-70">It may have been deleted or is unavailable.</p>
          <Link to="/" className="btn mt-4 inline-block">
            Back to feed
          </Link>
        </div>
      )}

      {post && (
        <>
          <PostCard post={{ ...post, author: { full_name: post.full_name, username: post.username } }} />

          <form onSubmit={handleSubmit} className="border-b border-ink/10 p-4 dark:border-paper/15">
            <textarea
              className="input"
              rows={2}
              maxLength={500}
              placeholder="Write a comment…"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <div className="mt-2 flex items-center justify-between text-xs opacity-60">
              <span>{text.length}/500</span>
              <button type="submit" className="btn text-sm" disabled={addComment.isPending || !text.trim()}>
                {addComment.isPending ? 'Posting…' : 'Reply'}
              </button>
            </div>
          </form>

          {commentsQuery.isLoading && (
            <div className="space-y-3 p-4">
              <div className="h-16 animate-pulse rounded-2xl bg-ink/10 dark:bg-paper/10" />
              <div className="h-16 animate-pulse rounded-2xl bg-ink/10 dark:bg-paper/10" />
            </div>
          )}

          {commentsQuery.isError && <QueryError error={commentsQuery.error} onRetry={() => commentsQuery.refetch()} />}

          {commentsQuery.isSuccess && !comments.length && (
            <p className="p-8 text-center text-sm opacity-70">No comments yet. Be the first to reply.</p>
          )}

          <div className="divide-y divide-ink/10 dark:divide-paper/15">
            {comments.map((c) => (
              <div key={c.id} className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2 text-sm">
                    {c.profiles ? (
                      <>
                        <Link to={`/u/${c.profiles.username}`} className="font-semibold hover:underline">
                          {c.profiles.full_name || `@${c.profiles.username}`}
                        </Link>
                        <span className="text-xs opacity-60">
                          @{c.profiles.username} · {dayjs(c.created_at).fromNow()}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="font-semibold opacity-60">unavailable</span>
                        <span className="text-xs opacity-60">· {dayjs(c.created_at).fromNow()}</span>
                      </>
                    )}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm">{c.content}</p>
                </div>
                {c.user_id === user?.id && (
                  <button
                    aria-label="Delete comment"
                    onClick={() => deleteComment.mutate(c.id)}
                    className="shrink-0 p-1 opacity-60 hover:text-ping hover:opacity-100"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            ))}
          </div>

          {commentsQuery.hasNextPage && (
            <button
              onClick={() => commentsQuery.fetchNextPage()}
              className="mx-auto my-4 block text-sm underline"
              disabled={commentsQuery.isFetchingNextPage}
            >
              {commentsQuery.isFetchingNextPage ? 'Loading…' : 'Load more comments'}
            </button>
          )}
        </>
      )}
    </main>
  )
}
