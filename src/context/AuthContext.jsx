import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const Ctx = createContext(null)
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined)
  const [isRecovery, setIsRecovery] = useState(
    () => window.location.hash.includes('type=recovery') || window.location.search.includes('type=recovery')
  )

  useEffect(() => {
    const ensureProfile = async (s) => {
      const u = s?.user
      if (!u) return
      const { data: existing } = await supabase.from('profiles').select('id').eq('id', u.id).maybeSingle()
      if (!existing) {
        const meta = u.user_metadata || {}
        await supabase.from('profiles').upsert(
          {
            id: u.id,
            username: meta.username || `user${u.id.slice(0, 8)}`,
            full_name: meta.full_name || meta.name || '',
            avatar_url: meta.avatar_url || meta.picture || null,
          },
          { onConflict: 'id', ignoreDuplicates: true }
        )
      }
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      ensureProfile(data.session)
    })
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'PASSWORD_RECOVERY') setIsRecovery(true)
      if (event === 'SIGNED_IN') ensureProfile(s)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  return (
    <Ctx.Provider value={{ session, user: session?.user ?? null, isRecovery, clearRecovery: () => setIsRecovery(false) }}>
      {children}
    </Ctx.Provider>
  )
}
