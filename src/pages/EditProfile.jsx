import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Camera } from 'lucide-react'
import { useMyProfile, useUpdateProfile } from '../hooks/useProfile'

export default function EditProfile() {
  const navigate = useNavigate()
  const { data: profile, isLoading } = useMyProfile()
  const update = useUpdateProfile()

  const [username, setUsername] = useState('')
  const [fullName, setFullName] = useState('')
  const [bio, setBio] = useState('')
  const [location, setLocation] = useState('')
  const [avatarFile, setAvatarFile] = useState(null)
  const [coverFile, setCoverFile] = useState(null)

  useEffect(() => {
    if (profile) {
      setUsername(profile.username || '')
      setFullName(profile.full_name || '')
      setBio(profile.bio || '')
      setLocation(profile.location || '')
    }
  }, [profile])

  const handleSubmit = async (e) => {
    e.preventDefault()
    try {
      const newUsername = await update.mutateAsync({ username, full_name: fullName, bio, location, avatarFile, coverFile })
      navigate(`/u/${newUsername}`)
    } catch {
      // handled by mutation onError
    }
  }

  const avatarObjectUrl = useMemo(() => (avatarFile ? URL.createObjectURL(avatarFile) : null), [avatarFile])
  const coverObjectUrl = useMemo(() => (coverFile ? URL.createObjectURL(coverFile) : null), [coverFile])

  useEffect(() => {
    return () => {
      if (avatarObjectUrl) URL.revokeObjectURL(avatarObjectUrl)
    }
  }, [avatarObjectUrl])

  useEffect(() => {
    return () => {
      if (coverObjectUrl) URL.revokeObjectURL(coverObjectUrl)
    }
  }, [coverObjectUrl])

  if (isLoading) {
    return (
      <div className="animate-pulse space-y-4 p-4">
        <div className="h-8 w-36 rounded bg-ink/10 dark:bg-paper/10" />
        <div className="h-32 rounded-2xl bg-ink/10 dark:bg-paper/10" />
        <div className="h-12 rounded-xl bg-ink/10 dark:bg-paper/10" />
      </div>
    )
  }

  const avatarPreview = avatarObjectUrl || profile?.avatar_url
  const coverPreview = coverObjectUrl || profile?.cover_url

  return (
    <main className="p-4">
      <div className="mb-4 flex items-center gap-3">
        <button
          type="button"
          aria-label="Go back"
          onClick={() => navigate(-1)}
          className="rounded-lg p-1.5 hover:bg-ink/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ping dark:hover:bg-paper/10"
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-xl font-bold">Edit profile</h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-3xl border border-ink/5 bg-white/80 p-4 shadow-sm dark:border-paper/10 dark:bg-paper/5 sm:p-6">
        {/* Cover */}
        <div>
          <label className="mb-1 block text-sm font-medium">Cover image</label>
          <label className="relative flex h-32 sm:h-44 cursor-pointer items-center justify-center overflow-hidden rounded-2xl bg-ink/10 dark:bg-paper/10">
            {coverPreview && <img src={coverPreview} alt="" className="h-full w-full object-cover" />}
            <span className="absolute flex items-center gap-1.5 rounded-full bg-ink/60 px-3 py-1.5 text-xs font-medium text-white">
              <Camera size={14} /> Change cover
            </span>
            <input type="file" accept="image/*" hidden onChange={(e) => setCoverFile(e.target.files?.[0] || null)} />
          </label>
        </div>

        {/* Avatar */}
        <div>
          <label className="mb-1 block text-sm font-medium">Avatar</label>
          <label className="relative inline-flex h-20 w-20 cursor-pointer items-center justify-center overflow-hidden rounded-full bg-ping/20 text-ping">
            {avatarPreview ? (
              <img src={avatarPreview} alt="" className="h-full w-full object-cover" />
            ) : (
              <Camera size={22} />
            )}
            <input type="file" accept="image/*" hidden onChange={(e) => setAvatarFile(e.target.files?.[0] || null)} />
          </label>
        </div>

        <div>
          <label htmlFor="username" className="mb-1 block text-sm font-medium">Username</label>
          <input
            id="username"
            className="input"
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase())}
            pattern="[a-z0-9_]{3,20}"
            title="3–20 lowercase letters, numbers, or _"
            maxLength={20}
            required
            placeholder="username"
          />
        </div>

        <div>
          <label htmlFor="fullName" className="mb-1 block text-sm font-medium">Full name</label>
          <input
            id="fullName"
            className="input"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            maxLength={60}
            placeholder="Your name"
          />
        </div>

        <div>
          <div className="mb-1 flex justify-between text-sm">
            <label htmlFor="bio" className="font-medium">Bio</label>
            <span className="opacity-60">{bio.length}/160</span>
          </div>
          <textarea
            id="bio"
            className="input"
            rows={3}
            maxLength={160}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Tell people a bit about yourself"
          />
        </div>

        <div>
          <label htmlFor="location" className="mb-1 block text-sm font-medium">Location</label>
          <input
            id="location"
            className="input"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            maxLength={60}
            placeholder="City, Country"
          />
        </div>

        <button type="submit" className="btn w-full" disabled={update.isPending}>
          {update.isPending ? 'Saving…' : 'Save changes'}
        </button>
      </form>

      <div className="mt-6 border-t border-ink/10 pt-4 dark:border-paper/15">
        <Link to="/settings/blocked" className="text-sm font-medium text-ping hover:underline">
          Manage blocked accounts
        </Link>
      </div>
    </main>
  )
}
