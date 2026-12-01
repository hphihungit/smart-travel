import { Link, useParams } from 'react-router-dom'
import { vi } from '@/shared/i18n/vi'

const plans = vi.home.pricing.plans

export function SelectedPlanPage() {
  const { plan: slug } = useParams()
  const plan = plans.find(item => item.name.toLowerCase() === slug?.toLowerCase())
  if (!plan) return <main className="container-page py-16 text-center"><h1 className="text-2xl font-bold">Không tìm thấy gói</h1><Link className="mt-4 inline-block text-primary underline" to="/pricing">Xem các gói AI</Link></main>
  const premium = plan.name === 'Premium'
  return <main className="container-page max-w-4xl py-12 md:py-16">
    <header className={`relative overflow-hidden rounded-3xl p-8 text-white shadow-card sm:p-12 ${premium ? 'bg-navy' : 'bg-gradient-ocean'}`}>
      {premium && <span aria-hidden className="absolute -right-8 -top-16 size-64 rounded-full border border-sunset/25" />}
      <p className={`text-sm font-bold uppercase tracking-[.16em] ${premium ? 'text-sunset' : 'text-white/75'}`}>{premium ? '✦ GÓI CAO CẤP' : 'GÓI AI PLUS'}</p>
      <h1 className="mt-3 text-4xl font-extrabold">Danang AI {plan.name}</h1>
      <p className="mt-3 text-white/85">{premium ? 'Trải nghiệm trọn bộ trợ lý du lịch AI cao cấp.' : 'Thêm sức mạnh AI cho mọi kế hoạch du lịch.'}</p>
      <div className="mt-6 flex flex-wrap items-center gap-3"><strong className="text-3xl">{plan.price}</strong><span className="rounded-full bg-white/15 px-3 py-1.5 text-sm font-semibold">30 ngày · gia hạn thủ công</span></div>
    </header>
    <section className="mt-8 rounded-3xl border bg-white p-6 shadow-card sm:p-8">
      <h2 className="text-xl font-extrabold">{premium ? 'Quyền lợi Premium' : 'Quyền lợi Plus'}</h2>
      <ul className="mt-5 grid gap-4 sm:grid-cols-2">{plan.features.map((feature, index) => <li key={feature} className={`flex gap-3 rounded-2xl p-4 ${premium && index > 1 ? 'bg-orange-50' : 'bg-muted/50'}`}><span className={`font-extrabold ${premium && index > 1 ? 'text-sunset' : 'text-primary'}`}>✓</span><span className="text-sm font-medium">{feature}</span></li>)}</ul>
      <div className="mt-8 rounded-2xl bg-ocean-soft p-5"><h2 className="font-extrabold">Bắt đầu chuyến đi của bạn</h2><p className="mt-1 text-sm text-muted-foreground">Dùng các công cụ AI để khám phá Đà Nẵng và lên kế hoạch phù hợp.</p><div className="mt-4 flex flex-wrap gap-3"><Link to="/chat" className="rounded-full bg-primary px-5 py-3 text-sm font-bold text-white">Mở AI Chat</Link><Link to="/planner/ai" className="rounded-full border border-primary/20 bg-white px-5 py-3 text-sm font-bold text-primary">Lập lịch trình</Link><Link to="/pricing" className="rounded-full border bg-white px-5 py-3 text-sm font-bold">Các gói khác</Link></div></div>
    </section>
  </main>
}
