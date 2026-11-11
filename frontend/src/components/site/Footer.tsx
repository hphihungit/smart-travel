import { Link } from 'react-router-dom'
import { Logo } from '@/components/site/Logo'
import { vi } from '@/shared/i18n/vi'

/** Chân trang theo thiết kế Lovable (nền navy nhiều cột). Bỏ phần liên hệ giả và bản tin vì chưa có backend. */
export function Footer() {
  return (
    <footer className="bg-navy text-primary-foreground">
      <div className="container-page grid gap-10 py-12 md:grid-cols-3">
        <div>
          <div className="inline-block rounded-2xl bg-background p-3">
            <Logo />
          </div>
          <p className="mt-5 max-w-sm text-sm leading-relaxed opacity-75">{vi.footer.about}</p>
        </div>
        <nav aria-label={vi.footer.explore}>
          <h4 className="font-semibold">{vi.footer.explore}</h4>
          <ul className="mt-4 space-y-2.5 text-sm opacity-75">
            <li><Link to="/" className="hover:opacity-100">{vi.nav.explore}</Link></li>
            <li><Link to="/map" className="hover:opacity-100">{vi.nav.map}</Link></li>
          </ul>
        </nav>
        <nav aria-label={vi.footer.tools}>
          <h4 className="font-semibold">{vi.footer.tools}</h4>
          <ul className="mt-4 space-y-2.5 text-sm opacity-75">
            <li><Link to="/planner" className="hover:opacity-100">{vi.nav.planner}</Link></li>
          </ul>
        </nav>
      </div>
      <div className="border-t border-primary-foreground/10">
        <div className="container-page flex flex-col justify-between gap-2 py-5 text-xs opacity-60 sm:flex-row">
          <p>{vi.footer.rights}</p>
          <p>{vi.footer.note}</p>
        </div>
      </div>
    </footer>
  )
}
