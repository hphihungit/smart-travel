import { NavLink, Outlet } from 'react-router-dom'
import { vi } from '@/shared/i18n/vi'

const t = vi.admin

const item = 'block rounded-xl px-4 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

const LINKS = [
  { key: 'overview', to: '/admin', end: true },
  { key: 'places', to: '/admin/places', end: false },
  { key: 'reviews', to: '/admin/reviews', end: false },
  { key: 'users', to: '/admin/users', end: false },
] as const

/** Khung /admin (wireframe PRD mục 3): sidebar Tổng quan | Địa điểm | Review | Người dùng. */
export function AdminLayout() {
  return (
    <div className="container-page grid grid-cols-[minmax(0,1fr)] gap-8 pt-10 pb-20 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <nav aria-label={t.navLabel} className="lg:sticky lg:top-24 lg:self-start">
        <p className="eyebrow">{t.eyebrow}</p>
        <ul className="mt-3 flex flex-wrap gap-1 lg:flex-col">
          {LINKS.map((l) => (
            <li key={l.key}>
              <NavLink to={l.to} end={l.end}
                className={({ isActive }) => `${item} ${isActive ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}>
                {t.nav[l.key]}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0">
        <Outlet />
      </div>
    </div>
  )
}
