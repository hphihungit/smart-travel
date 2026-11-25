import { lazy, Suspense, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import {
  costSegments, dateRange, dayCost, groupBySlot, routePoints, type CostKey,
} from '@/features/itinerary/itinerary'
import { PlaceImage } from '@/features/places/components/PlaceImage'
import { budgetUsage, itemCostText, placeNames, warningText } from '@/features/planner/plan'
import type { ItineraryItem, TripPlan } from '@/shared/api/types'
import { formatVnd } from '@/shared/format'
import { vi } from '@/shared/i18n/vi'

const t = vi.itinerary
const RouteMap = lazy(() => import('@/features/itinerary/components/RouteMap'))

/** Màu từng khoản (biểu đồ tròn + chấm chú thích), theo token Figma. */
const COST_COLORS: Record<CostKey, string> = {
  tickets: 'var(--color-primary)',
  meals: 'var(--color-sunset)',
  transport: 'var(--color-turquoise)',
  lodging: 'var(--color-navy)',
  other: 'var(--color-muted-foreground)',
}

/**
 * Lộ trình theo Figma 05f / 06b (PRD US4.2): khối navy (tên, ngày, số người, tổng chi phí, thanh ngân sách, nút), tab
 * ngày, timeline theo buổi, bản đồ tuyến, cơ cấu chi phí, chi phí theo ngày, cảnh báo. Dùng chung cho kết quả AI
 * (chưa lưu) và lộ trình đã lưu; nút do trang truyền vào qua `actions`.
 */
export function ItineraryView({ plan, title, badge, actions, alert, headingRef, extraNames = [] }: {
  plan: TripPlan
  title: string
  badge?: ReactNode
  actions?: ReactNode
  /** Thông báo (lỗi lưu…) hiện trong khối navy */
  alert?: ReactNode
  headingRef?: Ref<HTMLHeadingElement>
  /** Tên địa điểm không có trong plan (vd điểm bắt buộc bị bỏ) để câu cảnh báo có tên */
  extraNames?: readonly { id: number; name: string }[]
}) {
  const [dayIdx, setDayIdx] = useState(0)
  const usage = budgetUsage(plan)
  const day = plan.days[Math.min(dayIdx, plan.days.length - 1)]
  const names = placeNames(plan, extraNames)
  const { adults, children } = plan.request

  return (
    <div className="container-page pt-8 pb-20 sm:pt-10">
      <section className="rounded-card bg-navy p-6 text-cloud shadow-float sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-bold break-words outline-none sm:text-3xl">{title}</h1>
              {badge}
            </div>
            <p className="mt-2 text-sm opacity-80">
              {dateRange(plan)} · {t.daysCount(plan.days.length)} · {t.people(adults ?? 0, children ?? 0)}
            </p>
          </div>
          <div className="sm:text-right">
            <p className="text-xs opacity-70">{t.total}</p>
            <p className="text-2xl font-extrabold text-sunset">{formatVnd(plan.totals.grand)}</p>
          </div>
        </div>

        <div className="mt-5">
          <div className="flex flex-wrap justify-between gap-2 text-xs">
            <span className="opacity-80">{plan.budgetVnd ? t.budget(formatVnd(plan.budgetVnd)) : t.noBudget}</span>
            {usage && plan.budgetVnd !== null && (
              <span className={`font-bold ${usage.over ? 'text-sunset' : 'text-turquoise'}`}>
                {usage.over
                  ? t.over(formatVnd(plan.totals.grand - plan.budgetVnd))
                  : t.left(formatVnd(plan.budgetVnd - plan.totals.grand))}
              </span>
            )}
          </div>
          {usage && (
            <div role="progressbar" aria-label={t.budgetBar} aria-valuemin={0} aria-valuemax={100} aria-valuenow={usage.percent}
              className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-cloud/15">
              <div className={`h-full rounded-full ${usage.over ? 'bg-sunset' : 'bg-turquoise'}`} style={{ width: `${usage.percent}%` }} />
            </div>
          )}
        </div>

        {alert}
        {actions && <div className="mt-6 flex flex-wrap gap-2">{actions}</div>}
      </section>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          <DayTabs plan={plan} selected={dayIdx} onSelect={setDayIdx}>
            {day && <DayPanel plan={plan} day={day} />}
          </DayTabs>
        </div>

        <aside className="space-y-6">
          <CostBreakdown totals={plan.totals} />
          <DayCosts plan={plan} />
          <section className="rounded-card border bg-background p-6 shadow-btn">
            <h2 className="font-bold">{t.hotel}</h2>
            <p className="mt-2 text-sm">{plan.hotel ? plan.hotel.name : t.noHotel}</p>
          </section>
          {plan.warnings.length > 0 && (
            <section className="rounded-card border border-sunset/50 bg-sunset/5 p-6">
              <h2 className="font-bold">{t.warnings}</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                {plan.warnings.map((w, i) => <li key={i}>{warningText(w, names, plan.hotel !== null)}</li>)}
              </ul>
            </section>
          )}
          <p className="text-xs text-muted-foreground">{t.note}</p>
        </aside>
      </div>
    </div>
  )
}

/** Tab ngày theo mẫu ARIA tabs: mũi tên trái/phải, Home/End, chỉ tab đang chọn nằm trong thứ tự Tab. */
function DayTabs({ plan, selected, onSelect, children }: {
  plan: TripPlan
  selected: number
  onSelect: (i: number) => void
  children: ReactNode
}) {
  const base = useId()
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const n = plan.days.length
  const current = Math.min(selected, n - 1)
  const move = (e: KeyboardEvent, i: number) => {
    const next = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n
      : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null
    if (next === null) return
    e.preventDefault()
    onSelect(next)
    refs.current[next]?.focus()
  }
  return (
    <>
      <div role="tablist" aria-label={t.daysTabs} className="flex flex-wrap gap-1 rounded-2xl bg-muted p-1">
        {plan.days.map((d, i) => (
          <button key={d.dayIndex} ref={(el) => { refs.current[i] = el }} type="button" role="tab"
            id={`${base}-tab-${i}`} aria-controls={`${base}-panel`} aria-selected={i === current}
            tabIndex={i === current ? 0 : -1} onClick={() => onSelect(i)} onKeyDown={(e) => move(e, i)}
            className={`rounded-full px-4 py-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
              i === current ? 'bg-primary text-primary-foreground shadow-btn' : 'text-muted-foreground hover:text-foreground'}`}>
            {t.day(d.dayIndex)}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${base}-panel`} aria-labelledby={`${base}-tab-${current}`} className="py-6">
        {children}
      </div>
    </>
  )
}

function DayPanel({ plan, day }: { plan: TripPlan; day: TripPlan['days'][number] }) {
  const groups = groupBySlot(day.items)
  const date = new Date(`${day.date}T00:00:00`).toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit' })
  // Giữ nguyên mảng giữa các lần render: bản đồ chỉ dựng lại khi đổi ngày / lộ trình
  const points = useMemo(() => routePoints(day, plan.hotel), [day, plan.hotel])
  return (
    <>
      <h2 className="text-lg font-bold">{day.title}</h2>
      <p className="text-sm text-muted-foreground">
        <span className="capitalize">{date}</span> · {t.perDay(formatVnd(dayCost(day)))}
      </p>

      {groups.length === 0 ? (
        <p className="mt-5 text-muted-foreground">{t.emptyDay}</p>
      ) : groups.map((g) => (
        <section key={g.slot} className="mt-6" aria-label={t.slots[g.slot]}>
          <h3 className="text-xs font-bold tracking-[0.12em] text-turquoise uppercase">{t.slots[g.slot]}</h3>
          <ol className="mt-3 space-y-3">
            {g.items.map(({ item, index }) => (
              <ItemCard key={index} item={item} prev={index > 0 ? day.items[index - 1] : null} transport={plan.request.transport} />
            ))}
          </ol>
        </section>
      ))}

      <section className="mt-8" aria-label={t.map}>
        <h3 className="font-bold">{t.map}</h3>
        {points.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">{t.mapEmpty}</p>
        ) : (
          <div className="mt-3 h-72 overflow-hidden rounded-card border sm:h-80">
            <Suspense fallback={<div className="size-full animate-pulse bg-muted motion-reduce:animate-none" />}>
              <RouteMap points={points} label={t.mapLabel(day.dayIndex)} hotelLabel={t.mapHotel} />
            </Suspense>
          </div>
        )}
      </section>
    </>
  )
}

function duration(m: number): string {
  if (m < 60) return `${m} phút`
  const h = Math.floor(m / 60)
  const rest = m % 60
  return rest === 0 ? `${h} giờ` : `${h} giờ ${rest} phút`
}

function ItemCard({ item, prev, transport }: {
  item: ItineraryItem
  prev: ItineraryItem | null
  transport: TripPlan['request']['transport']
}) {
  const inPlace = item.type === 'MEAL' && item.place !== null && prev?.place?.id === item.place.id && prev.type === 'VISIT'
  const name = item.type === 'MEAL' && inPlace ? t.mealInPlace
    : item.place?.name ?? item.title ?? (item.type === 'MEAL' ? t.mealNoPlace : t.types[item.type])
  const sub = item.place
    ? [inPlace ? item.place.name : vi.categories[item.place.category], item.place.area.name].join(' · ')
    : [t.types[item.type], item.address].filter(Boolean).join(' · ')
  const meta = [
    `${item.start}–${item.end}`,
    item.durationMinutes > 0 ? duration(item.durationMinutes) : null,
    item.travelMinutes > 0 ? t.travel(item.travelMinutes, t.transports[transport] ?? '') : null,
  ].filter(Boolean).join(' · ')
  return (
    <li className="flex gap-4 rounded-3xl border bg-background p-3 shadow-btn">
      {item.place ? (
        <PlaceImage src={item.place.imageUrl} name={item.place.name} category={item.place.category}
          className="h-20 w-24 shrink-0 rounded-[1.25rem] object-cover sm:h-28 sm:w-36" />
      ) : (
        <div aria-hidden className="grid h-20 w-24 shrink-0 place-items-center rounded-[1.25rem] bg-muted text-xs font-semibold text-muted-foreground sm:h-28 sm:w-36">
          {t.types[item.type]}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-primary">{meta}</p>
        <h4 className="mt-0.5 font-semibold break-words">{name}</h4>
        <p className="mt-1 truncate text-sm text-muted-foreground">{sub}</p>
        {item.note && <p className="mt-1 text-sm break-words">{item.note}</p>}
        <p className="mt-2 text-sm font-bold text-primary">{itemCostText(item)}</p>
      </div>
    </li>
  )
}

function CostBreakdown({ totals }: { totals: TripPlan['totals'] }) {
  const segs = costSegments(totals)
  const r = 80
  const c = 2 * Math.PI * r
  // Điểm bắt đầu của từng cung = tổng độ dài các cung trước
  const starts = segs.map((_, i) => segs.slice(0, i).reduce((sum, x) => sum + x.fraction * c, 0))
  return (
    <section className="rounded-card border bg-background p-6 shadow-btn">
      <h2 className="font-bold">{t.breakdown}</h2>
      {segs.length > 0 && (
        <svg viewBox="0 0 224 224" className="mx-auto mt-4 size-48" aria-hidden>
          <g transform="rotate(-90 112 112)">
            {segs.map((s, i) => {
              const len = s.fraction * c
              return (
                <circle key={s.key} cx="112" cy="112" r={r} fill="none" stroke={COST_COLORS[s.key]} strokeWidth="36"
                  strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-starts[i]} />
              )
            })}
          </g>
        </svg>
      )}
      <dl className="mt-4 space-y-2 text-sm">
        {(['tickets', 'meals', 'transport', 'lodging', 'other'] as const)
          .filter((k) => k !== 'other' || totals.other > 0)
          .map((k) => (
            <div key={k} className="flex items-center justify-between gap-4">
              <dt className="flex items-center gap-2">
                <span aria-hidden className="size-3 rounded-full" style={{ background: COST_COLORS[k] }} />
                {t.costs[k]}
              </dt>
              <dd className="font-semibold">{formatVnd(totals[k])}</dd>
            </div>
          ))}
        <div className="flex justify-between gap-4 border-t pt-2">
          <dt className="font-semibold">{t.total}</dt>
          <dd className="font-bold text-primary">{formatVnd(totals.grand)}</dd>
        </div>
      </dl>
    </section>
  )
}

function DayCosts({ plan }: { plan: TripPlan }) {
  return (
    <section className="rounded-card border bg-background p-6 shadow-btn">
      <h2 className="font-bold">{t.byDay}</h2>
      <dl className="mt-4 divide-y text-sm">
        {plan.days.map((d) => (
          <div key={d.dayIndex} className="flex justify-between gap-4 py-2">
            <dt className="text-muted-foreground">{t.day(d.dayIndex)} · {d.date.slice(8, 10)}-{d.date.slice(5, 7)}</dt>
            <dd className="font-semibold">{formatVnd(dayCost(d))}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-muted-foreground">{t.byDayNote}</p>
    </section>
  )
}
