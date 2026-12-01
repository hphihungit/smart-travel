import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { useAuth } from '@/features/auth/AuthContext'
import { completePlanSelection } from '@/features/pricing/api'
import { vi } from '@/shared/i18n/vi'

const plans = vi.home.pricing.plans

export function PaymentStepPage() {
  const { plan: slug } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const plan = plans.find(item => item.name.toLowerCase() === slug?.toLowerCase())
  const provider = params.get('provider') === 'MOMO' ? 'MoMo' : 'VNPay'
  const qrValue = `DANANG-AI|${provider}|${plan?.name ?? ''}|${plan?.price ?? ''}|30-DAYS`
  if (!plan || plan.name === 'Free') return <main className="container-page py-16 text-center"><h1 className="text-2xl font-bold">Không tìm thấy gói</h1><Link className="mt-4 inline-block text-primary underline" to="/pricing">Xem các gói AI</Link></main>

  async function finishPaymentFlow() {
    if (!user) {
      navigate('/login', { state: { from: `/checkout/${slug}/pay?provider=${params.get('provider') ?? 'VNPAY'}` } })
      return
    }
    setSaving(true); setError('')
    try {
      await completePlanSelection(plan!.name.toUpperCase())
      navigate(`/payment/result?demo=true&plan=${slug}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chưa lưu được gói. Vui lòng thử lại.')
    } finally { setSaving(false) }
  }

  return <main className="container-page grid min-h-[70vh] max-w-4xl content-center py-10">
    <Link to={`/checkout/${slug}`} className="text-sm font-semibold text-primary hover:underline">← Quay lại</Link>
    <div className="mt-5 grid overflow-hidden rounded-3xl border bg-white shadow-card md:grid-cols-[1fr_.8fr]">
      <section className="p-7 sm:p-10"><span className="grid size-12 place-items-center rounded-xl bg-primary text-xl font-extrabold text-white">{provider === 'VNPay' ? 'V' : 'M'}</span><p className="eyebrow mt-6">{provider}</p><h1 className="mt-2 text-2xl font-extrabold">Thanh toán gói {plan.name}</h1><p className="mt-2 text-sm text-muted-foreground">Quét mã QR bằng ứng dụng {provider} để tiếp tục.</p>
        <div className="mx-auto mt-7 grid size-52 place-items-center rounded-2xl border bg-white p-3 shadow-btn"><QRCodeSVG value={qrValue} size={184} level="H" includeMargin /></div>
        <p className="mt-4 text-center text-sm font-semibold">{plan.price} · 30 ngày</p>
        {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
        <button type="button" disabled={saving} onClick={() => void finishPaymentFlow()} className="mt-7 h-12 w-full rounded-full bg-primary font-bold text-white hover:brightness-110 disabled:opacity-60">{saving ? 'Đang hoàn tất…' : 'Tôi đã thanh toán'}</button>
      </section>
      <aside className="bg-muted/50 p-7 sm:p-10"><h2 className="font-extrabold">Chi tiết đơn hàng</h2><div className="mt-5 space-y-4 text-sm"><p className="flex justify-between gap-3"><span className="text-muted-foreground">Gói</span><strong>{plan.name}</strong></p><p className="flex justify-between gap-3"><span className="text-muted-foreground">Phương thức</span><strong>{provider}</strong></p><p className="flex justify-between gap-3 border-t pt-4"><span className="font-bold">Tổng thanh toán</span><strong className="text-primary">{plan.price}</strong></p></div></aside>
    </div>
  </main>
}
