import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAreas, usePlaces } from '../api'
import { FavoriteButton } from '../components/FavoriteButton'
import { Pagination } from '../components/Pagination'
import { formatVnd } from '@/shared/format'
import hero from '@/assets/hero.jpg'

export function HotelsPage() {
  const [area, setArea] = useState('')
  const [limit, setLimit] = useState('')
  const [page, setPage] = useState(1)
  const [nights, setNights] = useState(1)
  const areas = useAreas()
  const params = new URLSearchParams({ category: 'HOTEL', sort: 'price', page: String(page - 1), size: '12' })
  if (area) params.set('area', area)
  if (limit) params.set('priceMax', limit)
  const hotels = usePlaces(params.toString())
  const field = 'mt-1 w-full rounded-xl border bg-background px-3 py-2.5 text-sm font-medium text-foreground'
  return (
    <div className="container-page py-8">
      <div className="rounded-card bg-cover bg-center px-6 py-12 text-white sm:p-12"
        style={{ backgroundImage: `linear-gradient(90deg,#063552ed,#06355240),url(${hero})` }}>
        <h1 className="text-3xl font-extrabold sm:text-4xl">Khách sạn Đà Nẵng</h1>
        <p className="mt-3 max-w-md">So sánh chi phí lưu trú và chọn nơi ở cho lịch trình của bạn.</p>
      </div>
      <div className="my-6 grid gap-4 text-sm font-bold sm:grid-cols-3">
        <label>Khu vực<select className={field} value={area} onChange={e => { setArea(e.target.value); setPage(1) }}>
          <option value="">Tất cả khu vực</option>
          {areas.data?.map(a => <option key={a.slug} value={a.slug}>{a.name}</option>)}
        </select></label>
        <label>Giá khởi điểm mỗi đêm<select className={field} value={limit} onChange={e => { setLimit(e.target.value); setPage(1) }}>
          <option value="">Mọi mức giá</option>
          {[500000, 1000000, 1500000, 2000000].map(v => <option key={v} value={v}>Đến {formatVnd(v)}</option>)}
        </select></label>
        <label>Ước tính cho một phòng<select className={field} value={nights} onChange={e => setNights(Number(e.target.value))}>
          {[1, 2, 3, 4].map(n => <option key={n} value={n}>{n} đêm</option>)}
        </select></label>
      </div>
      {hotels.isError ? <button onClick={() => hotels.refetch()}>Không tải được khách sạn. Thử lại</button>
        : !hotels.data || hotels.isPlaceholderData ? <p>Đang tìm khách sạn…</p>
        : !hotels.data.total ? <p>Chưa có khách sạn phù hợp. Hãy thử khu vực hoặc mức giá khác.</p>
        : <>
          <h2 className="mb-4 text-lg font-bold">{hotels.data.total} khách sạn · Giá thấp đến cao</h2>
          <div className="grid gap-5 md:grid-cols-2">
            {hotels.data.items.map(h => (
              <article className="flex flex-col rounded-card border bg-background p-6 shadow-sm" key={h.id}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-primary">{h.area.name}</p>
                    <h3 className="mt-1 text-xl font-bold hover:text-primary"><Link to={`/places/${h.slug}`}>{h.name}</Link></h3>
                  </div>
                  <FavoriteButton placeId={h.id} className="h-10 w-10 shrink-0 border" />
                </div>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-4 pt-6">
                  {h.priceFrom ? <div>
                    <p className="text-sm text-muted-foreground">{formatVnd(h.priceFrom)} / đêm</p>
                    <p className="text-lg font-bold text-primary">Từ {formatVnd(h.priceFrom * nights)} / {nights} đêm</p>
                  </div> : <p>Liên hệ để biết giá</p>}
                  <Link to={`/places/${h.slug}`} aria-label={`Xem chi tiết ${h.name}`} className="rounded-full bg-primary px-5 py-3 text-sm font-bold text-white">Xem chi tiết</Link>
                </div>
              </article>
            ))}
          </div>
          <Pagination page={page} totalPages={Math.ceil(hotels.data.total / 12)} onChange={setPage} />
        </>}
      <p className="mt-6 text-sm text-muted-foreground">Giá tham khảo cho một phòng. Hãy xác nhận giá và tình trạng phòng trực tiếp với khách sạn trước khi đặt.</p>
    </div>
  )
}
