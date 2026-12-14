import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'

export function useNotifications() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['notifications', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('notifications')
        .select('*, actor:profiles!notifications_actor_id_fkey(username, full_name, avatar_url)')
        .eq('user_id', user.id)
        .neq('type', 'message')
        .order('created_at', { ascending: false })
        .limit(50)
      if (error) throw error
      return data ?? []
    },
  })
}

export function useUnreadNotificationsCount() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['unread-notifications', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { count, error } = await supabase
        .from('notifications')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('read', false)
        .neq('type', 'message')
      if (error) throw error
      return count ?? 0
    },
  })
}

export function useMarkNotificationRead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id) => {
      const { error } = await supabase.from('notifications').update({ read: true }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] })
      qc.invalidateQueries({ queryKey: ['unread-notifications'] })
    },
  })
}

export function useMarkAllNotificationsRead() {
  const { user } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from('notifications')
        .update({ read: true })
        .eq('user_id', user.id)
        .eq('read', false)
        .neq('type', 'message')
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('All notifications marked as read')
      qc.invalidateQueries({ queryKey: ['notifications'] })
      qc.invalidateQueries({ queryKey: ['unread-notifications'] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useNotificationsRealtime() {
  const { user } = useAuth()
  const qc = useQueryClient()

  useEffect(() => {
    if (!user) return
    const ch = supabase
      .channel(`notifications:${user.id}:${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
        (payload) => {
          qc.invalidateQueries({ queryKey: ['notifications'] })
          qc.invalidateQueries({ queryKey: ['unread-notifications'] })
          qc.invalidateQueries({ queryKey: ['unread-messages'] })
          qc.invalidateQueries({ queryKey: ['conversations'] })
          const type = payload.new?.type
          if (type === 'message') return
          const labels = {
            like: 'Someone liked your post',
            comment: 'Someone commented on your post',
            follow: 'You have a new follower',
          }
          toast(labels[type] || 'New notification')
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(ch)
    }
  }, [user?.id])
}

export function useMessagesRealtime() {
  const { user } = useAuth()
  const qc = useQueryClient()
  useEffect(() => {
    if (!user) return
    const ch = supabase
      .channel(`messages-global:${user.id}:${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `receiver_id=eq.${user.id}` },
        () => {
          qc.invalidateQueries({ queryKey: ['unread-messages'] })
          qc.invalidateQueries({ queryKey: ['conversations'] })
          if (!window.location.pathname.startsWith('/messages/')) toast('New message')
        }
      )
      .subscribe()
    return () => {
      supabase.removeChannel(ch)
    }
  }, [user?.id])
}
