import { useState } from 'react'
import { useQueries } from '@tanstack/react-query'
import { placeQuery } from '@/features/places/api'
import { useHotels } from '../api'
import type { PlaceRef } from '../draft'
import { formatVnd } from '@/shared/format'

export function HotelPicker({ selected, onSelect, nights, adults, auto, error }: {
  selected: PlaceRef | null
  onSelect: (hotel: PlaceRef | null) => void
  nights: number
  adults: number
  auto?: boolean
  error?: string
}) {
  const [cap, setCap] = useState(0)
  const hotels = useHotels(true)
  const items = hotels.data?.items ?? []
  // Giá khởi điểm trên thẻ không phải mức dự trù của bộ lập lịch.
  const details = useQueries({ queries: items.map(h => ({ ...placeQuery(h.slug), staleTime: 60000 })) })
  const rooms = Math.ceil(adults / 2)
  const options = items.flatMap((h, i) => {
    const rate = details[i].data?.prices.find(p => p.type === 'ROOM_PER_NIGHT')?.maxVnd
    return rate != null && (!cap || rate <= cap) ? [{ ...h, rate }] : []
  }).sort((a, b) => a.rate - b.rate)
  const loading = hotels.isPending || details.some(d => d.isPending)
  const failed = hotels.isError || details.some(d => d.isError)
  const choice = options.find(h => h.id === selected?.id)
  const style = 'mt-1 block w-full rounded-xl border bg-background px-3 py-3 text-sm text-foreground'
  return <div className="space-y-3">
    <label className="block text-sm font-semibold">Mức giá tối đa mỗi phòng / đêm
      <select className={style} value={cap} onChange={e => {
        const next = Number(e.target.value)
        setCap(next)
        if (next && (!choice || choice.rate > next)) onSelect(null)
      }}>
        <option value={0}>Tất cả mức giá</option>
        {[1000000, 1500000, 2000000, 3500000].map(v =>
          <option value={v} key={v}>Đến {formatVnd(v)}</option>)}
      </select>
    </label>
    {(!auto || cap > 0) && <label className="block text-sm font-semibold">Khách sạn muốn ở
      <select id="f-lodging.placeId" value={selected?.id ?? ''} className={style} aria-invalid={!!error}
        onChange={e => {
          const h = options.find(o => o.id === Number(e.target.value))
          onSelect(h ? { id: h.id, name: h.name, slug: h.slug } : null)
        }}>
        <option value="">{loading ? 'Đang tải giá phòng…' : 'Chọn khách sạn'}</option>
        {selected && !choice && <option value={selected.id}>{selected.name}</option>}
        {options.map(h => <option key={h.id} value={h.id}>{h.name} · {h.area.name} · {formatVnd(h.rate)}/đêm</option>)}
      </select>
    </label>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {failed && <button type="button" className="text-sm text-primary" onClick={() => {
      if (hotels.isError) void hotels.refetch()
      details.filter(d => d.isError).forEach(d => void d.refetch())
    }}>Thiếu dữ liệu giá phòng. Tải lại</button>}
    {!loading && !failed && !options.length && <p>Không có khách sạn trong mức giá này.</p>}
    <p className="text-sm text-muted-foreground">
      {choice ? `Dự trù ${rooms} phòng × ${nights} đêm × ${formatVnd(choice.rate)} = ${formatVnd(rooms * nights * choice.rate)}`
        : 'Chọn mức giá để lọc theo giá dự trù cao nhất của mỗi khách sạn.'}
    </p>
  </div>
}
