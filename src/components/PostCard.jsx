import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart, Bookmark, Trash2, Link as LinkIcon, MessageCircle, Pencil, MoreHorizontal, Ban, Flag } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useBlockUser } from '../hooks/useModeration'
import { extractStoragePath } from '../utils/fileValidation'
import ReportModal from './ReportModal'

dayjs.extend(relativeTime)

const tags = (t) =>
  t.split(/(#\w+)/g).map((p, i) =>
    p.startsWith('#') ? (
      <span key={i} className="font-semibold text-ping">
        {p}
      </span>
    ) : (
      p
    )
  )

export default function PostCard({ post }) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(post.content || '')
  const [menuOpen, setMenuOpen] = useState(false)
  const [reporting, setReporting] = useState(false)
  const menuRef = useRef(null)
  const blockUser = useBlockUser()

  useEffect(() => {
    if (!menuOpen) return
    const onDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['feed'] })
    qc.invalidateQueries({ queryKey: ['profile'] })
    qc.invalidateQueries({ queryKey: ['profile-posts'] })
    qc.invalidateQueries({ queryKey: ['saved-posts'] })
    qc.invalidateQueries({ queryKey: ['post', post.id] })
  }

  const toggle = (table, on) => async () => {
    const { error } = on
      ? await supabase.from(table).delete().match({ user_id: user.id, post_id: post.id })
      : await supabase.from(table).insert({ user_id: user.id, post_id: post.id })
    if (error) throw error
  }

  const like = useMutation({ mutationFn: toggle('likes', post.liked), onSuccess: refresh, onError: (e) => toast.error(e.message) })
  const save = useMutation({ mutationFn: toggle('bookmarks', post.saved), onSuccess: refresh, onError: (e) => toast.error(e.message) })

  const edit = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from('posts')
        .update({ content: draft.trim(), updated_at: new Date().toISOString() })
        .eq('id', post.id)
      if (error) throw error
    },
    onSuccess: () => {
      setEditing(false)
      toast.success('Post updated')
      refresh()
    },
    onError: (e) => toast.error(e.message),
  })

  const del = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('posts').delete().eq('id', post.id)
      if (error) throw error
      const paths = (post.image_urls ?? []).map((u) => extractStoragePath(u, 'posts')).filter(Boolean)
      if (paths.length) await supabase.storage.from('posts').remove(paths)
    },
    onSuccess: () => {
      toast.success('Post deleted')
      refresh()
    },
    onError: (e) => toast.error(e.message),
  })

  const isEdited =
    post.updated_at &&
    post.created_at &&
    new Date(post.updated_at).getTime() - new Date(post.created_at).getTime() > 2000

  const username = post.author?.username || post.username
  const fullName = post.author?.full_name || post.full_name
  const avatarUrl = post.avatar_url || post.author?.avatar_url
  const initials = (fullName || username || '?').slice(0, 2).toUpperCase()

  return (
    <article className="mx-2 mt-3 rounded-3xl border border-ink/5 bg-white/80 p-4 shadow-sm dark:border-paper/10 dark:bg-paper/5 sm:mx-4 sm:p-5">
      <div className="flex items-center gap-2.5">
        <Link
          to={`/u/${username}`}
          className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-ping/15 text-sm font-bold text-ping ring-2 ring-ping/30"
        >
          {avatarUrl ? (
            <img src={avatarUrl} alt={username} className="h-full w-full object-cover" />
          ) : (
            initials
          )}
        </Link>
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <Link to={`/u/${username}`} className="font-bold hover:underline">
            {fullName || `@${username}`}
          </Link>
          <span className="text-sm opacity-60">
            @{username} · {dayjs(post.created_at).fromNow()}
            {isEdited && ' · edited'}
          </span>
        </div>
      </div>

      {editing ? (
        <div className="mt-2 space-y-2">
          <textarea
            className="input"
            rows={3}
            maxLength={2000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setEditing(false)
                setDraft(post.content || '')
              }}
              className="rounded-full px-4 py-1.5 text-sm font-medium hover:bg-ink/5 dark:hover:bg-paper/10"
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn text-sm"
              disabled={edit.isPending || (!draft.trim() && !post.image_urls?.length)}
              onClick={() => edit.mutate()}
            >
              {edit.isPending ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      ) : (
        post.content && <p className="mt-3 whitespace-pre-wrap break-words leading-relaxed">{tags(post.content)}</p>
      )}

      {post.image_urls?.length > 0 && (
        <div className={`mt-3 grid gap-1 overflow-hidden rounded-2xl bg-ink/5 dark:bg-paper/10 ${post.image_urls.length > 1 ? 'grid-cols-2' : ''}`}>
          {post.image_urls.map((u) => (
            <img
              key={u}
              src={u}
              alt=""
              decoding="async"
              className={`w-full object-cover ${post.image_urls.length === 1 ? 'max-h-[520px]' : 'aspect-square'}`}
            />
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center gap-2 border-t border-ink/5 pt-2 text-sm dark:border-paper/10 sm:gap-4 [&>a]:rounded-full [&>a]:p-2 [&>button]:rounded-full [&>button]:p-2 [&>button:hover]:bg-ping/10">
        <button
          aria-label={post.liked ? 'Unlike' : 'Like'}
          disabled={like.isPending}
          onClick={() => like.mutate()}
          className={`flex items-center gap-1 disabled:opacity-50 ${post.liked ? 'text-ping' : ''}`}
        >
          <Heart size={18} fill={post.liked ? 'currentColor' : 'none'} />
          {post.like_count ?? 0}
        </button>

        <Link to={`/post/${post.id}`} aria-label="Comments" className="flex items-center gap-1 hover:text-ping">
          <MessageCircle size={18} />
          {post.comment_count ?? 0}
        </Link>

        <button
          aria-label="Save"
          disabled={save.isPending}
          onClick={() => save.mutate()}
          className={`disabled:opacity-50 ${post.saved ? 'text-ping' : ''}`}
        >
          <Bookmark size={18} fill={post.saved ? 'currentColor' : 'none'} />
        </button>

        <button
          aria-label="Copy link"
          onClick={() => {
            if (!navigator.clipboard?.writeText) {
              toast.error('Clipboard unavailable')
              return
            }
            navigator.clipboard
              .writeText(`${location.origin}/post/${post.id}`)
              .then(() => toast.success('Link copied'))
              .catch(() => toast.error('Could not copy link'))
          }}
        >
          <LinkIcon size={18} />
        </button>

        {post.user_id === user.id ? (
          <div className="ml-auto flex items-center gap-3">
            <button
              aria-label="Edit post"
              onClick={() => {
                setDraft(post.content || '')
                setEditing((v) => !v)
              }}
            >
              <Pencil size={17} />
            </button>
            <button aria-label="Delete" onClick={() => confirm('Delete this post?') && del.mutate()}>
              <Trash2 size={18} />
            </button>
          </div>
        ) : (
          <div ref={menuRef} className="relative ml-auto">
            <button aria-label="More options" onClick={() => setMenuOpen((v) => !v)}>
              <MoreHorizontal size={18} />
            </button>
            {menuOpen && (
              <div className="absolute right-0 z-10 mt-1 w-40 rounded-xl border border-ink/10 bg-paper p-1 shadow-lg dark:border-paper/15 dark:bg-ink">
                <button
                  onClick={() => {
                    setMenuOpen(false)
                    if (confirm(`Block @${username}?`)) blockUser.mutate(post.user_id)
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-ink/5 dark:hover:bg-paper/10"
                >
                  <Ban size={14} /> Block @{username}
                </button>
                <button
                  onClick={() => {
                    setMenuOpen(false)
                    setReporting(true)
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-ink/5 dark:hover:bg-paper/10"
                >
                  <Flag size={14} /> Report post
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      {reporting && <ReportModal targetUserId={post.user_id} postId={post.id} onClose={() => setReporting(false)} />}
    </article>
  )
}
