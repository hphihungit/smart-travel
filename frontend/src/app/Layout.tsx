import { Link, NavLink, Outlet } from 'react-router-dom'
import { vi } from '@/shared/i18n/vi'

const link = ({ isActive }: { isActive: boolean }) =>
  `px-3 py-2 text-sm font-medium rounded-md ${isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:text-slate-900'}`

export function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link to="/" className="text-lg font-bold text-brand-700">{vi.appName}</Link>
          <nav className="flex items-center gap-1">
            <NavLink to="/" end className={link}>{vi.nav.explore}</NavLink>
            <NavLink to="/planner" className={link}>{vi.nav.planner}</NavLink>
            <NavLink to="/map" className={link}>{vi.nav.map}</NavLink>
            <NavLink to="/login" className={link}>{vi.nav.login}</NavLink>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <Outlet />
      </main>
      <footer className="border-t bg-white py-4 text-center text-sm text-slate-500">{vi.footer}</footer>
    </div>
  )
}