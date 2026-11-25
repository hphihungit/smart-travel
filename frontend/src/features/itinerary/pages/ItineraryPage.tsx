import { Link, useParams } from 'react-router-dom'
import checkIcon from '@/assets/figma/icons/check-white.svg'
import chevronLeft from '@/assets/figma/icons/chevron-left-page.svg'
import { useItinerary } from '@/features/itinerary/api'
import { ItineraryView } from '@/features/itinerary/components/ItineraryView'
import { ApiError } from '@/shared/api/client'
import { vi } from '@/shared/i18n/vi'

const t = vi.itinerary
const btn = 'inline-flex items-center justify-center rounded-full px-6 py-3 font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

/** "14/11, 18:24" theo giờ máy người xem. */
function formatUpdated(iso: string): string {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}, ${p(d.getHours())}:${p(d.getMinutes())}`
}

/** /itineraries/:id (Figma 06b, PRD US4.7). Sửa, đổi tên, nhân bản, chia sẻ, in, xoá làm ở D12. */
export function ItineraryPage() {
  const { id: rawId } = useParams()
  const id = /^[1-9]\d{0,14}$/.test(rawId ?? '') ? Number(rawId) : NaN
  const query = useItinerary(id)
  const notFound = Number.isNaN(id) || (query.error instanceof ApiError && query.error.problem.status === 404)

  const back = (
    <Link to="/trips" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
      <img src={chevronLeft} alt="" className="size-4" />
      {t.backToTrips}
    </Link>
  )

  if (notFound) {
    return (
      <div className="container-page py-16 text-center">
        <h1 className="text-2xl font-bold">{t.notFound}</h1>
        <p className="mt-2 text-muted-foreground">{t.notFoundBody}</p>
        <Link to="/trips" className={`${btn} mt-6 bg-primary text-primary-foreground shadow-btn hover:brightness-110`}>{t.backToTrips}</Link>
      </div>
    )
  }
  if (query.isError) {
    return (
      <div role="alert" className="container-page py-16 text-center">
        <p>{t.loadFailed}</p>
        <button type="button" onClick={() => void query.refetch()} className={`${btn} mt-4 border hover:bg-muted`}>{t.retry}</button>
      </div>
    )
  }
  if (!query.data) {
    return (
      <div aria-busy="true" className="container-page pt-10 pb-20">
        <span className="sr-only">{t.loading}</span>
        <div className="h-56 animate-pulse rounded-card bg-muted motion-reduce:animate-none" />
        <div className="mt-8 h-96 animate-pulse rounded-card bg-muted motion-reduce:animate-none" />
      </div>
    )
  }

  const it = query.data
  return (
    <>
      <div className="container-page flex flex-wrap items-center justify-between gap-2 pt-8">
        {back}
        <p className="text-xs text-muted-foreground">{t.createdBy(it.mode, new Date(it.createdAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }))}</p>
      </div>
      <ItineraryView
        plan={it}
        title={it.title}
        badge={(
          <span className="inline-flex items-center gap-1 rounded-full bg-cloud/15 px-2.5 py-1 text-xs font-medium">
            <img src={checkIcon} alt="" className="size-3" />
            {t.saved(formatUpdated(it.updatedAt))}
          </span>
        )}
      />
    </>
  )
}
