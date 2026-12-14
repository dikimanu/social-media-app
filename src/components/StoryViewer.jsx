import { useCallback, useEffect, useRef, useState } from 'react'
import { X, Trash2, Eye } from 'lucide-react'
import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'
import { useAuth } from '../context/AuthContext'
import { useDeleteStory, useRecordStoryView, useStoryViewers } from '../hooks/useStories'

dayjs.extend(relativeTime)

export default function StoryViewer({ groups, initialGroupIndex, onClose }) {
  const { user } = useAuth()
  const [groupIdx, setGroupIdx] = useState(initialGroupIndex)
  const [storyIdx, setStoryIdx] = useState(0)
  const [paused, setPaused] = useState(false)
  const [progress, setProgress] = useState(0)
  const [durationMs, setDurationMs] = useState(5000)
  const [showViewers, setShowViewers] = useState(false)
  const videoRef = useRef(null)
  const holdStartRef = useRef(0)

  const { mutate: recordStoryView } = useRecordStoryView()
  const deleteStory = useDeleteStory()

  const group = groups[groupIdx]
  const story = group?.stories[storyIdx]
  const isOwn = story?.user_id === user?.id
  const { data: viewers } = useStoryViewers(story?.id, isOwn && showViewers)

  const next = useCallback(() => {
    setProgress(0)
    if (!group) return onClose()
    if (storyIdx + 1 < group.stories.length) {
      setStoryIdx(storyIdx + 1)
    } else if (groupIdx + 1 < groups.length) {
      setGroupIdx(groupIdx + 1)
      setStoryIdx(0)
    } else {
      onClose()
    }
  }, [group, storyIdx, groupIdx, groups.length, onClose])

  const prev = useCallback(() => {
    if (storyIdx > 0) {
      setProgress(0)
      setStoryIdx(storyIdx - 1)
    } else if (groupIdx > 0) {
      setProgress(0)
      const prevGroup = groups[groupIdx - 1]
      setGroupIdx(groupIdx - 1)
      setStoryIdx(prevGroup.stories.length - 1)
    }
  }, [storyIdx, groupIdx, groups])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') next()
      if (e.key === 'ArrowLeft') prev()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, next, prev])

  useEffect(() => {
    if (!story) return
    setProgress(0)
    setShowViewers(false)
    setDurationMs(story.type === 'video' ? 15000 : 5000)
    recordStoryView(story)
  }, [story?.id, recordStoryView])

  useEffect(() => {
    if (!story || paused || showViewers) return
    const step = 50
    const id = setInterval(() => {
      setProgress((p) => Math.min(100, p + (step / durationMs) * 100))
    }, step)
    return () => clearInterval(id)
  }, [story?.id, paused, showViewers, durationMs])

  useEffect(() => {
    if (progress >= 100) next()
  }, [progress, next])

  if (!group || !story) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black text-white"
      role="dialog"
      aria-modal="true"
      aria-label="Story viewer"
    >
      <div className="relative flex h-full w-full max-w-md flex-col overflow-hidden bg-ink">
        {/* Progress bars */}
        <div className="absolute inset-x-0 top-0 z-20 flex gap-1 p-3">
          {group.stories.map((s, i) => (
            <div key={s.id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30">
              <div
                className="h-full bg-white transition-all duration-75"
                style={{
                  width: i < storyIdx ? '100%' : i === storyIdx ? `${progress}%` : '0%',
                }}
              />
            </div>
          ))}
        </div>

        {/* Header */}
        <div className="absolute inset-x-0 top-5 z-20 flex items-center justify-between px-4 py-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-ping/30 text-xs font-bold">
              {group.avatar_url ? (
                <img src={group.avatar_url} alt={group.username} className="h-full w-full object-cover" />
              ) : (
                (group.full_name || group.username || '?').slice(0, 2).toUpperCase()
              )}
            </div>
            <div>
              <p className="text-sm font-semibold leading-tight">{group.full_name || `@${group.username}`}</p>
              <p className="text-[11px] opacity-75">{dayjs(story.created_at).fromNow()}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isOwn && (
              <button
                aria-label="Delete story"
                onClick={async () => {
                  try {
                    await deleteStory.mutateAsync(story)
                    onClose()
                  } catch {
                    // handled by mutation onError
                  }
                }}
                className="rounded-full bg-black/40 p-2 hover:bg-black/60"
              >
                <Trash2 size={18} />
              </button>
            )}
            <button aria-label="Close story viewer" onClick={onClose} className="rounded-full bg-black/40 p-2 hover:bg-black/60">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Story content */}
        <div
          className="relative flex flex-1 items-center justify-center select-none"
          onPointerDown={() => {
            holdStartRef.current = Date.now()
            setPaused(true)
            videoRef.current?.pause()
          }}
          onPointerUp={() => {
            setPaused(false)
            videoRef.current?.play().catch(() => {})
          }}
          onPointerCancel={() => {
            setPaused(false)
            videoRef.current?.play().catch(() => {})
          }}
          onPointerLeave={() => {
            setPaused(false)
            videoRef.current?.play().catch(() => {})
          }}
        >
          {story.type === 'text' && (
            <div
              className="flex h-full w-full items-center justify-center p-8 text-center text-2xl font-bold"
              style={{ backgroundColor: story.bg_color || '#ff4d6d' }}
            >
              <p className="whitespace-pre-wrap break-words">{story.content}</p>
            </div>
          )}

          {story.type === 'image' && (
            <img src={story.media_url} alt="" className="max-h-full w-full object-contain" />
          )}

          {story.type === 'video' && (
            <video
              ref={videoRef}
              src={story.media_url}
              autoPlay
              muted
              playsInline
              onLoadedMetadata={(e) => {
                const dur = e.currentTarget.duration
                if (dur && Number.isFinite(dur)) setDurationMs(dur * 1000)
              }}
              className="max-h-full w-full object-contain"
            />
          )}

          {/* Tap zones */}
          <button
            aria-label="Previous story"
            onClick={(e) => {
              e.stopPropagation()
              if (Date.now() - holdStartRef.current > 200) return
              prev()
            }}
            className="absolute inset-y-16 left-0 w-1/3"
          />
          <button
            aria-label="Next story"
            onClick={(e) => {
              e.stopPropagation()
              if (Date.now() - holdStartRef.current > 200) return
              next()
            }}
            className="absolute inset-y-16 right-0 w-1/3"
          />
        </div>

        {/* Own story viewers */}
        {isOwn && (
          <div className="z-20 border-t border-white/15 bg-black/70 px-4 py-3">
            <button
              onClick={() => setShowViewers((v) => !v)}
              className="flex items-center gap-2 text-xs font-semibold"
            >
              <Eye size={16} />
              {showViewers ? 'Hide viewers' : 'Viewers'}
            </button>
            {showViewers && (
              <div className="mt-2 max-h-36 space-y-1.5 overflow-y-auto text-xs">
                {!viewers?.length && <p className="opacity-70">No viewers yet.</p>}
                {viewers?.map((v) => (
                  <div key={v.id} className="flex items-center gap-2">
                    <span className="font-semibold">{v.full_name || `@${v.username}`}</span>
                    <span className="opacity-60">@{v.username}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
