import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useAuth } from '@/features/auth/AuthContext'
import { useChatQuota } from '@/features/chat/api'
import { getMyPlan } from '@/features/pricing/api'

export function MyPlanPage() {
  const { user } = useAuth()
  const currentPlan = useQuery({ queryKey: ['payment','plan'], queryFn: getMyPlan, enabled: !!user })
  const planName = currentPlan.data?.plan ?? 'FREE'
  const quota = useChatQuota(user ? String(user.id) : null)
  const used = quota.data?.used ?? 0
  const limit = quota.data?.limit ?? (planName === 'FREE' ? 20 : 10_000)
  const percent = Math.min(100, limit > 0 ? used / limit * 100 : 0)

  return <main className="container-page max-w-5xl py-10 md:py-14">
    <Link to="/account" className="text-sm font-semibold text-primary hover:underline">← Quay lại tài khoản</Link>
    <header className="mt-7">
      <p className="eyebrow">Tài khoản · Gói AI</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-navy md:text-4xl">Gói AI của tôi</h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">Theo dõi gói hiện tại, hạn mức AI và các tính năng bạn có thể dùng cho chuyến đi.</p>
    </header>

    <section className="mt-8 grid gap-5 md:grid-cols-[1.2fr_.8fr]">
      <article className="overflow-hidden rounded-3xl border bg-white shadow-card">
        <div className="bg-gradient-ocean px-6 py-6 text-white sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-semibold text-white/80">GÓI ĐANG SỬ DỤNG</p><h2 className="mt-1 text-3xl font-extrabold">{currentPlan.isLoading ? 'Đang tải…' : planName === 'FREE' ? 'Free' : planName}</h2></div><span className="rounded-full bg-white/20 px-4 py-2 text-sm font-bold">Đang hoạt động</span></div>
        </div>
        <div className="p-6 sm:p-8">
          <div className="flex items-baseline justify-between gap-3"><h3 className="font-bold">Lượt hỏi AI trong giờ này</h3><strong className="text-primary">{quota.isLoading ? 'Đang tải…' : limit >= 10_000 ? `${used} · Không giới hạn` : `${used} / ${limit}`}</strong></div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-turquoise transition-all" style={{ width: `${percent}%` }} /></div>
          <p className="mt-2 text-xs text-muted-foreground">{planName === 'FREE' ? 'Hạn mức được làm mới theo chu kỳ một giờ.' : `Gói có hiệu lực đến ${currentPlan.data?.expiresAt ? new Date(currentPlan.data.expiresAt).toLocaleDateString('vi-VN') : '—'}.`}</p>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">{['Trò chuyện với trợ lý AI', 'Tạo lịch trình 1–5 ngày', 'Lưu chuyến đi và địa điểm yêu thích', 'Xem dự báo thời tiết Đà Nẵng'].map(item => <li key={item} className="flex gap-2 text-sm"><span className="font-bold text-primary">✓</span>{item}</li>)}</ul>
          <div className="mt-7 flex flex-wrap gap-3"><Link to="/chat" className="rounded-full bg-primary px-5 py-3 text-sm font-bold text-white hover:brightness-110">Trò chuyện với AI</Link><Link to="/planner/ai" className="rounded-full border px-5 py-3 text-sm font-bold hover:border-primary hover:text-primary">Tạo lịch trình</Link></div>
        </div>
      </article>
      <aside className="flex flex-col justify-between rounded-3xl bg-navy p-6 text-white shadow-card sm:p-8">
        <div><p className="text-sm font-bold text-sunset">✦ {planName === 'PREMIUM' ? 'GÓI CAO NHẤT' : 'NÂNG CẤP GÓI'}</p><h2 className="mt-3 text-2xl font-extrabold">{planName === 'PREMIUM' ? 'Bạn đang dùng Premium' : planName === 'PLUS' ? 'Nâng cấp lên Premium' : 'Khám phá Plus và Premium'}</h2><p className="mt-3 text-sm leading-6 text-white/75">Thanh toán qua VNPay hoặc MoMo. Gói được kích hoạt sau khi hệ thống nhận và xác thực thông báo thanh toán từ cổng.</p></div>
        <Link to="/pricing" className="mt-8 flex min-h-12 items-center justify-center rounded-full bg-sunset px-5 text-sm font-bold text-white transition hover:brightness-110">So sánh các gói</Link>
      </aside>
    </section>

    <section className="mt-8 rounded-3xl border bg-white p-6 shadow-card sm:p-8">
      <h2 className="text-xl font-extrabold">Bạn có thể làm gì với Danang AI?</h2>
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <Link to="/chat" className="rounded-2xl border p-5 transition hover:border-primary"><span className="text-2xl text-primary">✧</span><h3 className="mt-3 font-bold">Hỏi trợ lý AI</h3><p className="mt-1 text-sm text-muted-foreground">Tìm gợi ý ăn uống, vui chơi và thông tin điểm đến.</p></Link>
        <Link to="/planner" className="rounded-2xl border p-5 transition hover:border-primary"><span className="text-2xl text-primary">▤</span><h3 className="mt-3 font-bold">Lập lịch trình</h3><p className="mt-1 text-sm text-muted-foreground">Tạo chuyến đi theo ngày, sở thích và ngân sách.</p></Link>
        <Link to="/weather" className="rounded-2xl border p-5 transition hover:border-primary"><span className="text-2xl text-primary">☼</span><h3 className="mt-3 font-bold">Xem thời tiết</h3><p className="mt-1 text-sm text-muted-foreground">Theo dõi dự báo và tham khảo gợi ý phù hợp.</p></Link>
      </div>
    </section>
  </main>
}
