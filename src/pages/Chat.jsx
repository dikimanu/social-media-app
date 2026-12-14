import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ImagePlus, Send } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import dayjs from 'dayjs'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useProfile } from '../hooks/useProfile'
import { useChatMessages, useIsBlocked, useMarkSeen, useSendMessage } from '../hooks/useChat'
import QueryError from '../components/QueryError'

export default function Chat() {
  const { username } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const qc = useQueryClient()

  const { data: other, isLoading: profileLoading, isError: profileError } = useProfile(username)
  const unavailable = profileError || (!profileLoading && !other)
  const { data: blocked } = useIsBlocked(other?.id)
  const messagesQuery = useChatMessages(other?.id)
  const sendMessage = useSendMessage(other?.id)
  const markSeen = useMarkSeen(other?.id)

  const [text, setText] = useState('')
  const [file, setFile] = useState(null)
  const [otherTyping, setOtherTyping] = useState(false)
  const bottomRef = useRef(null)
  const typingTimer = useRef(null)
  const lastTypingSent = useRef(0)
  const lastNewestId = useRef(null)
  const channelRef = useRef(null)

  const messages = (messagesQuery.data?.pages.flat() ?? []).slice().reverse()
  const newestId = messages[messages.length - 1]?.id ?? null
  const hasUnseen = messages.some((m) => m.sender_id === other?.id && !m.seen)

  useEffect(() => {
    if (other?.id && hasUnseen) markSeen.mutate()
  }, [other?.id, hasUnseen])

  useEffect(() => {
    if (newestId && newestId !== lastNewestId.current) {
      lastNewestId.current = newestId
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [newestId])

  useEffect(() => {
    if (!user || !other?.id) return
    const room = [user.id, other.id].sort().join(':')
    const ch = supabase
      .channel(`chat:${room}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `receiver_id=eq.${user.id}` },
        (payload) => {
          if (payload.new.sender_id === other.id) {
            qc.invalidateQueries({ queryKey: ['chat', user.id, other.id] })
            qc.invalidateQueries({ queryKey: ['conversations'] })
            if (document.visibilityState === 'visible') markSeen.mutate()
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'messages', filter: `sender_id=eq.${user.id}` },
        (payload) => {
          if (payload.new.receiver_id === other.id) {
            qc.invalidateQueries({ queryKey: ['chat', user.id, other.id] })
          }
        }
      )
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (payload?.userId === other.id) {
          setOtherTyping(true)
          clearTimeout(typingTimer.current)
          typingTimer.current = setTimeout(() => setOtherTyping(false), 2000)
        }
      })
      .subscribe()

    channelRef.current = ch
    return () => {
      clearTimeout(typingTimer.current)
      supabase.removeChannel(ch)
    }
  }, [user?.id, other?.id])

  const handleTyping = (val) => {
    setText(val)
    const now = Date.now()
    if (now - lastTypingSent.current >= 1000) {
      lastTypingSent.current = now
      channelRef.current?.send({
        type: 'broadcast',
        event: 'typing',
        payload: { userId: user?.id },
      })
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!other?.id || (!text.trim() && !file) || blocked || unavailable) return
    try {
      await sendMessage.mutateAsync({ content: text, file })
      setText('')
      setFile(null)
    } catch {
      // handled by mutation onError
    }
  }

  const lastOwnIdx = messages.map((m) => m.sender_id === user?.id).lastIndexOf(true)

  return (
    <main className="flex h-[calc(100dvh-8.75rem)] flex-col md:h-[calc(100dvh-2rem)]">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-ink/10 px-4 py-3 dark:border-paper/15">
        <button
          aria-label="Go back"
          onClick={() => navigate('/messages')}
          className="rounded-lg p-1.5 hover:bg-ink/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ping dark:hover:bg-paper/10"
        >
          <ArrowLeft size={20} />
        </button>
        {profileLoading ? (
          <div className="h-5 w-32 animate-pulse rounded bg-ink/10 dark:bg-paper/10" />
        ) : (
          <Link to={`/u/${username}`} className="font-bold hover:underline">
            {other?.full_name || `@${username}`}
          </Link>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-2 overflow-y-auto p-4">
        {messagesQuery.hasNextPage && (
          <button
            onClick={() => messagesQuery.fetchNextPage()}
            className="mx-auto mb-2 block text-xs underline opacity-70"
            disabled={messagesQuery.isFetchingNextPage}
          >
            {messagesQuery.isFetchingNextPage ? 'Loading…' : 'Load older messages'}
          </button>
        )}

        {messagesQuery.isLoading && (
          <div className="space-y-2">
            <div className="h-10 w-48 animate-pulse rounded-2xl bg-ink/10 dark:bg-paper/10" />
            <div className="ml-auto h-10 w-48 animate-pulse rounded-2xl bg-ink/10 dark:bg-paper/10" />
          </div>
        )}

        {messagesQuery.isError && <QueryError error={messagesQuery.error} onRetry={() => messagesQuery.refetch()} />}

        {messagesQuery.isSuccess && messages.length === 0 && (
          <p className="p-8 text-center text-sm opacity-60">No messages yet. Say hello!</p>
        )}

        {messages.map((m, i) => {
          const isOwn = m.sender_id === user?.id
          return (
            <div key={m.id} className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}>
              <div
                className={`max-w-[85%] rounded-3xl px-4 py-2.5 text-sm shadow-sm sm:max-w-[75%] ${
                  isOwn ? 'bubble-own' : 'bubble-other'
                }`}
              >
                {m.signed_image_url && (
                  <img src={m.signed_image_url} alt="" className="mb-1.5 max-h-60 rounded-xl object-cover" />
                )}
                {m.content && <p className="whitespace-pre-wrap break-words">{m.content}</p>}
              </div>
              <span className="mt-0.5 text-[10px] opacity-50">
                {dayjs(m.created_at).format('HH:mm')}
                {isOwn && i === lastOwnIdx && m.seen && ' · Seen'}
              </span>
            </div>
          )
        })}

        {otherTyping && <p className="text-xs italic opacity-60">Typing…</p>}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      {unavailable ? (
        <p className="border-t border-ink/10 p-4 text-center text-sm opacity-70 dark:border-paper/15">
          This user isn&apos;t available
        </p>
      ) : blocked ? (
        <p className="border-t border-ink/10 p-4 text-center text-sm opacity-70 dark:border-paper/15">
          You can&apos;t message this person
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-ink/10 p-3 dark:border-paper/15">
          <label
            aria-label="Attach image"
            className="cursor-pointer rounded-xl p-2 hover:bg-ink/5 dark:hover:bg-paper/10"
          >
            <ImagePlus size={20} className={file ? 'text-ping' : ''} />
            <input type="file" accept="image/*" hidden onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </label>
          <input
            className="input min-w-0 flex-1"
            placeholder="Write a message…"
            maxLength={2000}
            value={text}
            onChange={(e) => handleTyping(e.target.value)}
          />
          <button
            type="submit"
            aria-label="Send message"
            className="btn px-4"
            disabled={sendMessage.isPending || (!text.trim() && !file)}
          >
            <Send size={18} />
          </button>
        </form>
      )}
    </main>
  )
}
