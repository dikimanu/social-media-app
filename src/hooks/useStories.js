import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import imageCompression from 'browser-image-compression'
import toast from 'react-hot-toast'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { validateCompressedSize, validateImageFile } from '../utils/fileValidation'

export function useStories() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['stories', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data: follows } = await supabase
        .from('follows')
        .select('following_id')
        .eq('follower_id', user.id)

      const allowedIds = [user.id, ...(follows ?? []).map((f) => f.following_id)]
      const { data, error } = await supabase
        .from('stories')
        .select('*, profiles(id, username, full_name, avatar_url)')
        .in('user_id', allowedIds)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: true })

      if (error) throw error

      const groups = new Map()
      for (const s of data ?? []) {
        const p = s.profiles
        if (!p) continue
        if (!groups.has(p.id)) {
          groups.set(p.id, {
            user_id: p.id,
            username: p.username,
            full_name: p.full_name,
            avatar_url: p.avatar_url,
            stories: [],
          })
        }
        groups.get(p.id).stories.push(s)
      }

      const list = Array.from(groups.values())
      list.sort((a, b) => (a.user_id === user.id ? -1 : b.user_id === user.id ? 1 : 0))
      return list
    },
  })
}

export function useCreateStory() {
  const { user } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ type, content, bgColor, file }) => {
      let mediaUrl = null

      if (type === 'image' && file) {
        validateImageFile(file)
        const small = await imageCompression(file, {
          maxSizeMB: 0.6,
          maxWidthOrHeight: 1080,
          fileType: 'image/webp',
          useWebWorker: true,
        })
        validateCompressedSize(small, 5)
        const path = `${user.id}/${crypto.randomUUID()}.webp`
        const { error } = await supabase.storage.from('stories').upload(path, small, { contentType: 'image/webp' })
        if (error) throw error
        mediaUrl = supabase.storage.from('stories').getPublicUrl(path).data.publicUrl
      } else if (type === 'video' && file) {
        if (file.size > 5 * 1024 * 1024) {
          throw new Error('Video must be 5 MB or smaller')
        }
        const path = `${user.id}/${crypto.randomUUID()}.mp4`
        const { error } = await supabase.storage.from('stories').upload(path, file, { contentType: file.type || 'video/mp4' })
        if (error) throw error
        mediaUrl = supabase.storage.from('stories').getPublicUrl(path).data.publicUrl
      }

      const { error } = await supabase.from('stories').insert({
        user_id: user.id,
        type,
        content: type === 'text' ? content.trim() : null,
        bg_color: type === 'text' ? bgColor : null,
        media_url: mediaUrl,
      })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Story posted')
      qc.invalidateQueries({ queryKey: ['stories'] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useDeleteStory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (story) => {
      if (story.media_url) {
        const marker = '/storage/v1/object/public/stories/'
        const idx = story.media_url.indexOf(marker)
        if (idx !== -1) {
          const path = story.media_url.slice(idx + marker.length)
          await supabase.storage.from('stories').remove([path])
        }
      }
      const { error } = await supabase.from('stories').delete().eq('id', story.id)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Story deleted')
      qc.invalidateQueries({ queryKey: ['stories'] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useRecordStoryView() {
  const { user } = useAuth()
  return useMutation({
    mutationFn: async (story) => {
      if (!user || story.user_id === user.id) return
      const { error } = await supabase.from('story_views').insert({
        story_id: story.id,
        viewer_id: user.id,
      })
      if (error && error.code !== '23505') throw error
    },
  })
}

export function useStoryViewers(storyId, enabled) {
  return useQuery({
    queryKey: ['story-viewers', storyId],
    enabled: !!storyId && !!enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('story_views')
        .select('profiles(id, username, full_name, avatar_url)')
        .eq('story_id', storyId)
      if (error) throw error
      return (data ?? []).map((r) => r.profiles).filter(Boolean)
    },
  })
}
