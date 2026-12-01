import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Logo } from '@/components/site/Logo'
import { vi } from '@/shared/i18n/vi'

export function Footer() {
  const t = vi.footer
  const item = 'text-xs leading-5 text-cloud/70 transition hover:text-cloud'
  const placeSlugs: Record<string, string> = {
    'Bà Nà': 'ba-na-hills',
    'Hội An': 'pho-co-hoi-an',
    'Mỹ Khê': 'bai-bien-my-khe',
  }
  const [newsletterEmail, setNewsletterEmail] = useState('')
  function subscribe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const email = newsletterEmail.trim()
    if (!email) return
    window.location.href = `mailto:xinchao@danangai.vn?subject=${encodeURIComponent('Đăng ký nhận ưu đãi Danang AI')}&body=${encodeURIComponent(`Vui lòng đăng ký nhận ưu đãi cho email: ${email}`)}`
  }
  return (
    <footer className="mt-24 bg-navy text-cloud print:hidden">
      <div className="container-page footer-grid gap-x-5 gap-y-9 py-10 lg:gap-x-8 lg:py-12">
        <div>
          <div className="inline-block rounded-2xl bg-white px-2.5 py-2">
            <Logo />
          </div>
          <p className="mt-4 max-w-xs text-xs leading-[18px] text-cloud/70">{t.about}</p>
          <ul className="mt-4 space-y-1.5 text-xs leading-4 text-cloud/70">
            <li className="flex items-center gap-2"><span aria-hidden>⌖</span><a href="https://maps.google.com/?q=B%E1%BA%A1ch%20%C4%90%E1%BA%B1ng%2C%20H%E1%BA%A3i%20Ch%C3%A2u%2C%20%C4%90%C3%A0%20N%E1%BA%B5ng" target="_blank" rel="noreferrer" className="transition hover:text-cloud">Bạch Đằng, Hải Châu, Đà Nẵng</a></li>
            <li className="flex items-center gap-2"><span aria-hidden>☎</span><a href="tel:19006868" className="transition hover:text-cloud">1900 6868</a></li>
            <li className="flex items-center gap-2"><span aria-hidden>✉</span><a href="mailto:xinchao@danangai.vn" className="transition hover:text-cloud">xinchao@danangai.vn</a></li>
          </ul>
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
          <h4 className="text-sm leading-5 font-semibold">Nhận ưu đãi</h4>
          <p className="mt-3 text-xs leading-4 text-cloud/70">Mẹo du lịch và khuyến mãi mới mỗi tuần.</p>
          <form onSubmit={subscribe} className="mt-3">
            <input type="email" required value={newsletterEmail} onChange={(event) => setNewsletterEmail(event.target.value)} aria-label="Email nhận ưu đãi" placeholder="Email của bạn" className="h-8 w-full rounded-full bg-white px-3 text-[10px] text-navy outline-none placeholder:text-slate-400" />
            <button type="submit" className="mt-1.5 h-8 w-full rounded-full bg-sunset text-[10px] font-bold text-white transition hover:brightness-110">Đăng ký</button>
          </form>
        </div>
      </div>
      <div className="border-t border-cloud/10">
        <div className="container-page flex flex-col justify-between gap-2 py-4 text-[10px] leading-4 text-cloud/55 sm:flex-row">
          <p>{t.rights}</p>
          <p className="flex gap-2"><Link to="/register#terms" className="transition hover:text-cloud">Điều khoản</Link><span>·</span><Link to="/register#privacy" className="transition hover:text-cloud">Chính sách bảo mật</Link></p>
        </div>
      </div>
    </footer>
  )
}
