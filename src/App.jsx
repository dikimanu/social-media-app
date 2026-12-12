import { lazy, Suspense, useEffect } from 'react'
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import { useMyProfile } from './hooks/useProfile'
import ErrorBoundary from './components/ErrorBoundary'
import Layout from './components/Layout'
import Auth from './pages/Auth'
import ResetPassword from './pages/ResetPassword'
import Feed from './pages/Feed'
import NotFound from './pages/NotFound'

const Profile = lazy(() => import('./pages/Profile'))
const EditProfile = lazy(() => import('./pages/EditProfile'))
const FollowList = lazy(() => import('./pages/FollowList'))
const PostDetail = lazy(() => import('./pages/PostDetail'))
const Saved = lazy(() => import('./pages/Saved'))
const Discover = lazy(() => import('./pages/Discover'))
const CreateStory = lazy(() => import('./pages/CreateStory'))
const Messages = lazy(() => import('./pages/Messages'))
const Chat = lazy(() => import('./pages/Chat'))
const Notifications = lazy(() => import('./pages/Notifications'))
const BlockedAccounts = lazy(() => import('./pages/BlockedAccounts'))

function PageSkeleton() {
  return (
    <div className="animate-pulse space-y-4 p-4">
      <div className="h-8 w-40 rounded bg-ink/10 dark:bg-paper/10" />
      <div className="h-28 rounded-2xl bg-ink/10 dark:bg-paper/10" />
      <div className="h-28 rounded-2xl bg-ink/10 dark:bg-paper/10" />
    </div>
  )
}

function Protected({ children }) {
  const { session, user, isRecovery } = useAuth()
  const { data: myProfile } = useMyProfile()
  const navigate = useNavigate()
  const { pathname } = useLocation()

  useEffect(() => {
    if (isRecovery && pathname !== '/reset-password') {
      navigate('/reset-password', { replace: true })
    }
  }, [isRecovery, pathname])

  useEffect(() => {
    if (!user || !myProfile) return
    const autoName = `user${user.id.slice(0, 8)}`
    if (
      myProfile.username === autoName &&
      pathname !== '/settings/profile' &&
      !sessionStorage.getItem('pingup-onboarded')
    ) {
      sessionStorage.setItem('pingup-onboarded', '1')
      navigate('/settings/profile', { replace: true })
    }
  }, [user?.id, myProfile?.username, pathname])

  if (session === undefined) return <PageSkeleton />
  return session ? children : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <Suspense fallback={<PageSkeleton />}>
          <Routes>
            <Route path="/login" element={<Auth />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/" element={<Protected><Layout><Feed /></Layout></Protected>} />
            <Route path="/u/:username" element={<Protected><Layout><Profile /></Layout></Protected>} />
            <Route path="/u/:username/followers" element={<Protected><Layout><FollowList type="followers" /></Layout></Protected>} />
            <Route path="/u/:username/following" element={<Protected><Layout><FollowList type="following" /></Layout></Protected>} />
            <Route path="/settings/profile" element={<Protected><Layout><EditProfile /></Layout></Protected>} />
            <Route path="/settings/blocked" element={<Protected><Layout><BlockedAccounts /></Layout></Protected>} />
            <Route path="/post/:id" element={<Protected><Layout><PostDetail /></Layout></Protected>} />
            <Route path="/saved" element={<Protected><Layout><Saved /></Layout></Protected>} />
            <Route path="/discover" element={<Protected><Layout><Discover /></Layout></Protected>} />
            <Route path="/stories/create" element={<Protected><Layout><CreateStory /></Layout></Protected>} />
            <Route path="/messages" element={<Protected><Layout><Messages /></Layout></Protected>} />
            <Route path="/messages/:username" element={<Protected><Layout><Chat /></Layout></Protected>} />
            <Route path="/notifications" element={<Protected><Layout><Notifications /></Layout></Protected>} />
            <Route path="*" element={<Protected><Layout><NotFound /></Layout></Protected>} />
          </Routes>
        </Suspense>
      </ThemeProvider>
    </ErrorBoundary>
  )
}
