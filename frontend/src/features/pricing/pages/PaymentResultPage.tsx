import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useEffect } from 'react'
import { useAuth } from '@/features/auth/AuthContext'
import { getPaymentStatus } from '@/features/pricing/api'

export function PaymentResultPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const ref = params.get('order') ?? ''
  const demo = params.get('demo') === 'true'
  const selectedPlan = params.get('plan')?.toUpperCase()
  const { user, ready } = useAuth()
  const payment = useQuery({ queryKey: ['payment', ref], queryFn: () => getPaymentStatus(ref), enabled: !demo && !!ref && !!user, refetchInterval: q => q.state.data?.status === 'PENDING' ? 2500 : false, retry: 1 })
  const paid = demo || payment.data?.status === 'PAID'
  const failed = payment.data?.status === 'FAILED' || payment.data?.status === 'CANCELLED'
  useEffect(() => {
    if (!demo || !selectedPlan) return
    const timer = window.setTimeout(() => navigate(`/plans/${selectedPlan.toLowerCase()}`, { replace: true }), 1800)
    return () => window.clearTimeout(timer)
  }, [demo, navigate, selectedPlan])
  return <main className="container-page grid min-h-[60vh] max-w-2xl content-center py-12">
    <section className="rounded-3xl border bg-white p-7 text-center shadow-card sm:p-10">
      <span className={`mx-auto grid size-14 place-items-center rounded-2xl text-2xl text-white ${paid?'bg-turquoise':failed?'bg-destructive':'bg-primary'}`}>{paid?'✓':failed?'!':'…'}</span>
      <h1 className="mt-5 text-2xl font-extrabold">{paid?'Thanh toán thành công':failed?'Giao dịch chưa hoàn tất':'Đang xác nhận thanh toán'}</h1>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">{demo?`Bạn đã hoàn tất các bước thanh toán gói ${selectedPlan ?? ''}.`:paid?`Gói ${payment.data?.plan} đã được kích hoạt.${payment.data?.receiptEmailSent?' Biên nhận đã được gửi tới email tài khoản.':' Chưa gửi được biên nhận qua email, vui lòng liên hệ hỗ trợ.'}`:failed?'Giao dịch không thành công hoặc đã bị hủy. Bạn chưa bị tính phí.':'Cổng thanh toán đang gửi kết quả về hệ thống. Trang sẽ tự cập nhật khi xác nhận xong.'}</p>
      {!ready && <p className="mt-3 text-sm text-muted-foreground">Đang kiểm tra phiên đăng nhập…</p>}
      {ready && !user && <p className="mt-3 text-sm">Đăng nhập lại để xem trạng thái đơn hàng. Mã đơn: <code>{ref}</code></p>}
      {ref && <p className="mt-4 text-xs text-muted-foreground">Mã giao dịch: {ref}</p>}
      {payment.isError && <p role="alert" className="mt-3 text-sm text-destructive">Chưa đọc được trạng thái giao dịch. Vui lòng tải lại trang sau ít phút hoặc liên hệ hỗ trợ kèm mã đơn.</p>}
      <div className="mt-7 flex flex-wrap justify-center gap-3">{demo?<Link to={`/plans/${(selectedPlan ?? 'plus').toLowerCase()}`} className="rounded-full bg-primary px-5 py-3 text-sm font-bold text-white">Xem gói {selectedPlan}</Link>:paid?<Link to="/account/plan" className="rounded-full bg-primary px-5 py-3 text-sm font-bold text-white">Xem gói của tôi</Link>:failed?<Link to="/pricing" className="rounded-full bg-primary px-5 py-3 text-sm font-bold text-white">Thử lại</Link>:<Link to="/" className="rounded-full border px-5 py-3 text-sm font-bold">Về trang chủ</Link>}</div>
    </section>
  </main>
}
