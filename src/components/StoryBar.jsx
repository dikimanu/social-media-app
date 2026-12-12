import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useStories } from '../hooks/useStories'
import StoryViewer from './StoryViewer'

export default function StoryBar() {
  const { user } = useAuth()
  const { data: groups, isLoading, isError, error } = useStories()
  const [viewerIndex, setViewerIndex] = useState(null)

  const ownIndex = groups?.findIndex((g) => g.user_id === user?.id) ?? -1
  const otherGroups = groups?.filter((g) => g.user_id !== user?.id) ?? []

  return (
    <>
      <div className="flex gap-3 overflow-x-auto border-b border-ink/10 px-4 py-3 dark:border-paper/15">
        {/* Your story */}
        <div className="flex shrink-0 flex-col items-center gap-1">
          {ownIndex !== -1 ? (
            <button
              onClick={() => setViewerIndex(ownIndex)}
              className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-ping p-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ping"
              aria-label="View your story"
            >
              <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-ping/20 text-xs font-bold text-ping">
                {groups[ownIndex].avatar_url ? (
                  <img src={groups[ownIndex].avatar_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  'You'
                )}
              </div>
            </button>
          ) : (
            <Link
              to="/stories/create"
              aria-label="Create story"
              className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-dashed border-ink/30 text-ink/70 hover:border-ping hover:text-ping dark:border-paper/30 dark:text-paper/70"
            >
              <Plus size={22} />
            </Link>
          )}
          <span className="max-w-14 truncate text-[11px]">Your story</span>
        </div>

        {isLoading && (
          <>
            <div className="h-14 w-14 shrink-0 animate-pulse rounded-full bg-ink/10 dark:bg-paper/10" />
            <div className="h-14 w-14 shrink-0 animate-pulse rounded-full bg-ink/10 dark:bg-paper/10" />
          </>
        )}

        {otherGroups.map((g) => {
          const idx = groups.findIndex((x) => x.user_id === g.user_id)
          const initials = (g.full_name || g.username || '?').slice(0, 2).toUpperCase()
          return (
            <button
              key={g.user_id}
              onClick={() => setViewerIndex(idx)}
              className="flex shrink-0 flex-col items-center gap-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ping"
            >
              <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-ping p-0.5">
                <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-ping/20 text-xs font-bold text-ping">
                  {g.avatar_url ? (
                    <img src={g.avatar_url} alt={g.username} className="h-full w-full object-cover" />
                  ) : (
                    initials
                  )}
                </div>
              </div>
              <span className="max-w-14 truncate text-[11px]">{g.username}</span>
            </button>
          )
        })}
      </div>

      {isError && (
        <p className="border-b border-ink/10 px-4 py-2 text-xs text-ping dark:border-paper/15">
          {error?.message || 'Could not load stories'}
        </p>
      )}

      {viewerIndex !== null && groups?.length > 0 && (
        <StoryViewer groups={groups} initialGroupIndex={viewerIndex} onClose={() => setViewerIndex(null)} />
      )}
    </>
  )
}
