import { useEffect, useRef, useState } from 'react'
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ImagePlus } from 'lucide-react'
import imageCompression from 'browser-image-compression'
import toast from 'react-hot-toast'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { validateCompressedSize, validateImageFile } from '../utils/fileValidation'
import PostCard from '../components/PostCard'
import StoryBar from '../components/StoryBar'
import QueryError from '../components/QueryError'
const PAGE = 10
function Composer() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const [files, setFiles] = useState([])
  const post = useMutation({
    mutationFn: async () => {
      const urls = []
      const paths = []
      for (const file of files) {
        validateImageFile(file)
        const small = await imageCompression(file, { maxSizeMB: 0.3, maxWidthOrHeight: 1280, fileType: 'image/webp', useWebWorker: false })
        validateCompressedSize(small, 1)
        const path = `${user.id}/${crypto.randomUUID()}.webp`
        const { error } = await supabase.storage.from('posts').upload(path, small, { contentType: 'image/webp' })
        if (error) {
          if (paths.length) await supabase.storage.from('posts').remove(paths)
          throw error
        }
        paths.push(path)
        urls.push(supabase.storage.from('posts').getPublicUrl(path).data.publicUrl)
      }
      const { error } = await supabase.from('posts').insert({ user_id: user.id, content: text.trim(), image_urls: urls })
      if (error) {
        if (paths.length) await supabase.storage.from('posts').remove(paths)
        throw error
      }
    },
    onSuccess: () => {
      setText('')
      setFiles([])
      qc.invalidateQueries({ queryKey: ['feed'] })
      qc.invalidateQueries({ queryKey: ['profile'] })
      qc.invalidateQueries({ queryKey: ['profile-posts'] })
    },
    onError: (e) => toast.error(e.message) })
  return (
    <div className="mx-2 mt-3 rounded-3xl border border-ink/5 bg-white/80 p-4 shadow-sm dark:border-paper/10 dark:bg-paper/5 sm:mx-4 sm:p-5">
      <textarea className="input" rows={3} maxLength={2000} placeholder="What's pinging?" value={text} onChange={(e) => setText(e.target.value)} />
      {files.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {files.map((f, i) => (
            <span key={i} className="rounded-full bg-ink/5 px-2.5 py-1 text-xs dark:bg-paper/10">
              {f.name}
            </span>
          ))}
          <button
            type="button"
            onClick={() => setFiles([])}
            className="text-xs font-medium text-ping hover:underline"
          >
            Clear
          </button>
        </div>
      )}
      <div className="mt-2 flex items-center justify-between">
        <label className="flex cursor-pointer items-center gap-2 rounded-full bg-ping/10 px-4 py-2 text-sm font-semibold text-ping hover:bg-ping/20">
          <ImagePlus size={20} />{files.length ? `${files.length} image(s)` : 'Add images'}
          <input type="file" accept="image/*" multiple hidden onChange={(e) => setFiles([...e.target.files].slice(0, 4))} />
        </label>
        <button className="btn" disabled={post.isPending || (!text.trim() && !files.length)} onClick={() => post.mutate()}>
          {post.isPending ? 'Posting…' : 'Post'}</button>
      </div>
    </div>)
}
export default function Feed() {
  const { user } = useAuth()
  const q = useInfiniteQuery({
    queryKey: ['feed'], initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase.rpc('get_feed', { p_limit: PAGE, p_offset: pageParam })
      if (error) throw error
      return data
    },
    getNextPageParam: (last, all) => (last.length === PAGE ? all.length * PAGE : undefined) })
  const posts = q.data?.pages.flat() ?? []
  const sentinelRef = useRef(null)

  useEffect(() => {
    const el = sentinelRef.current
    if (!el || !q.hasNextPage) return
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && q.hasNextPage && !q.isFetchingNextPage) {
          q.fetchNextPage()
        }
      },
      { rootMargin: '200px' }
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [q.hasNextPage, q.isFetchingNextPage, q.fetchNextPage])

  return (
    <main>
      <StoryBar />
      <Composer />
      {q.isLoading && <div className="m-4 h-24 animate-pulse rounded-2xl bg-ink/10 dark:bg-paper/10" />}
      {q.isError && <QueryError error={q.error} onRetry={() => q.refetch()} />}
      {q.isSuccess && !posts.length && <p className="p-8 text-center opacity-70">Nothing here yet. Write a post, or follow someone to fill your feed.</p>}
      {posts.map((p) => <PostCard key={p.id} post={{ ...p, author: { full_name: p.full_name, username: p.username } }} />)}
      {q.hasNextPage && (
        <div ref={sentinelRef} className="py-4 text-center">
          <button
            className="mx-auto block text-sm underline"
            disabled={q.isFetchingNextPage}
            onClick={() => q.fetchNextPage()}
          >
            {q.isFetchingNextPage ? 'Loading…' : 'Load more'}
          </button>
        </div>
      )}
    </main>)
}
