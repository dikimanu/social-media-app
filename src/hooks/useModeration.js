import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'

export function useBlockedAccounts() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['blocked-accounts', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('blocks')
        .select('blocked_id, profiles!blocks_blocked_id_fkey(id, username, full_name, avatar_url)')
        .eq('blocker_id', user.id)
      if (error) throw error
      return (data ?? []).map((r) => r.profiles).filter(Boolean)
    },
  })
}

export function useBlockUser() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (targetId) => {
      const { error } = await supabase.rpc('block_user', { p_target: targetId })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('User blocked')
      qc.invalidateQueries({ queryKey: ['feed'] })
      qc.invalidateQueries({ queryKey: ['profile'] })
      qc.invalidateQueries({ queryKey: ['discover'] })
      qc.invalidateQueries({ queryKey: ['blocked-accounts'] })
      qc.invalidateQueries({ queryKey: ['is-blocked'] })
      qc.invalidateQueries({ queryKey: ['conversations'] })
      qc.invalidateQueries({ queryKey: ['stories'] })
      qc.invalidateQueries({ queryKey: ['unread-messages'] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useUnblockUser() {
  const { user } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (targetId) => {
      const { error } = await supabase.from('blocks').delete().match({ blocker_id: user.id, blocked_id: targetId })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('User unblocked')
      qc.invalidateQueries({ queryKey: ['blocked-accounts'] })
      qc.invalidateQueries({ queryKey: ['profile'] })
      qc.invalidateQueries({ queryKey: ['discover'] })
      qc.invalidateQueries({ queryKey: ['is-blocked'] })
      qc.invalidateQueries({ queryKey: ['conversations'] })
      qc.invalidateQueries({ queryKey: ['stories'] })
      qc.invalidateQueries({ queryKey: ['unread-messages'] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useReport() {
  const { user } = useAuth()
  return useMutation({
    mutationFn: async ({ targetUserId, postId = null, reason }) => {
      const { error } = await supabase.from('reports').insert({
        reporter_id: user.id,
        target_user_id: targetUserId,
        post_id: postId,
        reason: reason.trim(),
      })
      if (error) throw error
    },
    onSuccess: () => toast.success('Report submitted'),
    onError: (e) => toast.error(e.message),
  })
}
