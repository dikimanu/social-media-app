import { useInfiniteQuery, useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import imageCompression from 'browser-image-compression'
import toast from 'react-hot-toast'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { extractStoragePath, validateCompressedSize, validateImageFile } from '../utils/fileValidation'

export function useMyProfile() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['my-profile', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', user.id).single()
      if (error) throw error
      return data
    },
  })
}

export function useProfile(username) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['profile', username],
    enabled: !!username,
    queryFn: async () => {
      const { data: profile, error } = await supabase.from('profiles').select('*').eq('username', username).single()
      if (error) throw error

      const [postsRes, followersRes, followingRes, followCheck] = await Promise.all([
        supabase.from('posts').select('*', { count: 'exact', head: true }).eq('user_id', profile.id),
        supabase.from('follows').select('*', { count: 'exact', head: true }).eq('following_id', profile.id),
        supabase.from('follows').select('*', { count: 'exact', head: true }).eq('follower_id', profile.id),
        user && user.id !== profile.id
          ? supabase.from('follows').select('follower_id').match({ follower_id: user.id, following_id: profile.id }).maybeSingle()
          : Promise.resolve({ data: null }),
      ])

      return {
        ...profile,
        posts_count: postsRes.count ?? 0,
        followers_count: followersRes.count ?? 0,
        following_count: followingRes.count ?? 0,
        is_following: !!followCheck.data,
      }
    },
  })
}

export function useProfilePosts(profileId, tab) {
  return useInfiniteQuery({
    queryKey: ['profile-posts', profileId, tab],
    enabled: !!profileId,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase.rpc('get_profile_posts', {
        p_user: profileId,
        p_tab: tab,
        p_limit: 10,
        p_offset: pageParam,
      })
      if (error) throw error
      return data ?? []
    },
    getNextPageParam: (last, all) => (last.length === 10 ? all.length * 10 : undefined),
  })
}

export function useToggleFollow() {
  const { user } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ targetId, isFollowing }) => {
      const { error } = isFollowing
        ? await supabase.from('follows').delete().match({ follower_id: user.id, following_id: targetId })
        : await supabase.from('follows').insert({ follower_id: user.id, following_id: targetId })
      if (error) throw error
    },
    onMutate: async ({ targetId, isFollowing }) => {
      await qc.cancelQueries({ queryKey: ['profile'] })
      await qc.cancelQueries({ queryKey: ['follow-list'] })
      await qc.cancelQueries({ queryKey: ['discover'] })

      const prevProfiles = qc.getQueriesData({ queryKey: ['profile'] })
      const prevLists = qc.getQueriesData({ queryKey: ['follow-list'] })
      const prevDiscover = qc.getQueriesData({ queryKey: ['discover'] })

      qc.setQueriesData({ queryKey: ['profile'] }, (old) => {
        if (!old || old.id !== targetId) return old
        return {
          ...old,
          is_following: !isFollowing,
          followers_count: Math.max(0, (old.followers_count ?? 0) + (isFollowing ? -1 : 1)),
        }
      })

      const updateList = (old) =>
        Array.isArray(old)
          ? old.map((u) => (u.id === targetId ? { ...u, is_following: !isFollowing } : u))
          : old

      qc.setQueriesData({ queryKey: ['follow-list'] }, updateList)
      qc.setQueriesData({ queryKey: ['discover'] }, updateList)

      return { prevProfiles, prevLists, prevDiscover }
    },
    onError: (e, _vars, ctx) => {
      toast.error(e.message)
      ctx?.prevProfiles?.forEach(([k, v]) => qc.setQueryData(k, v))
      ctx?.prevLists?.forEach(([k, v]) => qc.setQueryData(k, v))
      ctx?.prevDiscover?.forEach(([k, v]) => qc.setQueryData(k, v))
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['profile'] })
      qc.invalidateQueries({ queryKey: ['follow-list'] })
      qc.invalidateQueries({ queryKey: ['discover'] })
      qc.invalidateQueries({ queryKey: ['feed'] })
    },
  })
}

export function useDiscover(search) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['discover', user?.id, search],
    enabled: !!user,
    queryFn: async () => {
      const [blocksRes, followsRes] = await Promise.all([
        supabase.from('blocks').select('blocker_id, blocked_id').or(`blocker_id.eq.${user.id},blocked_id.eq.${user.id}`),
        supabase.from('follows').select('following_id').eq('follower_id', user.id),
      ])
      if (blocksRes.error) throw blocksRes.error
      if (followsRes.error) throw followsRes.error

      const blockedSet = new Set([user.id])
      for (const b of blocksRes.data ?? []) {
        blockedSet.add(b.blocker_id)
        blockedSet.add(b.blocked_id)
      }
      const followingSet = new Set((followsRes.data ?? []).map((f) => f.following_id))

      const trimmed = search.trim().replace(/^@+/, '').replace(/[,()"\\]/g, '')
      let data = []
      if (trimmed) {
        const escaped = trimmed.replace(/[%_]/g, (c) => `\\${c}`)
        const { data: rows, error } = await supabase
          .from('profiles')
          .select('*')
          .or(`username.ilike.%${escaped}%,full_name.ilike.%${escaped}%`)
          .limit(30)
        if (error) throw error
        data = (rows ?? []).filter((p) => !blockedSet.has(p.id))
      } else {
        const { data: rows, error } = await supabase
          .from('profiles')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(40)
        if (error) throw error
        data = (rows ?? []).filter((p) => !blockedSet.has(p.id) && !followingSet.has(p.id)).slice(0, 20)
      }

      return data.map((p) => ({ ...p, is_following: followingSet.has(p.id) }))
    },
  })
}

export function useFollowList(username, type) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['follow-list', username, type],
    enabled: !!username,
    queryFn: async () => {
      const { data: profile, error: pErr } = await supabase.from('profiles').select('id').eq('username', username).single()
      if (pErr) throw pErr

      const isFollowers = type === 'followers'
      const { data, error } = await supabase
        .from('follows')
        .select(isFollowers ? 'profiles!follows_follower_id_fkey(*)' : 'profiles!follows_following_id_fkey(*)')
        .eq(isFollowers ? 'following_id' : 'follower_id', profile.id)
      if (error) throw error

      const list = (data ?? []).map((r) => r.profiles).filter(Boolean)
      if (!user || !list.length) return list.map((p) => ({ ...p, is_following: false }))

      const { data: myFollows } = await supabase
        .from('follows')
        .select('following_id')
        .eq('follower_id', user.id)
        .in('following_id', list.map((p) => p.id))
      const followingSet = new Set((myFollows ?? []).map((f) => f.following_id))
      return list.map((p) => ({ ...p, is_following: followingSet.has(p.id) }))
    },
  })
}

export function useUpdateProfile() {
  const { user } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ username, full_name, bio, location, avatarFile, coverFile }) => {
      const cleanUsername = username.trim().toLowerCase()
      if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
        throw new Error('Username must be 3–20 lowercase letters, numbers, or _')
      }
      const updates = {
        username: cleanUsername,
        full_name: full_name.trim(),
        bio: bio.trim(),
        location: location.trim(),
      }

      let oldAvatar = null
      let oldCover = null
      let newAvatarPath = null
      let newCoverPath = null
      if (avatarFile || coverFile) {
        const { data: current } = await supabase.from('profiles').select('avatar_url, cover_url').eq('id', user.id).single()
        oldAvatar = current?.avatar_url
        oldCover = current?.cover_url
      }

      try {
        if (avatarFile) {
          validateImageFile(avatarFile)
          const small = await imageCompression(avatarFile, { maxSizeMB: 0.3, maxWidthOrHeight: 400, fileType: 'image/webp', useWebWorker: false })
          validateCompressedSize(small, 1)
          const path = `${user.id}/${crypto.randomUUID()}.webp`
          const { error } = await supabase.storage.from('avatars').upload(path, small, { contentType: 'image/webp' })
          if (error) throw error
          newAvatarPath = path
          updates.avatar_url = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl
        }

        if (coverFile) {
          validateImageFile(coverFile)
          const small = await imageCompression(coverFile, { maxSizeMB: 0.6, maxWidthOrHeight: 1280, fileType: 'image/webp', useWebWorker: false })
          validateCompressedSize(small, 2)
          const path = `${user.id}/${crypto.randomUUID()}.webp`
          const { error } = await supabase.storage.from('covers').upload(path, small, { contentType: 'image/webp' })
          if (error) throw error
          newCoverPath = path
          updates.cover_url = supabase.storage.from('covers').getPublicUrl(path).data.publicUrl
        }

        const { error } = await supabase.from('profiles').update(updates).eq('id', user.id)
        if (error) {
          if (error.code === '23505') throw new Error('That username is taken')
          throw error
        }
      } catch (err) {
        if (newAvatarPath) {
          try { await supabase.storage.from('avatars').remove([newAvatarPath]) } catch {}
        }
        if (newCoverPath) {
          try { await supabase.storage.from('covers').remove([newCoverPath]) } catch {}
        }
        throw err
      }

      if (avatarFile && oldAvatar) {
        const oldPath = extractStoragePath(oldAvatar, 'avatars')
        if (oldPath) await supabase.storage.from('avatars').remove([oldPath])
      }
      if (coverFile && oldCover) {
        const oldPath = extractStoragePath(oldCover, 'covers')
        if (oldPath) await supabase.storage.from('covers').remove([oldPath])
      }

      return cleanUsername
    },
    onSuccess: () => {
      toast.success('Profile updated')
      qc.invalidateQueries({ queryKey: ['my-profile'] })
      qc.invalidateQueries({ queryKey: ['profile'] })
    },
    onError: (e) => toast.error(e.message),
  })
}
