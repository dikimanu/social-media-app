import { Link, NavLink, Outlet } from 'react-router-dom'
import { Home, Compass, PlusCircle, MessageCircle, Bell, User, Bookmark, Moon, LogOut } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useMyProfile } from '../hooks/useProfile'
import { useUnreadMessagesCount } from '../hooks/useChat'
import { useMessagesRealtime, useNotificationsRealtime, useUnreadNotificationsCount } from '../hooks/useNotifications'
import { useTheme } from '../context/ThemeContext'

const LOGO = 'bg-gradient-to-r from-violet-600 to-pink-500 bg-clip-text text-transparent'
const ICON_BTN = 'rounded-full p-2.5 hover:bg-ping/10 hover:text-ping focus-visible:outline focus-visible:outline-2 focus-visible:outline-ping'

function AvatarIcon({ size }) {
  const { data } = useMyProfile()
  if (!data?.avatar_url) return <User size={size} />
  return <img src={data.avatar_url} alt="" className="h-7 w-7 rounded-full object-cover ring-2 ring-ping/50" />
}

function NavItem({ to, icon: Icon, label, badge = 0, end = false }) {
  return (
    <NavLink
      to={to}
      end={end}
      aria-label={label}
      title={label}
      className={({ isActive }) =>
        `relative flex flex-1 items-center justify-center gap-3 rounded-2xl py-2.5 text-[15px] font-semibold md:flex-none lg:justify-start lg:px-4 lg:py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ping ${
          isActive
            ? 'bg-ping/15 text-ping'
            : 'text-ink/70 hover:bg-ping/5 hover:text-ping dark:text-paper/70'
        }`
      }
    >
      <div className="relative">
        <Icon size={23} />
        {badge > 0 && (
          <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-pink-600 px-1 text-[10px] font-bold text-white ring-2 ring-paper dark:ring-ink">
            {badge > 99 ? '99+' : badge}
          </span>
        )}
      </div>
      <span className="hidden lg:inline">{label}</span>
    </NavLink>
  )
}

export default function Layout({ children }) {
  const { data: myProfile } = useMyProfile()
  const { data: unreadMessages = 0 } = useUnreadMessagesCount()
  const { data: unreadNotifications = 0 } = useUnreadNotificationsCount()
  const { toggleTheme } = useTheme()
  useNotificationsRealtime()
  useMessagesRealtime()
  const profilePath = myProfile?.username ? `/u/${myProfile.username}` : '/settings/profile'

  return (
    <div className="mx-auto flex min-h-screen max-w-6xl">
      {/* Tablet and desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-20 shrink-0 flex-col justify-between overflow-y-auto border-r border-ink/5 px-3 py-5 dark:border-paper/10 md:flex lg:w-64 lg:px-4">
        <div className="space-y-6">
          <Link to="/" className="block text-center text-2xl font-extrabold tracking-tight lg:px-4 lg:text-left lg:text-3xl">
            <span className={`lg:hidden ${LOGO}`}>P</span>
            <span className={`hidden lg:inline ${LOGO}`}>PingUp</span>
          </Link>
          <nav aria-label="Main navigation" className="flex flex-col gap-1">
            <NavItem to="/" icon={Home} label="Home" end />
            <NavItem to="/discover" icon={Compass} label="Discover" />
            <NavItem to="/stories/create" icon={PlusCircle} label="Stories" />
            <NavItem to="/messages" icon={MessageCircle} label="Messages" badge={unreadMessages} />
            <NavItem to="/notifications" icon={Bell} label="Notifications" badge={unreadNotifications} />
            <NavItem to="/saved" icon={Bookmark} label="Saved" />
            <NavItem to={profilePath} icon={AvatarIcon} label="Profile" />
          </nav>
        </div>
        <div className="flex flex-col items-center gap-2 lg:flex-row lg:px-2">
          <button aria-label="Toggle dark mode" onClick={toggleTheme} className={ICON_BTN}>
            <Moon size={20} />
          </button>
          <button aria-label="Log out" onClick={() => supabase.auth.signOut()} className={ICON_BTN}>
            <LogOut size={20} />
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="min-w-0 flex-1 pb-20 md:pb-8">
        {/* Mobile top header */}
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-ink/5 bg-paper/80 px-4 py-2 backdrop-blur-xl dark:border-paper/10 dark:bg-ink/80 md:hidden">
          <Link to="/" className={`text-2xl font-extrabold tracking-tight ${LOGO}`}>
            PingUp
          </Link>
          <div className="flex gap-1">
            <Link to="/saved" aria-label="Saved posts" className={ICON_BTN}>
              <Bookmark size={20} />
            </Link>
            <button aria-label="Toggle dark mode" onClick={toggleTheme} className={ICON_BTN}>
              <Moon size={20} />
            </button>
            <button aria-label="Log out" onClick={() => supabase.auth.signOut()} className={ICON_BTN}>
              <LogOut size={20} />
            </button>
          </div>
        </header>

        <div className="mx-auto w-full max-w-2xl">{children ?? <Outlet />}</div>
      </div>

      {/* Mobile bottom nav */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-10 flex items-center gap-1 border-t border-ink/5 bg-paper/85 px-2 py-2 backdrop-blur-xl dark:border-paper/10 dark:bg-ink/85 md:hidden"
      >
        <NavItem to="/" icon={Home} label="Home" end />
        <NavItem to="/discover" icon={Compass} label="Discover" />
        <NavItem to="/stories/create" icon={PlusCircle} label="Stories" />
        <NavItem to="/messages" icon={MessageCircle} label="Messages" badge={unreadMessages} />
        <NavItem to="/notifications" icon={Bell} label="Notifications" badge={unreadNotifications} />
        <NavItem to={profilePath} icon={AvatarIcon} label="Profile" />
      </nav>
    </div>
  )
}
