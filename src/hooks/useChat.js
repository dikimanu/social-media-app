import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import imageCompression from 'browser-image-compression'
import toast from 'react-hot-toast'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { validateCompressedSize, validateImageFile } from '../utils/fileValidation'

const CHAT_PAGE = 25

export function useConversations() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['conversations', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_conversations')
      if (error) throw error
      return data ?? []
    },
  })
}

export function useUnreadMessagesCount() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['unread-messages', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { count, error } = await supabase
        .from('messages')
        .select('*', { count: 'exact', head: true })
        .eq('receiver_id', user.id)
        .eq('seen', false)
      if (error) throw error
      return count ?? 0
    },
  })
}

export function useIsBlocked(otherId) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['is-blocked', user?.id, otherId],
    enabled: !!user && !!otherId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('blocks')
        .select('blocker_id')
        .or(`and(blocker_id.eq.${user.id},blocked_id.eq.${otherId}),and(blocker_id.eq.${otherId},blocked_id.eq.${user.id})`)
        .limit(1)
      if (error) throw error
      return (data?.length ?? 0) > 0
    },
  })
}

export function useChatMessages(otherId) {
  const { user } = useAuth()
  return useInfiniteQuery({
    queryKey: ['chat', user?.id, otherId],
    enabled: !!user && !!otherId,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .or(`and(sender_id.eq.${user.id},receiver_id.eq.${otherId}),and(sender_id.eq.${otherId},receiver_id.eq.${user.id})`)
        .order('created_at', { ascending: false })
        .range(pageParam, pageParam + CHAT_PAGE - 1)
      if (error) throw error

      const rows = data ?? []
      const withUrls = await Promise.all(
        rows.map(async (m) => {
          if (!m.image_url) return m
          const { data: signed } = await supabase.storage.from('messages').createSignedUrl(m.image_url, 3600)
          return { ...m, signed_image_url: signed?.signedUrl || null }
        })
      )
      return withUrls
    },
    getNextPageParam: (last, all) => (last.length === CHAT_PAGE ? all.length * CHAT_PAGE : undefined),
  })
}

export function useSendMessage(otherId) {
  const { user } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ content, file }) => {
      let imagePath = null
      if (file) {
        validateImageFile(file)
        const small = await imageCompression(file, {
          maxSizeMB: 0.4,
          maxWidthOrHeight: 1280,
          fileType: 'image/webp',
          useWebWorker: true,
        })
        validateCompressedSize(small, 1)
        imagePath = `${user.id}/${crypto.randomUUID()}.webp`
        const { error } = await supabase.storage.from('messages').upload(imagePath, small, { contentType: 'image/webp' })
        if (error) throw error
      }

      const { error } = await supabase.from('messages').insert({
        sender_id: user.id,
        receiver_id: otherId,
        content: content.trim(),
        image_url: imagePath,
      })
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['chat', user?.id, otherId] })
      qc.invalidateQueries({ queryKey: ['conversations'] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useMarkSeen(otherId) {
  const { user } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      if (!user || !otherId) return
      const { error } = await supabase
        .from('messages')
        .update({ seen: true })
        .eq('sender_id', otherId)
        .eq('receiver_id', user.id)
        .eq('seen', false)
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['conversations'] })
      qc.invalidateQueries({ queryKey: ['unread-messages'] })
    },
  })
}
