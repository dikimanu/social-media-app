import { Link, NavLink, Outlet } from 'react-router-dom'
import { Home, Compass, PlusCircle, MessageCircle, Bell, User, Bookmark, Moon, LogOut } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useMyProfile } from '../hooks/useProfile'
import { useUnreadMessagesCount } from '../hooks/useChat'
import { useMessagesRealtime, useNotificationsRealtime, useUnreadNotificationsCount } from '../hooks/useNotifications'
import { useTheme } from '../context/ThemeContext'

function NavItem({ to, icon: Icon, label, badge = 0, end = false }) {
  return (
    <NavLink
      to={to}
      end={end}
      aria-label={label}
      className={({ isActive }) =>
        `relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ping ${
          isActive
            ? 'bg-ping/10 text-ping'
            : 'text-ink/75 hover:bg-ink/5 dark:text-paper/75 dark:hover:bg-paper/10'
        }`
      }
    >
      <div className="relative">
        <Icon size={22} />
        {badge > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-ping px-1 text-[10px] font-bold text-white">
            {badge > 99 ? '99+' : badge}
          </span>
        )}
      </div>
      <span className="hidden md:inline">{label}</span>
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
    <div className="mx-auto flex min-h-screen max-w-5xl">
      {/* Desktop left sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col justify-between border-r border-ink/10 p-4 dark:border-paper/15 md:flex">
        <div className="space-y-6">
          <Link to="/" className="block px-3 text-2xl font-extrabold tracking-tight focus-visible:outline focus-visible:outline-2 focus-visible:outline-ping">
            Ping<span className="text-ping">Up</span>
          </Link>
          <nav aria-label="Main navigation" className="space-y-1">
            <NavItem to="/" icon={Home} label="Home" end />
            <NavItem to="/discover" icon={Compass} label="Discover" />
            <NavItem to="/stories/create" icon={PlusCircle} label="Stories" />
            <NavItem to="/messages" icon={MessageCircle} label="Messages" badge={unreadMessages} />
            <NavItem to="/notifications" icon={Bell} label="Notifications" badge={unreadNotifications} />
            <NavItem to="/saved" icon={Bookmark} label="Saved" />
            <NavItem to={profilePath} icon={User} label="Profile" />
          </nav>
        </div>
        <div className="flex items-center gap-2 px-3">
          <button
            aria-label="Toggle dark mode"
            onClick={toggleTheme}
            className="rounded-xl p-2 hover:bg-ink/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ping dark:hover:bg-paper/10"
          >
            <Moon size={20} />
          </button>
          <button
            aria-label="Log out"
            onClick={() => supabase.auth.signOut()}
            className="rounded-xl p-2 hover:bg-ink/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ping dark:hover:bg-paper/10"
          >
            <LogOut size={20} />
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="min-w-0 flex-1 pb-20 md:pb-8">
        {/* Mobile top header */}
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-ink/10 bg-paper/90 px-4 py-3 backdrop-blur dark:border-paper/15 dark:bg-ink/90 md:hidden">
          <Link to="/" className="text-2xl font-extrabold tracking-tight">
            Ping<span className="text-ping">Up</span>
          </Link>
          <div className="flex gap-2">
            <Link
              to="/saved"
              aria-label="Saved posts"
              className="rounded-lg p-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ping"
            >
              <Bookmark size={20} />
            </Link>
            <button
              aria-label="Toggle dark mode"
              onClick={toggleTheme}
              className="rounded-lg p-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ping"
            >
              <Moon size={20} />
            </button>
            <button
              aria-label="Log out"
              onClick={() => supabase.auth.signOut()}
              className="rounded-lg p-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ping"
            >
              <LogOut size={20} />
            </button>
          </div>
        </header>

        <div className="mx-auto max-w-xl">{children ?? <Outlet />}</div>
      </div>

      {/* Mobile bottom nav */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-10 flex items-center justify-around border-t border-ink/10 bg-paper/95 py-2 backdrop-blur dark:border-paper/15 dark:bg-ink/95 md:hidden"
      >
        <NavItem to="/" icon={Home} label="Home" end />
        <NavItem to="/discover" icon={Compass} label="Discover" />
        <NavItem to="/stories/create" icon={PlusCircle} label="Stories" />
        <NavItem to="/messages" icon={MessageCircle} label="Messages" badge={unreadMessages} />
        <NavItem to="/notifications" icon={Bell} label="Notifications" badge={unreadNotifications} />
        <NavItem to={profilePath} icon={User} label="Profile" />
      </nav>
    </div>
  )
}
