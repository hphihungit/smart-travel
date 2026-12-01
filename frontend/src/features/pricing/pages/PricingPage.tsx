import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Modal } from '@/components/Modal'
import { useAuth } from '@/features/auth/AuthContext'
import { vi } from '@/shared/i18n/vi'

const pricing = vi.home.pricing
const faq = vi.home.faq
const comparison = [
  ['Câu hỏi AI mỗi giờ', '20', 'Không giới hạn', 'Không giới hạn'],
  ['Lập lịch trình 1–5 ngày', '✓', '✓', '✓'],
  ['Lưu lịch trình và địa điểm yêu thích', '✓', '✓', '✓'],
  ['Dự toán chi phí chi tiết', 'Cơ bản', '✓', '✓'],
  ['Dự báo thời tiết theo lịch', '—', '✓', '✓'],
  ['Đặt chỗ ưu tiên', '—', '—', '✓'],
  ['Hướng dẫn viên AI giọng nói', '—', '—', '✓'],
  ['Ngôn ngữ hỗ trợ', 'VI', 'VI', 'VI / EN / KR'],
]

export function PricingPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [selected, setSelected] = useState<(typeof pricing.plans)[number] | null>(null)
  return (
    <main className="container-page py-12 md:py-16">
      <header className="mx-auto max-w-2xl text-center">
        <p className="eyebrow">{pricing.eyebrow}</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-foreground md:text-4xl">Chọn gói phù hợp với chuyến đi của bạn</h1>
        <p className="mt-3 text-muted-foreground">Bắt đầu miễn phí. Nâng cấp khi bạn cần thêm trải nghiệm cho hành trình.</p>
        <div className="mt-5 inline-flex rounded-full bg-muted p-1 text-sm font-semibold"><span className="rounded-full bg-primary px-4 py-2 text-primary-foreground">Theo tháng</span><span className="px-4 py-2 text-muted-foreground">Theo năm</span></div>
      </header>

      <section aria-label="Các gói dịch vụ" className="mx-auto mt-10 grid max-w-5xl items-stretch gap-5 md:grid-cols-3">
        {pricing.plans.map((plan, index) => <article key={plan.name} className={`relative flex flex-col rounded-card border bg-background p-6 shadow-btn transition-[transform,box-shadow] duration-300 ease-out hover:z-10 hover:scale-[1.04] hover:shadow-float focus-within:z-10 focus-within:scale-[1.04] focus-within:shadow-float motion-reduce:transition-none ${index === 1 ? 'border-primary shadow-float md:-translate-y-2' : ''}`}>
          {index === 1 && <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-sunset px-3 py-1 text-xs font-bold text-sunset-foreground">{pricing.popular}</span>}
          <div className="flex items-start justify-between"><div><h2 className="text-lg font-bold">{plan.name}</h2><p className="mt-1 text-sm text-muted-foreground">{plan.subtitle}</p></div>{index === 2 && <span aria-hidden className="text-sunset">✦</span>}</div>
          <p className="mt-5"><strong className="text-3xl font-extrabold">{plan.price}</strong><span className="ml-1 text-sm text-muted-foreground">{pricing.perMonth}</span></p>
          <ul className="mt-5 flex-1 space-y-3">{plan.features.map(feature => <li key={feature} className="flex gap-2 text-sm leading-5"><span className="font-bold text-primary">✓</span><span>{feature}</span></li>)}</ul>
          {index === 0 ? <Link to={user ? '/planner' : '/register'} className="mt-6 flex h-11 items-center justify-center rounded-full border font-semibold transition hover:border-primary hover:text-primary">{plan.cta}</Link> : <button type="button" onClick={() => setSelected(plan)} className={`mt-6 h-11 rounded-full font-semibold transition hover:brightness-110 ${index === 1 ? 'bg-primary text-primary-foreground' : 'border hover:border-primary hover:text-primary'}`}>{plan.cta}</button>}
        </article>)}
      </section>
      <p className="mt-5 text-center text-sm text-muted-foreground">Thanh toán VNPay/MoMo sẽ khả dụng sau khi cấu hình merchant key ở backend. Gói tính theo 30 ngày và gia hạn thủ công; các tính năng hiện tại vẫn miễn phí.</p>

      <section className="mx-auto mt-16 max-w-5xl">
        <h2 className="text-center text-2xl font-bold">So sánh chi tiết</h2>
        <div className="mt-6 overflow-x-auto rounded-card border shadow-btn"><table className="w-full min-w-[620px] border-collapse text-left text-sm"><thead className="bg-muted"><tr><th className="p-4">Tính năng</th>{pricing.plans.map(plan => <th className="p-4 text-center" key={plan.name}>{plan.name}</th>)}</tr></thead><tbody>{comparison.map(([feature, ...values]) => <tr key={feature} className="border-t"><th scope="row" className="p-4 font-medium">{feature}</th>{values.map((value, i) => <td key={i} className={`p-4 text-center ${value === '✓' ? 'font-bold text-primary' : 'text-muted-foreground'}`}>{value}</td>)}</tr>)}</tbody></table></div>
      </section>

      <section className="mx-auto mt-16 max-w-2xl">
        <p className="eyebrow text-center">{faq.eyebrow}</p><h2 className="mt-2 text-center text-2xl font-bold">{faq.title}</h2>
        <div className="mt-6 space-y-3">{faq.items.map(item => <details key={item.q} className="group rounded-2xl border px-5 py-4"><summary className="cursor-pointer list-none pr-6 font-semibold marker:hidden">{item.q}<span aria-hidden className="float-right text-primary group-open:rotate-180">⌄</span></summary><p className="mt-3 text-sm leading-6 text-muted-foreground">{item.a}</p></details>)}</div>
      </section>

      {selected && <Modal title={`Chọn gói ${selected.name}`} onClose={() => setSelected(null)}>
        <div className="text-center"><span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-primary text-xl text-primary-foreground">✦</span><p className="mt-4 font-semibold">Tiếp tục đến thanh toán</p><p className="mt-2 text-sm leading-6 text-muted-foreground">Chọn cổng thanh toán ở bước tiếp theo. Đơn hàng chỉ được kích hoạt sau khi VNPay hoặc MoMo xác nhận.</p></div>
        <div className="mt-6 flex gap-3"><button type="button" onClick={() => setSelected(null)} className="h-11 flex-1 rounded-full border font-semibold">Để sau</button><button type="button" onClick={() => navigate(`/checkout/${selected.name.toLowerCase()}`)} className="h-11 flex-1 rounded-full bg-primary font-semibold text-primary-foreground">Tiếp tục</button></div>
      </Modal>}
    </main>
  )
}
