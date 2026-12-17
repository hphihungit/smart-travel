import { Link } from 'react-router-dom'
import { Logo } from '@/components/site/Logo'
import { vi } from '@/shared/i18n/vi'

/**
 * Chân trang theo Figma (nền navy). Không có liên hệ giả hay hộp nhận ưu đãi vì chưa có thông tin/backend thật;
 * cột cuối là lời nhắc giá chỉ mang tính tham khảo.
 */
export function Footer() {
  const t = vi.footer
  const item = 'text-xs leading-5 text-cloud/70 transition hover:text-cloud'
  const placeSlugs: Record<string, string> = {
    'Bà Nà': 'ba-na-hills',
    'Hội An': 'pho-co-hoi-an',
    'Mỹ Khê': 'bai-bien-my-khe',
  }
  return (
    <footer className="mt-24 bg-navy text-cloud print:hidden">
      <div className="container-page footer-grid gap-x-5 gap-y-9 py-10 lg:gap-x-8 lg:py-12">
        <div>
          <div className="inline-block rounded-2xl bg-white px-2.5 py-2">
            <Logo />
          </div>
          <p className="mt-4 max-w-xs text-xs leading-[18px] text-cloud/70">{t.about}</p>
        </div>
        <nav aria-label={t.explore}>
          <h4 className="text-sm leading-5 font-semibold">{t.explore}</h4>
          <ul className="mt-3 space-y-1.5">
            <li><Link to="/search" className={item}>{t.allPlaces}</Link></li>
            {t.quick.map((q) => (
              <li key={q.q}><Link to={`/places/${placeSlugs[q.q]}`} className={item}>{q.label}</Link></li>
            ))}
          </ul>
        </nav>
        <nav aria-label={t.ai}>
          <h4 className="text-sm leading-5 font-semibold">{t.ai}</h4>
          <ul className="mt-3 space-y-1.5">
            <li><Link to="/chat" className={item}>{vi.nav.chat}</Link></li>
            <li><Link to="/planner" className={item}>{vi.nav.planner}</Link></li>
            <li><Link to="/weather" className={item}>{vi.nav.weather}</Link></li>
            <li><Link to="/pricing" className={item}>{vi.nav.pricing}</Link></li>
            <li><Link to="/trips" className={item}>Chuyến đi của tôi</Link></li>
          </ul>
        </nav>
        <div>
          <h4 className="text-sm leading-5 font-semibold">{t.noteTitle}</h4>
          <p className="mt-3 text-xs leading-4 text-cloud/70">{t.note}</p>
        </div>
      </div>
      <div className="border-t border-cloud/10">
        <div className="container-page flex flex-col justify-between gap-2 py-4 text-[10px] leading-4 text-cloud/55 sm:flex-row">
          <p>
            {t.rights}{' '}
            <span>
              {t.mapData}{' '}
              <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline transition hover:text-cloud">
                © OpenStreetMap
              </a>
            </span>
          </p>
          <p className="flex gap-2"><Link to="/register#terms" className="transition hover:text-cloud">Điều khoản</Link><span>·</span><Link to="/register#privacy" className="transition hover:text-cloud">Chính sách bảo mật</Link></p>
        </div>
      </div>
    </footer>
  )
}
