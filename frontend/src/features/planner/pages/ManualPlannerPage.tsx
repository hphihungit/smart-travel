import { useRef, useState, type DragEvent, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { placeQuery } from '@/features/places/api'
import { HotelPicker } from '../components/HotelPicker'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/AuthContext'
import { AiSuggestionPanel } from '@/features/planner/components/AiSuggestionPanel'
import { PlaceImage } from '@/features/places/components/PlaceImage'
import { useSaveItinerary } from '@/features/itinerary/api'
import { api } from '@/shared/api/client'
import type { ItineraryItem, Page, PlaceCard, RecomputeBody, TripRequest } from '@/shared/api/types'
import { formatVnd } from '@/shared/format'

type Slot = ItineraryItem['slot']
type ManualItem = {
  key: string
  type: 'VISIT' | 'MEAL' | 'FREE'
  slot: Slot
  place: PlaceCard | null
  title: string
  address: string
  duration: number
  cost: number
  note: string
}
type CategoryFilter = 'ALL' | 'ATTRACTION' | 'FOOD' | 'HOTEL' | 'CAFE' | 'SHOPPING' | 'ACTIVITY'

const SLOT_INFO: { id: Slot; title: string; time: string }[] = [
  { id: 'MORNING', title: 'Buổi sáng', time: '08:00 – 12:00' },
  { id: 'AFTERNOON', title: 'Buổi chiều', time: '13:00 – 17:00' },
  { id: 'EVENING', title: 'Buổi tối', time: '18:00 – 22:00' },
]
const FILTERS: { id: CategoryFilter; label: string }[] = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'ATTRACTION', label: 'Tham quan' },
  { id: 'FOOD', label: 'Ăn uống' },
  { id: 'HOTEL', label: 'Khách sạn' },
  { id: 'CAFE', label: 'Cà phê' },
  { id: 'SHOPPING', label: 'Mua sắm' },
  { id: 'ACTIVITY', label: 'Hoạt động' },
]

function localIsoDate(date: Date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function addDays(iso: string, amount: number) {
  const d = new Date(`${iso}T00:00:00`)
  d.setDate(d.getDate() + amount)
  return localIsoDate(d)
}

function dateLabel(iso: string, options: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit' }) {
  return new Intl.DateTimeFormat('vi-VN', options).format(new Date(`${iso}T00:00:00`))
}

function fieldClass() {
  return 'mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15'
}

const defaultDate = () => localIsoDate(new Date(Date.now() + 86_400_000))

/** Trang tự lập lịch trình: nhập thông tin chuyến đi, thêm địa điểm vào từng ngày, rồi lưu thành lịch trình. */
export function ManualPlannerPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const save = useSaveItinerary()
  const [step, setStep] = useState<'details' | 'builder' | 'hotel'>('details')
  const [startDate, setStartDate] = useState(defaultDate)
  const [days, setDays] = useState(3)
  const [adults, setAdults] = useState(2)
  const [children, setChildren] = useState(0)
  const [budget, setBudget] = useState(6_000_000)
  const [activeDay, setActiveDay] = useState(0)
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [params] = useSearchParams()
  const [hotelSlug, setHotelSlug] = useState(params.get('hotel') ?? '')
  const [filter, setFilter] = useState<CategoryFilter>(hotelSlug ? 'HOTEL' : 'ALL')
  const hotelQuery = useQuery({ ...placeQuery(hotelSlug), enabled: !!hotelSlug })
  const hotel = hotelQuery.data?.category === 'HOTEL' ? hotelQuery.data : null
  const rate = hotel?.prices.find(p => p.type === 'ROOM_PER_NIGHT')?.maxVnd
  const rooms = Math.ceil(adults / 2)
  const lodgingCost = (rate ?? 0) * rooms * (days - 1)
  const [itemsByDay, setItemsByDay] = useState<ManualItem[][]>([[], [], []])
  const [freeOpen, setFreeOpen] = useState(false)
  const [freeTitle, setFreeTitle] = useState('')
  const [freeAddress, setFreeAddress] = useState('')
  const [freeCost, setFreeCost] = useState('')
  const [freeDuration, setFreeDuration] = useState('60')
  const [freeSlot, setFreeSlot] = useState<Slot>('AFTERNOON')
  const [title, setTitle] = useState('')
  const [formError, setFormError] = useState('')
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const places = useQuery({
    queryKey: ['manual-planner', 'places', filter, debouncedQuery],
    queryFn: () => {
      const query = new URLSearchParams({ size: '50' })
      if (filter !== 'ALL') query.set('category', filter)
      if (debouncedQuery.trim().length >= 2) query.set('q', debouncedQuery.trim())
      return api<Page<PlaceCard>>(`/places?${query}`)
    },
    staleTime: 60_000,
  })
  const visiblePlaces = places.data?.items ?? []
  const allItems = itemsByDay.flat()
  const activityCost = allItems.reduce((sum, item) => sum + item.cost * (item.type === 'FREE' ? (item.cost > 0 ? 1 : 0) : adults + children), 0)
  const totalCost = activityCost + lodgingCost
  const budgetRatio = budget > 0 ? Math.min(100, Math.round((totalCost / budget) * 100)) : 0
  const daysArray = Array.from({ length: days }, (_, i) => i)

  function changeQuery(value: string) {
    setQuery(value)
    if (searchTimer.current) clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(() => setDebouncedQuery(value), 250)
  }

  function changeDays(value: number) {
    const next = Math.max(1, Math.min(5, value))
    setDays(next)
    if (next === 1) setHotelSlug('')
    setItemsByDay((old) => Array.from({ length: next }, (_, i) => old[i] ?? []))
    setActiveDay((old) => Math.min(old, next - 1))
  }

  function addPlace(place: PlaceCard, day = activeDay, slot: Slot = 'MORNING') {
    if (place.category === 'HOTEL') {
      if (days > 1) setHotelSlug(place.slug)
      setFormError(days === 1 ? 'Chọn chuyến đi từ 2 ngày để thêm khách sạn.' : '')
      return
    }
    const type: ManualItem['type'] = place.category === 'FOOD' ? 'MEAL' : 'VISIT'
    setItemsByDay((old) => old.map((list, i) => i === day ? [...list, {
      key: crypto.randomUUID(), type, slot, place, title: place.name, address: place.area.name,
      duration: Math.max(30, place.avgVisitMinutes || 60), cost: place.priceFrom ?? 0, note: '',
    }] : list))
  }

  function dropPlace(event: DragEvent<HTMLElement>, day: number, slot: Slot) {
    event.preventDefault()
    const id = Number(event.dataTransfer.getData('text/place-id'))
    const place = (places.data?.items ?? []).find((p) => p.id === id)
    if (place) addPlace(place, day, slot)
  }

  function addFreeActivity(event: FormEvent) {
    event.preventDefault()
    const cleanTitle = freeTitle.trim()
    if (!cleanTitle) return
    const item: ManualItem = {
      key: crypto.randomUUID(), type: 'FREE', slot: freeSlot, place: null, title: cleanTitle,
      address: freeAddress.trim(), duration: Math.max(15, Number(freeDuration) || 60),
      cost: Math.max(0, Number(freeCost.replace(/\D/g, '')) || 0), note: '',
    }
    setItemsByDay((old) => old.map((list, i) => i === activeDay ? [...list, item] : list))
    setFreeOpen(false)
    setFreeTitle('')
    setFreeAddress('')
    setFreeCost('')
    setFreeDuration('60')
  }

  function removeItem(day: number, key: string) {
    setItemsByDay((old) => old.map((list, i) => i === day ? list.filter((item) => item.key !== key) : list))
  }

  function reviewHotel() {
    if (days === 1) return saveTrip()
    setFormError('')
    setStep('hotel')
    window.scrollTo(0, 0)
  }

  function saveTrip() {
    if (hotelSlug && (!hotel || rate == null)) {
      setFormError('Hãy kiểm tra lại giá phòng trước khi lưu.')
      return
    }
    if (!user) {
      navigate('/login', { state: { from: '/planner/manual' } })
      return
    }
    if (!allItems.length) {
      setFormError('Hãy thêm ít nhất một địa điểm hoặc hoạt động trước khi lưu.')
      return
    }
    setFormError('')
    const request: TripRequest = {
      mode: 'MANUAL', startDate, days, adults, children,
      ...(budget > 0 ? { budgetVnd: budget } : {}),
      spendLevel: 'STANDARD', interests: [], pace: 'NORMAL', transport: 'WALK_GRAB',
      lodging: hotel ? { mode: 'PLACE', placeId: hotel.id } : { mode: 'NONE' }, mustInclude: [], exclude: [],
    }
    const plan: RecomputeBody = {
      request,
      days: itemsByDay.map((items, i) => ({
        dayIndex: i + 1,
        zone: null,
        items: items.map((item) => ({
          type: item.type,
          slot: item.slot,
          ...(item.place ? { placeId: item.place.id } : {}),
          startLocked: false,
          ...(item.type === 'FREE' ? {
            durationMinutes: item.duration,
            title: item.title,
            ...(item.address ? { address: item.address } : {}),
            userCostVnd: item.cost,
            costPerPerson: false,
          } : {}),
        })),
      })),
    }
    const tripTitle = title.trim() || `Đà Nẵng ${days} ngày · ${dateLabel(startDate)}`
    save.mutate({ title: tripTitle, plan }, {
      onSuccess: (result) => navigate(`/itineraries/${result.id}`),
      onError: () => setFormError('Chưa lưu được lịch trình. Vui lòng thử lại sau.'),
    })
  }

  return (
    <main className="min-h-[calc(100vh-5rem)] bg-[#f4f7f9] pb-12">
      <div className="container-page pt-7 sm:pt-10">
        <Link to="/planner" className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition hover:text-primary">
          <span aria-hidden>‹</span> Quay lại chọn cách lập lịch
        </Link>

        {step === 'details' ? (
          <section className="mx-auto max-w-3xl pb-12 pt-8 sm:pt-12">
            <div className="text-center">
              <p className="text-xs font-bold uppercase tracking-[.18em] text-turquoise">TỰ LẬP LỊCH TRÌNH</p>
              <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">Thông tin chuyến đi của bạn</h1>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">
                Chọn ngày đi và ngân sách. Sau đó tự sắp xếp các địa điểm theo lịch trình phù hợp với bạn.
              </p>
              <div className="mx-auto mt-6 flex max-w-xs items-center justify-center gap-3 text-xs font-semibold">
                <span className="flex items-center gap-2 text-primary"><span className="grid size-7 place-items-center rounded-full bg-primary text-white">1</span> Thông tin chuyến đi</span>
                <span className="h-px w-8 bg-border" />
                <span className="flex items-center gap-2 text-muted-foreground"><span className="grid size-7 place-items-center rounded-full border bg-white">2</span> Tự lên lịch trình</span>
              </div>
            </div>

            <div className="mt-8 rounded-3xl border bg-white p-5 shadow-card sm:p-8">
              <div className="grid gap-5 sm:grid-cols-2">
                <label className="text-sm font-semibold">Ngày đi
                  <input className={fieldClass()} type="date" min={localIsoDate(new Date())} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                </label>
                <label className="text-sm font-semibold">Số ngày
                  <select className={fieldClass()} value={days} onChange={(e) => changeDays(Number(e.target.value))}>
                    {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} ngày {n > 1 ? `· ${n - 1} đêm` : ''}</option>)}
                  </select>
                </label>
                <Counter label="Người lớn" value={adults} min={1} max={Math.max(1, 20 - children)} onChange={setAdults} />
                <Counter label="Trẻ em" value={children} min={0} max={20 - adults} onChange={setChildren} />
              </div>

              <label className="mt-5 block text-sm font-semibold">Ngân sách dự kiến
                <div className="mt-1.5 flex items-center rounded-xl border border-border px-3.5 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15">
                  <input className="min-w-0 flex-1 bg-transparent py-3 text-base outline-none" inputMode="numeric" value={budget ? budget.toLocaleString('vi-VN') : ''}
                    onChange={(e) => setBudget(Number(e.target.value.replace(/\D/g, '')) || 0)} aria-label="Ngân sách dự kiến" />
                  <span className="text-sm text-muted-foreground">VND</span>
                </div>
              </label>
              <div className="mt-3 flex flex-wrap gap-2">
                {[3_500_000, 6_000_000, 10_000_000, 15_000_000].map((amount) => (
                  <button type="button" key={amount} onClick={() => setBudget(amount)}
                    className={`rounded-full border px-3.5 py-2 text-xs font-semibold transition ${budget === amount ? 'border-primary bg-primary/5 text-primary' : 'hover:border-primary hover:text-primary'}`}>
                    {formatVnd(amount)}
                  </button>
                ))}
              </div>

              <div className="mt-7 flex flex-col-reverse items-center justify-between gap-3 sm:flex-row">
                <p className="text-xs text-muted-foreground">Bạn có thể thay đổi mọi thông tin khi lập lịch.</p>
                <button type="button" onClick={() => { setStep('builder'); setTitle(`Đà Nẵng ${days} ngày · ${dateLabel(startDate)}`) }}
                  className="w-full rounded-full bg-primary px-7 py-3.5 text-sm font-bold text-white shadow-btn transition hover:brightness-110 sm:w-auto">
                  Bắt đầu lên lịch <span aria-hidden>›</span>
                </button>
              </div>
            </div>
          </section>
        ) : step === 'hotel' ? (
          <section className="mx-auto mt-8 max-w-2xl rounded-3xl border bg-white p-6 shadow-card sm:p-9">
            <p className="text-xs font-bold uppercase tracking-widest text-primary">Bước 3 · Lưu trú</p>
            <h1 className="mt-2 text-2xl font-bold">Chọn khách sạn</h1>
            <p className="mb-6 mt-2 text-sm text-muted-foreground">{days} ngày · {days - 1} đêm · {adults + children} khách. Có thể bỏ qua nếu đã có nơi ở.</p>
            <HotelPicker nights={days - 1} adults={adults} selected={hotel}
              onSelect={h => { setHotelSlug(h?.slug ?? ''); setFormError('') }} />
            {hotelSlug && <button type="button" className="mt-3 text-sm font-semibold text-primary" onClick={() => { setHotelSlug(''); setFormError('') }}>Bỏ chọn khách sạn</button>}
            <div className="my-6 space-y-2 rounded-2xl bg-primary/5 p-5">
              <CostRow label="Hoạt động" value={formatVnd(activityCost)} />
              <CostRow label="Lưu trú" value={hotelSlug && rate == null ? 'Chưa có giá' : formatVnd(lodgingCost)} />
              <CostRow label="Tổng dự kiến" value={formatVnd(totalCost)} />
              {budget > 0 && totalCost > budget && <p className="text-sm text-destructive">Vượt ngân sách {formatVnd(totalCost - budget)}</p>}
            </div>
            {formError && <p role="alert" className="mb-3 text-destructive">{formError}</p>}
            <div className="flex flex-wrap justify-between gap-3">
              <button type="button" onClick={() => { setStep('builder'); setFormError('') }} className="font-semibold text-primary">Quay lại lịch trình</button>
              <button type="button" onClick={saveTrip} disabled={save.isPending || (!!hotelSlug && hotelQuery.isPending)}
                className="rounded-full bg-sunset px-6 py-3 font-bold text-white">{save.isPending ? 'Đang lưu…' : !user ? 'Đăng nhập để lưu' : hotelSlug ? 'Lưu lịch trình' : 'Lưu không kèm khách sạn'}</button>
            </div>
          </section>
        ) : (
          <section className="pt-5">
            <header className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[.16em] text-turquoise">TỰ LẬP · ĐÀ NẴNG</p>
                <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">Lịch trình của bạn</h1>
                <p className="mt-1 text-sm text-muted-foreground">{dateLabel(startDate, { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })} · {days} ngày · {adults + children} khách</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setStep('details')} className="rounded-full border bg-white px-4 py-2.5 text-sm font-semibold hover:bg-muted">Sửa thông tin</button>
                <button type="button" onClick={reviewHotel} disabled={save.isPending}
                  className="rounded-full bg-sunset px-5 py-2.5 text-sm font-bold text-white shadow-btn transition hover:brightness-105 disabled:opacity-60">
                  {days > 1 ? 'Tiếp tục chọn khách sạn' : save.isPending ? 'Đang lưu…' : user ? 'Lưu lịch trình' : 'Đăng nhập để lưu'}
                </button>
              </div>
            </header>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white px-4 py-3 shadow-sm">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-bold">{title || `Đà Nẵng ${days} ngày`}</span>
                <span className="text-muted-foreground">· {formatVnd(totalCost)} dự kiến</span>
              </div>
              <label className="flex items-center gap-2 text-xs text-muted-foreground">Tên chuyến đi
                <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} className="w-44 rounded-lg border px-2.5 py-1.5 text-sm text-foreground outline-none focus:border-primary" />
              </label>
            </div>

            <div className="mt-5 grid items-start gap-4 xl:grid-cols-[270px_minmax(420px,1fr)_290px]">
              <PlacePicker query={query} onQuery={changeQuery} filter={filter} onFilter={setFilter}
                places={visiblePlaces} loading={places.isPending}
                error={places.isError} onAdd={(p) => addPlace(p)} />

              <div className="min-w-0 rounded-3xl border bg-white p-4 shadow-card sm:p-5">
                {hotelSlug && <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-primary/5 p-4 text-sm" role="status">
                  <div>
                    <strong>{hotel?.name ?? (hotelQuery.isPending ? 'Đang tải khách sạn…' : 'Không tìm thấy khách sạn')}</strong>
                    {hotel && <p>{rate == null ? 'Chưa có giá phòng' : `Dự trù ${rooms} phòng × ${days - 1} đêm × ${formatVnd(rate)} = ${formatVnd(lodgingCost)}`}</p>}
                  </div>
                  <button type="button" className="font-semibold text-primary" onClick={() => { setHotelSlug(''); setFormError('') }}>Bỏ chọn</button>
                </div>}
                <div role="tablist" aria-label="Chọn ngày trong lịch trình" className="flex gap-2 overflow-x-auto pb-1">
                  {daysArray.map((day) => {
                    const iso = addDays(startDate, day)
                    const count = itemsByDay[day]?.length ?? 0
                    return <button key={day} type="button" role="tab" aria-selected={activeDay === day} onClick={() => setActiveDay(day)}
                      className={`min-w-28 rounded-2xl border px-3 py-2.5 text-left transition ${activeDay === day ? 'border-primary bg-primary/5 ring-1 ring-primary/20' : 'hover:border-primary/50'}`}>
                      <span className="block text-[11px] font-semibold text-muted-foreground">Ngày {day + 1} · {dateLabel(iso)}</span>
                      <span className="mt-1 block truncate text-sm font-bold">{day === 0 ? 'Đến Đà Nẵng' : day === 1 ? 'Khám phá thành phố' : 'Tự do trải nghiệm'}</span>
                      {count > 0 && <span className="mt-1 block text-[11px] text-primary">{count} hoạt động</span>}
                    </button>
                  })}
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-dashed text-muted-foreground" aria-label="Tối đa 5 ngày">+</span>
                </div>

                <div className="mt-4 flex items-center justify-between border-b pb-4">
                  <div>
                    <h2 className="text-lg font-extrabold">Ngày {activeDay + 1} · {dateLabel(addDays(startDate, activeDay), { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">Kéo địa điểm vào lịch hoặc nhấn “Thêm”</p>
                  </div>
                  <button type="button" onClick={() => setFreeOpen(true)} className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold text-primary hover:bg-primary/5">
                    <span aria-hidden>＋</span> Hoạt động tự do
                  </button>
                </div>

                {SLOT_INFO.map((slot) => {
                  const items = (itemsByDay[activeDay] ?? []).filter((item) => item.slot === slot.id)
                  return <section key={slot.id} aria-label={slot.title} onDragOver={(e) => e.preventDefault()} onDrop={(e) => dropPlace(e, activeDay, slot.id)}
                    className="border-b py-4 last:border-0">
                    <div className="mb-3 flex items-center justify-between">
                      <div className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-turquoise" /><h3 className="text-sm font-bold">{slot.title}</h3><span className="text-xs text-muted-foreground">{slot.time}</span></div>
                      <button type="button" aria-label={`Thêm vào ${slot.title}`} onClick={() => { setFreeSlot(slot.id); setFreeOpen(true) }} className="grid size-7 place-items-center rounded-full border text-muted-foreground hover:border-primary hover:text-primary">+</button>
                    </div>
                    {items.length ? <div className="space-y-2.5">{items.map((item, index) => <ActivityCard key={item.key} item={item} index={index + 1} people={adults + children} onRemove={() => removeItem(activeDay, item.key)} />)}</div> : (
                      <div className="rounded-2xl border border-dashed bg-[#fbfdfe] px-4 py-4 text-center text-xs text-muted-foreground">
                        Kéo thả địa điểm vào đây hoặc <button type="button" onClick={() => { setFreeSlot(slot.id); setFreeOpen(true) }} className="font-semibold text-primary hover:underline">thêm hoạt động</button>
                      </div>
                    )}
                  </section>
                })}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#f4f7f9] px-4 py-3 text-sm">
                  <span className="font-semibold">Tổng ngày {activeDay + 1}</span>
                  <span className="text-muted-foreground">{(itemsByDay[activeDay] ?? []).length} hoạt động</span>
                  <strong className="ml-auto text-primary">{formatVnd((itemsByDay[activeDay] ?? []).reduce((sum, item) => sum + item.cost * (item.type === 'FREE' ? 1 : adults + children), 0))}</strong>
                </div>
              </div>

              <aside className="space-y-4">
                <section className="rounded-3xl border bg-white p-5 shadow-card">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Ngân sách dự kiến</p>
                  <p className="mt-1 text-2xl font-extrabold text-primary">{formatVnd(totalCost)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">Ngân sách: {formatVnd(budget)}</p>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#e8eff2]"><div className={`h-full rounded-full ${totalCost > budget ? 'bg-sunset' : 'bg-turquoise'}`} style={{ width: `${budgetRatio}%` }} /></div>
                  <p className="mt-2 text-xs text-muted-foreground">{budget > 0 ? `${budgetRatio}% ngân sách` : 'Chưa đặt ngân sách'}</p>
                  <div className="mt-4 space-y-2 border-t pt-3 text-xs">
                    <CostRow label="Tham quan & ăn uống" value={formatVnd(activityCost)} />
                    <CostRow label="Lưu trú" value={rate != null ? formatVnd(lodgingCost) : 'Chưa thêm'} />
                    <CostRow label="Di chuyển" value="Ước tính sau khi lưu" />
                  </div>
                </section>
                <AiSuggestionPanel day={activeDay} days={days} people={adults + children}
                  selectedNames={(itemsByDay[activeDay] ?? []).map((item) => item.title)}
                  onSelectDay={setActiveDay} onAdd={(place, day, slot) => addPlace(place, day, slot)} />
                {formError && <p role="alert" className="rounded-2xl border border-destructive/20 bg-red-50 p-3 text-sm text-destructive">{formError}</p>}
                <button type="button" onClick={reviewHotel} disabled={save.isPending}
                  className="w-full rounded-full bg-sunset px-5 py-3.5 text-sm font-bold text-white shadow-btn transition hover:brightness-105 disabled:opacity-60">
                  {days > 1 ? 'Tiếp tục chọn khách sạn' : save.isPending ? 'Đang lưu lịch trình…' : user ? 'Lưu lịch trình' : 'Đăng nhập để lưu'}
                </button>
                {!user && <p className="text-center text-xs text-muted-foreground">Lịch trình sẽ được lưu vào tài khoản của bạn.</p>}
              </aside>
            </div>
          </section>
        )}
      </div>

      {freeOpen && <FreeActivityModal title={freeTitle} address={freeAddress} cost={freeCost} duration={freeDuration} slot={freeSlot}
        onTitle={setFreeTitle} onAddress={setFreeAddress} onCost={setFreeCost} onDuration={setFreeDuration} onSlot={setFreeSlot}
        onClose={() => setFreeOpen(false)} onSubmit={addFreeActivity} />}
    </main>
  )
}

function Counter({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return <fieldset className="text-sm font-semibold"><legend>{label}</legend><div className="mt-1.5 flex h-[46px] items-center justify-between rounded-xl border px-2">
    <button type="button" aria-label={`Giảm ${label.toLowerCase()}`} onClick={() => onChange(Math.max(min, value - 1))} className="grid size-8 place-items-center rounded-lg text-lg text-primary hover:bg-muted">−</button>
    <span className="font-bold">{value}</span>
    <button type="button" aria-label={`Tăng ${label.toLowerCase()}`} onClick={() => onChange(Math.min(max, value + 1))} className="grid size-8 place-items-center rounded-lg text-lg text-primary hover:bg-muted">+</button>
  </div></fieldset>
}

function PlacePicker({ query, onQuery, filter, onFilter, places, loading, error, onAdd }: {
  query: string; onQuery: (s: string) => void; filter: CategoryFilter; onFilter: (f: CategoryFilter) => void
  places: PlaceCard[]; loading: boolean; error: boolean; onAdd: (p: PlaceCard) => void
}) {
  return <aside className="overflow-hidden rounded-3xl border bg-white shadow-card">
    <div className="border-b p-4">
      <div><h2 className="font-extrabold">Địa điểm gợi ý</h2><p className="mt-1 text-xs text-muted-foreground">Kéo thả hoặc bấm thêm vào ngày đang chọn</p></div>
      <input className={fieldClass()} value={query} onChange={(e) => onQuery(e.target.value)} placeholder="Tìm địa điểm…" aria-label="Tìm địa điểm" />
      <div className="mt-3 flex flex-wrap gap-1.5 pb-1" role="group" aria-label="Lọc loại địa điểm">
        {FILTERS.map((item) => <button type="button" key={item.id} aria-pressed={item.id === filter} onClick={() => onFilter(item.id)}
          className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold ${filter === item.id ? 'bg-primary text-white' : 'bg-[#f2f6f8] text-muted-foreground hover:text-primary'}`}>{item.label}</button>)}
      </div>
    </div>
    <div className="max-h-[660px] space-y-2.5 overflow-y-auto p-3">
      {loading && <p className="p-4 text-center text-sm text-muted-foreground">Đang tải địa điểm…</p>}
      {error && <p className="p-4 text-center text-sm text-destructive">Chưa tải được địa điểm. Thử tìm lại sau.</p>}
      {!loading && !error && !places.length && <p className="p-4 text-center text-sm text-muted-foreground">Không tìm thấy địa điểm phù hợp.</p>}
      {places.map((place) => <article key={place.id} draggable onDragStart={(e) => e.dataTransfer.setData('text/place-id', String(place.id))}
        className="group flex gap-2.5 rounded-2xl border p-2 transition hover:border-primary/50 hover:shadow-sm">
        <PlaceImage src={place.imageUrl} name={place.name} category={place.category} className="h-[68px] w-[76px] shrink-0 rounded-xl object-cover" />
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 text-xs font-bold leading-4">{place.name}</h3>
          <p className="mt-1 truncate text-[10px] text-muted-foreground">{place.area.name} · ★ {place.avgRating.toFixed(1)}</p>
          <p className="mt-1 text-[10px] font-semibold text-primary">{place.priceFrom ? `Từ ${formatVnd(place.priceFrom)}${place.category === 'HOTEL' ? '/đêm' : ''}` : place.category === 'HOTEL' ? 'Liên hệ' : 'Miễn phí'}</p>
        </div>
        <button type="button" onClick={() => onAdd(place)} aria-label={`Thêm ${place.name}`} className="grid size-7 shrink-0 place-items-center self-center rounded-full border text-lg text-primary transition hover:bg-primary hover:text-white">+</button>
      </article>)}
    </div>
  </aside>
}

function ActivityCard({ item, index, people, onRemove }: { item: ManualItem; index: number; people: number; onRemove: () => void }) {
  const label = item.type === 'FREE' ? 'Hoạt động tự do' : item.type === 'MEAL' ? 'Ăn uống' : 'Tham quan'
  return <article className="flex gap-3 rounded-2xl border bg-white p-2.5 shadow-sm">
    <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-ocean-soft text-sm font-extrabold text-primary">{String(index).padStart(2, '0')}</div>
    {item.place && <PlaceImage src={item.place.imageUrl} name={item.title} category={item.place.category} className="h-14 w-16 shrink-0 rounded-xl object-cover" />}
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-1.5"><h4 className="truncate text-sm font-bold">{item.title}</h4><span className="rounded-full bg-[#f0f5f7] px-2 py-0.5 text-[9px] font-semibold text-muted-foreground">{label}</span></div>
      <p className="mt-1 truncate text-[11px] text-muted-foreground">{item.address || item.place?.area.name} · {item.duration} phút</p>
      <p className="mt-1 text-xs font-bold text-primary">{item.cost > 0 ? formatVnd(item.cost * (item.type === 'FREE' ? 1 : people)) : 'Miễn phí'}</p>
    </div>
    <button type="button" onClick={onRemove} aria-label={`Xóa ${item.title}`} className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-red-50 hover:text-destructive">×</button>
  </article>
}

function CostRow({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-2"><span className="text-muted-foreground">{label}</span><span className="text-right font-semibold">{value}</span></div>
}

function FreeActivityModal({ title, address, cost, duration, slot, onTitle, onAddress, onCost, onDuration, onSlot, onClose, onSubmit }: {
  title: string; address: string; cost: string; duration: string; slot: Slot
  onTitle: (v: string) => void; onAddress: (v: string) => void; onCost: (v: string) => void; onDuration: (v: string) => void
  onSlot: (v: Slot) => void; onClose: () => void; onSubmit: (e: FormEvent) => void
}) {
  return <div className="fixed inset-0 z-50 grid place-items-center bg-navy/55 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
    <section role="dialog" aria-modal="true" aria-labelledby="free-title" className="w-full max-w-lg rounded-3xl bg-white p-5 shadow-float sm:p-7">
      <div className="flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-wider text-turquoise">LỊCH TRÌNH ĐÀ NẴNG</p><h2 id="free-title" className="mt-1 text-xl font-extrabold">Thêm hoạt động tự do</h2><p className="mt-1 text-xs text-muted-foreground">Tạo một hoạt động ngoài danh sách địa điểm.</p></div>
        <button type="button" onClick={onClose} aria-label="Đóng" className="grid size-8 place-items-center rounded-full bg-[#f1f5f7] text-lg">×</button></div>
      <form onSubmit={onSubmit} className="mt-5 space-y-4">
        <label className="block text-sm font-semibold">Tên hoạt động *<input autoFocus required maxLength={80} value={title} onChange={(e) => onTitle(e.target.value)} placeholder="Ví dụ: Ngắm hoàng hôn ở bán đảo Sơn Trà" className={fieldClass()} /></label>
        <div className="grid gap-3 sm:grid-cols-[1fr_150px]">
          <label className="block text-sm font-semibold">Ngày / buổi<select value={slot} onChange={(e) => onSlot(e.target.value as Slot)} className={fieldClass()}>{SLOT_INFO.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
          <label className="block text-sm font-semibold">Thời lượng (phút)<input type="number" min={15} max={1440} value={duration} onChange={(e) => onDuration(e.target.value)} className={fieldClass()} /></label>
        </div>
        <label className="block text-sm font-semibold">Địa chỉ (không bắt buộc)<input maxLength={200} value={address} onChange={(e) => onAddress(e.target.value)} placeholder="Khu vực hoặc địa chỉ" className={fieldClass()} /></label>
        <label className="block text-sm font-semibold">Chi phí dự kiến<input inputMode="numeric" value={cost} onChange={(e) => onCost(e.target.value.replace(/\D/g, ''))} placeholder="0" className={fieldClass()} /></label>
        <div className="flex justify-end gap-2 pt-1"><button type="button" onClick={onClose} className="rounded-full border px-5 py-2.5 text-sm font-semibold hover:bg-muted">Hủy</button><button type="submit" className="rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-white hover:brightness-110">Thêm hoạt động</button></div>
      </form>
    </section>
  </div>
}
