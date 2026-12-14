import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
export default function Auth() {
  const { session } = useAuth()
  const [mode, setMode] = useState('login')
  const [signedUp, setSignedUp] = useState(false)
  const [f, setF] = useState({ email: '', password: '', username: '', full_name: '' })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  if (session) return <Navigate to="/" />
  if (signedUp) {
    return (
      <main className="mx-auto my-6 w-[calc(100%-1.5rem)] max-w-md rounded-3xl border border-ink/5 bg-white/80 p-6 shadow-xl shadow-ping/10 backdrop-blur dark:border-paper/10 dark:bg-paper/5 sm:my-16 sm:p-8 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight">Check your email</h1>
        <p className="mt-3 text-sm opacity-75">
          Check your email to verify your account. We sent a confirmation link to <b>{f.email}</b>.
        </p>
        <button onClick={() => { setSignedUp(false); setMode('login') }} className="btn mt-6 w-full">
          Back to log in
        </button>
      </main>
    )
  }
  async function submit(e) {
    e.preventDefault()
    if (mode === 'login') {
      const { error } = await supabase.auth.signInWithPassword({ email: f.email, password: f.password })
      if (error) {
        if (error.message?.toLowerCase().includes('email not confirmed')) {
          toast.error('Check your inbox and verify your email first')
        } else {
          toast.error(error.message)
        }
      }
    } else {
      const uname = f.username.trim().toLowerCase()
      const { data: available, error: availErr } = await supabase.rpc('username_available', { p: uname })
      if (availErr) {
        toast.error(availErr.message)
        return
      }
      if (!available) {
        toast.error('That username is taken')
        return
      }
      const { data, error } = await supabase.auth.signUp({
        email: f.email,
        password: f.password,
        options: { data: { username: uname, full_name: f.full_name }, emailRedirectTo: window.location.origin },
      })
      if (error) {
        toast.error(error.message)
      } else if (data.user?.identities?.length === 0) {
        toast.error('An account with this email already exists. Try logging in.')
      } else {
        setSignedUp(true)
      }
    }
  }
  async function reset() {
    if (!f.email) return toast.error('Enter your email first')
    const { error } = await supabase.auth.resetPasswordForEmail(f.email, { redirectTo: `${window.location.origin}/reset-password` })
    error ? toast.error(error.message) : toast.success('Password reset email sent')
  }
  const google = () => supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}/` } })
  return (
    <main className="mx-auto my-6 w-[calc(100%-1.5rem)] max-w-md rounded-3xl border border-ink/5 bg-white/80 p-6 shadow-xl shadow-ping/10 backdrop-blur dark:border-paper/10 dark:bg-paper/5 sm:my-16 sm:p-8">
      <h1 className="text-center text-4xl font-extrabold tracking-tight sm:text-5xl">Ping<span className="bg-gradient-to-r from-violet-600 to-pink-500 bg-clip-text text-transparent">Up</span></h1>
      <p className="mb-8 mt-2 text-center opacity-70">Say something. Someone's listening.</p>
      <form onSubmit={submit} className="space-y-3">
        {mode === 'signup' && <>
          <input className="input" placeholder="Full name" value={f.full_name} onChange={set('full_name')} required />
          <input className="input" placeholder="Username" pattern="[a-z0-9_]{3,20}" title="3–20 lowercase letters, numbers or _" value={f.username} onChange={set('username')} required />
        </>}
        <input className="input" type="email" placeholder="Email" value={f.email} onChange={set('email')} required />
        <input className="input" type="password" minLength={8} placeholder="Password (8+ characters)" value={f.password} onChange={set('password')} required />
        <button className="btn w-full">{mode === 'login' ? 'Log in' : 'Create account'}</button>
      </form>
      <button onClick={google} className="mt-3 w-full rounded-full border border-ink/15 bg-white py-2.5 font-semibold shadow-sm hover:border-ping hover:bg-ping/5 dark:border-paper/20 dark:bg-paper/5">Continue with Google</button>
      <div className="mt-6 flex flex-wrap justify-between gap-3 text-sm font-medium text-ping">
        <button onClick={() => setMode(mode === 'login' ? 'signup' : 'login')} className="underline">
          {mode === 'login' ? 'New here? Sign up' : 'Have an account? Log in'}</button>
        <button onClick={reset} className="underline">Forgot password?</button>
      </div>
    </main>)
}
