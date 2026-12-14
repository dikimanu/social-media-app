import { createContext, useContext, useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'

const Ctx = createContext(null)
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }) {
  const qc = useQueryClient()
  const [session, setSession] = useState(undefined)
  const [isRecovery, setIsRecovery] = useState(
    () => window.location.hash.includes('type=recovery') || window.location.search.includes('type=recovery')
  )

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'PASSWORD_RECOVERY') setIsRecovery(true)
      if (event === 'SIGNED_OUT') qc.clear()
    })
    return () => data.subscription.unsubscribe()
  }, [qc])

  return (
    <Ctx.Provider value={{ session, user: session?.user ?? null, isRecovery, clearRecovery: () => setIsRecovery(false) }}>
      {children}
    </Ctx.Provider>
  )
}
