import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ImagePlus, Type, Video } from 'lucide-react'
import toast from 'react-hot-toast'
import { useCreateStory } from '../hooks/useStories'

const COLORS = ['#ff4d6d', '#1d3557', '#2a9d8f', '#e76f51', '#6d597a', '#111827']

export default function CreateStory() {
  const navigate = useNavigate()
  const createStory = useCreateStory()
  const [type, setType] = useState('text')
  const [content, setContent] = useState('')
  const [bgColor, setBgColor] = useState(COLORS[0])
  const [file, setFile] = useState(null)
  const imagePreview = useMemo(() => (type === 'image' && file ? URL.createObjectURL(file) : null), [type, file])

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview)
    }
  }, [imagePreview])

  const handleVideoChange = (e) => {
    const f = e.target.files?.[0]
    if (!f) return
    if (f.size > 5 * 1024 * 1024) {
      toast.error('Video must be 5 MB or smaller')
      e.target.value = ''
      return
    }
    const url = URL.createObjectURL(f)
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(url)
      if (video.duration > 15) {
        toast.error('Video must be 15 seconds or shorter')
        setFile(null)
      } else {
        setFile(f)
      }
    }
    video.onerror = () => {
      URL.revokeObjectURL(url)
      toast.error('Could not read video file')
    }
    video.src = url
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    try {
      await createStory.mutateAsync({ type, content, bgColor, file })
      navigate('/')
    } catch {
      // handled by mutation onError
    }
  }

  const canSubmit =
    type === 'text' ? content.trim().length > 0 : !!file

  return (
    <main className="p-4">
      <div className="mb-4 flex items-center gap-3">
        <button
          aria-label="Go back"
          onClick={() => navigate(-1)}
          className="rounded-lg p-1.5 hover:bg-ink/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ping dark:hover:bg-paper/10"
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-xl font-bold">Create story</h1>
      </div>

      <div className="mb-4 flex gap-2">
        <button
          type="button"
          onClick={() => { setType('text'); setFile(null) }}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold ${
            type === 'text' ? 'bg-ping text-white' : 'bg-ink/5 dark:bg-paper/10'
          }`}
        >
          <Type size={16} /> Text
        </button>
        <button
          type="button"
          onClick={() => { setType('image'); setFile(null) }}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold ${
            type === 'image' ? 'bg-ping text-white' : 'bg-ink/5 dark:bg-paper/10'
          }`}
        >
          <ImagePlus size={16} /> Image
        </button>
        <button
          type="button"
          onClick={() => { setType('video'); setFile(null) }}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold ${
            type === 'video' ? 'bg-ping text-white' : 'bg-ink/5 dark:bg-paper/10'
          }`}
        >
          <Video size={16} /> Video
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {type === 'text' && (
          <>
            <div
              className="flex h-64 items-center justify-center rounded-2xl p-6 text-white"
              style={{ backgroundColor: bgColor }}
            >
              <textarea
                className="w-full resize-none bg-transparent text-center text-xl font-bold placeholder:text-white/60 focus:outline-none"
                rows={4}
                maxLength={300}
                placeholder="Write your story…"
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
            </div>
            <div className="flex items-center justify-between">
              <div className="flex gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Select background ${c}`}
                    onClick={() => setBgColor(c)}
                    className={`h-7 w-7 rounded-full border-2 ${bgColor === c ? 'border-ink dark:border-paper' : 'border-transparent'}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <span className="text-xs opacity-60">{content.length}/300</span>
            </div>
          </>
        )}

        {type === 'image' && (
          <label className="flex h-64 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-ink/20 p-6 text-center dark:border-paper/20">
            {imagePreview ? (
              <img src={imagePreview} alt="" className="max-h-full rounded-xl object-contain" />
            ) : (
              <>
                <ImagePlus size={28} className="mb-2 opacity-60" />
                <p className="text-sm font-medium">Choose an image</p>
                <p className="mt-1 text-xs opacity-60">Compressed to WebP automatically</p>
              </>
            )}
            <input type="file" accept="image/*" hidden onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </label>
        )}

        {type === 'video' && (
          <label className="flex h-64 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-ink/20 p-6 text-center dark:border-paper/20">
            {file ? (
              <p className="text-sm font-semibold">{file.name}</p>
            ) : (
              <>
                <Video size={28} className="mb-2 opacity-60" />
                <p className="text-sm font-medium">Choose a short video</p>
                <p className="mt-1 text-xs opacity-60">MP4, max 15 seconds and 5 MB</p>
              </>
            )}
            <input type="file" accept="video/mp4" hidden onChange={handleVideoChange} />
          </label>
        )}

        <button type="submit" className="btn w-full" disabled={createStory.isPending || !canSubmit}>
          {createStory.isPending ? 'Sharing…' : 'Share story'}
        </button>
      </form>
    </main>
  )
}
