import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'

const COMMENTS_PAGE = 15

export function usePost(postId) {
  return useQuery({
    queryKey: ['post', postId],
    enabled: !!postId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_post', { p_id: postId })
      if (error) throw error
      return data?.[0] ?? null
    },
  })
}

export function useComments(postId) {
  return useInfiniteQuery({
    queryKey: ['comments', postId],
    enabled: !!postId,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase
        .from('comments')
        .select('*, profiles(username, full_name, avatar_url)')
        .eq('post_id', postId)
        .order('created_at', { ascending: true })
        .range(pageParam, pageParam + COMMENTS_PAGE - 1)
      if (error) throw error
      return data ?? []
    },
    getNextPageParam: (last, all) => (last.length === COMMENTS_PAGE ? all.length * COMMENTS_PAGE : undefined),
  })
}

export function useAddComment(postId) {
  const { user } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (content) => {
      const { error } = await supabase.from('comments').insert({
        post_id: postId,
        user_id: user.id,
        content: content.trim(),
      })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Comment added')
      qc.invalidateQueries({ queryKey: ['comments', postId] })
      qc.invalidateQueries({ queryKey: ['post', postId] })
      qc.invalidateQueries({ queryKey: ['feed'] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useDeleteComment(postId) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (commentId) => {
      const { error } = await supabase.from('comments').delete().eq('id', commentId)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Comment deleted')
      qc.invalidateQueries({ queryKey: ['comments', postId] })
      qc.invalidateQueries({ queryKey: ['post', postId] })
      qc.invalidateQueries({ queryKey: ['feed'] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useSavedPosts() {
  const { user } = useAuth()
  return useInfiniteQuery({
    queryKey: ['saved-posts', user?.id],
    enabled: !!user,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase.rpc('get_saved_posts', {
        p_limit: 10,
        p_offset: pageParam,
      })
      if (error) throw error
      return data ?? []
    },
    getNextPageParam: (last, all) => (last.length === 10 ? all.length * 10 : undefined),
  })
}
