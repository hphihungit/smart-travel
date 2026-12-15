import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import type { PaymentProvider } from '@/features/pricing/api'
import { vi } from '@/shared/i18n/vi'

const plans = vi.home.pricing.plans

export function CheckoutPage() {
  const { plan: slug } = useParams()
  const navigate = useNavigate()
  const plan = plans.find(item => item.name.toLowerCase() === slug?.toLowerCase())
  const [provider, setProvider] = useState<PaymentProvider>('VNPAY')

  if (!plan || plan.name === 'Free') return <main className="container-page py-16 text-center"><h1 className="text-2xl font-bold">Không tìm thấy gói</h1><Link className="mt-4 inline-block text-primary underline" to="/pricing">Xem các gói AI</Link></main>

  return <main className="container-page max-w-5xl py-10 md:py-14">
    <Link to="/pricing" className="text-sm font-semibold text-primary hover:underline">← Quay lại chọn gói</Link>
    <header className="mt-7"><p className="eyebrow">Gói AI · Thanh toán</p><h1 className="mt-2 text-3xl font-extrabold tracking-tight text-navy md:text-4xl">Xác nhận gói {plan.name}</h1><p className="mt-3 text-muted-foreground">Chọn phương thức để tiếp tục.</p></header>
    <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1.2fr_.8fr]">
      <section className="rounded-3xl border bg-white p-6 shadow-card sm:p-8">
        <h2 className="text-xl font-extrabold">Phương thức thanh toán</h2>
        <div className="mt-5 space-y-3">
          {([{id:'VNPAY',name:'VNPay',desc:'ATM nội địa, QR và thẻ quốc tế'}, {id:'MOMO',name:'Ví MoMo',desc:'Thanh toán qua ứng dụng MoMo'}] as const).map(method => <label key={method.id} className={`flex cursor-pointer items-center justify-between gap-4 rounded-2xl border p-4 ${provider===method.id?'border-primary bg-ocean-soft':''}`}><span className="flex items-center gap-3"><input type="radio" name="provider" value={method.id} checked={provider===method.id} onChange={()=>setProvider(method.id)} /><span><span className="block text-sm font-bold">{method.name}</span><span className="block text-xs text-muted-foreground">{method.desc}</span></span></span><span className="text-xs font-semibold text-primary">Chọn</span></label>)}
        </div>
        <button type="button" onClick={() => navigate(`/checkout/${slug}/pay?provider=${provider}`)} className="mt-6 h-12 w-full rounded-full bg-primary font-bold text-white hover:brightness-110">Tiếp tục</button>
      </section>
      <aside className="rounded-3xl bg-navy p-6 text-white shadow-card sm:p-8"><h2 className="text-lg font-extrabold">Tóm tắt đơn hàng</h2><div className="mt-5 flex justify-between gap-4 border-b border-white/15 pb-5"><span>Danang AI {plan.name}</span><strong>{plan.price}</strong></div><div className="mt-5 flex justify-between gap-4"><strong>Tổng cộng</strong><strong className="text-xl text-sunset">{plan.price} / 30 ngày</strong></div></aside>
    </div>
  </main>
}
