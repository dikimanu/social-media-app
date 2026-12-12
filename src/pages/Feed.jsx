import { useState } from 'react'
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ImagePlus } from 'lucide-react'
import imageCompression from 'browser-image-compression'
import toast from 'react-hot-toast'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { validateCompressedSize, validateImageFile } from '../utils/fileValidation'
import PostCard from '../components/PostCard'
import StoryBar from '../components/StoryBar'
const PAGE = 10
function Composer() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const [files, setFiles] = useState([])
  const post = useMutation({
    mutationFn: async () => {
      const urls = []
      for (const file of files) {
        validateImageFile(file)
        const small = await imageCompression(file, { maxSizeMB: 0.3, maxWidthOrHeight: 1280, fileType: 'image/webp', useWebWorker: true })
        validateCompressedSize(small, 1)
        const path = `${user.id}/${crypto.randomUUID()}.webp`
        const { error } = await supabase.storage.from('posts').upload(path, small, { contentType: 'image/webp' })
        if (error) throw error
        urls.push(supabase.storage.from('posts').getPublicUrl(path).data.publicUrl)
      }
      const { error } = await supabase.from('posts').insert({ user_id: user.id, content: text.trim(), image_urls: urls })
      if (error) throw error
    },
    onSuccess: () => { setText(''); setFiles([]); qc.invalidateQueries({ queryKey: ['feed'] }) },
    onError: (e) => toast.error(e.message) })
  return (
    <div className="border-b border-ink/10 p-4 dark:border-paper/15">
      <textarea className="input" rows={3} maxLength={2000} placeholder="What's pinging?" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="mt-2 flex items-center justify-between">
        <label className="flex cursor-pointer items-center gap-1 text-sm">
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
  return (
    <main>
      <StoryBar />
      <Composer />
      {q.isLoading && <div className="m-4 h-24 animate-pulse rounded-2xl bg-ink/10 dark:bg-paper/10" />}
      {!q.isLoading && !posts.length && <p className="p-8 text-center opacity-70">Nothing here yet. Write a post, or follow someone to fill your feed.</p>}
      {posts.map((p) => <PostCard key={p.id} post={{ ...p, author: { full_name: p.full_name, username: p.username } }} />)}
      {q.hasNextPage && <button className="mx-auto my-4 block underline" onClick={() => q.fetchNextPage()}>Load more</button>}
    </main>)
}
