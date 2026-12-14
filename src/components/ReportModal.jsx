import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useReport } from '../hooks/useModeration'

export default function ReportModal({ targetUserId, postId = null, onClose }) {
  const [reason, setReason] = useState('')
  const textareaRef = useRef(null)
  const report = useReport()

  useEffect(() => {
    textareaRef.current?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!reason.trim()) return
    try {
      await report.mutateAsync({ targetUserId, postId, reason })
      onClose()
    } catch {
      // handled by mutation onError
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Report">
      <div className="w-full max-w-md rounded-2xl bg-paper p-5 shadow-xl dark:bg-ink">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">Report {postId ? 'post' : 'user'}</h2>
          <button aria-label="Close" onClick={onClose} className="rounded-lg p-1 hover:bg-ink/5 dark:hover:bg-paper/10">
            <X size={18} />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-3">
          <textarea
            ref={textareaRef}
            className="input"
            rows={4}
            maxLength={500}
            placeholder="Describe why you are reporting this…"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
          />
          <div className="flex items-center justify-between text-xs opacity-60">
            <span>{reason.length}/500</span>
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="rounded-full px-4 py-1.5 font-medium hover:bg-ink/5 dark:hover:bg-paper/10">
                Cancel
              </button>
              <button type="submit" className="btn text-sm" disabled={report.isPending || !reason.trim()}>
                {report.isPending ? 'Submitting…' : 'Submit report'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
