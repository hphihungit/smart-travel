import { useEffect, useRef, useState } from 'react'
import type { PlaceRef } from '@/features/planner/draft'
import { budgetUsage, itemCostText, placeNames, warningText } from '@/features/planner/plan'
import type { ItineraryItem, TripPlan } from '@/shared/api/types'
import { formatVnd } from '@/shared/format'
import { vi } from '@/shared/i18n/vi'

const r = vi.planner.ai.result
const btn = 'inline-flex items-center justify-center rounded-full px-6 py-3 font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
const COSTS = ['lodging', 'meals', 'tickets', 'transport', 'other'] as const

/**
 * Xem trước kết quả "Nhờ AI lập" (PRD US4.1: tổng chi phí chia theo lưu trú/ăn/vé/di chuyển, thanh ngân sách đổi màu
 * khi vượt, cảnh báo). Giao diện đầy đủ (Figma 05f: tab ngày, bản đồ, lưu) làm ở D11.
 */
export function PlanPreview({ plan, mustInclude, onEdit, onRegenerate }: {
  plan: TripPlan
  mustInclude: readonly PlaceRef[]
  onEdit: () => void
  onRegenerate: () => void
}) {
  const [day, setDay] = useState(0)
  const headingRef = useRef<HTMLHeadingElement>(null)
  // Màn kết quả thay cho form: về đầu trang và đưa focus lên tiêu đề (trình đọc màn hình đọc kết quả)
  useEffect(() => {
    window.scrollTo(0, 0)
    headingRef.current?.focus()
  }, [plan])
  const usage = budgetUsage(plan)
  const names = placeNames(plan, mustInclude)
  const people = plan.request.adults + plan.request.children
  const current = plan.days[day]

  return (
    <div className="container-page pt-10 pb-20">
      <section className="rounded-card bg-navy p-6 text-primary-foreground sm:p-8">
        <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-bold outline-none sm:text-3xl">{r.title}</h1>
        <p className="mt-1 opacity-80">{r.summary(plan.days.length, people)}{plan.hotel ? ` · ${plan.hotel.name}` : ''}</p>
        <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm opacity-80">{r.total}</p>
            <p className="text-3xl font-bold">{formatVnd(plan.totals.grand)}</p>
          </div>
          {usage && plan.budgetVnd !== null && (
            <p className={`rounded-full px-3 py-1 text-sm font-semibold ${usage.over ? 'bg-destructive' : 'bg-turquoise'}`}>
              {usage.over ? r.overBudget : r.withinBudget} · {r.budget(formatVnd(plan.budgetVnd))}
            </p>
          )}
        </div>
        {usage && (
          <div role="progressbar" aria-label={r.budgetBar} aria-valuemin={0} aria-valuemax={100} aria-valuenow={usage.percent}
            className="mt-4 h-2.5 overflow-hidden rounded-full bg-primary-foreground/20">
            <div className={`h-full rounded-full ${usage.over ? 'bg-destructive' : 'bg-turquoise'}`} style={{ width: `${usage.percent}%` }} />
          </div>
        )}
      </section>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_20rem]">
        <section aria-label={r.day(day + 1)}>
          <div role="tablist" aria-label="Các ngày" className="flex flex-wrap gap-2">
            {plan.days.map((d, i) => (
              <button key={d.dayIndex} role="tab" type="button" aria-selected={i === day} onClick={() => setDay(i)}
                className={`${btn} px-4 py-2 text-sm ${i === day ? 'bg-primary text-primary-foreground' : 'border bg-background hover:bg-muted'}`}>
                {r.day(i + 1)}
              </button>
            ))}
          </div>
          {current && (
            <div role="tabpanel" className="mt-4 rounded-card border p-5 sm:p-6">
              <h2 className="text-xl font-bold">{r.day(day + 1)} · {current.title}</h2>
              <p className="text-sm text-muted-foreground">{new Date(`${current.date}T00:00:00`).toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric' })}</p>
              {current.items.length === 0 ? (
                <p className="mt-4 text-muted-foreground">{r.emptyDay}</p>
              ) : (
                <ol className="mt-4 space-y-3">
                  {current.items.map((it, i) => <ItemRow key={i} item={it} />)}
                </ol>
              )}
            </div>
          )}
        </section>

        <aside className="space-y-6">
          <section className="rounded-card border p-5">
            <h2 className="font-bold">{r.breakdown}</h2>
            <dl className="mt-3 space-y-2 text-sm">
              {COSTS.filter((k) => k !== 'other' || plan.totals.other > 0).map((k) => (
                <div key={k} className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">{r.costs[k]}</dt>
                  <dd className="font-semibold">{formatVnd(plan.totals[k])}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-4 border-t pt-2">
                <dt className="font-semibold">{r.total}</dt>
                <dd className="font-bold text-primary">{formatVnd(plan.totals.grand)}</dd>
              </div>
            </dl>
          </section>
          {plan.warnings.length > 0 && (
            <section className="rounded-card border border-sunset/50 bg-sunset/5 p-5">
              <h2 className="font-bold">{r.warnings}</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                {plan.warnings.map((w, i) => <li key={i}>{warningText(w, names, plan.hotel !== null)}</li>)}
              </ul>
            </section>
          )}
          <p className="text-xs text-muted-foreground">{r.note}</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={onEdit} className={`${btn} border bg-background hover:bg-muted`}>{r.edit}</button>
            <button type="button" onClick={onRegenerate} className={`${btn} bg-sunset text-sunset-foreground shadow-btn hover:brightness-110`}>
              {r.regenerate}
            </button>
          </div>
        </aside>
      </div>
    </div>
  )
}

function ItemRow({ item }: { item: ItineraryItem }) {
  const name = item.place?.name ?? item.title ?? (item.type === 'MEAL' ? r.mealNoPlace : r.types[item.type])
  return (
    <li className="flex gap-4 rounded-field bg-muted/60 p-3">
      <span className="w-24 shrink-0 text-sm font-semibold text-primary">{item.start}–{item.end}</span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{name}</p>
        <p className="text-xs text-muted-foreground">
          {r.slots[item.slot]} · {r.types[item.type]}
          {item.travelMinutes > 0 ? ` · ${r.travel(item.travelMinutes)}` : ''}
        </p>
      </div>
      <span className="shrink-0 text-sm font-semibold">{itemCostText(item)}</span>
    </li>
  )
}
