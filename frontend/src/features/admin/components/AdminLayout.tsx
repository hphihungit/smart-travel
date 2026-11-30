import { NavLink, Outlet } from 'react-router-dom'
import { vi } from '@/shared/i18n/vi'

const t = vi.admin

const item = 'block rounded-xl px-4 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

/**
 * Khung /admin (wireframe PRD mục 3): sidebar Tổng quan | Địa điểm | Review | Người dùng. D16 mới có Địa điểm; các mục
 * còn lại (D17) hiện mờ kèm "Sắp có".
 */
export function AdminLayout() {
  return (
    <div className="container-page grid grid-cols-[minmax(0,1fr)] gap-8 pt-10 pb-20 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <nav aria-label={t.navLabel} className="lg:sticky lg:top-24 lg:self-start">
        <p className="eyebrow">{t.eyebrow}</p>
        <ul className="mt-3 flex flex-wrap gap-1 lg:flex-col">
          {(['overview', 'places', 'reviews', 'users'] as const).map((k) =>
            k === 'places' ? (
              <li key={k}>
                <NavLink to="/admin/places"
                  className={({ isActive }) => `${item} ${isActive ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}>
                  {t.nav[k]}
                </NavLink>
              </li>
            ) : (
              <li key={k}>
                <span aria-disabled="true" className={`${item} cursor-not-allowed text-muted-foreground`}>
                  {t.nav[k]} <span className="text-xs">· {t.soon}</span>
                </span>
              </li>
            ),
          )}
        </ul>
      </nav>
      <div className="min-w-0">
        <Outlet />
      </div>
    </div>
  )
}
