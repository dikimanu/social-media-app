import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'

export default function ResetPassword() {
  const navigate = useNavigate()
  const { clearRecovery } = useAuth()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    if (password.length < 8) return toast.error('Password must be at least 8 characters')
    if (password !== confirm) return toast.error('Passwords do not match')

    setSaving(true)
    const { error } = await supabase.auth.updateUser({ password })
    setSaving(false)

    if (error) {
      toast.error(error.message)
      return
    }

    clearRecovery()
    await supabase.auth.signOut()
    toast.success('Password updated. Please log in.')
    navigate('/login', { replace: true })
  }

  return (
    <main className="mx-auto my-6 w-[calc(100%-1.5rem)] max-w-md rounded-3xl border border-ink/5 bg-white/80 p-6 shadow-xl shadow-ping/10 backdrop-blur dark:border-paper/10 dark:bg-paper/5 sm:my-16 sm:p-8">
      <h1 className="text-3xl font-extrabold tracking-tight">Reset password</h1>
      <p className="mt-2 text-sm opacity-70">Enter a new password for your account.</p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-3">
        <input
          className="input"
          type="password"
          minLength={8}
          placeholder="New password (8+ characters)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <input
          className="input"
          type="password"
          minLength={8}
          placeholder="Confirm new password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          required
        />
        <button type="submit" className="btn w-full" disabled={saving}>
          {saving ? 'Saving…' : 'Save password'}
        </button>
      </form>
    </main>
  )
}
