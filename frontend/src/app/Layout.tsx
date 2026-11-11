import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Footer } from '@/components/site/Footer'
import { Logo } from '@/components/site/Logo'
import { useAuth } from '@/features/auth/AuthContext'
import { initials } from '@/features/auth/initials'
import { vi } from '@/shared/i18n/vi'

const link = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-3 py-2 text-sm font-medium transition hover:text-primary ${isActive ? 'text-primary' : 'text-foreground/80'}`

export function Layout() {
  const { user, ready, logout } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const [logoutError, setLogoutError] = useState(false)
  // Mỗi lần điều hướng (kể cả Back/Forward về đúng path cũ) router tạo một đối tượng `location` mới.
  // Không dùng `location.key`: Back khôi phục đúng key cũ (đã kiểm chứng) nên menu/lỗi sẽ hiện lại.
  // Đặt lại state ngay trong lúc render (mẫu "adjusting state when a prop changes"), không cần effect.
  const location = useLocation()
  const [lastLocation, setLastLocation] = useState(location)
  if (lastLocation !== location) {
    setLastLocation(location)
    setMenuOpen(false)
    setLogoutError(false)
  }

  async function onLogout() {
    setLogoutError(false)
    try {
      await logout()
    } catch {
      setLogoutError(true)
    }
  }

  const navLinks = (
    <>
      <NavLink to="/" end className={link} onClick={() => setMenuOpen(false)}>{vi.nav.explore}</NavLink>
      <NavLink to="/planner" className={link} onClick={() => setMenuOpen(false)}>{vi.nav.planner}</NavLink>
      <NavLink to="/map" className={link} onClick={() => setMenuOpen(false)}>{vi.nav.map}</NavLink>
    </>
  )

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-50 border-b bg-background/90 backdrop-blur">
        <div className="container-page flex h-16 items-center justify-between gap-4">
          <Logo />
          <nav className="hidden items-center gap-1 md:flex">{navLinks}</nav>
          {/* min-h giữ chỗ để layout không giật khi chờ khôi phục phiên */}
          <div className="flex min-h-10 items-center gap-2">
            {ready && user && (
              <>
                <span
                  aria-hidden
                  title={user.email}
                  className="grid h-9 w-9 place-items-center rounded-full bg-gradient-ocean text-xs font-bold text-primary-foreground"
                >
                  {initials(user.displayName)}
                </span>
                <span className="hidden text-sm font-medium sm:inline">{user.displayName}</span>
                <button
                  type="button"
                  onClick={() => void onLogout()}
                  className="rounded-full border px-4 py-2 text-sm font-medium transition hover:text-primary"
                >
                  {vi.nav.logout}
                </button>
              </>
            )}
            {ready && !user && (
              <>
                <Link to="/login" className="px-2 text-sm font-medium transition hover:text-primary">{vi.nav.login}</Link>
                <Link
                  to="/register"
                  className="rounded-full bg-sunset px-5 py-2.5 text-sm font-semibold text-sunset-foreground shadow-soft transition hover:brightness-105"
                >
                  {vi.nav.register}
                </Link>
              </>
            )}
            <button
              type="button"
              className="grid h-10 w-10 place-items-center rounded-lg md:hidden"
              aria-label={vi.nav.menu}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(!menuOpen)}
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
              </svg>
            </button>
          </div>
        </div>
        {menuOpen && (
          <nav className="container-page flex flex-col border-t py-2 md:hidden">{navLinks}</nav>
        )}
        {logoutError && (
          <p role="alert" className="container-page py-2 text-sm text-destructive">{vi.auth.logoutFailed}</p>
        )}
      </header>
      <main className="container-page flex-1 py-8">
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}
