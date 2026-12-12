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
  return useQuery({
    queryKey: ['saved-posts', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data: bookmarkRows, error: bErr } = await supabase
        .from('bookmarks')
        .select('post_id')
        .eq('user_id', user.id)
        .order('post_id', { ascending: false })
      if (bErr) throw bErr

      const postIds = (bookmarkRows ?? []).map((b) => b.post_id).filter(Boolean)
      if (!postIds.length) return []

      const { data: postRows, error: pErr } = await supabase
        .from('posts')
        .select('*')
        .in('id', postIds)
      if (pErr) throw pErr

      const rows = postRows ?? []
      if (!rows.length) return []

      const userIds = [...new Set(rows.map((p) => p.user_id))]
      const [profilesRes, likesRes, myLikesRes, commentsRes] = await Promise.all([
        supabase.from('profiles').select('id, username, full_name, avatar_url').in('id', userIds),
        supabase.from('likes').select('post_id').in('post_id', postIds),
        supabase.from('likes').select('post_id').eq('user_id', user.id).in('post_id', postIds),
        supabase.from('comments').select('post_id').in('post_id', postIds),
      ])
      if (profilesRes.error) throw profilesRes.error
      if (likesRes.error) throw likesRes.error
      if (myLikesRes.error) throw myLikesRes.error
      if (commentsRes.error) throw commentsRes.error

      const profileMap = {}
      for (const pr of profilesRes.data ?? []) profileMap[pr.id] = pr
      const likeCounts = {}
      for (const l of likesRes.data ?? []) likeCounts[l.post_id] = (likeCounts[l.post_id] || 0) + 1
      const commentCounts = {}
      for (const c of commentsRes.data ?? []) commentCounts[c.post_id] = (commentCounts[c.post_id] || 0) + 1
      const likedSet = new Set((myLikesRes.data ?? []).map((l) => l.post_id))

      const postMap = {}
      for (const p of rows) {
        const pr = profileMap[p.user_id]
        postMap[p.id] = {
          ...p,
          username: pr?.username,
          full_name: pr?.full_name,
          avatar_url: pr?.avatar_url,
          like_count: likeCounts[p.id] || 0,
          comment_count: commentCounts[p.id] || 0,
          liked: likedSet.has(p.id),
          saved: true,
        }
      }

      return postIds.map((id) => postMap[id]).filter(Boolean)
    },
  })
}
