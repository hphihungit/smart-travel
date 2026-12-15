import { useId, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAdminPlaces } from '@/features/admin/api'
import { Pagination } from '@/features/places/components/Pagination'
import { vi } from '@/shared/i18n/vi'

const t = vi.admin.places
const STATUSES = ['DRAFT', 'PUBLISHED'] as const
const PAGE_SIZE = 20
const btn = 'inline-flex items-center justify-center rounded-full px-5 py-2.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
const field = 'rounded-xl border border-border bg-background px-4 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-ring'

/** Ký tự điều khiển trong `q` (BE trả 400) đổi thành dấu cách; cắt 100 ký tự như BE. */
const cleanQ = (s: string) => s.replace(/\p{Cc}/gu, ' ').trim().slice(0, 100)

/** /admin/places (PRD US7.1, wireframe): tìm kiếm, lọc trạng thái, bảng, phân trang; bộ lọc nằm trên URL. */
export function AdminPlacesPage() {
  const [params, setParams] = useSearchParams()
  const q = cleanQ(params.get('q') ?? '')
  const rawStatus = params.get('status') ?? ''
  const status = (STATUSES as readonly string[]).includes(rawStatus) ? rawStatus : ''
  const page = Math.max(1, Math.min(10_000, Number.parseInt(params.get('page') ?? '1', 10) || 1))
  const [text, setText] = useState(q)
  // URL đổi (Back/Forward, link) thì ô tìm kiếm theo URL — đặt lại ngay lúc render, không cần effect.
  const [shownQ, setShownQ] = useState(q)
  if (shownQ !== q) {
    setShownQ(q)
    setText(q)
  }
  const ids = { q: useId(), status: useId() }

  const query = new URLSearchParams()
  if (q) query.set('q', q)
  if (status) query.set('status', status)
  query.set('page', String(page - 1))
  const list = useAdminPlaces(query.toString())

  const update = (next: { q?: string; status?: string; page?: number }) => {
    const p = new URLSearchParams()
    const nq = next.q ?? q
    const ns = next.status ?? status
    if (nq) p.set('q', nq)
    if (ns) p.set('status', ns)
    if (next.page && next.page > 1) p.set('page', String(next.page))
    setParams(p, { preventScrollReset: next.page === undefined })
  }

  const data = list.data
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1

  return (
    <section aria-labelledby="admin-places-title">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 id="admin-places-title" className="text-3xl font-bold">{t.title}</h1>
          {data && <p className="mt-1 text-sm text-muted-foreground">{t.total(data.total)}</p>}
        </div>
        <Link to="/admin/places/new" className={`${btn} bg-accent text-accent-foreground hover:opacity-90`}>+ {t.add}</Link>
      </div>

      <form role="search" className="mt-6 flex flex-wrap items-end gap-3"
        onSubmit={(e) => { e.preventDefault(); update({ q: cleanQ(text) }) }}>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor={ids.q} className="text-sm font-medium">{t.search}</label>
          <input id={ids.q} type="search" value={text} maxLength={100} onChange={(e) => setText(e.target.value)}
            className={`${field} w-full`} />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={ids.status} className="text-sm font-medium">{t.status}</label>
          <select id={ids.status} value={status} onChange={(e) => update({ status: e.target.value })} className={field}>
            <option value="">{t.allStatuses}</option>
            {STATUSES.map((s) => <option key={s} value={s}>{vi.admin.statuses[s]}</option>)}
          </select>
        </div>
        <button type="submit" className={`${btn} bg-primary text-primary-foreground hover:opacity-90`}>{t.submit}</button>
      </form>

      <div className="mt-6" aria-busy={list.isFetching}>
        {list.isPending ? (
          <p role="status" className="text-muted-foreground">{t.loading}</p>
        ) : list.isError ? (
          <div role="alert" className="flex items-center gap-4">
            <p>{t.loadFailed}</p>
            <button type="button" onClick={() => list.refetch()} className={`${btn} border border-border`}>{t.retry}</button>
          </div>
        ) : data && data.items.length === 0 ? (
          <p className="text-muted-foreground">{t.empty}</p>
        ) : data ? (
          <div className="relative overflow-x-auto rounded-2xl border border-border">{/* relative: chữ sr-only (absolute) ở tiêu đề cột không thoát khỏi khung cuộn và làm tràn trang ở mobile */}
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="bg-muted text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">{t.cols.name}</th>
                  <th scope="col" className="px-4 py-3 font-medium">{t.cols.category}</th>
                  <th scope="col" className="px-4 py-3 font-medium">{t.cols.area}</th>
                  <th scope="col" className="px-4 py-3 font-medium">{t.cols.rating}</th>
                  <th scope="col" className="px-4 py-3 font-medium">{t.cols.status}</th>
                  <th scope="col" className="px-4 py-3 font-medium"><span className="sr-only">{t.cols.edit}</span></th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((p) => (
                  <tr key={p.id} className="border-t border-border">
                    <td className="px-4 py-3">
                      <span className="font-medium">{p.name}</span>
                      <span className="block text-xs text-muted-foreground">{p.slug}</span>
                    </td>
                    <td className="px-4 py-3">{vi.categories[p.category]}</td>
                    <td className="px-4 py-3">{p.area.name}</td>
                    <td className="px-4 py-3">{p.reviewCount > 0 ? `${p.avgRating.toFixed(1)} (${p.reviewCount})` : '–'}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        p.status === 'PUBLISHED' ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'}`}>
                        {vi.admin.statuses[p.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link to={`/admin/places/${p.id}`} aria-label={t.edit(p.name)}
                        className="font-semibold text-primary hover:underline">{t.cols.edit}</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      {data && totalPages > 1 && (
        <div className="mt-6">
          <Pagination page={Math.min(page, totalPages)} totalPages={totalPages} onChange={(p) => update({ page: p })} />
        </div>
      )}
    </section>
  )
}
