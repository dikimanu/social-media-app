import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { MapPin, MessageCircle, Pencil, MoreHorizontal, Ban, Flag } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useProfile, useProfilePosts, useToggleFollow } from '../hooks/useProfile'
import { useIsBlocked } from '../hooks/useChat'
import { useBlockUser, useUnblockUser } from '../hooks/useModeration'
import PostCard from '../components/PostCard'
import ReportModal from '../components/ReportModal'

const TABS = [
  { id: 'posts', label: 'Posts' },
  { id: 'media', label: 'Media' },
  { id: 'likes', label: 'Likes' },
]

export default function Profile() {
  const { username } = useParams()
  const { user } = useAuth()
  const [tab, setTab] = useState('posts')
  const [menuOpen, setMenuOpen] = useState(false)
  const [reporting, setReporting] = useState(false)

  useEffect(() => {
    setTab('posts')
    setMenuOpen(false)
  }, [username])
  const { data: profile, isLoading, isError } = useProfile(username)
  const { data: blocked } = useIsBlocked(profile?.id)
  const blockUser = useBlockUser()
  const unblockUser = useUnblockUser()
  const {
    data: postsData,
    isLoading: postsLoading,
    isError: postsIsError,
    error: postsError,
    refetch: refetchPosts,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = useProfilePosts(profile?.id, tab)
  const posts = postsData?.pages.flat() ?? []
  const toggleFollow = useToggleFollow()

  if (isLoading) {
    return (
      <div className="animate-pulse space-y-4 p-4">
        <div className="h-36 rounded-2xl bg-ink/10 dark:bg-paper/10" />
        <div className="h-20 w-20 rounded-full bg-ink/10 dark:bg-paper/10" />
        <div className="h-5 w-40 rounded bg-ink/10 dark:bg-paper/10" />
        <div className="h-4 w-64 rounded bg-ink/10 dark:bg-paper/10" />
      </div>
    )
  }

  if (isError || !profile) {
    return (
      <div className="p-8 text-center">
        <p className="font-semibold">Profile not found</p>
        <p className="mt-1 text-sm opacity-70">Check the username or return to your feed.</p>
        <Link to="/" className="btn mt-4 inline-block">Go home</Link>
      </div>
    )
  }

  const isOwn = user?.id === profile.id
  const initials = (profile.full_name || profile.username || '?').slice(0, 2).toUpperCase()

  return (
    <main>
      {/* Cover */}
      <div className="mx-2 mt-3 h-36 overflow-hidden rounded-3xl bg-gradient-to-r from-violet-600 to-pink-500 sm:mx-4 sm:h-52">
        {profile.cover_url && <img src={profile.cover_url} alt="" className="h-full w-full object-cover" />}
      </div>

      {/* Header info */}
      <div className="px-4 pb-4">
        <div className="relative -mt-10 flex items-end justify-between gap-2">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-paper bg-violet-100 shadow-lg dark:bg-violet-950 sm:h-28 sm:w-28 text-xl font-bold text-ping dark:border-ink">
            {profile.avatar_url ? (
              <img src={profile.avatar_url} alt={profile.username} className="h-full w-full object-cover" />
            ) : (
              initials
            )}
          </div>
          {isOwn ? (
            <Link to="/settings/profile" className="btn flex items-center gap-1.5 text-sm">
              <Pencil size={15} />
              Edit profile
            </Link>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to={`/messages/${profile.username}`}
                aria-label="Send message"
                className="rounded-full border border-ink/20 p-2 hover:bg-ink/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ping dark:border-paper/25 dark:hover:bg-paper/10"
              >
                <MessageCircle size={18} />
              </Link>
              <button
                onClick={() => toggleFollow.mutate({ targetId: profile.id, isFollowing: profile.is_following })}
                disabled={toggleFollow.isPending}
                className={`rounded-full px-5 py-2 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ping ${
                  profile.is_following
                    ? 'border border-ink/20 hover:bg-ink/5 dark:border-paper/25 dark:hover:bg-paper/10'
                    : 'bg-ping text-white'
                }`}
              >
                {profile.is_following ? 'Following' : 'Follow'}
              </button>
              <div className="relative">
                <button
                  aria-label="More options"
                  onClick={() => setMenuOpen((v) => !v)}
                  className="rounded-full border border-ink/20 p-2 hover:bg-ink/5 dark:border-paper/25 dark:hover:bg-paper/10"
                >
                  <MoreHorizontal size={18} />
                </button>
                {menuOpen && (
                  <div className="absolute right-0 z-10 mt-1 w-40 rounded-xl border border-ink/10 bg-paper p-1 shadow-lg dark:border-paper/15 dark:bg-ink">
                    <button
                      onClick={() => {
                        setMenuOpen(false)
                        if (blocked) unblockUser.mutate(profile.id)
                        else if (confirm(`Block @${profile.username}?`)) blockUser.mutate(profile.id)
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-ink/5 dark:hover:bg-paper/10"
                    >
                      <Ban size={14} /> {blocked ? 'Unblock' : 'Block'}
                    </button>
                    <button
                      onClick={() => {
                        setMenuOpen(false)
                        setReporting(true)
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-ink/5 dark:hover:bg-paper/10"
                    >
                      <Flag size={14} /> Report user
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="mt-3">
          <h1 className="text-xl font-bold">{profile.full_name || `@${profile.username}`}</h1>
          <p className="text-sm opacity-60">@{profile.username}</p>
          {profile.bio && <p className="mt-2 whitespace-pre-wrap text-sm">{profile.bio}</p>}
          {profile.location && (
            <p className="mt-1.5 flex items-center gap-1 text-xs opacity-60">
              <MapPin size={14} />
              {profile.location}
            </p>
          )}
        </div>

        <div className="mt-4 flex flex-wrap justify-around gap-3 rounded-2xl border border-ink/5 bg-white/80 p-3 text-sm shadow-sm dark:border-paper/10 dark:bg-paper/5">
          <span>
            <b>{profile.posts_count}</b> <span className="opacity-60">posts</span>
          </span>
          <Link to={`/u/${profile.username}/followers`} className="hover:underline">
            <b>{profile.followers_count}</b> <span className="opacity-60">followers</span>
          </Link>
          <Link to={`/u/${profile.username}/following`} className="hover:underline">
            <b>{profile.following_count}</b> <span className="opacity-60">following</span>
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div className="mx-2 flex border-b border-ink/10 dark:border-paper/15 sm:mx-4" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`flex-1 py-3 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-ping ${
              tab === t.id ? 'border-b-2 border-ping text-ping' : 'opacity-60 hover:opacity-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {postsLoading && (
        <div className="space-y-3 p-4">
          <div className="h-24 animate-pulse rounded-2xl bg-ink/10 dark:bg-paper/10" />
          <div className="h-24 animate-pulse rounded-2xl bg-ink/10 dark:bg-paper/10" />
        </div>
      )}

      {postsIsError && (
        <div className="m-4 rounded-2xl border border-ping/30 bg-ping/5 p-4 text-center text-sm">
          <p className="font-medium text-ping">{postsError?.message || 'Could not load posts'}</p>
          <button onClick={() => refetchPosts()} className="btn mt-3 text-xs">
            Retry
          </button>
        </div>
      )}

      {!postsLoading && !postsIsError && posts.length === 0 && (
        <p className="p-8 text-center text-sm opacity-70">
          {tab === 'posts' && (isOwn ? "You haven't posted yet." : 'No posts yet.')}
          {tab === 'media' && 'No photos posted yet.'}
          {tab === 'likes' && 'No liked posts yet.'}
        </p>
      )}

      {posts.map((p) => (
        <PostCard key={p.id} post={{ ...p, author: { full_name: p.full_name, username: p.username } }} />
      ))}

      {hasNextPage && (
        <button
          onClick={() => fetchNextPage()}
          disabled={isFetchingNextPage}
          className="mx-auto my-4 block text-sm underline"
        >
          {isFetchingNextPage ? 'Loading…' : 'Load more'}
        </button>
      )}
      {reporting && <ReportModal targetUserId={profile.id} onClose={() => setReporting(false)} />}
    </main>
  )
}
